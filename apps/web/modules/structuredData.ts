import type { Attribution, Category, Recipe, RootIngredient } from '@cocktails/data';
import { match, P } from 'ts-pattern';
import { buildFatWashSteps, getFatWashIngredients } from '#/modules/fatWash';
import { formatInstruction, type Instruction } from '#/modules/instructions';
import {
  buildMilkClarificationSteps,
  formatMilkAmount,
} from '#/modules/milkClarification';
import { formatQuantity } from '#/modules/quantity';
import { formatIngredientName } from '#/modules/technique';
import {
  getCategoryUrl,
  getIngredientUrl,
  getRecipeUrl,
  getSourceUrl,
} from '#/modules/url';

// The site's absolute origin, with the same expressions as app/layout.tsx's
// metadataBase: the deploy root moves with the base path ('' in production,
// where the app sits at the domain root, and /pr-preview/pr-N on PR previews),
// and previews set NEXT_PUBLIC_SITE_ORIGIN to the host they are served from.
// Structured data urls must follow it for the same reason canonical urls do.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://indexoti.ca';

/** The site's name, as every page's structured data spells it. */
export const SITE_NAME = 'Indexotica';

/** A site path as the absolute url structured data must carry. */
export function getAbsoluteUrl(path: string): string {
  return `${siteOrigin}${basePath}${path}`;
}

/**
 * The site organization, emitted as the home page's Organization node and
 * inlined as every recipe's publisher. One @id on every copy so a consumer
 * merges them into a single entity.
 */
function getOrganizationNode() {
  return {
    '@type': 'Organization',
    '@id': getAbsoluteUrl('/#organization'),
    name: SITE_NAME,
    url: getAbsoluteUrl('/'),
    logo: {
      '@type': 'ImageObject',
      url: getAbsoluteUrl('/icons/icon-512.png'),
      width: 512,
      height: 512,
    },
  };
}

/** The site itself, with the search action pointing at the list page that
 * renders `?search=` results. */
export function getWebsiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': getAbsoluteUrl('/#website'),
    name: SITE_NAME,
    url: getAbsoluteUrl('/'),
    publisher: getOrganizationNode(),
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${getAbsoluteUrl('/list/recipes')}?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function getOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    ...getOrganizationNode(),
  };
}

/**
 * One ingredient line: its quantity in the app's default imperial unit, its
 * name as the page renders it (techniques included: "bacon fat–washed
 * Bourbon"), and the optional marker when the data marks it optional.
 */
function formatIngredientLine(ingredient: Recipe['ingredients'][number]): string {
  const quantity = formatQuantity(ingredient.quantity, 'oz');
  const name = formatIngredientName(ingredient);

  return `${quantity} ${name}${ingredient.optional ? ' (optional)' : ''}`;
}

/**
 * Flattens built steps back to text, dropping blank ones: a recipe whose
 * instructions carry a blank line (a spacer before a "Variation:" note in the
 * source) would otherwise emit an empty HowToStep.
 */
function flattenSteps(steps: readonly Instruction[]): string[] {
  return steps
    .map((step) => formatInstruction(step).trim())
    .filter((text) => text.length > 0);
}

/**
 * The preparation steps, in the order the recipe page renders them: the
 * technique prep sections a recipe generates (a fat wash, a milk
 * clarification) around the cocktail's own instructions. A recipe that
 * defines neither gets no `recipeInstructions` at all rather than a step
 * nothing in the data backs.
 */
function getInstructionSteps(recipe: Recipe): string[] {
  const fatWashSteps = getFatWashIngredients(recipe.ingredients).flatMap(
    ({ ingredient, fatWash }) =>
      flattenSteps(
        buildFatWashSteps({
          fatType: fatWash.fat,
          fatPercentage: fatWash.percentage,
          spiritName: ingredient.name,
          method: fatWash.method,
          durationMinutes: fatWash.duration_minutes,
          temperatureC:
            fatWash.method === 'sous-vide' ? fatWash.temperature_c : undefined,
        }),
      ),
  );

  const milkClarificationSteps = (recipe.techniques ?? []).flatMap((technique) =>
    match(technique)
      .with({ technique: 'clarification', method: 'milk' }, (milkClarification) =>
        flattenSteps(
          buildMilkClarificationSteps({
            milkType: milkClarification.milk_type,
            milkAmount: formatMilkAmount(
              milkClarification.quantity,
              milkClarification.milk_type,
              'oz',
            ),
          }),
        ),
      )
      .exhaustive(),
  );

  const ownSteps = (recipe.instructions ?? [])
    .map((step) => step.trim())
    .filter((step) => step.length > 0);

  return [...fatWashSteps, ...ownSteps, ...milkClarificationSteps];
}

