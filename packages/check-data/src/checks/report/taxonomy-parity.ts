import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import { readDataFile } from '../../infra/file-cache.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { reporterFor } from '../../infra/report.ts';
import type { CategoryLike, TaxonomyLike } from './taxonomies.ts';

const report = reporterFor('taxonomy-parity');

/**
 * Registry of bottles manually reviewed and confirmed to fit none of a sibling
 * taxonomy's classes. Keyed by taxonomy slug -> bottle file slug -> one-line
 * reason. Lives at `packages/data/taxonomy-parity-exemptions.json`.
 */
export type TaxonomyParityExemptions = Readonly<
  Record<string, Readonly<Record<string, string>>>
>;

export interface ParityBottleLike {
  name: string;
  /** Normalized file slug (basename without `.json`). */
  fileSlug: string;
  /** Path displayed in failure messages (relative to `packages/data`). */
  filepath: string;
  categories?: readonly string[];
}

const EXEMPTIONS_FILE_DISPLAY = 'packages/data/taxonomy-parity-exemptions.json';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates the parsed JSON shape of `taxonomy-parity-exemptions.json`.
 * Returns the typed exemptions or an error message if malformed.
 */
export function parseTaxonomyParityExemptions(
  raw: unknown,
): { ok: true; exemptions: TaxonomyParityExemptions } | { ok: false; error: string } {
  if (!isPlainRecord(raw)) {
    return {
      ok: false,
      error: `${EXEMPTIONS_FILE_DISPLAY} must be a JSON object keyed by taxonomy slug`,
    };
  }

  const exemptions: Record<string, Record<string, string>> = {};
  for (const [taxonomySlug, entries] of Object.entries(raw)) {
    if (!isPlainRecord(entries)) {
      return {
        ok: false,
        error: `${EXEMPTIONS_FILE_DISPLAY}["${taxonomySlug}"] must be a JSON object mapping bottle file slugs to one-line reasons`,
      };
    }
    const bottleEntries: Record<string, string> = {};
    for (const [bottleSlug, reason] of Object.entries(entries)) {
      if (typeof reason !== 'string') {
        return {
          ok: false,
          error: `${EXEMPTIONS_FILE_DISPLAY}["${taxonomySlug}"]["${bottleSlug}"] must be a one-line string reason`,
        };
      }
      bottleEntries[bottleSlug] = reason;
    }
    exemptions[taxonomySlug] = bottleEntries;
  }

  return { ok: true, exemptions };
}

function buildSiblingMap(
  taxonomies: readonly TaxonomyLike[],
): Map<TaxonomyLike, TaxonomyLike[]> {
  const siblings = new Map<TaxonomyLike, TaxonomyLike[]>();
  for (const taxonomy of taxonomies) {
    const covers = taxonomy.covers ?? [];
    const related = taxonomies
      .filter(
        (other) =>
          other !== taxonomy &&
          (other.covers ?? []).some((cover) => covers.includes(cover)),
      )
      .toSorted((a, b) => a.slug.localeCompare(b.slug));
    siblings.set(taxonomy, related);
  }
  return siblings;
}

function buildTaxonomyNodeIndex(
  taxonomies: readonly TaxonomyLike[],
): Map<string, TaxonomyLike> {
  const byNodeSlug = new Map<string, TaxonomyLike>();
  for (const taxonomy of taxonomies) {
    for (const node of taxonomy.nodes) {
      byNodeSlug.set(slugify(node.name), taxonomy);
    }
  }
  return byNodeSlug;
}

function buildCategoryParentsIndex(
  categories: readonly CategoryLike[],
): Map<string, readonly string[]> {
  const bySlug = new Map<string, readonly string[]>();
  for (const category of categories) {
    if (!category.parents || category.parents.length === 0) continue;
    bySlug.set(
      slugify(category.name),
      category.parents.map((parent) => slugify(parent)),
    );
  }
  return bySlug;
}

