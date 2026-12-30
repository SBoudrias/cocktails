import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { match } from 'ts-pattern';
import type { DataFile } from '../../corpus/data-file.ts';
import { updateFile } from '../../engine/fix.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';

/** The banner the per-file rules print their lines under. */
export const PER_FILE_TITLE = '🔍 Validating data files...';

/**
 * Fails on every file a rule cannot read: not JSON, no `$schema`, a schema
 * the schemas folder does not hold, or content its schema rejects. These are
 * the only diagnostics an invalid file gets.
 */
export const schemaValidity = defineRule({
  id: 'schema',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.files.flatMap((file) =>
      file.kind === 'invalid' ? [schemaFinding(file)] : [],
    ),
});

function schemaFinding(file: Extract<DataFile, { kind: 'invalid' }>): Finding {
  const { filepath } = file;
  return match(file.problem)
    .with({ reason: 'json' }, ({ error }): Finding => ({
      severity: 'error',
      file: filepath,
      message: `Invalid JSON in ${filepath} ${error}`,
    }))
    .with({ reason: 'no-schema' }, (): Finding => ({
      severity: 'error',
      file: filepath,
      message: `$schema not defined in ${filepath}`,
    }))
    .with({ reason: 'unknown-schema' }, ({ schema }): Finding => ({
      severity: 'error',
      file: filepath,
      message: `Schema not found for ${filepath} at ${schema}`,
    }))
    .with({ reason: 'schema' }, ({ errors }): Finding => ({
      severity: 'error',
      file: filepath,
      message: `Validation failed for ${filepath}`,
      schemaErrors: errors,
    }))
    .exhaustive();
}

/** Points every file's `$schema` at its schema, relative to the file's folder. */
export const schemaPath = defineRule({
  id: 'schema-path',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.files.flatMap((file): Finding[] => {
      if (file.kind === 'invalid' || file.data.$schema === undefined) return [];
      const current = file.data.$schema;
      const expected = path.relative(
        path.dirname(file.filepath),
        path.resolve(PACKAGE_ROOT, 'schemas', path.basename(current)),
      );
      if (current === expected) return [];
      return [
        {
          severity: 'error',
          file: file.filepath,
          message: `Fixing $schema in ${path.basename(file.filepath)}: "${current}" → "${expected}"`,
          fix: withSchema(file, expected),
        },
      ];
    }),
});

/** The update that sets a file's `$schema`, whatever its kind. */
function withSchema(file: Exclude<DataFile, { kind: 'invalid' }>, $schema: string) {
  return match(file)
    .with({ kind: 'recipe' }, (recipe) =>
      updateFile(recipe, (data) => ({ ...data, $schema })),
    )
    .with({ kind: 'ingredient' }, (ingredient) =>
      updateFile(ingredient, (data) => ({ ...data, $schema })),
    )
    .with({ kind: 'category' }, (category) =>
      updateFile(category, (data) => ({ ...data, $schema })),
    )
    .with({ kind: 'taxonomy' }, (taxonomy) =>
      updateFile(taxonomy, (data) => ({ ...data, $schema })),
    )
    .with({ kind: 'author' }, (author) =>
      updateFile(author, (data) => ({ ...data, $schema })),
    )
    .with({ kind: 'bar' }, (bar) => updateFile(bar, (data) => ({ ...data, $schema })))
    .with({ kind: 'source' }, (source) =>
      updateFile(source, (data) => ({ ...data, $schema })),
    )
    .exhaustive();
}

/**
 * Renames a file to its data's slug. Source files keep `_source.json`, and a
 * bar entity's slug is its name *and* location, matching the list pages. A
 * rename onto a file that exists is refused rather than overwriting it.
 */
export const fileName = defineRule({
  id: 'file-name',
  title: PER_FILE_TITLE,
  check: (corpus) => {
    const paths = new Set(corpus.files.map(({ filepath }) => filepath));

    return corpus.files.flatMap((file): Finding[] => {
      if (file.kind === 'invalid' || file.kind === 'source' || file.kind === 'bar') {
        return [];
      }
      const expectedName = slugify(file.data.name);
      if (path.basename(file.filepath, '.json') === expectedName) return [];

      const from = path.basename(file.filepath);
      const to = path.join(path.dirname(file.filepath), `${expectedName}.json`);
      if (paths.has(to)) {
        return [
          {
            severity: 'error',
            file: file.filepath,
            message: `Cannot rename ${from} to ${path.basename(to)}: a file already exists there`,
          },
        ];
      }
      return [
        {
          severity: 'error',
          file: file.filepath,
          message: `Renaming ${from} to ${path.basename(to)}`,
          fix: { op: 'move', file: file.filepath, to },
        },
      ];
    });
  },
});

/**
 * An ingredient file never shares a slug with a category, and lives in its
 * type's folder: moved there when it does not.
 */
export const ingredientFolder = defineRule({
  id: 'ingredient-folder',
  title: PER_FILE_TITLE,
  check: (corpus) => {
    const paths = new Set(corpus.files.map(({ filepath }) => filepath));

    return corpus.ingredientFiles.flatMap(({ filepath, data }): Finding[] => {
      const findings: Finding[] = [];
      const ingredientSlug = slugify(data.name);
      if (corpus.categorySlugs.has(ingredientSlug)) {
        findings.push({
          severity: 'error',
          file: filepath,
          message:
            `Ingredient "${data.name}" duplicates category "${ingredientSlug}". ` +
            `Remove the ingredient file and use type: "category" in recipes instead.`,
        });
      }

      const folderType = path.basename(path.dirname(filepath));
      if (data.type === folderType) return findings;

      const file = path.basename(filepath);
      const to = path.join(path.dirname(path.dirname(filepath)), data.type, file);
      findings.push(
        paths.has(to)
          ? {
              severity: 'error',
              file: filepath,
              message: `Cannot move "${file}" from "${folderType}/" to "${data.type}/": a file already exists there`,
            }
          : {
              severity: 'error',
              file: filepath,
              message: `Moving "${file}" from "${folderType}/" to "${data.type}/"`,
              fix: { op: 'move', file: filepath, to },
            },
      );
      return findings;
    });
  },
});
