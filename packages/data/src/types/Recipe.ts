import type { RecipeIngredient } from './Ingredient.ts';
import type { Ref } from './Ref.ts';
import type { Source } from './Source.ts';

type BarAttribution = {
  relation: 'bar';
  source: string;
  location?: string;
};

type BookAttribution = {
  relation: 'book';
  source: string;
  page?: number;
  url?: string;
};

export type Attribution =
  | BarAttribution
  | BookAttribution
  | {
      relation: 'recipe author' | 'adapted by';
      source: string;
    };

export type Chapter = {
  order: number;
  name: string;
};

export type RecipeTechnique = {
  technique: 'clarification';
  method: 'milk';
  milk_type: string;
  quantity: RecipeIngredient['quantity'];
};

export type Recipe = {
  name: string;
  slug: string;
  chapter?: Chapter;
  preparation:
    | 'built'
    | 'shaken'
    | 'stirred'
    | 'blended'
    | 'flash blended'
    | 'swizzled'
    | 'other';
  techniques?: RecipeTechnique[];
  served_on: 'big rock' | 'up' | 'crushed ice' | 'blended' | 'ice cubes' | 'warm';
  glassware:
    | 'old fashioned'
    | 'collins'
    | 'highball'
    | 'snifter'
    | 'coupe'
    | 'martini'
    | 'nick & nora'
    | 'irish'
    | 'hurricane'
    | 'julep'
    | 'mule'
    | 'tiki'
    | 'punch'
    | 'flute'
    | 'footed pilsner'
    | 'goblet'
    | 'wine glass';
  ingredients: RecipeIngredient[];
  instructions?: string[];
  source: Source;
  attributions: Attribution[];
  refs: Ref[];
  servings?: number;
};
