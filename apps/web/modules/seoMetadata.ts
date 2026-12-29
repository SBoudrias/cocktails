import type {
  Author,
  Bar,
  Category,
  IngredientType,
  Recipe,
  RootIngredient,
  Source,
  Taxonomy,
} from '@cocktails/data';
import type { RecipeStyle } from '@cocktails/data/styles';

/** Brand suffix the root layout's title template appends to every page title. */
const TITLE_SUFFIX = ' | Indexotica';

/** Search results cut a title around 60 characters. */
const TITLE_MAX_LENGTH = 60;

/** What the page's own title has left once the template appends the suffix. */
const TITLE_BUDGET = TITLE_MAX_LENGTH - TITLE_SUFFIX.length;

/** Search results cut a description around 160 characters; keep a margin. */
const DESCRIPTION_MAX_LENGTH = 155;

/** The site's own title: the home page, and the default for untitled pages. */
export const SITE_TITLE = 'Indexotica: Tiki & Cocktails';

/** A social card image, as the openGraph and twitter metadata carry it. */
export type SocialImage = {
  /** Relative to metadataBase, which carries the origin and the basePath. */
  url: string;
  width: number;
  height: number;
  alt: string;
};

/**
 * The brand card every link preview falls back to (tools/generate-share-card.ts,
 * committed as a PNG): 1200×630 is the size the card renderers expect — the
 * summary_large_image twitter card and og:image alike. A recipe page swaps in
 * its own card (modules/recipeCard.ts), drawn at build time from the recipe.
 */
export const SITE_SOCIAL_IMAGE: SocialImage = {
  // Relative to metadataBase, which already carries the origin and the
  // basePath: a leading `/` would be joined onto that pathname again (Next
  // resolves image URLs with path.posix.join), doubling the preview's
  // /pr-preview/pr-N prefix.
  url: 'share-card.png',
  width: 1200,
  height: 630,
  alt: 'Indexotica: Tiki & Cocktails',
};

/**
 * The openGraph and twitter metadata for a page's social image. Next replaces
 * a parent's metadata objects wholesale rather than merging their fields, so
 * a page that overrides the image restates these too — one factory keeps the
 * two in step.
 */
export function socialMetadata(images: SocialImage[]) {
  return {
    openGraph: {
      siteName: 'Indexotica',
      type: 'website' as const,
      locale: 'en_US',
      // './' resolves against the page's own route, so each page's og:url is
      // its canonical URL (`alternates.canonical` in the layout).
      url: './',
      images,
    },
    // The wide card, for the wide art the site ships: a `summary` card would
    // show the 1200×630 card as a thumbnail beside the text.
    twitter: { card: 'summary_large_image' as const, images },
  };
}

/** The root layout's `title.template`, so child pages leave the brand out. */
export const TITLE_TEMPLATE = `%s${TITLE_SUFFIX}`;

/**
 * Cuts text to `maxLength`, ellipsis included: at the last sentence it ends
 * (when that keeps most of the text), else at a word boundary.
 */
export function clip(text: string, maxLength = DESCRIPTION_MAX_LENGTH): string {
  if (text.length <= maxLength) return text;

  const cut = text.slice(0, maxLength - 1);
  const sentenceEnd = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('! '),
    cut.lastIndexOf('? '),
  );
  if (sentenceEnd > maxLength / 2) return cut.slice(0, sentenceEnd + 1);

  const boundary = cut.lastIndexOf(' ');
  const kept = (boundary > 0 ? cut.slice(0, boundary) : cut).replace(/[\s,;:.]+$/u, '');

  return `${kept}…`;
}

/**
 * Joins the parts with a middle dot, dropping trailing parts (then cutting the
 * first, as a last resort) so the page title fits its budget: the root
 * layout's template adds the brand to it.
 */
export function pageTitle(...parts: string[]): string {
  const kept = [...parts];

  while (kept.length > 1) {
    const joined = kept.join(' · ');
    if (joined.length <= TITLE_BUDGET) return joined;
    kept.pop();
  }

  const [first = ''] = kept;
  return clip(first, TITLE_BUDGET);
}

/** `1 bottle`, `2 bottles`. */
function count(amount: number, singular: string, plural = `${singular}s`): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

