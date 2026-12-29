import fs from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../../cli-util.ts';
import { readDataFile } from '../../infra/file-cache.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { reporterFor } from '../../infra/report.ts';
import type { DataWithSchema, Ingredient } from '../../infra/types.ts';
import { checkAttributions } from './attributions.ts';
import { checkAuthorSources } from './author-sources.ts';
import { canonicalizeFile } from './canonicalization.ts';
import { checkFileIntegrity } from './file-integrity.ts';
import { applyKeyOrdering } from './key-order.ts';
import { createMissingMetadata } from './metadata-creation.ts';
import { checkRefs } from './refs.ts';
import { checkServings } from './servings.ts';

const report = reporterFor('validate-files');

/**
 * The per-file validation pass: walks every data file, runs the integrity
 * check (schema, $schema path, filename, folder), then the refs, author
 * sources and attributions checks, the canonicalization and metadata-creation
 * autofixes, and the silent key-ordering rewrite.
 */
export async function validateFiles(): Promise<void> {
  logger.header('🔍 Validating data files...');
  const dataGlob = path.join(PACKAGE_ROOT, 'data/**/*.json');
  const sourceFiles = await Array.fromAsync(fs.glob(dataGlob));
  const rawContents = await Promise.all(
    sourceFiles.map((sourceFile) =>
      readDataFile(sourceFile).then(
        (content) => ({ ok: true as const, content }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
    ),
  );

  for (const [i, sourceFile] of sourceFiles.entries()) {
    let data: DataWithSchema;
    try {
      const readResult = rawContents[i]!;
      if (!readResult.ok) throw readResult.error;
      data = JSON.parse(readResult.content);
    } catch (error) {
      report.fail(
        `Invalid JSON in ${sourceFile} ${(error as Error).message}`,
        sourceFile,
      );
      continue;
    }

    const integrity = await checkFileIntegrity(sourceFile, data);
    if (!integrity) continue;

    const fileInput = { data, file: sourceFile, ...integrity };

    checkRefs(fileInput);
    checkAuthorSources(fileInput);
    checkAttributions(fileInput);
    checkServings(fileInput);

    const preCanonicalizationIngredients: Ingredient[] = data.ingredients ?? [];
    await canonicalizeFile(fileInput);
    await createMissingMetadata({ ...fileInput, preCanonicalizationIngredients });

    // Apply key ordering to all data files (silently)
    await applyKeyOrdering(data, sourceFile);
  }
  logger.footer('Done!');
}
