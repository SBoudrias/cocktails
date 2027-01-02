/**
 * What the mapper buys, seen from TypeScript: these imports of `.recipe` files
 * have the shape of the recipe JSON Schema, with no handwritten type and no
 * generated `.d.ts` on disk.
 *
 * Type-checked only by this folder's spike tsconfig: see ./README.md.
 */

import clarifiedNewYorkSour from './samples/clarified-new-york-sour.recipe';
import ironRanger from './samples/iron-ranger.recipe';
import type { Recipe } from './samples/iron-ranger.recipe';

const glassware: Recipe['glassware'] = ironRanger.glassware;
const preparation: Recipe['preparation'] = ironRanger.preparation;
const ingredientCount: number = ironRanger.ingredients.length;

// The schema's `enum` keyword comes through as a literal union, so only the
// schema's own values are assignable, and completion lists them.
const pickedGlassware: Recipe['glassware'] = 'hurricane';

// A `const` keyword narrows a field to its single value: the recipe-technique
// schema pins `technique` to "clarification", which is the type read back here.
const pinnedTechnique: 'clarification' | undefined =
  clarifiedNewYorkSour.techniques?.[0]?.technique;

export { clarifiedNewYorkSour, glassware, ingredientCount, pickedGlassware, preparation };
export { pinnedTechnique };
