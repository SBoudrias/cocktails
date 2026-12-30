import path from 'node:path';
import { defineRule } from '../../rules/rule.ts';
import { findBatchSizedServing } from '../per-file/servings.ts';

/**
 * Reports recipes whose per-serving volume is batch-sized: the communal
 * bowls and slushi tanks recorded without the servings count their source
 * states. These are review notes, not failures — the servings count needs
 * evidence from the source (a stated yield or glass count), never a guess.
 */
export const batchSizedServings = defineRule({
  id: 'batch-sized-servings',
  title: '🍹 Checking for batch-sized servings...',
  check: (corpus) =>
    corpus.recipes.flatMap(({ filepath, data }) => {
      if (data.ingredients == null) return [];
      return findBatchSizedServing({
        name: data.name,
        servings: data.servings,
        ingredients: data.ingredients,
      }).map((message) => ({
        severity: 'warn',
        file: filepath,
        message: `${message} (${path.basename(filepath)})`,
      }));
    }),
});
