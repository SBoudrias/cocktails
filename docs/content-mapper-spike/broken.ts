/**
 * The deliberately broken sample: `samples/broken.recipe` violates the recipe
 * schema in four ways (an unknown glassware, `servings: 0`, a bad quantity
 * unit, and a `garnish` property the schema forbids). Type-checking this file
 * with the spike tsconfig must report each one at its line and column inside
 * the JSON file — see ./README.md.
 */

import broken from './samples/broken.recipe';

export const name: string = broken.name;
