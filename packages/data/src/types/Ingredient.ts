import type { Category } from './Category.ts';
import type { Ref } from './Ref.ts';
import type { TaxonomyRef } from './Taxonomy.ts';

// Note: the json-schema allows "category", it's only included in the Recipe type.
export type IngredientType =
  | 'beer'
  | 'bitter'
  | 'emulsifier'
  | 'fruit'
  | 'juice'
  | 'liqueur'
  | 'non-alcoholic'
  | 'puree'
  | 'soda'
  | 'spice'
  | 'spirit'
  | 'syrup'
  | 'tincture'
  | 'wine'
  | 'other';

type Unit =
  | 'oz'
  | 'ml'
  | 'dash'
  | 'tsp'
  | 'tbsp'
  | 'cup'
  | 'drop'
  | 'pinch'
  | 'spray'
  | 'unit'
  | 'gram'
  | 'bottle'
  | 'part';

type QuantityDetails = {
  amount: number;
  maximum?: number;
  modifier?: 'scant';
  unit: Unit;
};

export type BaseIngredient = {
  name: string;
  slug: string;
  type: IngredientType;
  description?: string;
  categories: Category[];
  refs: Ref[];
};

type Juice = BaseIngredient & {
  type: 'juice';
  acidity?: number;
};

type CategoryIngredient = Category & { type: 'category' };

export type RootIngredient = (BaseIngredient | Juice) & {
  ingredients: RecipeIngredient[];
  instructions?: string[];
};

type TechniqueInfusion = {
  technique: 'infusion';
  agent: string;
  agent_quantity?: QuantityDetails;
  spirit_quantity?: QuantityDetails;
  duration?: string;
  method?: 'cold' | 'hot' | 'sous-vide';
};

type TechniqueFatWashBase = {
  technique: 'fat-wash';
  fat: string;
  percentage?: number;
  duration_minutes?: number;
};

export type TechniqueFatWash =
  | (TechniqueFatWashBase & {
      method: 'room-temp';
    })
  | (TechniqueFatWashBase & {
      method: 'sous-vide';
      temperature_c?: number;
    });

export type FatWashMethod = TechniqueFatWash['method'];

type TechniqueMilkWash = {
  technique: 'milk-wash';
  milk_type: string;
  duration?: string;
};

type TechniqueClarification = {
  technique: 'clarification';
  method?: 'milk';
  milk_type?: string;
  agent?: string;
};

type TechniqueTemperature = {
  technique: 'temperature';
  method: 'chilled' | 'hot' | 'frozen' | 'roasted';
};

type TechniqueMuddled = {
  technique: 'muddled';
};

type TechniqueCut = {
  technique: 'cut';
  type:
    | 'chunked'
    | 'cubed'
    | 'disc'
    | 'sliced'
    | 'sectioned'
    | 'diced'
    | 'julienned'
    | 'wheeled'
    | 'wedged'
    | 'peeled'
    | 'zested';
  size?: string;
};

type TechniqueMaturity = {
  technique: 'maturity';
  state: 'ripe' | 'overripe' | 'fresh' | 'aged' | 'dried';
};

type TechniqueApplication = {
  technique: 'application';
  method: 'float' | 'rinse' | 'top';
  instructions?: string;
};

type TechniqueAcidAdjustment = {
  technique: 'acid-adjustment';
};

type TechniqueGelification = {
  technique: 'gelification';
  agent: string;
  concentration?: string;
  setting_time?: string;
};

export type Technique =
  | TechniqueInfusion
  | TechniqueFatWash
  | TechniqueMilkWash
  | TechniqueClarification
  | TechniqueTemperature
  | TechniqueMuddled
  | TechniqueCut
  | TechniqueMaturity
  | TechniqueApplication
  | TechniqueAcidAdjustment
  | TechniqueGelification;

export type RecipeIngredient = (RootIngredient | CategoryIngredient) & {
  quantity: QuantityDetails;
  technique?: Technique | Technique[];
  brix?: number;
  optional?: boolean;
};

/** One substitution option a taxonomy mapping supplies. */
export type TaxonomySubstitutionOption =
  | {
      type: 'category';
      category: Category;
      /** Bottles the mapped category classifies: its own and its child
       * categories' (0 on a bottle's substitutions — a mapped node holding
       * bottles offers those bottles instead of the category). */
      bottleCount: number;
    }
  | { type: 'bottle'; bottle: RootIngredient };

/** Substitution options from a taxonomy mapping, for one target taxonomy. */
export type TaxonomySubstitutionOptions = {
  /** The taxonomy the options belong to: the mapping's target. */
  taxonomy: TaxonomyRef;
  /**
   * In the mapping's order: a mapped node holding no bottle is offered as the
   * category itself — the style the other taxonomy calls this one — and a
   * mapped node holding bottles offers those bottles instead.
   */
  options: TaxonomySubstitutionOption[];
};
