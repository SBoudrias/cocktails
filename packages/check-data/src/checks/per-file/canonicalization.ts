import path from 'node:path';
import {
  compareIngredients,
  type SortableIngredient,
} from '@cocktails/ingredient-sorting';
import slugify from '@sindresorhus/slugify';
import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import type { DataWithSchema, FileCheckInput, Ingredient } from '../../infra/types.ts';
import { writeJSON } from '../../infra/write-json.ts';

function addCategoryType(
  ingredient: Ingredient,
  categoryTypes: ReadonlyMap<string, string>,
): SortableIngredient {
  return {
    type: ingredient.type,
    categoryType:
      ingredient.type === 'category'
        ? categoryTypes.get(slugify(ingredient.name))
        : undefined,
    quantity: ingredient.quantity,
    technique: ingredient.technique,
  };
}

function sortRecipeIngredients(
  ingredients: Ingredient[],
  categoryTypes: ReadonlyMap<string, string>,
): Ingredient[] {
  return ingredients.toSorted((a, b) => {
    if (!a.quantity || !b.quantity) return 0;
    return compareIngredients(
      addCategoryType(a, categoryTypes),
      addCategoryType(b, categoryTypes),
    );
  });
}

/**
 * Rewrites each name to its canonical spelling through `lookup`, logging the
 * rename under `label`. Returns whether any name changed.
 */
function canonicalizeNames(
  names: string[],
  lookup: ReadonlyMap<string, string>,
  { label, fileName }: { label: string; fileName: string },
): boolean {
  let changed = false;

  for (const [i, name] of names.entries()) {
    const canonical = lookup.get(slugify(name));
    if (!canonical || canonical === name) continue;
    logger.change(`${label} "${name}" → "${canonical}" in ${fileName}`);
    names[i] = canonical;
    changed = true;
  }

  return changed;
}

/** Flips ingredients that name a category to `type: "category"`. */
function fixCategoryTypes(ingredients: Ingredient[], fileName: string): boolean {
  let changed = false;

  for (const ingredient of ingredients) {
    if (
      ingredient.type === 'category' ||
      !ctx.categorySlugs.has(slugify(ingredient.name))
    ) {
      continue;
    }
    logger.change(
      `Fixing "${ingredient.name}" in ${fileName}: ` +
        `type "${ingredient.type}" → "category"`,
    );
    ingredient.type = 'category';
    changed = true;
  }

  return changed;
}

/** Canonicalizes the name of every ingredient, in place. */
function canonicalizeIngredientNames(
  ingredients: Ingredient[],
  fileName: string,
): boolean {
  const names = ingredients.map((ingredient) => ingredient.name);
  if (!canonicalizeNames(names, ctx.canonicalNames, { label: 'Fixing', fileName })) {
    return false;
  }

  ingredients.forEach((ingredient, i) => {
    ingredient.name = names[i] ?? ingredient.name;
  });

  return true;
}

/** Sorts a recipe's ingredients to the app display order. */
function sortDataIngredients(data: DataWithSchema): boolean {
  const ingredients = data.ingredients ?? [];
  if (ingredients.length < 2) return false;

  const sorted = sortRecipeIngredients(ingredients, ctx.categoryTypes);
  if (ingredients.every((ingredient, i) => ingredient.name === sorted[i]?.name)) {
    return false;
  }

  data.ingredients = sorted;
  return true;
}

/**
 * Auto-fixes before metadata creation: flips recipe ingredients that name a
 * category to `type: "category"`, canonicalizes ingredient names, category
 * names and category parents to their canonical spellings, and sorts recipe
 * ingredients to the app display order. Writes the file back when anything
 * changed.
 */
export async function canonicalizeFile({
  data,
  file,
  schemaPath,
}: FileCheckInput): Promise<void> {
  const fileName = path.basename(file);
  let fileModified = false;

  if (
    schemaPath === 'schemas/recipe.schema.json' ||
    schemaPath === 'schemas/ingredient.schema.json'
  ) {
    const { ingredients = [], categories = [] } = data;

    // Auto-fix ingredients that should be categories
    if (fixCategoryTypes(ingredients, fileName)) {
      fileModified = true;
    }

    // Auto-fix ingredient name capitalization to match canonical names
    if (canonicalizeIngredientNames(ingredients, fileName)) {
      fileModified = true;
    }

    // Auto-fix category names on ingredient files to match the canonical
    // category names, so variants like "Tequila Blanco" vs "Tequila (Blanco)"
    // or "Orange liqueur" vs "Orange Liqueur" don't accumulate.
    if (
      schemaPath === 'schemas/ingredient.schema.json' &&
      canonicalizeNames(categories, ctx.categoryCanonicalNames, {
        label: 'Fixing category',
        fileName,
      })
    ) {
      fileModified = true;
    }

    // Sort recipe ingredients to match app display order
    if (schemaPath === 'schemas/recipe.schema.json' && sortDataIngredients(data)) {
      fileModified = true;
    }
  }

  // Auto-fix parent names on category files to match the canonical category
  // names.
  if (schemaPath === 'schemas/category.schema.json') {
    const parents = data.parents ?? [];
    if (
      canonicalizeNames(parents, ctx.categoryCanonicalNames, {
        label: 'Fixing parent',
        fileName,
      })
    ) {
      fileModified = true;
    }
  }

  if (fileModified) {
    await writeJSON(file, data);
  }
}
