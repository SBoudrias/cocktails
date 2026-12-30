import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import uniqBy from 'lodash/uniqBy';
import { match } from 'ts-pattern';
import type { Category } from '../types/Category.ts';
import type { Author, Bar } from '../types/Entity.ts';
import type { Recipe } from '../types/Recipe.ts';
import type { Source } from '../types/Source.ts';
import { getCategory, getChildCategories } from './categories';
import { parseChapterFolder } from './chapters';
import { RECIPE_ROOT } from './constants';
import { readJSONFile } from './fs';
import { getIngredient, techniquesOf } from './ingredients';
import memo from './memo';
import { getRecentRecipeEntries, recentlyAddedRecipeLimit } from './recently-added';
import { walkRecipeFiles } from './recipe-files';
import { getRecipeIndex } from './recipe-index';
import { getSource } from './sources';

function toAlphaSort<I extends { name: string }>(arr: I[]) {
  return arr.toSorted((a, b) => a.name.localeCompare(b.name));
}

type RecipeData = Omit<Recipe, 'chapter' | 'slug' | 'source'>;

export const getRecipe = memo(
  async (
    source: {
      type: Source['type'];
      slug: string;
    },
    recipe: string,
    chapter?: string,
  ): Promise<Recipe> => {
    // Try direct path first (flat structure or known chapter)
    const directPath = chapter
      ? path.join(RECIPE_ROOT, source.type, source.slug, chapter, `${recipe}.json`)
      : path.join(RECIPE_ROOT, source.type, source.slug, `${recipe}.json`);

    let filepath = directPath;
    let resolvedChapter = chapter;
    let data = await readJSONFile<RecipeData>(directPath);

    // If no chapter provided and flat path missed, search chapter directories
    if (!chapter && !data) {
      const sourcePath = path.join(RECIPE_ROOT, source.type, source.slug);
      const matches = fs.glob(`*/${recipe}.json`, { cwd: sourcePath });
      const matchArray = await Array.fromAsync(matches);

      const matchedPath = matchArray[0];
      if (matchedPath) {
        resolvedChapter = path.dirname(matchedPath);
        filepath = path.join(sourcePath, matchedPath);
        data = await readJSONFile<RecipeData>(filepath);
      }
    }

    if (!data) throw new Error(`Recipe not found: ${filepath}`);

    const sourceData = await getSource(source.type, source.slug);

    return {
      ...data,
      slug: recipe,
      chapter: resolvedChapter
        ? (parseChapterFolder(resolvedChapter) ?? undefined)
        : undefined,
      refs: data.refs ?? [],
      attributions: data.attributions ?? [],
      ingredients: await Promise.all(
        data.ingredients.map(async (ingredient) => {
          const ingredientData = await match(ingredient)
            .with({ type: 'category' }, ({ name }) => getCategory(slugify(name)))
            .otherwise(({ type, name }) => getIngredient(type, slugify(name)));

          return {
            ...ingredientData,
            ...ingredient,
          };
        }),
      ),
      source: sourceData,
    };
  },
  (source, recipe, chapter = '') => `${source.type}/${source.slug}/${chapter}/${recipe}`,
);

export const getAllRecipes = memo(async (): Promise<Recipe[]> => {
  const recipeFiles = await walkRecipeFiles();

  // Fetch all recipes in parallel
  const allRecipes = await Promise.all(
    recipeFiles.map(({ sourceType, sourceSlug, recipeSlug, chapter }) =>
      getRecipe({ type: sourceType, slug: sourceSlug }, recipeSlug, chapter),
    ),
  );

  return toAlphaSort(allRecipes);
});

function getRecipeChannelSlugs(recipe: Recipe): Set<string> {
  const slugs = new Set<string>();

  for (const ref of recipe.refs) {
    if (ref.type === 'youtube') slugs.add(ref.channel);
  }

  // The folder a recipe file lives in is its owning source.
  if (recipe.source.type === 'youtube-channel') slugs.add(recipe.source.slug);

  return slugs;
}

export const getRecipesPerSource = memo(
  async (): Promise<Record<string, Record<string, Recipe[] | undefined>>> => {
    const recipes = await getAllRecipes();

    // YouTube channel lists are dynamic: a recipe appears under every channel
    // that owns its file or that one of its youtube refs points to. This lets a
    // recipe presented by multiple channels show up on each channel's list
    // while keeping a single canonical recipe file.
    const youtubeChannelRecipes: Record<string, Recipe[]> = {};
    const bySourceType: Record<string, Recipe[]> = {};

    for (const recipe of recipes) {
      for (const slug of getRecipeChannelSlugs(recipe)) {
        (youtubeChannelRecipes[slug] ??= []).push(recipe);
      }

      if (recipe.source.type === 'youtube-channel') continue;
      (bySourceType[recipe.source.type] ??= []).push(recipe);
    }

    return {
      'youtube-channel': youtubeChannelRecipes,
      ...Object.fromEntries(
        Object.entries(bySourceType).map(([type, recipes]) => [
          type,
          Object.groupBy(recipes, (recipe) => recipe.source.slug),
        ]),
      ),
    };
  },
);

