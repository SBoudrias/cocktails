import type { SortableIngredient } from '@cocktails/ingredient-sorting';

export interface Ingredient extends SortableIngredient {
  type: string;
  name: string;
  brix?: number;
  /** Widened from the sorting shape: the fat-wash technique names its fat,
   * which counts as an ingredient reference. */
  technique?: CheckTechnique | CheckTechnique[];
}

/** The technique shapes the per-file checks read off recipe ingredients. */
interface CheckTechnique {
  technique: string;
  method?: string;
  fat?: string;
}

export interface DataWithSchema {
  $schema: string;
  name: string;
  type?: string;
  servings?: number;
  ingredients?: Ingredient[];
  attributions?: Array<{ relation: string; source: string; location?: string }>;
  categories?: string[];
  parents?: string[];
  refs?: Array<{ type: string; channel?: string }>;
  sources?: Array<{ type: string; slug: string }>;

  techniques?: Array<{
    technique: 'clarification';
    method: 'milk';
    milk_type: string;
    quantity: { amount: number; unit: string };
  }>;
}

/** The per-file data bundle every per-file check receives. */
export interface FileCheckInput {
  data: DataWithSchema;
  /** The file's original glob path, even if a rename autofix moved it. */
  file: string;
  /** The schema path, e.g. "schemas/recipe.schema.json". */
  schemaPath: string;
  /** Whether the ajv validation passed; some checks only run on valid files. */
  isValid: boolean | Promise<unknown>;
}
