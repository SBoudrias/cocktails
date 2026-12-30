#!/usr/bin/env -S node --no-warnings

import { validateFiles } from './checks/per-file/validate-files.ts';
import { barCasing } from './checks/report/bar-casing.ts';
import {
  barLocations,
  inconsistentBarLocations,
  similarBarNames,
} from './checks/report/bar-locations-check.ts';
import { batchSizedServings } from './checks/report/batch-sized-servings.ts';
import { bookChapters } from './checks/report/book-chapters.ts';
import { reportDuplicateBookAttributions } from './checks/report/duplicate-book-attribution.ts';
import { duplicateRecipes } from './checks/report/duplicate-recipes.ts';
import { floatingIngredients } from './checks/report/floating-ingredients.ts';
import { redundantCategories } from './checks/report/redundant-categories.ts';
import {
  approvedOverlapsRegistry,
  similarIngredientNames,
  similarNames,
} from './checks/report/similar-names.ts';
import { substitutableCategories } from './checks/report/substitutable-categories.ts';
import { reportTaxonomies } from './checks/report/taxonomies.ts';
import { taxonomyParity } from './checks/report/taxonomy-parity.ts';
import { untrackedChannels } from './checks/report/untracked-channels.ts';
import { logger } from './cli-util.ts';
import { loadContext } from './context/data-context.ts';
import { readCorpus } from './corpus/corpus.ts';
import { report } from './infra/report.ts';
import { initSchemas } from './infra/schemas.ts';
import { initOxfmtConfig } from './infra/write-json.ts';
import { runRules } from './rules/rule.ts';

/** The rules that read the corpus as the per-file pass left it. */
const corpusRules = [
  floatingIngredients,
  untrackedChannels,
  batchSizedServings,
  barCasing,
  barLocations,
  inconsistentBarLocations,
  similarBarNames,
  approvedOverlapsRegistry,
  similarNames,
  similarIngredientNames,
  redundantCategories,
  substitutableCategories,
];

/** The rules that read the corpus once the taxonomy check dropped the files it owns. */
const postTaxonomyRules = [taxonomyParity, bookChapters, duplicateRecipes];

/** One check-data run: load the schemas and the corpus, run every check, and exit 1 on any error. */
async function run(): Promise<number> {
  const startTime = performance.now();
  await initSchemas();
  await initOxfmtConfig();

  await loadContext();
  await validateFiles();

  const corpus = await readCorpus();
  runRules(corpusRules, corpus);

  // The taxonomy check may drop category files: the rules after it read a
  // fresh snapshot when it did, and the same one when the tree is untouched.
  const taxonomyChangedFiles = await reportTaxonomies();
  runRules(postTaxonomyRules, taxonomyChangedFiles ? await readCorpus() : corpus);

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
