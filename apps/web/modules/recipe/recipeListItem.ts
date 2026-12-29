import type { Author, Chapter, Recipe, RecipeIngredient } from '@cocktails/data';
import { getRecipeSource } from '#/modules/recipe/getRecipeSource';
import { getRecipeUrl } from '#/modules/url';

/**
 * A recipe reduced to what the recipe-list routes render. The full Recipe
 * object (about 913 bytes serialized) used to ship in the client payload of
 * every recipe list; the list item needs a fraction of that. Search text is
 * not part of it: it ships once, in the shared search index (looked up by
 * `href`).
 *
 * `chapter` and `page` are only consumed on book source pages, which group
 * their items by chapter; other routes carry them unused, and catalog cards
 * (resolved at runtime) never do.
 */
export type RecipeListItem = {
  name: string;
  href: ReturnType<typeof getRecipeUrl>;
  source: string;
  chapter?: Chapter;
  page?: number;
};

/**
 * A list item from a page rendered from one ingredient/category perspective
 * (ingredient and category pages), where each item also shows that
 * ingredient's quantity in the recipe. `quantity` stays optional per item:
 * the picker resolves the matching ingredient line, and a recipe reaching
 * the page without one is a data bug the render guards against.
 */
export type QuantityRecipeListItem = RecipeListItem & {
  quantity: RecipeIngredient['quantity'] | undefined;
};

/**
 * How many recipe rows a catalog-driven page bakes into its static HTML: the
 * list's first screenful. The catalog resolves the whole list on the client —
 * the baked rows are what a reader sees before it lands, and the only rows a
 * crawler reads at all (the page's list is otherwise a loading state).
 */
const BAKED_LIST_ROWS = 10;

/**
 * Project recipes into list items, precomputing everything the client
 * renders: url and source label. Passing `pickQuantity` (the
 * ingredient/category routes do) returns items that carry the quantity to
 * display; omitting it returns bare items for routes with no per-recipe
 * quantity. `pickSource` replaces the source line — only the author routes
 * pass it (the original-vs-adaptation line, see `getAuthorSourcePicker`).
 */
export function toRecipeListItems(recipes: Recipe[]): RecipeListItem[];
export function toRecipeListItems(
  recipes: Recipe[],
  pickQuantity: (recipe: Recipe) => RecipeIngredient['quantity'] | undefined,
  pickSource?: (recipe: Recipe) => string,
): QuantityRecipeListItem[];
export function toRecipeListItems(
  recipes: Recipe[],
  pickQuantity?: (recipe: Recipe) => RecipeIngredient['quantity'] | undefined,
  pickSource?: (recipe: Recipe) => string,
) {
  const toBareItem = (recipe: Recipe): RecipeListItem => {
    const bookRef = recipe.refs.find(
      (ref): ref is Extract<typeof ref, { type: 'book' }> => ref.type === 'book',
    );

    return {
      name: recipe.name,
      href: getRecipeUrl(recipe),
      source: pickSource?.(recipe) ?? getRecipeSource(recipe),
      chapter: recipe.chapter,
      page: bookRef?.page,
    };
  };

  if (pickQuantity == null) {
    return recipes.map(toBareItem);
  }

  return recipes.map((recipe) => ({
    ...toBareItem(recipe),
    quantity: pickQuantity(recipe),
  }));
}

/**
 * The first rows of a list as the page bakes them into its static HTML: the
 * catalog-driven routes pass these so the list reads as content before the
 * catalog lands (and so its first recipes are links a crawler can follow).
 */
export function toBakedRecipeListItems(
  recipes: Recipe[],
  {
    pickQuantity = () => undefined,
    pickSource,
  }: {
    pickQuantity?: (recipe: Recipe) => RecipeIngredient['quantity'] | undefined;
    pickSource?: (recipe: Recipe) => string;
  } = {},
): QuantityRecipeListItem[] {
  return toRecipeListItems(recipes.slice(0, BAKED_LIST_ROWS), pickQuantity, pickSource);
}

/**
 * The quantity of the category (or one of its child categories, or a bottle
 * of it) in a recipe — what a category page's cards display.
 */
export function getCategoryQuantityPicker(
  category: { slug: string },
  childCategories: { slug: string }[],
): (recipe: Recipe) => RecipeIngredient['quantity'] | undefined {
  const categorySlugs = new Set([category.slug, ...childCategories.map((c) => c.slug)]);

  return (recipe) =>
    recipe.ingredients.find((ingredient) => {
      if (ingredient.type === 'category') {
        return ingredient.slug === category.slug;
      }
      return ingredient.categories.some((c) => categorySlugs.has(c.slug));
    })?.quantity;
}

/**
 * The quantity of the ingredient in a recipe — what an ingredient page's
 * cards display. Recipes reaching the page only through a technique (e.g.
 * milk clarification) have no ingredient line, so the picker can miss them.
 */
export function getIngredientQuantityPicker(ingredient: {
  slug: string;
}): (recipe: Recipe) => RecipeIngredient['quantity'] | undefined {
  return (recipe) => recipe.ingredients.find((i) => i.slug === ingredient.slug)?.quantity;
}

/**
 * The secondary line of an author's page rows: what distinguishes an
 * original of the author's from an adaptation, then — only where it adds
 * information — where the recipe lives. The author's own book or channel is
 * implied by the page itself, so rows in it carry no source; an adaptation
 * names its origin when the data knows one (the original's creator, or the
 * book that documented it), and only falls back to the source's title when
 * even that is new information on the page.
 */
export function getAuthorSourcePicker(author: Author): (recipe: Recipe) => string {
  const ownSourceSlugs = new Set(author.sources?.map((source) => source.slug));

  return (recipe) => {
    const isAdaptation = recipe.attributions.some(
      (attribution) =>
        attribution.relation === 'adapted by' && attribution.source === author.name,
    );

    // An adaptation's origin, when the data carries one: the original's
    // creator first (the Aviation on Anders' channel is Hugo Ensslin's),
    // else the book that documented it (Anders' Pago Pago, The How and
    // When).
    const origin =
      recipe.attributions.find(
        (attribution) =>
          attribution.relation === 'recipe author' && attribution.source !== author.name,
      )?.source ??
      recipe.attributions.find((attribution) => attribution.relation === 'book')?.source;

    const inOwnSource = ownSourceSlugs.has(recipe.source.slug);

    if (isAdaptation) {
      if (origin) return `Adaptation · ${origin}`;
      return inOwnSource ? 'Adaptation' : `Adaptation · ${recipe.source.name}`;
    }

    return inOwnSource ? 'Original' : `Original · ${recipe.source.name}`;
  };
}
