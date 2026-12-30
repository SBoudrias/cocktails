import path from 'node:path';
import type { Corpus } from '../../corpus/corpus.ts';
import { APPROVED_OVERLAPS_PATH, REPO_ROOT } from '../../infra/paths.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';
import {
  isApprovedOverlap,
  normalizeName,
  validateApprovedOverlaps,
} from './approved-overlaps.ts';
import { findSimilarIngredientPairs } from './ingredient-similarity.ts';
import { areSimilarNames } from './name-similarity.ts';

/** Author name → the recipe files crediting them, in corpus order. */
function authorNameUsages(corpus: Corpus): Map<string, string[]> {
  const usages = new Map<string, string[]>();

  for (const { filepath, data } of corpus.recipes) {
    for (const attribution of data.attributions ?? []) {
      if (
        attribution.relation !== 'recipe author' &&
        attribution.relation !== 'adapted by'
      ) {
        continue;
      }
      const files = usages.get(attribution.source) ?? [];
      usages.set(attribution.source, files);
      files.push(filepath);
    }
  }

  return usages;
}

/**
 * Validation of the approved overlaps registry against the names actually in
 * use: a name nothing carries, a name not in its normalized form, or one
 * listed twice. Review notes, printed before the similar-name sections.
 */
export const approvedOverlapsRegistry = defineRule({
  id: 'approved-overlaps-registry',
  title: '👥 Checking for similar author and bar names...',
  check: (corpus) => {
    const knownNames = new Map([
      ...Array.from(
        authorNameUsages(corpus).keys(),
        (name) => [normalizeName(name), name] as const,
      ),
      ...Array.from(
        corpus.barNameCasings.keys(),
        (name) => [normalizeName(name), name] as const,
      ),
      ...corpus.ingredients.map(
        ({ data }) => [normalizeName(data.name), data.name] as const,
      ),
    ]);

    return validateApprovedOverlaps(corpus.approvedOverlaps, knownNames).map(
      (message) => ({
        severity: 'warn',
        message: `Approved overlaps registry: ${message}`,
      }),
    );
  },
});

/** Warns on author and bar names that look like misspellings of each other. */
export const similarNames = defineRule({
  id: 'similar-names',
  title: '👥 Checking for similar author and bar names...',
  check: (corpus): Finding[] => [
    ...similarAuthorFindings(corpus),
    ...similarBarFindings(corpus),
  ],
});

function similarAuthorFindings(corpus: Corpus): Finding[] {
  const usages = authorNameUsages(corpus);
  const names = Array.from(usages.keys());
  const findings: Finding[] = [];

  for (const [i, a] of names.entries()) {
    for (const b of names.slice(i + 1)) {
      if (!areSimilarNames(a, b)) continue;
      if (isApprovedOverlap(corpus.approvedOverlaps, 'author', a, b)) continue;
      const filesA = usages.get(a)!;
      const filesB = usages.get(b)!;
      findings.push({
        severity: 'warn',
        message:
          `Similar author names — possible misspelling:
"${a}" (${filesA.length} recipe(s)) vs "${b}" (${filesB.length} recipe(s))
` +
          `Review and standardize spelling. If genuinely different people, this is a false positive.`,
      });
    }
  }

  return findings;
}

function similarBarFindings(corpus: Corpus): Finding[] {
  const keys = Array.from(corpus.barNameCasings.keys());
  const findings: Finding[] = [];

  for (const [i, a] of keys.entries()) {
    for (const b of keys.slice(i + 1)) {
      if (!areSimilarNames(a, b)) continue;
      if (isApprovedOverlap(corpus.approvedOverlaps, 'bar', a, b)) continue;
      const casingsA = corpus.barNameCasings.get(a)!;
      const casingsB = corpus.barNameCasings.get(b)!;
      const displayA = Array.from(casingsA.keys())[0] ?? a;
      const displayB = Array.from(casingsB.keys())[0] ?? b;
      const countA = Array.from(casingsA.values()).flat().length;
      const countB = Array.from(casingsB.values()).flat().length;
      findings.push({
        severity: 'warn',
        message:
          `Similar bar names — possible misspelling:
"${displayA}" (${countA} recipe(s)) vs "${displayB}" (${countB} recipe(s))
` +
          `Review and standardize spelling. If genuinely different bars, this is a false positive.`,
      });
    }
  }

  return findings;
}

/** Fails on ingredient names close enough to be the same bottle misspelled. */
export const similarIngredientNames = defineRule({
  id: 'similar-ingredient-names',
  title: '🥃 Checking for similar ingredient names...',
  check: (corpus) => {
    const overlapsPath = path.relative(REPO_ROOT, APPROVED_OVERLAPS_PATH);
    const filesByName = new Map(
      corpus.ingredients.map(({ filepath, data }) => [data.name, filepath] as const),
    );

    return findSimilarIngredientPairs(
      corpus.ingredients.map(({ data }) => data.name),
    ).flatMap(({ a, b }) => {
      if (isApprovedOverlap(corpus.approvedOverlaps, 'ingredient', a, b)) return [];
      const fileA = filesByName.get(a)!;
      const filepathB = filesByName.get(b)!;
      return [
        {
          severity: 'error',
          file: fileA,
          message:
            `Similar ingredient names — possible misspelling: "${a}" (${path.relative(REPO_ROOT, fileA)}) vs "${b}" (${path.relative(REPO_ROOT, filepathB)}). ` +
            `Review and standardize spelling. If genuinely different ingredients, register both names in the "ingredient" list of ${overlapsPath} to allow this overlap.`,
        },
      ];
    });
  },
});
