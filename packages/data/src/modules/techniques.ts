import type { RecipeIngredient } from '../types/Ingredient.ts';

/**
 * The technique lines on an ingredient: the data allows one technique
 * (`technique: {…}`) or many (`technique: [{…}]`), and both spellings carry
 * the same markers.
 */
export function techniquesOf(ingredient: RecipeIngredient) {
  if (ingredient.technique == null) {
    return [];
  }
  return Array.isArray(ingredient.technique)
    ? ingredient.technique
    : [ingredient.technique];
}
