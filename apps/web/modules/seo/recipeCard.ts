import { createHash } from 'node:crypto';
import type { Recipe } from '@cocktails/data';
import {
  glasswareShapes,
  preparationShapes,
  servedOnShapes,
  type Shape,
} from '#/modules/recipe/recipeBadgeShapes.ts';
import type { SocialImage } from './seoMetadata.ts';

/**
 * The per-recipe share card: a recipe page's `og:image` / `twitter:image`
 * (app/recipes/[type]/[source]/[recipe]/page.tsx) and the image of its Recipe
 * structured data, in the three aspect ratios Google's Recipe results ask for.
 *
 * The card is drawn at build time by tools/generate-recipe-cards.ts, which
 * runs before `next build` and writes it to public/recipe-cards. Nothing is
 * committed and no manifest passes between the two: the file name is the
 * content hash of what the card says, computed the same way by the tool and
 * by the page's own `generateMetadata`. A card's URL therefore changes
 * exactly when its drawing would, and any page pointing at a URL has that
 * card in the build — or the build failed.
 *
 * What the card shows is exactly what `recipeCardContent` returns: the name,
 * the source, up to six ingredient lines, and the three badges
 * (preparation, serve, glassware) drawn from the app's own icon geometry.
 * One content, three shapes: the same drawing at 16:9, 4:3 and 1:1.
 */

/**
 * Bump when the drawing changes (layout, colours, a shape edited without the
 * geometry changing). It is hashed into every card's file name, so the build
 * re-draws every card and the pages move to the new URLs.
 */
const TEMPLATE_VERSION = 2;

/**
 * sha256 of the committed face the card is drawn in
 * (tools/recipe-card-font/SpaceGrotesk.ttf): a font swap is a new card, so it
 * is part of the hash. A test pins it, and the generator re-hashes the file it
 * actually loaded, so the two cannot drift silently.
 */
export const CARD_FONT_SHA256 =
  'acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72';

/**
 * The sharp version whose librsvg/pango drew the card. A renderer bump can
 * move pixels without any other input changing, so it is hashed too; a test
 * fails when the installed sharp differs, which is the reminder to re-read
 * the rendering (and bump TEMPLATE_VERSION if the cards moved).
 */
export const CARD_RENDERER = 'sharp@0.35.6';

/**
 * The card's three shapes. Google's Recipe results ask for images "with the
 * following aspect ratios: 16x9, 4x3, and 1x1", at least 50K pixels each — so
 * every recipe draws one card per shape, the same content in three frames.
 * The wide one is the page's `og:image` / `twitter:image` (every link preview
 * expects 1200×630) and the three together are the Recipe JSON-LD `image`.
 */
export const RECIPE_CARD_SHAPES = [
  { ratio: '16x9', width: 1200, height: 630 },
  { ratio: '4x3', width: 1200, height: 900 },
  { ratio: '1x1', width: 1200, height: 1200 },
] as const;

export type RecipeCardShape = (typeof RECIPE_CARD_SHAPES)[number];

/** The wide card: the one `og:image` / `twitter:image` carries. */
export const RECIPE_CARD_WIDE_SHAPE: RecipeCardShape = RECIPE_CARD_SHAPES[0];

/** Where the export serves the cards, relative to the site root. */
export const RECIPE_CARD_DIR = 'recipe-cards';

/** The wordmark the card signs itself with (bottom right). */
export const RECIPE_CARD_SITE = 'indexoti.ca';

/** How many ingredient lines the card lists before it stops counting. */
const MAX_INGREDIENT_LINES = 6;

/** One badge on the card: the caption from the recipe file, the icon drawn for it. */
type RecipeCardBadge = { caption: string; shape: Shape };

/** Everything the card draws — and everything its hash is computed over. */
export type RecipeCardContent = {
  name: string;
  source: string;
  badges: RecipeCardBadge[];
  ingredientLines: string[];
};

/**
 * One ingredient line's worth of a recipe: a recipe file carries `name`, an
 * optional `quantity` and `optional`; the loaded Recipe carries more (the
 * bottle's own categories, refs), which the card does not read. Both fit.
 */
export type RecipeCardIngredient = {
  name: string;
  quantity?: Recipe['ingredients'][number]['quantity'];
  optional?: boolean;
};

/** The recipe fields the card reads; a raw recipe file carries the same shape. */
export type RecipeCardRecipe = Pick<
  Recipe,
  'name' | 'preparation' | 'served_on' | 'glassware'
