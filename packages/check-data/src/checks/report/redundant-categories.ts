import path from 'node:path';
import { REPO_ROOT } from '../../infra/paths.ts';
import { defineRule } from '../../rules/rule.ts';
import { findRedundantCategoryPairs } from './category-similarity.ts';

/**
 * Reports category names that look like the same product registered under
 * two names — both same-type, one name close to the other.
 */
export const redundantCategories = defineRule({
  id: 'redundant-categories',
  title: '🏷️ Checking for redundant category names...',
  check: (corpus) =>
    findRedundantCategoryPairs(corpus.allCategories).map(({ a, b }) => ({
      severity: 'warn',
      file: a.filepath,
      message:
        `Similar category names — possible duplicate:
"${a.name}" (${path.relative(REPO_ROOT, a.filepath)}) vs "${b.name}" (${path.relative(REPO_ROOT, b.filepath)}).
` +
        `Both are ${a.categoryType} categories. Merge them into one, or — for a generic parent grouping substitution-friendly variants (e.g. "Falernum" → "Falernum liqueur") — declare the relationship with "parents".`,
    })),
});
