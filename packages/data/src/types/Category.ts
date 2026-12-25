import type { IngredientType } from './Ingredient.ts';
import type { Ref } from './Ref.ts';
import type { CategoryMapsTo } from './Taxonomy.ts';

export type Category = {
  name: string;
  slug: string;
  description?: string;
  /** A loose category's own mapping into the taxonomies: target taxonomy
   * name -> its node names. A taxonomy node's category takes the mapping
   * from the taxonomy file instead. */
  mapsTo?: CategoryMapsTo;
  /** False when this category's children don't substitute with each other. */
  substitutable?: boolean;
  parents: Category[];
  refs: Ref[];
  categoryType?: IngredientType;
  type: 'category';
};
