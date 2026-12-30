/** An author the catalogue credits, and how many recipes credit them. */
export type AuthorCredit = {
  /** The author page's slug: the credited name, slugified. */
  slug: string;
  name: string;
  recipeCount: number;
};

/** A bar the catalogue credits, and how many recipes credit it. */
export type BarCredit = {
  /** The bar page's slug: the bar's name and location, slugified. */
  slug: string;
  name: string;
  location?: string;
  recipeCount: number;
};
