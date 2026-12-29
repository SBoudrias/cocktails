import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { ctx } from '../../context/data-context.ts';
import { renameCachedDataFile } from '../../infra/file-cache.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { reporterFor } from '../../infra/report.ts';
import { getAjv } from '../../infra/schemas.ts';
import type { DataWithSchema } from '../../infra/types.ts';
import { writeJSON } from '../../infra/write-json.ts';

const report = reporterFor('file-integrity');

/**
 * Schema, filename and folder integrity: validates the file against its
 * schema, auto-fixes the `$schema` path, renames files not matching their
 * data's name, moves ingredient files into their type's folder, and fails on
 * ingredient files duplicating a category slug.
 *
 * Returns false when the file is unprocessable (invalid JSON, missing or
 * unknown schema) so the caller can skip the remaining checks.
 */
export async function checkFileIntegrity(
  sourceFile: string,
  data: DataWithSchema,
): Promise<{ schemaPath: string; isValid: boolean | Promise<unknown> } | null> {
  if (!data.$schema) {
    report.fail(`$schema not defined in ${sourceFile}`, sourceFile);
    return null;
  }

  const schemaBasename = path.basename(data.$schema);
  const validate = getAjv().getSchema(schemaBasename);

  if (!validate) {
    report.fail(
      `Schema not found for ${sourceFile} at ${data.$schema ?? 'undefined'}`,
      sourceFile,
    );
    return null;
  }

  const expectedSchemaPath = path.relative(
    path.dirname(sourceFile),
    path.resolve(PACKAGE_ROOT, 'schemas', schemaBasename),
  );
  if (data.$schema !== expectedSchemaPath) {
    report.fix(
      `Fixing $schema in ${path.basename(sourceFile)}: "${data.$schema}" → "${expectedSchemaPath}"`,
      sourceFile,
    );
    // TODO: checkFileIntegrity fixes the parsed data the caller still holds; the per-file
    // checks share that in-place design. Review the architecture — the check should return
    // the fixed data instead of mutating what it was given.
    // oxlint-disable-next-line no-param-reassign, repo/no-state-mutation -- the write is the autofix, and the caller keeps reading this same object for the rest of the pass (a later writeJSON would otherwise put the old $schema back)
    data.$schema = expectedSchemaPath;
    await writeJSON(sourceFile, data);
  }

  const schemaPath = `schemas/${schemaBasename}`;

  const isValid = validate(data);
  if (!isValid) {
    report.fail(`Validation failed for ${sourceFile}`, sourceFile);
    console.error(validate.errors);
  }

  // Enforce filename should be the name of the data. Bar entity files are the
  // exception: their slug is the name *and* location, matching the list pages.
  const basename = path.basename(sourceFile, '.json');
  if (basename !== '_source' && schemaBasename !== 'bar.schema.json') {
    const expectedName = slugify(data.name);
    if (basename !== expectedName) {
      const newPath = path.join(path.dirname(sourceFile), `${expectedName}.json`);
      report.fix(
        `Renaming ${path.basename(sourceFile)} to ${path.basename(newPath)}`,
        sourceFile,
      );
      await fs.rename(sourceFile, newPath);
      renameCachedDataFile(sourceFile, newPath);
    }
  }

  // Ensure no ingredient file has the same name as a category
  if (schemaPath === 'schemas/ingredient.schema.json') {
    const ingredientSlug = slugify(data.name);
    if (ctx.categorySlugs.has(ingredientSlug)) {
      report.fail(
        `Ingredient "${data.name}" duplicates category "${ingredientSlug}". ` +
          `Remove the ingredient file and use type: "category" in recipes instead.`,
        sourceFile,
      );
    }

    // Ensure the ingredient's type matches its folder — auto-move if not
    const folderType = path.basename(path.dirname(sourceFile));
    if (data.type && data.type !== folderType) {
      const correctPath = path.join(
        path.dirname(path.dirname(sourceFile)),
        data.type,
        path.basename(sourceFile),
      );
      report.fix(
        `Moving "${path.basename(sourceFile)}" from "${folderType}/" to "${data.type}/"`,
        sourceFile,
      );
      await fs.mkdir(path.dirname(correctPath), { recursive: true });
      await fs.rename(sourceFile, correctPath);
      renameCachedDataFile(sourceFile, correctPath);
      // Update ingredientFolders so cross-folder checks use the new location
      ctx.ingredientFolders.set(slugify(data.name), data.type);
    }
  }

  return { schemaPath, isValid };
}
