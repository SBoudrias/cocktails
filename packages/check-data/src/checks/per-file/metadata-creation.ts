import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';
import { canonicalLine } from './canonicalization.ts';
import { PER_FILE_TITLE } from './file-integrity.ts';

/** A stub file's `$schema`, relative to the folder the stub lands in. */
function schemaFrom(filepath: string, schema: string): string {
  return path.relative(
    path.dirname(filepath),
    path.resolve(PACKAGE_ROOT, 'schemas', schema),
  );
}

/**
 * Creates a stub file for everything referenced but not tracked yet:
 * ingredients and categories a recipe or a sub-recipe pours, the categories
 * an ingredient file belongs to, and the parents of a category file. A stub
 * is created for review — the run fails on it — and the next pass validates
 * it. Each line is read the way the canonicalization leaves it, so a name
 * that resolves to an existing file never gets a stub.
 *
 * Fails, too, on a line whose type disagrees with the folder its ingredient
 * file lives in.
 */
export const metadataStubs = defineRule({
  id: 'metadata-stubs',
  title: PER_FILE_TITLE,
  check: (corpus) => {
    const created = new Set<string>();
    const createdIngredients = new Map<string, string>();

    const category = (name: string, categoryType: string): Finding[] => {
      const slug = slugify(name);
      if (corpus.categorySlugs.has(slug) || created.has(slug)) return [];
      created.add(slug);
      const filepath = path.join(PACKAGE_ROOT, 'data/categories', `${slug}.json`);
      return [
        {
          severity: 'error',
          file: filepath,
          message: `Created ${filepath} - review and set categoryType`,
          review: true,
          fix: {
            op: 'create',
            path: filepath,
            data: {
              $schema: schemaFrom(filepath, 'category.schema.json'),
              name,
              categoryType,
            },
          },
        },
      ];
    };

    /**
     * The stub of an ingredient no file defines, or the failure of a line
     * typed against the folder its ingredient file — or this pass's stub —
     * lives in.
     */
    const ingredientStub = (
      referencedFrom: string,
      line: { name: string; type: string },
    ) => {
      const slug = slugify(line.name);
      const folder = corpus.ingredientFolders.get(slug) ?? createdIngredients.get(slug);
      if (folder === line.type) return [];

      if (folder !== undefined) {
        return [
          {
            severity: 'error',
            file: referencedFrom,
            message:
              `Ingredient "${line.name}" in ${path.basename(referencedFrom)} ` +
              `has type "${line.type}" but the ingredient file is in folder "${folder}". ` +
              `Use type: "${folder}" in the recipe.`,
          } satisfies Finding,
        ];
      }

      createdIngredients.set(slug, line.type);
      const filepath = path.join(
        PACKAGE_ROOT,
        'data/ingredients',
        line.type,
        `${slug}.json`,
      );
      return [
        {
          severity: 'error',
          file: filepath,
          message: `Created ${filepath} - review and add details if needed`,
          review: true,
          fix: {
            op: 'create',
            path: filepath,
            data: {
              $schema: schemaFrom(filepath, 'ingredient.schema.json'),
              name: line.name,
              type: line.type,
            },
          },
        } satisfies Finding,
      ];
    };

    return corpus.files.flatMap((file): Finding[] => {
      if (file.kind === 'category') {
        return (file.data.parents ?? []).flatMap((parent) => category(parent, 'FIXME'));
      }
      if (file.kind !== 'recipe' && file.kind !== 'ingredient') return [];

      const lines = (file.data.ingredients ?? []).flatMap((ingredient): Finding[] => {
        const line = canonicalLine(corpus, ingredient);
        if (line.type === 'category') return category(line.name, 'FIXME');
        return ingredientStub(file.filepath, line);
      });
      const categories =
        file.kind === 'ingredient'
          ? (file.data.categories ?? []).flatMap((name) =>
              category(name, file.data.type ?? 'FIXME'),
            )
          : [];
      return [...lines, ...categories];
    });
  },
});
