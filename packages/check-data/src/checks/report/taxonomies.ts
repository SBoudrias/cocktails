import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import { deleteCachedDataFile, readDataFile } from '../../infra/file-cache.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { report } from '../../infra/report.ts';
import { writeJSON } from '../../infra/write-json.ts';

/** A taxonomy node, as the check reads it off a taxonomy file. */
interface TaxonomyNodeLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
  /** The removed per-node mapping, read only to flag a file still using it. */
  mapsTo?: unknown;
}

/** A taxonomy definition file. */
export interface TaxonomyLike {
  slug: string;
  name: string;
  covers?: readonly string[];
  /** Target taxonomy name -> this taxonomy's node name -> the target's node names. */
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly TaxonomyNodeLike[];
}

/** A loose category file, the other half of the categories being migrated. */
export interface CategoryLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
  /** Target taxonomy name -> the target's node names holding the same spirit. */
  mapsTo?: Readonly<Record<string, readonly string[]>>;
}

/**
 * Every problem in the taxonomy files, as messages.
 *
 * A taxonomy's nodes declare parents inside it that chain up to one of its
 * covers, and how each node maps into every other taxonomy covering the same
 * categories — its own statement of what the same spirit is called there, so
 * the two directions are independent.
 *
 * Nothing here knows the taxonomies by name: adding a taxonomy is adding a
 * file, and it inherits the same requirements and the same relations.
 *
 * A category has one home. A node of a taxonomy file defines its category, so
 * no loose category file may carry the same name; categories no taxonomy
 * defines (the regional ones, the catalog's own groupings) stay loose files.
 */
