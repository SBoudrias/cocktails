import path from 'node:path';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';
import type { FileCheckInput } from '../../infra/types.ts';
import { validateMilkClarification } from './milk-clarification.ts';

const report = reporterFor('attributions');

/**
 * Recipe-file pass: validates milk clarification against canonical names
 * (only when the file passed schema validation) and fails on combined author
 * names. The attributions themselves are read back off the corpus by the bar
 * and author rules, not collected here.
 */
export function checkAttributions({
  data,
  file,
  schemaPath,
  isValid,
}: FileCheckInput): void {
  if (schemaPath !== 'schemas/recipe.schema.json') return;

  if (isValid) {
    for (const message of validateMilkClarification(
      { ingredients: data.ingredients ?? [], techniques: data.techniques },
      ctx.canonicalNames,
      ctx.ingredientFolders,
    )) {
      report.fail(`${message} in ${path.basename(file)}`, file);
    }
  }

  for (const attribution of data.attributions ?? []) {
    // Check for combined author names (should be separate attributions)
    // We require 4+ words to avoid false positives on valid names like "Make and Drink".
    // This means rare cases like "Cher and Madonna" (3 words) won't be caught,
    // but most combined authors have at least one full name (e.g. "Cher and John Smith").
    if (
      attribution.relation === 'recipe author' ||
      attribution.relation === 'adapted by'
    ) {
      const hasConnector = / (and|&) /i.test(attribution.source);
      const wordCount = attribution.source.split(/\s+/).length;
      if (hasConnector && wordCount >= 4) {
        report.fail(
          `Combined authors in ${path.basename(file)}: "${attribution.source}". ` +
            `Split into separate attributions, one per person.`,
          file,
        );
      }
    }
  }
}