> & {
  source: { name: string };
  ingredients: readonly RecipeCardIngredient[];
};

/** Units that read as a word and pluralise; abbreviations (`oz`, `tsp`) do not. */
const pluralUnits: Partial<Record<string, string>> = {
  bottle: 'bottles',
  cup: 'cups',
  dash: 'dashes',
  drop: 'drops',
  gram: 'grams',
  part: 'parts',
  pinch: 'pinches',
  spray: 'sprays',
};

/** `1.5 oz `, `4 dashes `: a bare `unit` (an egg, a lime) prints the count alone. */
function quantityPrefix(quantity: NonNullable<RecipeCardIngredient['quantity']>): string {
  const { amount, unit } = quantity;
  if (unit === 'unit') return `${amount} `;
  return `${amount} ${amount === 1 ? unit : (pluralUnits[unit] ?? unit)} `;
}

/** `1.5 oz Light rum`, `4 dashes Angostura bitters (optional)`. */
function ingredientLine(ingredient: RecipeCardIngredient): string {
  const head = ingredient.quantity ? quantityPrefix(ingredient.quantity) : '';
  const tail = ingredient.optional ? ' (optional)' : '';
  return `${head}${ingredient.name}${tail}`.trim();
}

/**
 * What the card says, straight from the recipe file: its name, its source,
 * its first six ingredient lines, and the three badges. Anything the card
 * would draw from a default, rather than from the recipe, is a bug — the
 * badges are looked up by the recipe's own values, which the data schema
 * enumerates.
 */
export function recipeCardContent(recipe: RecipeCardRecipe): RecipeCardContent {
  return {
    name: recipe.name,
    source: recipe.source.name,
    badges: [
      {
        caption: recipe.preparation,
        shape: preparationShapes[recipe.preparation],
      },
      { caption: recipe.served_on, shape: servedOnShapes[recipe.served_on] },
      { caption: recipe.glassware, shape: glasswareShapes[recipe.glassware] },
    ],
    ingredientLines: recipe.ingredients
      .slice(0, MAX_INGREDIENT_LINES)
      .map((ingredient) => ingredientLine(ingredient)),
  };
}

/**
 * The card's content-addressed file name: the hash of everything that decides
 * its pixels — the drawn content (icon geometry included), the shape it is
 * drawn in, the template version, the face and the rasteriser. Eight hex
 * characters, with the generator refusing to write two different cards under
 * one name. The shape is hashed so two ratios of one recipe can never take
 * each other's name.
 */
export function recipeCardFileName(
  content: RecipeCardContent,
  shape: RecipeCardShape,
): string {
  const digest = createHash('sha256')
    .update(
      JSON.stringify({
        content,
        shape: { ratio: shape.ratio, width: shape.width, height: shape.height },
        template: TEMPLATE_VERSION,
        font: CARD_FONT_SHA256,
        renderer: CARD_RENDERER,
      }),
    )
    .digest('hex');
  return `${digest.slice(0, 8)}.jpg`;
}

/**
 * The card's URL path on the site: `/<recipe-cards/<hash>.jpg>`. The leading
 * slash is what `getAbsoluteUrl` concatenates (structured data); the page's
 * metadata drops it, because Next joins an image URL onto `metadataBase`
 * with `path.posix.join` — a leading slash there would drop the deploy
 * preview's `/pr-preview/pr-N` prefix.
 */
export function recipeCardPath(
  content: RecipeCardContent,
  shape: RecipeCardShape,
): string {
  return `/${RECIPE_CARD_DIR}/${recipeCardFileName(content, shape)}`;
}

/**
 * The page's `og:image` / `twitter:image` entry for the wide card: the URL the
 * build wrote it to, the size, and what it shows in words — the name, the
 * source and the three badge captions, which is everything the card prints
 * as text.
 */
export function recipeCardImage(content: RecipeCardContent): SocialImage {
  const [preparation, servedOn, glassware] = content.badges.map((badge) => badge.caption);
  return {
    // Rootless: Next joins it onto metadataBase, which already carries the
    // origin and the preview's /pr-preview/pr-N prefix.
    url: recipeCardPath(content, RECIPE_CARD_WIDE_SHAPE).slice(1),
    width: RECIPE_CARD_WIDE_SHAPE.width,
    height: RECIPE_CARD_WIDE_SHAPE.height,
    alt: `${content.name} — ${content.source}: ${preparation}, ${servedOn}, ${glassware}`,
  };
}
