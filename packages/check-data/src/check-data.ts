#!/usr/bin/env -S node --no-warnings

import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import slugify from '@sindresorhus/slugify';
import type { FormatConfig } from 'oxfmt';
import { logger, type RunMode } from './cli-util.ts';
import { buildCorpus, dataSegments, type Corpus } from './corpus/corpus.ts';
import { createParser } from './corpus/data-file.ts';
import { readCorpusInputs } from './corpus/read.ts';
import { DataStore } from './engine/data-store.ts';
import { runFixLoop } from './engine/fix-loop.ts';
import { pendingChanges } from './engine/pending-changes.ts';
import { createJsonWriter, OXFMT_CONFIG_PATH } from './engine/writer.ts';
import { PACKAGE_ROOT } from './infra/paths.ts';
import { printReport } from './infra/report.ts';
import { loadSchemas } from './infra/schemas.ts';
import { combinedAuthors, milkClarification } from './rules/per-file/attributions.ts';
import { authorSources } from './rules/per-file/author-sources.ts';
import {
  canonicalNames,
  categoryParents,
  categoryReferences,
  ingredientCategories,
  ingredientOrder,
} from './rules/per-file/canonicalization.ts';
import {
  categoryCasing,
  normalizeCategoryCasing,
} from './rules/per-file/category-casing.ts';
import {
  fileName,
  ingredientFolder,
  schemaPath,
  schemaValidity,
} from './rules/per-file/file-integrity.ts';
import { keyOrder } from './rules/per-file/key-order.ts';
import { metadataStubs } from './rules/per-file/metadata-creation.ts';
import { servingsFloors } from './rules/per-file/servings.ts';
import { barCasing } from './rules/report/bar-casing.ts';
import {
  barLocations,
  inconsistentBarLocations,
  similarBarNames,
} from './rules/report/bar-locations-check.ts';
import { batchSizedServings } from './rules/report/batch-sized-servings.ts';
import { bookChapters } from './rules/report/book-chapters.ts';
import { bookCredits } from './rules/report/duplicate-book-attribution.ts';
import { duplicateRecipes } from './rules/report/duplicate-recipes.ts';
import { fixmeMarkers } from './rules/report/fixme-markers.ts';
import { floatingIngredients } from './rules/report/floating-ingredients.ts';
import { missingEntitiesOf, missingEntities } from './rules/report/missing-entities.ts';
import { redundantCategories } from './rules/report/redundant-categories.ts';
import { duplicateIngredientSlugs, registries } from './rules/report/registries.ts';
import {
  approvedOverlapsRegistry,
  similarIngredientNames,
  similarNames,
} from './rules/report/similar-names.ts';
import { substitutableCategories } from './rules/report/substitutable-categories.ts';
import { taxonomyCategoryHome } from './rules/report/taxonomies/category-home.ts';
import { taxonomyDuplicateFiles } from './rules/report/taxonomies/duplicate-files.ts';
import { taxonomyHierarchy } from './rules/report/taxonomies/hierarchy.ts';
import { taxonomyMapping } from './rules/report/taxonomies/mapping.ts';
import { taxonomyNodeIdentity } from './rules/report/taxonomies/node-identity.ts';
import { taxonomyShape } from './rules/report/taxonomies/shape.ts';
import { taxonomyParity } from './rules/report/taxonomy-parity.ts';
import { untrackedChannels } from './rules/report/untracked-channels.ts';

/**
 * Every rule, in report order. Within a pass, the fixes of the rules on one
 * file compose in this order: the type of a line flips before its name is
 * canonicalized, and both before the ingredients are sorted.
 */
const rules = [
  missingEntities,
  categoryCasing,
  duplicateIngredientSlugs,
  registries,
  schemaValidity,
  schemaPath,
  fileName,
  ingredientFolder,
  authorSources,
  milkClarification,
  combinedAuthors,
  servingsFloors,
  categoryReferences,
  canonicalNames,
  ingredientCategories,
  categoryParents,
  ingredientOrder,
  metadataStubs,
  keyOrder,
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
  taxonomyDuplicateFiles,
  taxonomyNodeIdentity,
  taxonomyShape,
  taxonomyHierarchy,
  taxonomyMapping,
  taxonomyCategoryHome,
  taxonomyParity,
  bookChapters,
  duplicateRecipes,
  bookCredits,
  fixmeMarkers,
];

