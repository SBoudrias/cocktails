import type { Attribution, Recipe } from '@cocktails/data';
import { match, P } from 'ts-pattern';
import { formatInstruction, type Instruction } from '#/modules/recipe/instructions';
import { formatQuantity } from '#/modules/recipe/quantity';
import { formatIngredientName } from '#/modules/recipe/technique';
import {
  RECIPE_CARD_HEIGHT,
  RECIPE_CARD_WIDTH,
  recipeCardContent,
  recipeCardPath,
} from '#/modules/seo/recipeCard';
import {
  getAbsoluteUrl,
  getOrganizationNode,
  SITE_NAME,
} from '#/modules/structuredData/shared';
import { buildFatWashSteps, getFatWashIngredients } from '#/modules/techniques/fatWash';
import {
  buildMilkClarificationSteps,
  formatMilkAmount,
} from '#/modules/techniques/milkClarification';
import { getRecipeUrl, getSourceUrl } from '#/modules/url';

/**
 * One ingredient line: its quantity in the app's default imperial unit, its
 * name as the page renders it (techniques included: "bacon fat–washed
 * Bourbon"), and the optional marker when the data marks it optional. Shared
 * with the ingredient pages, whose house blends phrase their components the
 * same way (`getIngredientPreparationJsonLd`).
 */
export function formatIngredientLine(ingredient: Recipe['ingredients'][number]): string {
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
 * The recipe's own share card as the node's image: the 1200×630 drawing
 * tools/generate-recipe-cards.ts writes for this recipe before the build, the
 * same file the page's og:image points at. The catalog holds no photo of the
 * drink, and Google's Recipe result requires an image, so the recipe's own
 * card stands in for one rather than a generic site image.
 */
function getRecipeImageNode(recipe: Recipe) {
  return {
    '@type': 'ImageObject',
    url: getAbsoluteUrl(recipeCardPath(recipeCardContent(recipe))),
    width: RECIPE_CARD_WIDTH,
    height: RECIPE_CARD_HEIGHT,
  };
}

/**
 * The recipe itself: everything here comes from the recipe's own data file —
 * the image is the card the build draws from that same file.
 */
export function getRecipeJsonLd(recipe: Recipe) {
  const steps = getInstructionSteps(recipe);
  const authors = getAuthorNodes(recipe.attributions);

  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: recipe.name,
    url: getAbsoluteUrl(getRecipeUrl(recipe)),
    image: getRecipeImageNode(recipe),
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