function taxonomiesOfBottle(
  bottle: ParityBottleLike,
  taxonomyByNodeSlug: ReadonlyMap<string, TaxonomyLike>,
  parentsBySlug: ReadonlyMap<string, readonly string[]>,
): Set<TaxonomyLike> {
  const present = new Set<TaxonomyLike>();
  const visited = new Set<string>();
  const stack = (bottle.categories ?? []).map((category) => slugify(category));

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const owner = taxonomyByNodeSlug.get(current);
    if (owner) {
      present.add(owner);
      continue;
    }

    for (const parent of parentsBySlug.get(current) ?? []) {
      if (!visited.has(parent)) stack.push(parent);
    }
  }
  return present;
}

function hasValidExemption(
  exemptions: TaxonomyParityExemptions,
  taxonomySlug: string,
  bottleFileSlug: string,
): boolean {
  if (!Object.hasOwn(exemptions, taxonomySlug)) return false;
  const byTaxonomy = exemptions[taxonomySlug];
  if (!byTaxonomy || !Object.hasOwn(byTaxonomy, bottleFileSlug)) return false;
  const reason = byTaxonomy[bottleFileSlug];
  return typeof reason === 'string' && reason.trim().length > 0;
}

/**
 * Checks taxonomy parity across every bottle: whenever a bottle carries a
 * category from a taxonomy (directly or via a loose subcategory whose parent
 * chain reaches a taxonomy node), it must also carry at least one category
 * from every sibling taxonomy sharing a `covers` entry, unless the bottle is
 * explicitly exempted with a reason for that missing taxonomy. Bottles carrying
 * only loose categories outside any taxonomy are left alone.
 */
export function findTaxonomyParityProblems(
  taxonomies: readonly TaxonomyLike[],
  bottles: readonly ParityBottleLike[],
  exemptions: TaxonomyParityExemptions,
  categories: readonly CategoryLike[] = [],
): string[] {
  const problems: string[] = [];
  const siblingsByTaxonomy = buildSiblingMap(taxonomies);
  const taxonomyByNodeSlug = buildTaxonomyNodeIndex(taxonomies);
  const parentsBySlug = buildCategoryParentsIndex(categories);

  for (const bottle of bottles) {
    const present = taxonomiesOfBottle(bottle, taxonomyByNodeSlug, parentsBySlug);
    if (present.size === 0) continue;

    const missing = new Map<TaxonomyLike, TaxonomyLike[]>();
    for (const taxonomy of present) {
      for (const sibling of siblingsByTaxonomy.get(taxonomy) ?? []) {
        if (present.has(sibling)) continue;
        const list = missing.get(sibling) ?? [];
        list.push(taxonomy);
        missing.set(sibling, list);
      }
    }

    const sortedMissing = [...missing.entries()].toSorted(([a], [b]) =>
      a.slug.localeCompare(b.slug),
    );
    for (const [missingTaxonomy, presentTaxonomies] of sortedMissing) {
      if (hasValidExemption(exemptions, missingTaxonomy.slug, bottle.fileSlug)) {
        continue;
      }
      const presentNames = presentTaxonomies
        .map((taxonomy) => taxonomy.name)
        .toSorted()
        .join(', ');
      problems.push(
        `Bottle "${bottle.name}" (${bottle.filepath}) carries ${presentNames} categories but no ${missingTaxonomy.name} category: ` +
          `add a ${missingTaxonomy.name} category, or if it genuinely fits none, exempt "${bottle.fileSlug}" with a one-line reason under "${missingTaxonomy.slug}" in ${EXEMPTIONS_FILE_DISPLAY}`,
      );
    }
  }

  return problems;
}

/**
 * Validates the exemption registry itself, returning warning messages for
 * unknown taxonomies, non-normalized slugs, empty/multiline reasons, and
 * stale entries (removed bottles, bottles that now carry the taxonomy, or
 * bottles that no longer carry any sibling taxonomy).
 */