async function readOxfmtConfig(): Promise<FormatConfig> {
  try {
    return JSON.parse(await fs.readFile(OXFMT_CONFIG_PATH, 'utf8'));
  } catch (error) {
    throw new Error(
      `Could not read the oxfmt config at ${OXFMT_CONFIG_PATH}: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
}

/** The counts the load prints about the corpus it read, before any fix. */
function printCorpusSummary(corpus: Corpus): void {
  const inFolder = (folder: string) =>
    corpus.files.filter(({ filepath }) => {
      const segments = dataSegments(filepath);
      return segments[0] === folder && segments.length === 2;
    }).length;
  const missing = missingEntitiesOf(corpus);
  const missingOf = (kind: 'author' | 'bar') =>
    missing.filter((entity) => entity.kind === kind).length;
  const canonicalSlugs = new Set([
    ...corpus.categories.map(({ data }) => slugify(normalizeCategoryCasing(data.name))),
    ...corpus.ingredients.map(({ data }) => slugify(data.name)),
  ]);

  logger.header('📦 Reading the corpus');
  logger.item(`Found ${corpus.youtubeChannels.size} youtube channels`);
  logger.item(
    `Found ${corpus.entitySlugs.authors.size + missingOf('author')} authors, ` +
      `${corpus.entitySlugs.bars.size + missingOf('bar')} bars`,
  );
  logger.item(`Found ${inFolder('categories')} categories`);
  logger.item(`Collected ${canonicalSlugs.size} canonical names`);
  logger.item(`Found ${inFolder('taxonomies')} taxonomies`);
  logger.footer('Done!');
}

/**
 * One check-data run: load the schemas and the store, run the rules and
 * their fixes until nothing is left to fix, then write the store once — or,
 * in `--check`, write nothing and report what it would have changed. Exits 1
 * on any error left, any fix that needs a review, or any pending file.
 */
async function run(mode: RunMode): Promise<number> {
  const startTime = performance.now();
  const { ajv, formatter } = await loadSchemas();
  const oxfmtConfig = await readOxfmtConfig();
  const [store, inputs] = await Promise.all([
    DataStore.read(path.join(PACKAGE_ROOT, 'data/**/*.json')),
    readCorpusInputs(),
  ]);
  const parse = createParser(ajv);
  const corpusInputs = {
    ...inputs,
    formatKeys: (data: unknown) => formatter.format(data),
  };

  const outcome = await runFixLoop(store, {
    rules,
    readCorpus: () => buildCorpus(store, parse, corpusInputs),
    write: createJsonWriter(formatter, oxfmtConfig),
  });

  printCorpusSummary(outcome.first);
  // A loop that did not settle writes nothing either: no run would write the
  // files it leaves pending, so `--check` does not offer them.
  const pending =
    mode === 'check' && outcome.converged
      ? await pendingChanges(store, PACKAGE_ROOT)
      : [];
  const exitCode = printReport({
    rules,
    corpus: outcome.last,
    applied: outcome.applied,
    remaining: outcome.remaining,
    problems: outcome.problems,
    mode,
    pending,
  });
  if (mode === 'fix' && outcome.converged) await store.commit();

  const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
  if (exitCode > 0) {
    logger.failure(`❌ Validation failed! ⏱️ ${elapsed}s`);
  } else {
    logger.success(`All good! ⏱️ ${elapsed}s`);
  }
  return exitCode;
}

/** The mode the CLI was asked for: `--check` reports the drift and writes nothing. */
function parseMode(argv: readonly string[]): RunMode {
  const { values } = parseArgs({
    args: [...argv],
    options: { check: { type: 'boolean' } },
    allowPositionals: false,
  });
  return values.check === true ? 'check' : 'fix';
}

process.exit(await run(parseMode(process.argv.slice(2))));
