#!/usr/bin/env -S node --no-warnings

import { validateFiles } from './checks/per-file/validate-files.ts';
import { reportBarCasing } from './checks/report/bar-casing.ts';
import { reportBarLocations } from './checks/report/bar-locations-check.ts';
import { reportBatchSizedServings } from './checks/report/batch-sized-servings.ts';
import { reportBookChapters } from './checks/report/book-chapters.ts';
import { reportDuplicateBookAttributions } from './checks/report/duplicate-book-attribution.ts';
import { reportDuplicateRecipes } from './checks/report/duplicate-recipes.ts';
import { reportFloatingIngredients } from './checks/report/floating-ingredients.ts';
import { reportRedundantCategories } from './checks/report/redundant-categories.ts';
import { reportSimilarNames } from './checks/report/similar-names.ts';
import { reportSubstitutableCategories } from './checks/report/substitutable-categories.ts';
import { reportTaxonomies } from './checks/report/taxonomies.ts';
import { reportTaxonomyParity } from './checks/report/taxonomy-parity.ts';
import { reportUntrackedChannels } from './checks/report/untracked-channels.ts';
import { logger } from './cli-util.ts';
import { loadContext } from './context/data-context.ts';
import { report } from './infra/report.ts';
import { initSchemas } from './infra/schemas.ts';
import { initOxfmtConfig } from './infra/write-json.ts';

/** One check-data run: load the schemas and the corpus, run every check, and exit 1 on any error. */
async function run(): Promise<number> {
  const startTime = performance.now();
  await initSchemas();
  await initOxfmtConfig();

  await loadContext();
  await validateFiles();

  reportFloatingIngredients();
  reportUntrackedChannels();
  reportBatchSizedServings();
  reportBarCasing();
  reportBarLocations();
  reportSimilarNames();
  reportRedundantCategories();
  reportSubstitutableCategories();
  await reportTaxonomies();
  await reportTaxonomyParity();
  await reportBookChapters();
  await reportDuplicateRecipes();
  await reportDuplicateBookAttributions();

  const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
  const exitCode = report.getExitCode();
  if (exitCode > 0) {
    logger.failure(`❌ Validation failed! ⏱️ ${elapsed}s`);
  } else {
    logger.success(`All good! ⏱️ ${elapsed}s`);
  }
  return exitCode;
}

process.exit(await run());