export function validateTaxonomyParityExemptions(
  exemptions: TaxonomyParityExemptions,
  taxonomies: readonly TaxonomyLike[],
  bottles: readonly ParityBottleLike[],
  categories: readonly CategoryLike[] = [],
): string[] {
  const warnings: string[] = [];
  const taxonomyBySlug = new Map(
    taxonomies.map((taxonomy) => [taxonomy.slug, taxonomy] as const),
  );
  const siblingsByTaxonomy = buildSiblingMap(taxonomies);
  const taxonomyByNodeSlug = buildTaxonomyNodeIndex(taxonomies);
  const parentsBySlug = buildCategoryParentsIndex(categories);
  const bottleBySlug = new Map(
    bottles.map((bottle) => [bottle.fileSlug, bottle] as const),
  );

  for (const [taxonomySlug, entries] of Object.entries(exemptions)) {
    const normalizedTaxonomySlug = slugify(taxonomySlug);
    if (normalizedTaxonomySlug !== taxonomySlug) {
      warnings.push(
        `Taxonomy parity exemption key "${taxonomySlug}" is not normalized; use "${normalizedTaxonomySlug}"`,
      );
    }

    const taxonomy = taxonomyBySlug.get(taxonomySlug);
    if (!taxonomy) {
      warnings.push(
        `Taxonomy parity exemption key "${taxonomySlug}" does not match any known taxonomy slug`,
      );
      continue;
    }

    const siblings = siblingsByTaxonomy.get(taxonomy) ?? [];
    if (siblings.length === 0) {
      warnings.push(
        `Taxonomy parity exemption key "${taxonomySlug}" has no sibling taxonomy sharing a cover, so exemptions under it have no effect`,
      );
      continue;
    }

    for (const [bottleSlug, reason] of Object.entries(entries)) {
      const normalizedBottleSlug = slugify(bottleSlug);
      if (normalizedBottleSlug !== bottleSlug) {
        warnings.push(
          `Taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}" is not normalized; use "${normalizedBottleSlug}"`,
        );
      }

      if (reason.trim().length === 0) {
        warnings.push(
          `Taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}" has an empty reason: add a one-line reason explaining why the bottle fits none of ${taxonomy.name}`,
        );
      } else if (/[\r\n]/.test(reason)) {
        warnings.push(
          `Taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}" has a multi-line reason: keep it to a single line`,
        );
      }

      const bottle = bottleBySlug.get(bottleSlug);
      if (!bottle) {
        warnings.push(
          `Taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}" does not match any known ingredient file slug`,
        );
        continue;
      }

      const present = taxonomiesOfBottle(bottle, taxonomyByNodeSlug, parentsBySlug);
      if (present.has(taxonomy)) {
        warnings.push(
          `Stale taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}": bottle now carries a ${taxonomy.name} category and can be removed from ${EXEMPTIONS_FILE_DISPLAY}`,
        );
      } else if (!siblings.some((sibling) => present.has(sibling))) {
        warnings.push(
          `Stale taxonomy parity exemption "${taxonomySlug}" → "${bottleSlug}": bottle carries no sibling taxonomy of ${taxonomy.name} and can be removed from ${EXEMPTIONS_FILE_DISPLAY}`,
        );
      }
    }
  }

  return warnings;
}

export async function reportTaxonomyParity(): Promise<void> {
  logger.header('⚖️ Checking taxonomy parity on bottles...');

  if (ctx.taxonomyParityExemptions === undefined) {
    logger.footer('Skipped (exemptions registry could not be loaded).');
    return;
  }

  const bottles: ParityBottleLike[] = await Promise.all(
    ctx.ingredients.map(async (ingredient) => {
      const data: { categories?: readonly string[] } = JSON.parse(
        await readDataFile(ingredient.filepath),
      );
      return {
        name: ingredient.name,
        fileSlug: path.basename(ingredient.filepath, '.json'),
        filepath: path.relative(PACKAGE_ROOT, ingredient.filepath),
        categories: data.categories,
      };
    }),
  );

  for (const warning of validateTaxonomyParityExemptions(
    ctx.taxonomyParityExemptions,
    ctx.taxonomies,
    bottles,
    ctx.allCategories,
  )) {
    report.warn(warning);
  }

  for (const problem of findTaxonomyParityProblems(
    ctx.taxonomies,
    bottles,
    ctx.taxonomyParityExemptions,
    ctx.allCategories,
  )) {
    report.fail(problem);
  }

  logger.footer('Done!');
}
