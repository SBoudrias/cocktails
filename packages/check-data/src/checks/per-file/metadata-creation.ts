import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { ctx } from '../../context/data-context.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { reporterFor } from '../../infra/report.ts';
import type { FileCheckInput, Ingredient } from '../../infra/types.ts';
import { writeJSON } from '../../infra/write-json.ts';

const report = reporterFor('metadata-creation');

/** An ingredient's techniques, one or many in the data, as a list. */
function techniquesOf(ingredient: Ingredient) {
  if (ingredient.technique == null) {
    return [];
  }
  return Array.isArray(ingredient.technique)
    ? ingredient.technique
    : [ingredient.technique];
}

/**
 * Creates stub metadata files for anything referenced but not yet tracked:
 * ingredients and categories used in recipe/ingredient files, and parent
 * categories on category files. Stubs fail the run so they get reviewed, and
 * the shared indexes are mutated so later files treat them as existing.
 *
 * Iterates the ingredient list captured before canonicalization, like the
 * original monolith pass: the sort step replaces `data.ingredients`, and the
 * creation messages keep their pre-sort order.
 */
/**
 * Creates a stub category file, reports it for review, and marks the slug
 * as tracked so later files treat it as existing. The `categoryType` is a
 * FIXME except where the referencing file already carries a type.
 */
async function createMissingCategory(category: string, categoryType: string) {
  const categorySlug = slugify(category);
  if (ctx.categorySlugs.has(categorySlug)) return;

  const categoryPath = path.join(PACKAGE_ROOT, 'data/categories', `${categorySlug}.json`);

  await writeJSON(categoryPath, {
    $schema: path.relative(
      path.dirname(categoryPath),
      path.resolve(PACKAGE_ROOT, 'schemas/category.schema.json'),
    ),
    name: category,
    categoryType,
  });
  ctx.categorySlugs.add(categorySlug);
  report.fail(`Created ${categoryPath} - review and set categoryType`, categoryPath);
}

export async function createMissingMetadata(
  input: FileCheckInput & {
    preCanonicalizationIngredients: Ingredient[];
  },
): Promise<void> {
  const { data, file, schemaPath, preCanonicalizationIngredients } = input;

  if (
    schemaPath === 'schemas/recipe.schema.json' ||
    schemaPath === 'schemas/ingredient.schema.json'
  ) {
    const ingredients = preCanonicalizationIngredients;
    const { categories = [] } = data;

    // Make sure all ingredients listed somewhere have a metadata file
    for (const ingredient of ingredients) {
      const ingredientSlug = slugify(ingredient.name);

      // A fat-wash technique names its fat as an ingredient reference, so the
      // fat counts as referenced by this recipe whatever the base ingredient's
      // own type.
      for (const technique of techniquesOf(ingredient)) {
        if (technique.technique === 'fat-wash' && technique.fat != null) {
          ctx.referencedIngredientSlugs.add(slugify(technique.fat));
        }
      }

      if (ingredient.type === 'category') {
        await createMissingCategory(ingredient.name, 'FIXME');
      } else {
        ctx.referencedIngredientSlugs.add(ingredientSlug);

        // Check if the ingredient exists in a different type folder
        const existingFolderType = ctx.ingredientFolders.get(ingredientSlug);
        if (existingFolderType === ingredient.type) continue;

        if (existingFolderType) {
          report.fail(
            `Ingredient "${ingredient.name}" in ${path.basename(file)} ` +
              `has type "${ingredient.type}" but the ingredient file is in folder "${existingFolderType}". ` +
              `Use type: "${existingFolderType}" in the recipe.`,
            file,
          );
          continue;
        }

        const ingredientPath = path.join(
          PACKAGE_ROOT,
          'data/ingredients',
          ingredient.type,
          `${ingredientSlug}.json`,
        );

        await writeJSON(ingredientPath, {
          $schema: path.relative(
            path.dirname(ingredientPath),
            path.resolve(PACKAGE_ROOT, 'schemas/ingredient.schema.json'),
          ),
          name: ingredient.name,
          type: ingredient.type,
        });
        ctx.ingredientFolders.set(ingredientSlug, ingredient.type);
        ctx.ingredientFiles.set(ingredientSlug, ingredientPath);
        report.fail(
          `Created ${ingredientPath} - review and add details if needed`,
          ingredientPath,
        );
      }
    }

    // Make sure all categories have a metadata file
    for (const category of categories) {
      await createMissingCategory(category, data.type ?? 'FIXME');
    }
  }

  // Make sure there's all parent categories have their metadata files
  if (schemaPath === 'schemas/category.schema.json') {
    for (const parent of data.parents ?? []) {
      await createMissingCategory(parent, 'FIXME');
    }
  }
}