export function findTaxonomyProblems(
  taxonomies: readonly TaxonomyLike[],
  categories: readonly CategoryLike[],
): string[] {
  const problems: string[] = [];
  const categoryByName = new Map(
    categories.map((category) => [category.name, category] as const),
  );
  const taxonomyByName = new Map<string, TaxonomyLike>();
  const taxonomyOfNodeName = new Map<string, TaxonomyLike>();

  for (const taxonomy of taxonomies) {
    taxonomyByName.set(taxonomy.name, taxonomy);

    for (const node of taxonomy.nodes) {
      const owner = taxonomyOfNodeName.get(node.name);
      if (owner === taxonomy) {
        problems.push(
          `Node "${node.name}" is declared twice in ${taxonomy.slug}.json: remove one of the two nodes`,
        );
      } else if (owner) {
        problems.push(
          `Node "${node.name}" is declared in both ${owner.slug}.json and ${taxonomy.slug}.json: a category belongs to one taxonomy's nodes`,
        );
      }
      taxonomyOfNodeName.set(node.name, taxonomy);
    }
  }

  const knownCategoryNames = new Set([
    ...categoryByName.keys(),
    ...taxonomyOfNodeName.keys(),
  ]);

  for (const taxonomy of taxonomies) {
    const covers = taxonomy.covers ?? [];
    const nodeNames = new Set(taxonomy.nodes.map((node) => node.name));

    if (covers.length === 0) {
      problems.push(
        `Taxonomy ${taxonomy.slug} declares no covers: list the top-level categories whose members it classifies`,
      );
    }
    for (const cover of covers) {
      if (!knownCategoryNames.has(cover)) {
        problems.push(
          `Taxonomy ${taxonomy.slug} covers unknown category "${cover}": no category file or taxonomy node carries that name`,
        );
        continue;
      }
      const parents =
        categoryByName.get(cover)?.parents ??
        taxonomy.nodes.find((node) => node.name === cover)?.parents ??
        [];
      if (parents.length > 0) {
        problems.push(
          `Cover "${cover}" of ${taxonomy.slug}.json has parents (${parents.join(', ')}): a cover is the root the taxonomy's hierarchy hangs from`,
        );
      }
    }

    for (const node of taxonomy.nodes) {
      for (const parent of node.parents ?? []) {
        if (nodeNames.has(parent) || covers.includes(parent)) continue;
        problems.push(
          `Node "${node.name}" in ${taxonomy.slug}.json has parent "${parent}", which is neither a node of the taxonomy nor one of its covers (${covers.join(', ')}): fix the name or move the parent into the taxonomy`,
        );
      }
    }

    // Every node must reach a cover through its parents: a flat taxonomy says
    // so by naming the cover as the parent of its nodes, and a node left
    // hanging (or in a cycle) has no hierarchy to read.
    const grounded = new Set<string>(covers);
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of taxonomy.nodes) {
        if (grounded.has(node.name)) continue;
        if ((node.parents ?? []).some((parent) => grounded.has(parent))) {
          grounded.add(node.name);
          grew = true;
        }
      }
    }
    for (const node of taxonomy.nodes) {
      if (grounded.has(node.name)) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json never reaches a cover (${covers.join(', ')}) through its parents: give it a parent chain up to ${covers.join(' or ')}`,
      );
    }

    for (const node of taxonomy.nodes) {
      if (node.mapsTo === undefined) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target taxonomy`,
      );
    }

    const related = taxonomies.filter(
      (other) =>
        other !== taxonomy &&
        (other.covers ?? []).some((cover) => covers.includes(cover)),
    );
    const mapsTo = taxonomy.mapsTo ?? {};

    for (const [targetName, mapping] of Object.entries(mapsTo)) {
      if (targetName === taxonomy.name) {
        problems.push(
          `mapsTo in ${taxonomy.slug}.json maps into its own taxonomy: a mapping names another taxonomy`,
        );
        continue;
      }
      const target = taxonomyByName.get(targetName);
      if (!target) {
        problems.push(
          `mapsTo in ${taxonomy.slug}.json maps to unknown taxonomy "${targetName}": use the name of one of the taxonomy files`,
        );
        continue;
      }
      const targetNodeNames = new Set(target.nodes.map((node) => node.name));

      for (const ownNode of nodeNames) {
        if (Object.hasOwn(mapping, ownNode)) continue;
        problems.push(
          `mapsTo["${targetName}"] in ${taxonomy.slug}.json has no entry for node "${ownNode}": list the ${target.name} nodes holding the same spirit, or [] when ${ownNode} maps to nothing there`,
        );
      }

      for (const [ownNode, targetNodes] of Object.entries(mapping)) {
        if (!nodeNames.has(ownNode)) {
          problems.push(
            `mapsTo["${targetName}"] in ${taxonomy.slug}.json has an entry "${ownNode}", which is not a node of the taxonomy: rename it to the node it describes`,
          );
          continue;
        }
        const seen = new Set<string>();
        for (const targetNode of targetNodes) {
          if (!targetNodeNames.has(targetNode)) {
            problems.push(
              `mapsTo["${targetName}"] in ${taxonomy.slug}.json maps "${ownNode}" to "${targetNode}", which is not a node of ${target.slug}.json: fix the name`,
            );
          }
          if (seen.has(targetNode)) {
            problems.push(
              `mapsTo["${targetName}"] in ${taxonomy.slug}.json lists "${targetNode}" twice for "${ownNode}": keep one`,
            );
          }
          seen.add(targetNode);
        }
      }
    }

    for (const other of related) {
      if (Object.hasOwn(mapsTo, other.name)) continue;
      problems.push(
        `Taxonomy ${taxonomy.slug} has no mapsTo block for ${other.name}, which covers the same (${covers.join(', ')}): add "mapsTo": { "${other.name}": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there`,
      );
    }
  }

  // A category has one home: the node of its taxonomy file, or its loose
  // category file when no taxonomy defines it.
  for (const taxonomy of taxonomies) {
    for (const node of taxonomy.nodes) {
      if (!categoryByName.has(node.name)) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json also has a loose category file: delete the file, the taxonomy node defines the category`,
      );
    }
  }

  // A loose category (an island variant, say) maps itself: the taxonomies it
  // names must exist, and each one's node names must name its nodes.
  for (const category of categories) {
    for (const [targetName, targetNodes] of Object.entries(category.mapsTo ?? {})) {
      const target = taxonomyByName.get(targetName);
      if (!target) {
        problems.push(
          `mapsTo of category "${category.name}" names unknown taxonomy "${targetName}": use the name of one of the taxonomy files`,
        );
        continue;
      }

      const targetNodeNames = new Set(target.nodes.map((node) => node.name));
      const seen = new Set<string>();
      for (const targetNode of targetNodes) {
        if (!targetNodeNames.has(targetNode)) {
          problems.push(
            `mapsTo of category "${category.name}" maps to "${targetNode}", which is not a node of ${target.slug}.json: fix the name`,
          );
        }
        if (seen.has(targetNode)) {
          problems.push(
            `mapsTo of category "${category.name}" lists "${targetNode}" twice for ${target.name}: keep one`,
          );
        }
        seen.add(targetNode);
      }
    }
  }

  return problems;
}

/**
 * A duplicate category file merged into the node that defines the category:
 * the fields the node lacked and the file carried, and the fields both set
 * differently — a fact to reconcile before the file can go.
 */
export function mergeCategoryFileIntoNode(
  node: TaxonomyNodeLike,
  category: CategoryLike,
): { node: TaxonomyNodeLike; carried: string[]; conflicts: string[] } {
  const merged: TaxonomyNodeLike = { ...node };
  const carried: string[] = [];
  const conflicts: string[] = [];

  for (const field of ['categoryType', 'description'] as const) {
    const fromFile = category[field];
    if (fromFile === undefined) continue;
    if (merged[field] === undefined) {
      merged[field] = fromFile;
      carried.push(field);
    } else if (merged[field] !== fromFile) {
      conflicts.push(field);
    }
  }

  if (category.substitutable !== undefined) {
    if (merged.substitutable === undefined) {
      merged.substitutable = category.substitutable;
      carried.push('substitutable');
    } else if (merged.substitutable !== category.substitutable) {
      conflicts.push('substitutable');
    }
  }

  if (category.refs !== undefined) {
    if (merged.refs === undefined) {
      merged.refs = category.refs;
      carried.push('refs');
    } else if (JSON.stringify(merged.refs) !== JSON.stringify(category.refs)) {
      conflicts.push('refs');
    }
  }

  return { node: merged, carried, conflicts };
}

/**
 * The duplicate files a taxonomy node defines are dropped, carrying over
 * whatever the file holds and the node lacks. A file that disagrees with its
 * node on a field both set stays on disk and is reported instead: losing a
 * fact to an autofix is worse than a file left to reconcile.
 */
async function fixDuplicateCategoryFiles(): Promise<void> {
  logger.header('🧹 Dropping category files a taxonomy node defines...');

  for (const taxonomy of ctx.taxonomies) {
    const taxonomyFile = path.join(
      PACKAGE_ROOT,
      'data/taxonomies',
      `${taxonomy.slug}.json`,
    );
    const looseBySlug = new Map(
      ctx.allCategories
        .filter((category) => category.taxonomySlug === undefined)
        .map((category) => [slugify(category.name), category] as const),
    );

    for (const node of taxonomy.nodes) {
      const category = looseBySlug.get(slugify(node.name));
      if (!category || category.filepath === taxonomyFile) continue;

      const { conflicts } = mergeCategoryFileIntoNode(node, category);
      if (conflicts.length > 0) {
        report.fail(
          `Category file ${path.relative(PACKAGE_ROOT, category.filepath)} duplicates node "${node.name}" in ${taxonomy.slug}.json but disagrees with it on ${conflicts.join(', ')}: make the two agree, then the file is dropped`,
        );
        continue;
      }

      const taxonomyData: { nodes: TaxonomyNodeLike[] } = JSON.parse(
        await readDataFile(taxonomyFile),
      );
      const rawNode = taxonomyData.nodes.find(
        (candidate) => candidate.name === node.name,
      );
      if (rawNode) {
        const { node: merged, carried } = mergeCategoryFileIntoNode(rawNode, category);
        if (carried.length > 0) {
          taxonomyData.nodes = taxonomyData.nodes.map((candidate) =>
            candidate.name === node.name ? merged : candidate,
          );
          await writeJSON(taxonomyFile, taxonomyData);
          logger.change(
            `Moved ${carried.join(', ')} from ${path.basename(category.filepath)} to node "${node.name}" in ${taxonomy.slug}.json`,
          );
        }
      }

      await fs.unlink(category.filepath);
      deleteCachedDataFile(category.filepath);
      ctx.allCategories = ctx.allCategories.filter(
        (candidate) => candidate.filepath !== category.filepath,
      );
      logger.change(
        `Dropped ${path.relative(PACKAGE_ROOT, category.filepath)}: ${taxonomy.slug}.json defines the category`,
      );
    }
  }

  logger.footer('Done!');
}

export async function reportTaxonomies(): Promise<void> {
  await fixDuplicateCategoryFiles();

  for (const problem of findTaxonomyProblems(
    ctx.taxonomies,
    ctx.allCategories.filter((category) => category.taxonomySlug === undefined),
  )) {
    report.fail(problem);
  }
}