export const getRecipesFromSource = memo(
  async (source: Pick<Source, 'slug' | 'type'>): Promise<Recipe[]> => {
    const recipesPerSource = await getRecipesPerSource();
    return recipesPerSource[source.type]?.[source.slug] ?? [];
  },
);

function isMissingRecipeError(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith('Recipe not found: ');
}

/**
 * The most recently added recipes, newest first, with the calendar day
 * (YYYY-MM-DD) each was first committed. The date of a recipe is the commit
 * that first introduced its file path, so a recipe that is later edited keeps
 * its date. The list is cut off at a day boundary: once the limit is reached,
 * the rest of that day's recipes are still included so no day is split.
 */
export const getRecentlyAddedRecipeEntries = memo(
  async (): Promise<{ recipe: Recipe; day: string }[]> => {
    const recent = await getRecentRecipeEntries();

    const entries: { recipe: Recipe; day: string }[] = [];

    for (const { sourceType, sourceSlug, recipeSlug, chapter, day } of recent) {
      if (entries.length >= recentlyAddedRecipeLimit && entries.at(-1)?.day !== day) {
        break;
      }

      try {
        entries.push({
          recipe: await getRecipe(
            { type: sourceType, slug: sourceSlug },
            recipeSlug,
            chapter,
          ),
          day,
        });
      } catch (error) {
        if (!isMissingRecipeError(error)) throw error;
      }
    }

    return entries;
  },
);

export const getRecentlyAddedRecipes = memo(async (): Promise<Recipe[]> => {
  const entries = await getRecentlyAddedRecipeEntries();
  return entries.map(({ recipe }) => recipe);
});

export const getMilkClarifiedRecipes = memo(async (): Promise<Recipe[]> => {
  const recipes = await getAllRecipes();
  return toAlphaSort(
    recipes.filter((recipe) =>
      recipe.techniques?.some(
        (technique) =>
          technique.technique === 'clarification' && technique.method === 'milk',
      ),
    ),
  );
});

/** A recipe that acid-adjusts one of its juices on the line — the technique
 * the acid-adjusting and super-juice calculators exist for. The marker is
 * authored on the ingredient (`acid-adjustment`), so the list stays true as
 * recipes are added. */
export const getAcidAdjustedRecipes = memo(async (): Promise<Recipe[]> => {
  const recipes = await getAllRecipes();
  return toAlphaSort(
    recipes.filter((recipe) =>
      recipe.ingredients.some((ingredient) =>
        techniquesOf(ingredient).some(
          (technique) => technique.technique === 'acid-adjustment',
        ),
      ),
    ),
  );
});

/** A recipe that fat-washes one of its ingredients on the line — the
 * technique the fat-wash calculator exists for. The marker is authored on
 * the ingredient (`fat-wash`), so the list stays true as recipes are added. */
export const getFatWashedRecipes = memo(async (): Promise<Recipe[]> => {
  const recipes = await getAllRecipes();
  return toAlphaSort(
    recipes.filter((recipe) =>
      recipe.ingredients.some((ingredient) =>
        techniquesOf(ingredient).some((technique) => technique.technique === 'fat-wash'),
      ),
    ),
  );
});

export const getRecipeByCategory = memo(
  async (category: Category): Promise<Recipe[]> => {
    const [{ recipes, directByCategory, bottleByCategory }, childCategories] =
      await Promise.all([getRecipeIndex(), getChildCategories(category)]);

    const matchedIndices = new Set<number>(directByCategory.get(category.slug) ?? []);
    for (const slug of [category.slug, ...childCategories.map((c) => c.slug)]) {
      for (const index of bottleByCategory.get(slug) ?? []) {
        matchedIndices.add(index);
      }
    }

    const relatedRecipes = [...matchedIndices]
      .toSorted((a, b) => a - b)
      .map((index) => recipes[index]!);

    return toAlphaSort(uniqBy(relatedRecipes, 'slug'));
  },
  (category) => category.slug,
);

/** The recipes crediting an author, in the catalog's order. */
export const getRecipesByAuthor = memo(
  async (author: Author): Promise<Recipe[]> => {
    const { byAuthor } = await getRecipeIndex();
    return byAuthor.get(author.slug) ?? [];
  },
  (author) => author.slug,
);

/** The recipes crediting a bar, in the catalog's order. */
export const getRecipesByBar = memo(
  async (bar: Bar): Promise<Recipe[]> => {
    const { byBar } = await getRecipeIndex();
    return byBar.get(bar.slug) ?? [];
  },
  (bar) => bar.slug,
);