function upperFirst(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** Capitalizes the first letter and ends the sentence with a period. */
function sentence(text: string): string {
  const trimmed = upperFirst(text.trim());

  return /[.!?…]$/u.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Adds the trailing clauses that still fit the budget, so a description never
 * ends up cut while a shorter set of facts would have fit whole.
 */
function withClauses(head: string, clauses: string[]): string {
  let text = head;

  for (const clause of clauses) {
    if (text.length + clause.length > DESCRIPTION_MAX_LENGTH - 1) continue;
    text += clause;
  }

  return clip(`${text}.`);
}

/**
 * The source's name up to its subtitle: `Death & Co: Modern Classic
 * Cocktails` reads as `Death & Co` in a title or a description.
 */
function shortSourceName(source: Source): string {
  const [short = source.name] = source.name.split(':');
  return short.trim() || source.name;
}

/** `Death & Co, New York City`: bars share names across cities. */
export function formatBarName(bar: Bar): string {
  return `${bar.name}${bar.location ? `, ${bar.location}` : ''}`;
}

/** The visible page titles: the brand comes from the layout's template. */
export function recipeTitle(recipe: Recipe): string {
  const full = `${recipe.name} · ${recipe.source.name}`;
  if (full.length <= TITLE_BUDGET) return full;

  return pageTitle(recipe.name, shortSourceName(recipe.source));
}

export function ingredientTitle(ingredient: RootIngredient): string {
  return pageTitle(upperFirst(ingredient.name), 'Cocktail recipes');
}

export function categoryTitle(category: Category): string {
  return pageTitle(category.name, 'Bottles & recipes');
}

export function authorTitle(author: Author): string {
  return pageTitle(`Recipes by ${author.name}`);
}

export function barTitle(bar: Bar): string {
  return pageTitle(`Recipes from ${formatBarName(bar)}`);
}

export function sourceTitle(source: Source): string {
  return pageTitle(source.name, upperFirst(sourceKind(source.type)));
}

export function taxonomyTitle(taxonomy: Taxonomy): string {
  return pageTitle(taxonomy.name, 'Taxonomy');
}

export function styleTitle(style: RecipeStyle): string {
  return pageTitle(style.name, 'Cocktail style');
}

const sourceKinds: Record<Source['type'], string> = {
  book: 'book',
  'youtube-channel': 'YouTube channel',
  podcast: 'podcast',
};

function sourceKind(type: Source['type']): string {
  return sourceKinds[type];
}

const preparationLabels: Record<Recipe['preparation'], string | undefined> = {
  built: 'Built',
  shaken: 'Shaken',
  stirred: 'Stirred',
  blended: 'Blended',
  'flash blended': 'Flash blended',
  swizzled: 'Swizzled',
  other: undefined,
};

/** How a recipe is served, or undefined when its preparation says it. */
const servingPhrases: Record<Recipe['served_on'], string | undefined> = {
  'big rock': 'on a big rock',
  up: 'up',
  blended: undefined,
  'crushed ice': 'over crushed ice',
  'ice cubes': 'over ice cubes',
  warm: 'warm',
};

/** `Stirred, served up.`: how the drink is mixed and served. */
function methodSentence(recipe: Recipe): string | undefined {
  const preparation = preparationLabels[recipe.preparation];
  const serving = servingPhrases[recipe.served_on];

  if (preparation && serving) return `${preparation}, served ${serving}.`;
  if (preparation) return `${preparation}.`;
  if (serving) return `Served ${serving}.`;
  return undefined;
}

/**
 * The first few ingredients, with the rest counted: a recipe pasting every
 * bottle runs to 200 characters and more. Falls back to fewer ingredients,
 * then to an ellipsis, when the names alone overrun the budget, and adds how
 * the drink is mixed and served when the ingredients leave room.
 */
export function recipeDescription(recipe: Recipe): string {
  const names = recipe.ingredients.map((ingredient) => ingredient.name);
  const lead = `${recipe.name} cocktail recipe from ${recipe.source.name}`;
  const method = methodSentence(recipe);

  for (let listed = Math.min(3, names.length); listed > 0; listed -= 1) {
    const rest = names.length - listed;
    const text = `${lead}: ${names.slice(0, listed).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}.`;
    if (method && text.length + method.length + 1 <= DESCRIPTION_MAX_LENGTH) {
      return `${text} ${method}`;
    }
    if (text.length <= DESCRIPTION_MAX_LENGTH) return text;
  }

  return clip(`${lead}.`);
}

type IngredientFacts = {
  /** Cocktail recipes the bottle appears in. */
  recipeCount: number;
  /** One of those recipes, named to show the bottle in use. */
  exampleRecipe?: Recipe;
  /** Bottles of the same categories that can stand in for it. */
  substituteCount: number;
};

const typeLabels: Record<IngredientType, string> = {
  beer: 'beer',
  bitter: 'bitters',
  emulsifier: 'emulsifier',
  fruit: 'fruit',
  juice: 'juice',
  liqueur: 'liqueur',
  'non-alcoholic': 'non-alcoholic ingredient',
  other: 'ingredient',
  puree: 'fruit purée',
  soda: 'soda',
  spice: 'spice',
  spirit: 'spirit',
  syrup: 'syrup',
  tincture: 'tincture',
  wine: 'wine',
};

/** `a fruit`, `an emulsifier`: a type name with its indefinite article. */
function article(noun: string): string {
  return `${/^[aeiou]/iu.test(noun) ? 'an' : 'a'} ${noun}`;
}

export function ingredientDescription(
  ingredient: RootIngredient,
  { recipeCount, exampleRecipe, substituteCount }: IngredientFacts,
): string {
  const uses =
    recipeCount === 0
      ? 'no cocktail recipe uses it yet'
      : `${count(recipeCount, 'cocktail recipe')} ${recipeCount === 1 ? 'uses' : 'use'} it`;
  const example = exampleRecipe
    ? `, such as the ${exampleRecipe.name} from ${shortSourceName(exampleRecipe.source)}`
    : '';
  const substitutes =
    substituteCount > 0 ? `, and ${count(substituteCount, 'bottle')} can substitute` : '';

  if (ingredient.description) {
    return withClauses(`${sentence(ingredient.description)} ${upperFirst(uses)}`, [
      example,
      substitutes,
    ]);
  }

  const families = ingredient.categories.slice(0, 2).map((category) => category.name);
  const type = typeLabels[ingredient.type];
  const family = families.length > 0 ? families.join(', ') : article(type);

  if (recipeCount === 0) {
    return withClauses(
      `${ingredient.name} — ${family} in the Indexotica ingredient catalog: no cocktail recipe uses it yet`,
      [substitutes],
    );
  }

  return withClauses(`${ingredient.name} — ${family}: ${uses}`, [example, substitutes]);
}

type CategoryFacts = {
  /** Bottles the category classifies, its children's included. */
  bottles: RootIngredient[];
  /** Cocktail recipes using any of those bottles or the category itself. */
  recipeCount: number;
};

export function categoryDescription(
  category: Category,
  { bottles, recipeCount }: CategoryFacts,
): string {
  const names = bottles.map((bottle) => bottle.name);
  const listed =
    names.length > 0
      ? ` (${names.slice(0, 2).join(', ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''})`
      : '';
  const uses =
    recipeCount === 0
      ? 'no cocktail recipe uses it yet'
      : `used in ${count(recipeCount, 'cocktail recipe')}`;
  const bare =
    names.length === 0
      ? recipeCount === 0
        ? 'no bottle in the Indexotica catalog yet, and no cocktail recipe calls for it'
        : `no bottle in the Indexotica catalog yet, but ${count(recipeCount, 'cocktail recipe')} ${recipeCount === 1 ? 'calls' : 'call'} for it`
      : `${count(names.length, 'bottle')} in the Indexotica catalog, ${uses}`;
  const facts =
    names.length === 0
      ? bare
      : `${count(names.length, 'bottle')} in the Indexotica catalog${listed}, ${uses}`;

  if (!category.description) {
    const full = `${category.name} — ${facts}.`;
    return full.length <= DESCRIPTION_MAX_LENGTH
      ? full
      : clip(`${category.name} — ${bare}.`);
  }

  const lead = sentence(category.description);
  const combined = `${lead} ${upperFirst(facts)}.`;
  return combined.length <= DESCRIPTION_MAX_LENGTH ? combined : clip(lead);
}

export function authorDescription(author: Author, recipes: Recipe[]): string {
  const sources = [
    ...new Set(recipes.map((recipe) => shortSourceName(recipe.source))),
  ].slice(0, 2);
  const from = sources.length > 0 ? ` from ${sources.join(', ')}` : '';
  const bio = author.description?.replace(/\.$/u, '');
  const bars = [
    ...new Set(
      (author.bars ?? [])
        .map((bar) => bar.name)
        .filter(
          (name) => name !== author.name && !bio?.includes(name) && !from.includes(name),
        ),
    ),
  ];
  const tail =
    bars.length > 0 ? `, known for work at ${bars.slice(0, 2).join(' and ')}` : '';

  return clip(
    `Cocktail recipes created or adapted by ${author.name}${bio ? `, ${bio}` : ''}: ${count(recipes.length, 'cocktail recipe')}${from}${tail}.`,
  );
}

export function barDescription(bar: Bar, recipes: Recipe[]): string {
  const where = formatBarName(bar);
  const counted = count(recipes.length, 'cocktail recipe');

  // A bar's own line takes the room its count would: the entity files that
  // carry a description say more than the count does.
  if (bar.description) {
    return clip(
      `${where} — ${sentence(bar.description)} ${upperFirst(counted)} on Indexotica.`,
    );
  }

  return clip(
    `${where}: ${counted} attributed to this bar, with the ingredients each drink calls for.`,
  );
}

export function sourceDescription(source: Source): string {
  return clip(
    `${source.name} — ${count(source.recipeAmount, 'cocktail recipe')} indexed from this ${sourceKind(source.type)}. ${sentence(source.description)}`,
  );
}

export function taxonomyDescription(taxonomy: Taxonomy): string {
  if (taxonomy.description) return clip(sentence(taxonomy.description));

  return clip(
    `${taxonomy.name} — a classification of ${count(taxonomy.nodes.length, 'category', 'categories')} in the catalog.`,
  );
}

export function styleDescription(style: RecipeStyle, recipeCount: number): string {
  return clip(
    `${sentence(style.description)} ${count(recipeCount, 'cocktail recipe')} in the ${style.name} style on Indexotica.`,
  );
}
