import path from 'node:path';
import { defineRule, type Finding } from '../../rules/rule.ts';
import { PER_FILE_TITLE } from './file-integrity.ts';
import { validateMilkClarification } from './milk-clarification.ts';

/** Validates every recipe's milk clarification against the canonical ingredient names. */
export const milkClarification = defineRule({
  id: 'milk-clarification',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.recipes.flatMap(({ filepath, data }) =>
      validateMilkClarification(
        {
          ingredients: [...(data.ingredients ?? [])],
          techniques: data.techniques && [...data.techniques],
        },
        corpus.canonicalNames,
        corpus.ingredientFolders,
      ).map((message): Finding => ({
        severity: 'error',
        file: filepath,
        message: `${message} in ${path.basename(filepath)}`,
      })),
    ),
});

/**
 * Fails on an author credit naming several people: each gets an attribution.
 * It takes 4+ words to avoid false positives on names like "Make and Drink",
 * so a rare "Cher and Madonna" (3 words) goes through, while most combined
 * credits carry at least one full name ("Cher and John Smith").
 */
export const combinedAuthors = defineRule({
  id: 'combined-authors',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.recipes.flatMap(({ filepath, data }) =>
      (data.attributions ?? []).flatMap((attribution): Finding[] => {
        if (
          attribution.relation !== 'recipe author' &&
          attribution.relation !== 'adapted by'
        ) {
          return [];
        }
        const hasConnector = / (and|&) /i.test(attribution.source);
        const wordCount = attribution.source.split(/\s+/).length;
        if (!hasConnector || wordCount < 4) return [];
        return [
          {
            severity: 'error',
            file: filepath,
            message:
              `Combined authors in ${path.basename(filepath)}: "${attribution.source}". ` +
              `Split into separate attributions, one per person.`,
          },
        ];
      }),
    ),
});
