import type { UrlObject } from 'node:url';
import { tryConvertVolume } from '@cocktails/conversion';
import type {
  Recipe,
  RecipeIngredient,
  Source,
  Technique,
  TechniqueFatWash,
} from '@cocktails/data';
import slugify from '@sindresorhus/slugify';
import type { Route } from 'next';
import { P, match } from 'ts-pattern';

export function getRecipeUrl(
  recipe: Recipe,
): Route<`/recipes/${string}/${string}/${string}`> {
  return `/recipes/${recipe.source.type}/${recipe.source.slug}/${recipe.slug}`;
}

/**
 * A category's page. A cover category draws the guides of the taxonomies
 * covering it: pass the taxonomy to open the page on its guide — the cover's
 * switch reads the `guide` query (see CategoryTaxonomyGuides/GuidesSwitch).
 */
export function getCategoryUrl(
  category: { slug: string },
  { guide }: { guide?: { slug: string } } = {},
): Route<`/category/${string}`> {
  if (guide === undefined) return `/category/${category.slug}`;
  return `/category/${category.slug}?guide=${guide.slug}`;
}

export function getIngredientUrl(
  ingredient: Omit<RecipeIngredient, 'quantity'>,
): Route<`/category/${string}` | `/ingredient/${string}/${string}`> {
  if (ingredient.type === 'category') return getCategoryUrl(ingredient);

  return `/ingredient/${ingredient.type}/${ingredient.slug}`;
}

function getTechniqueContext(technique: Technique) {
  return match(technique)
    .with({ technique: 'clarification', method: 'milk' }, () => 'clarification:milk')
    .with({ technique: 'clarification', milk_type: P.string }, () => 'clarification:milk')
    .with(
      { technique: 'clarification', agent: P.string },
      ({ agent }) => `clarification:${slugify(agent)}`,
    )
    .with({ technique: 'clarification' }, () => 'clarification')
    .otherwise(({ technique }) => technique);
}

function getAcidAdjustedJuiceAmount(
  ingredient: RecipeIngredient,
  techniques: Technique[],
) {
  const isAcidAdjusted = techniques.some((technique) =>
    match(technique)
      .with({ technique: 'acid-adjustment' }, () => true)
      .otherwise(() => false),
  );
  if (!isAcidAdjusted) {
    return undefined;
  }

  return tryConvertVolume(ingredient.quantity, 'oz')?.amount;
}

/** The technique contexts the ingredient page renders a calculator for (see
 * app/ingredient/[type]/[slug]/IngredientCalculators.tsx): the acid-adjusting
 * calculator, and the juice clarification one for the agar clarifications. */
export const ACID_ADJUSTMENT_CONTEXT = 'acid-adjustment';
export const JUICE_CLARIFICATION_CONTEXTS = [
  'clarification',
  'clarification:agar',
  'clarification:agar-agar',
];

/** Whether the ingredient page turns this technique context into a calculator
 * — the only state its URL carries. Every other technique (cut, muddled,
 * application, infusion, …) only labels the ingredient on the recipe. */
function isIngredientCalculatorContext(context: string) {
  return (
    context === ACID_ADJUSTMENT_CONTEXT || JUICE_CLARIFICATION_CONTEXTS.includes(context)
  );
}

export function getRecipeIngredientUrl(
  ingredient: RecipeIngredient,
): ReturnType<typeof getIngredientUrl> | UrlObject {
  const pathname = getIngredientUrl(ingredient);
  // The calculators are juice-only, so nothing else needs the preparation
  // context in its URL.
  if (ingredient.type !== 'juice' || ingredient.technique == null) {
    return pathname;
  }

  const techniques = Array.isArray(ingredient.technique)
    ? ingredient.technique
    : [ingredient.technique];
  const contexts = techniques
    .map(getTechniqueContext)
    .filter(isIngredientCalculatorContext);
  if (contexts.length === 0) {
    return pathname;
  }

  const isClarified = contexts.some((context) =>
    JUICE_CLARIFICATION_CONTEXTS.includes(context),
  );
  const juiceAmount = getAcidAdjustedJuiceAmount(ingredient, techniques);

  return {
    pathname,
    query: {
      technique: contexts,
      ...(isClarified
        ? { amount: String(ingredient.quantity.amount), unit: ingredient.quantity.unit }
        : {}),
      ...(juiceAmount === undefined ? {} : { juiceAmount: String(juiceAmount) }),
    },
  };
}

export function getSourceUrl(source: Source): Route<`/source/${string}/${string}`> {
  return `/source/${source.type}/${source.slug}`;
}

export function getRecipeListUrl(): Route {
  return '/list/recipes';
}

/**
 * Whether a string is a recipe page path, as built by `getRecipeUrl` (e.g. a
 * key of the search index, which JSON hands back as a plain string).
 */
