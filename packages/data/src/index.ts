/**
 * Main entry point - exports only types (no node:fs dependencies).
 * Safe to import in both server and client components.
 *
 * For data-loading functions, import from specific subpaths:
 * - @cocktails/data/recipes
 * - @cocktails/data/credits
 * - @cocktails/data/categories
 * - @cocktails/data/ingredients
 * - @cocktails/data/sources
 * - @cocktails/data/params
 */

// Types
export type {
  Taxonomy,
  TaxonomyMapping,
  TaxonomyNode,
  TaxonomyRef,
} from './types/Taxonomy.ts';
export type { Category } from './types/Category.ts';
export type {
  BaseIngredient,
  FatWashMethod,
  IngredientType,
  RecipeIngredient,
  RootIngredient,
  Technique,
  TechniqueFatWash,
  TaxonomySubstitutionOption,
  TaxonomySubstitutionOptions,
} from './types/Ingredient.ts';
export type { Attribution, Chapter, Recipe, RecipeTechnique } from './types/Recipe.ts';
export type { BookRef, PodcastRef, Ref, WebsiteRef, YoutubeRef } from './types/Ref.ts';
export type { Book, Podcast, Source, YoutubeChannel } from './types/Source.ts';
export type { Author, Bar } from './types/Entity.ts';
export type { AuthorCredit, BarCredit } from './types/Credit.ts';
