import path from 'node:path';
import {
  compareIngredients,
  type SortableIngredient,
} from '@cocktails/ingredient-sorting';
import slugify from '@sindresorhus/slugify';
import type { Corpus } from '../../corpus/corpus.ts';
import type { FileOfKind, RecipeIngredient } from '../../corpus/data-file.ts';
import { updateFile } from '../../engine/fix.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';
import { PER_FILE_TITLE } from './file-integrity.ts';

/**
 * The canonical spellings of what a recipe or a sub-recipe pours, and the
 * display order of a recipe's ingredients. Each rule is an autofix; on one
 * file they compose in this order within a pass.
 */

/** The files whose ingredient lines are references: recipes and sub-recipes. */
function pouringFiles(
  corpus: Corpus,
): readonly (FileOfKind<'recipe'> | FileOfKind<'ingredient'>)[] {
  return corpus.files.flatMap((file) =>
    file.kind === 'recipe' || file.kind === 'ingredient' ? [file] : [],
  );
}

/**
 * An ingredient line as the canonicalization leaves it: a name a category
 * carries becomes `type: "category"`, and the name takes its canonical
 * spelling.
 */
export function canonicalLine(
  corpus: Corpus,
  ingredient: RecipeIngredient,
): RecipeIngredient {
  const slug = slugify(ingredient.name);
  return {
    ...ingredient,
    type: corpus.categorySlugs.has(slug) ? 'category' : ingredient.type,
    name: corpus.canonicalNames.get(slug) ?? ingredient.name,
  };
}

/** Rewrites one ingredient line of a recipe or sub-recipe, by its position. */
function updateLine(
  file: FileOfKind<'recipe'> | FileOfKind<'ingredient'>,
  index: number,
  line: (ingredient: RecipeIngredient) => RecipeIngredient,
) {
  const apply = <T extends { ingredients?: readonly RecipeIngredient[] }>(data: T): T => {
    const ingredient = data.ingredients?.[index];
    if (!data.ingredients || !ingredient) return data;
    return { ...data, ingredients: data.ingredients.with(index, line(ingredient)) };
  };
  return file.kind === 'recipe' ? updateFile(file, apply) : updateFile(file, apply);
}

/** Flips an ingredient line naming a category to `type: "category"`. */
export const categoryReferences = defineRule({
  id: 'category-references',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    pouringFiles(corpus).flatMap((file) =>
      (file.data.ingredients ?? []).flatMap((ingredient, index): Finding[] => {
        if (ingredient.type === 'category') return [];
        if (!corpus.categorySlugs.has(slugify(ingredient.name))) return [];
        return [
          {
            severity: 'error',
            file: file.filepath,
            message:
              `Fixing "${ingredient.name}" in ${path.basename(file.filepath)}: ` +
              `type "${ingredient.type}" → "category"`,
            fix: updateLine(file, index, (line) => ({ ...line, type: 'category' })),
          },
        ];
      }),
    ),
});

/** Spells every ingredient line's name the way its ingredient or category file does. */
export const canonicalNames = defineRule({
  id: 'canonical-names',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    pouringFiles(corpus).flatMap((file) =>
      (file.data.ingredients ?? []).flatMap((ingredient, index): Finding[] => {
        const canonical = corpus.canonicalNames.get(slugify(ingredient.name));
        if (!canonical || canonical === ingredient.name) return [];
        return [
          {
            severity: 'error',
            file: file.filepath,
            message: `Fixing "${ingredient.name}" → "${canonical}" in ${path.basename(file.filepath)}`,
            fix: updateLine(file, index, (line) => ({ ...line, name: canonical })),
          },
        ];
      }),
    ),
});

/**
 * Spells the categories an ingredient file belongs to the way the category
 * defines itself, so variants like "Tequila Blanco" vs "Tequila (Blanco)" or
 * "Orange liqueur" vs "Orange Liqueur" don't accumulate.
 */
export const ingredientCategories = defineRule({
  id: 'ingredient-categories',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.ingredientFiles.flatMap((file) =>
      (file.data.categories ?? []).flatMap((category, index): Finding[] => {
        const canonical = corpus.categoryCanonicalNames.get(slugify(category));
        if (!canonical || canonical === category) return [];
        return [
          {
            severity: 'error',
            file: file.filepath,
            message: `Fixing category "${category}" → "${canonical}" in ${path.basename(file.filepath)}`,
            fix: updateFile(file, (data) => ({
              ...data,
              categories: data.categories?.with(index, canonical),
            })),
          },
        ];
      }),
    ),
});

/** Spells a category file's parents the way each parent defines itself. */
export const categoryParents = defineRule({
  id: 'category-parents',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.categories.flatMap((file) =>
      (file.data.parents ?? []).flatMap((parent, index): Finding[] => {
        const canonical = corpus.categoryCanonicalNames.get(slugify(parent));
        if (!canonical || canonical === parent) return [];
        return [
          {
            severity: 'error',
            file: file.filepath,
            message: `Fixing parent "${parent}" → "${canonical}" in ${path.basename(file.filepath)}`,
            fix: updateFile(file, (data) => ({
              ...data,
              parents: data.parents?.with(index, canonical),
            })),
          },
        ];
      }),
    ),
});

function sortable(
  ingredient: RecipeIngredient,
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

/** A recipe's ingredients in the app's display order. */
function displayOrder(
  ingredients: readonly RecipeIngredient[],
  categoryTypes: ReadonlyMap<string, string>,
): readonly RecipeIngredient[] {
  return ingredients.toSorted((a, b) => {
    if (!a.quantity || !b.quantity) return 0;
    return compareIngredients(sortable(a, categoryTypes), sortable(b, categoryTypes));
  });
}

/**
 * Sorts a recipe's ingredients to the app's display order, without a line of
 * output. The fix sorts the lines as the pass left them, after the fixes
 * above renamed and retyped them.
 */
export const ingredientOrder = defineRule({
  id: 'ingredient-order',
  title: PER_FILE_TITLE,
  check: (corpus) =>
    corpus.recipes.flatMap((file): Finding[] => {
      const { ingredients = [] } = file.data;
      if (ingredients.length < 2) return [];
      const sorted = displayOrder(ingredients, corpus.categoryTypes);
      if (sorted.every((ingredient, i) => ingredient.name === ingredients[i]?.name)) {
        return [];
      }
      return [
        {
          severity: 'error',
          file: file.filepath,
          message: `Sorting the ingredients of ${path.basename(file.filepath)}`,
          fix: updateFile(
            file,
            (data) => ({
              ...data,
              ingredients:
                data.ingredients && displayOrder(data.ingredients, corpus.categoryTypes),
            }),
            { quiet: true },
          ),
        },
      ];
    }),
});