export function isRecipeUrl(href: string): href is ReturnType<typeof getRecipeUrl> {
  return /^\/recipes\/[^/]+\/[^/]+\/[^/]+$/.test(href);
}

/**
 * Whether a string is an entity page path — a category, ingredient, author,
 * bar or source page — as keyed by the search index's entity entries (JSON
 * hands those keys back as plain strings).
 */
export function isEntityUrl(href: string): href is Route {
  return (
    /^\/category\/[^/]+$/.test(href) ||
    /^\/ingredient\/[^/]+\/[^/]+$/.test(href) ||
    /^\/list\/authors\/[^/]+$/.test(href) ||
    /^\/list\/bars\/[^/]+$/.test(href) ||
    /^\/source\/[^/]+\/[^/]+$/.test(href)
  );
}

export function getRecentlyAddedUrl(): Route {
  return '/list/recently-added';
}

export function getStyleListUrl(): Route {
  return '/list/style';
}

export function getTaxonomyListUrl(): Route {
  return '/list/taxonomies';
}

/** The reader's own settings: which taxonomy they read a spirit in. */
export function getPreferencesUrl(): Route {
  return '/preferences';
}

export function getMilkClarificationCalculatorUrl({
  milkType,
  batchQuantity,
  ratio,
}: {
  milkType: string;
  batchQuantity?: { amount: number; unit: 'ml' | 'oz' };
  ratio?: number;
}): UrlObject {
  return {
    pathname: '/calculators/milk-clarification',
    query: {
      milkType,
      ...(batchQuantity && {
        amount: String(batchQuantity.amount),
        unit: batchQuantity.unit,
      }),
      ...(ratio != null && {
        ratio: String(Math.round(ratio * 10_000) / 10_000),
      }),
    },
  };
}

/** The calculator context a recipe's fat-wash prep section carries: the fat
 * and any structured wash metadata (percentage, method, duration, sous-vide
 * temperature). */
export function getFatWashCalculatorUrl(fatWash?: TechniqueFatWash): UrlObject {
  const query: Record<string, string> = {};

  if (fatWash) {
    query.fat = fatWash.fat;
    query.method = fatWash.method;
    if (fatWash.percentage != null) {
      query.percentage = String(fatWash.percentage);
    }
    if (fatWash.duration_minutes != null) {
      query.duration = String(fatWash.duration_minutes);
    }
    if (fatWash.method === 'sous-vide' && fatWash.temperature_c != null) {
      query.temp = String(fatWash.temperature_c);
    }
  }

  return {
    pathname: '/calculators/fat-wash',
    query,
  };
}

export function getStyleRecipesUrl(style: {
  slug: string;
}): Route<`/list/style/${string}`> {
  return `/list/style/${style.slug}`;
}

export function getBottleListUrl(): Route {
  return '/list/bottles';
}

export function getIngredientListUrl(): Route {
  return '/list/ingredients';
}

export function getAuthorListUrl(): Route {
  return '/list/authors';
}

export function getBarListUrl(): Route {
  return '/list/bars';
}

export function getAuthorRecipesUrl(author: string): Route<`/list/authors/${string}`> {
  return `/list/authors/${slugify(author)}`;
}

export function getBarRecipesUrl(bar: {
  name: string;
  location?: string;
}): Route<`/list/bars/${string}`> {
  return `/list/bars/${slugify(`${bar.name} ${bar.location ?? ''}`)}`;
}

/** Where the data files live on GitHub, for the "Fix it over here!" links. */
const DATA_EDIT_BASE =
  'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data';

export function getRecipeEditUrl(recipe: Recipe) {
  const basePath = `${DATA_EDIT_BASE}/recipes/${recipe.source.type}/${recipe.source.slug}`;

  if (recipe.chapter) {
    const chapterFolder = `${String(recipe.chapter.order).padStart(2, '0')}_${recipe.chapter.name}`;
    return `${basePath}/${encodeURIComponent(chapterFolder)}/${recipe.slug}.json`;
  }

  return `${basePath}/${recipe.slug}.json`;
}

/**
 * Where a category is defined: its own loose file, or — when a taxonomy node
 * defines it — the taxonomy file holding that node.
 */
export function getCategoryEditUrl(
  category: { slug: string },
  taxonomy?: { slug: string },
): string {
  if (taxonomy) return `${DATA_EDIT_BASE}/taxonomies/${taxonomy.slug}.json`;

  return `${DATA_EDIT_BASE}/categories/${category.slug}.json`;
}

export function getIngredientEditUrl(ingredient: { type: string; slug: string }): string {
  return `${DATA_EDIT_BASE}/ingredients/${ingredient.type}/${ingredient.slug}.json`;
}