/**
 * The recipe's credits as schema.org authors, following what each
 * attribution names: people ('recipe author', 'adapted by') are Persons, a
 * bar is the Organization that served it, and a book attribution is
 * documentation of the recipe rather than an author — it carries no author
 * node.
 */
function getAuthorNodes(attributions: readonly Attribution[]) {
  return attributions.flatMap((attribution) =>
    match(attribution)
      .with({ relation: P.union('recipe author', 'adapted by') }, ({ source }) => [
        { '@type': 'Person', name: source },
      ])
      .with({ relation: 'bar' }, ({ source }) => [
        { '@type': 'Organization', name: source },
      ])
      .with({ relation: 'book' }, () => [])
      .exhaustive(),
  );
}

function formatRecipeYield(servings: number): string {
  return servings === 1 ? '1 serving' : `${servings} servings`;
}

/**
 * The recipe itself: everything here comes from the recipe's own data file.
 * `image` is left out on purpose — the catalog holds no per-recipe photo, and
 * a made-up or generic image would misrepresent the drink.
 */
export function getRecipeJsonLd(recipe: Recipe) {
  const steps = getInstructionSteps(recipe);
  const authors = getAuthorNodes(recipe.attributions);

  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: recipe.name,
    url: getAbsoluteUrl(getRecipeUrl(recipe)),
    recipeIngredient: recipe.ingredients.map(formatIngredientLine),
    ...(steps.length > 0
      ? {
          recipeInstructions: steps.map((text) => ({ '@type': 'HowToStep', text })),
        }
      : {}),
    ...(authors.length > 0 ? { author: authors } : {}),
    ...(recipe.servings == null
      ? {}
      : { recipeYield: formatRecipeYield(recipe.servings) }),
    publisher: getOrganizationNode(),
  };
}

/**
 * The page's place in the site: home, the source the recipe comes from (the
 * book, channel or podcast page — the recipe page's own parent link), and the
 * recipe itself.
 */
export function getRecipeBreadcrumbJsonLd(recipe: Recipe) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      {
        '@type': 'ListItem',
        position: 2,
        name: recipe.source.name,
        item: getAbsoluteUrl(getSourceUrl(recipe.source)),
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: recipe.name,
        item: getAbsoluteUrl(getRecipeUrl(recipe)),
      },
    ],
  };
}

/**
 * A JSON-LD document as the text of its script element. `<` is escaped so a
 * string in the data (a recipe named with a tag in it) can never close the
 * script element early; `\u003c` is the same character to a JSON parser.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replaceAll('<', String.raw`\u003c`);
}

/**
 * A category page as the collection of bottles it is: the category's own
 * node, and the member bottles as an ordered ItemList — one ListItem per
 * bottle the page lists, in the order the page lists them (the most-used
 * first), each pointing at the bottle's own page. The per-bottle recipe
 * counts, ratings and prices stay out: the catalog holds no ratings or
 * prices, and the count is a link badge rather than a rating.
 */
export function getCategoryJsonLd(
  category: Category,
  members: readonly RootIngredient[],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    url: getAbsoluteUrl(getCategoryUrl(category)),
    ...(category.description ? { description: category.description } : {}),
    isPartOf: {
      '@type': 'WebSite',
      '@id': getAbsoluteUrl('/#website'),
      name: SITE_NAME,
      url: getAbsoluteUrl('/'),
    },
    ...(members.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: members.length,
            itemListElement: members.map((member, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: member.name,
              url: getAbsoluteUrl(getIngredientUrl(member)),
            })),
          },
        }),
  };
}

/**
 * The category page's place in the site: the home page and the category
 * itself. The hierarchy card above the member list draws ancestors as a tree
 * rather than a path — a category may name several parents — so no ancestor
 * is a step of a single trail.
 */
export function getCategoryBreadcrumbJsonLd(category: Category) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      {
        '@type': 'ListItem',
        position: 2,
        name: category.name,
        item: getAbsoluteUrl(getCategoryUrl(category)),
      },
    ],
  };
}
