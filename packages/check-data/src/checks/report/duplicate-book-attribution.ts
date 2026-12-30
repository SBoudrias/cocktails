import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { dataSegments, type Corpus } from '../../corpus/corpus.ts';
import { updateFile } from '../../engine/fix.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';

/** One recipe file, as the duplicate book-credit check reads it. */
export interface BookCreditEntry {
  /** Path relative to the data package root, for messages. */
  file: string;
  /** The source the recipe lives under, from the file's path. */
  sourceType: 'book' | 'youtube-channel' | 'podcast';
  sourceSlug: string;
  attributions: ReadonlyArray<{ relation: string; source: string }>;
  refs: ReadonlyArray<{ type: string; title?: string }>;
}

/** A redundant book attribution: one naming the recipe's own book. */
export interface RedundantBookAttribution {
  file: string;
  /** The book's name, as the source's own file declares it. */
  name: string;
}

/**
 * Find book attributions that credit the recipe's own source: the recipe
 * already lives under that book, whose card the recipe page renders. A book
 * attribution to another book stays — that credits where the recipe was
 * documented before this source carried it. Author and bar attributions stay
 * untouched: a channel host credited by name (Derek Cole, Anders Erickson)
 * is a person, not the channel, and their author page is distinct from the
 * source's; a bar sharing the book source's name is likewise another entity.
 */
export function findRedundantBookAttributions(
  recipes: ReadonlyArray<BookCreditEntry>,
  /** `${type}/${slug}` -> the source's display name, from its _source.json. */
  sourceNames: ReadonlyMap<string, string>,
): RedundantBookAttribution[] {
  const redundant: RedundantBookAttribution[] = [];

  for (const recipe of recipes) {
    const sourceName = sourceNames.get(`${recipe.sourceType}/${recipe.sourceSlug}`);
    if (!sourceName) continue;

    for (const attribution of recipe.attributions) {
      if (attribution.relation !== 'book') continue;
      if (slugify(attribution.source) === slugify(sourceName)) {
        redundant.push({ file: recipe.file, name: sourceName });
      }
    }
  }

  return redundant;
}

/** A book credited in two shapes on the same recipe, for the warning pass. */
export interface DuplicateBookCredit {
  file: string;
  /** The book's name, as the attribution credits it. */
  name: string;
}

/**
 * Find recipes crediting the same other book both as a ref and as a book
 * attribution — the same credit carried in two shapes. The book ref to the
 * recipe's own source is the designed pattern (it carries the page number
 * into the source card) and never counts; that shape's duplication is the
 * redundant own-source attribution above.
 */
export function findDuplicateBookCredits(
  recipes: ReadonlyArray<BookCreditEntry>,
): DuplicateBookCredit[] {
  const duplicates: DuplicateBookCredit[] = [];

  for (const recipe of recipes) {
    const creditedAsRefs = new Set(
      recipe.refs
        .filter((ref) => ref.type === 'book' && ref.title != null)
        .map((ref) => ref.title!),
    );

    for (const attribution of recipe.attributions) {
      if (attribution.relation !== 'book') continue;
      if (slugify(attribution.source) === recipe.sourceSlug) continue;
      if (creditedAsRefs.has(attribution.source)) {
        duplicates.push({ file: recipe.file, name: attribution.source });
      }
    }
  }

  return duplicates;
}

const SOURCE_TYPES: ReadonlySet<string> = new Set(['book', 'youtube-channel', 'podcast']);

function isSourceType(type: string | undefined): type is BookCreditEntry['sourceType'] {
  return type !== undefined && SOURCE_TYPES.has(type);
}

/** The recipes that live under a source folder, as the book-credit checks read them. */
function bookCreditEntries(corpus: Corpus) {
  return corpus.recipes.flatMap((file) => {
    const [recipes, sourceType, sourceSlug, ...rest] = dataSegments(file.filepath);
    if (recipes !== 'recipes' || !isSourceType(sourceType) || !sourceSlug) return [];
    if (rest.length === 0) return [];
    const entry: BookCreditEntry = {
      file: path.relative(PACKAGE_ROOT, file.filepath),
      sourceType,
      sourceSlug,
      attributions: file.data.attributions ?? [],
      refs: file.data.refs ?? [],
    };
    return [{ file, entry }];
  });
}

/**
 * Removes the book attributions crediting the recipe's own book — the recipe
 * page's source card already credits it. The removal is a fix for review:
 * the diff carries a removed credit, so the run still fails, like the stub
 * creation. Also warns when another book is credited both as a ref and as an
 * attribution: the ref carries the page number, the attribution the
 * documented-by card — one representation should stay.
 */
export const bookCredits = defineRule({
  id: 'duplicate-book-attribution',
  title: '📇 Checking for duplicate book attributions...',
  check: (corpus) => {
    const entries = bookCreditEntries(corpus);
    const fileOf = new Map(entries.map(({ file, entry }) => [entry.file, file] as const));
    const recipes = entries.map(({ entry }) => entry);

    const removals = findRedundantBookAttributions(recipes, corpus.sourceNames).flatMap(
      (redundant): Finding[] => {
        const file = fileOf.get(redundant.file);
        if (!file) return [];
        return [
          {
            severity: 'error',
            file: file.filepath,
            message:
              `Removed the "${redundant.name}" book attribution from ${redundant.file} ` +
              `— the recipe already lives under that book's source. Review the diff.`,
            review: true,
            fix: updateFile(file, ({ attributions = [], ...data }) => {
              const kept = attributions.filter(
                (attribution) =>
                  attribution.relation !== 'book' ||
                  slugify(attribution.source) !== slugify(redundant.name),
              );
              return kept.length > 0 ? { ...data, attributions: kept } : data;
            }),
          },
        ];
      },
    );

    const duplicates = findDuplicateBookCredits(recipes).map((duplicate): Finding => ({
      severity: 'warn',
      file: path.join(PACKAGE_ROOT, duplicate.file),
      message:
        `Book "${duplicate.name}" is credited both as a ref and as an attribution in ` +
        `${duplicate.file}: keep one representation — ` +
        `the ref carries the page number, the attribution the documented-by card.`,
    }));

    return [...removals, ...duplicates];
  },
});
