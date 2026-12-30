import path from 'node:path';
import { tryConvertVolume } from '@cocktails/conversion';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';
import type { FileCheckInput } from '../../infra/types.ts';

const report = reporterFor('servings');

/**
 * Servings sanity: dividing a recipe's quantities by its servings count must
 * land inside the range a bartender can actually measure.
 *
 * Hard failures:
 * - A per-serving floor of one drop (0.052 ml). The smallest accent any
 *   source in the corpus publishes is a single drop per serving (rinses,
 *   saline, extracts), so an ingredient spread thinner than that means the
 *   servings count is inflated.
 * - A largest-pour floor of 10 ml for recipes measured entirely by volume:
 *   no jiggered recipe pours less than a third of an ounce of anything (the
 *   corpus minimum is 15 ml). Recipes with count or weight rows are exempt —
 *   "1 unit" carries no pour size.
 *
 * Review warning:
 * - A per-serving total over 500 ml reads as a communal batch recorded
 *   without its servings count.
 */

type VolumeUnit = 'ml' | 'tsp' | 'tbsp' | 'oz' | 'cup' | 'dash' | 'drop' | 'spray';

const VOLUME_UNITS = new Set<string>([
  'ml',
  'tsp',
  'tbsp',
  'oz',
  'cup',
  'dash',
  'drop',
  'spray',
]);

/** One drop: the smallest measure a source can publish. */
const DROP_ML = 30 / 576;
/** A third of an ounce: the smallest pour in a fully jiggered recipe. */
const MIN_POUR_ML = 10;
/** Above this per serving, a recipe is a communal bowl, not a glass. */
const BATCH_ML = 500;
/** Tolerance for float drift when an amount lands exactly on a floor. */
const FLOOR_TOLERANCE_ML = 1e-9;

/** A recipe reduced to the fields the servings checks read. */
interface ServingsRecipe {
  name: string;
  servings?: number;
  ingredients: Array<{
    name: string;
    quantity: { amount: number; unit: string };
  }>;
}

/** A batch-sized single serving collected for the servings report. */
export interface BatchSizedServing {
  message: string;
  /** The recipe file, as the per-file pass found it. */
  file: string;
}

function isVolumeUnit(unit: string): unit is VolumeUnit {
  return VOLUME_UNITS.has(unit);
}

/** A quantity in ml, or undefined for count and weight units. */
function getMl(quantity: { amount: number; unit: string }): number | undefined {
  if (!isVolumeUnit(quantity.unit)) return undefined;
  return tryConvertVolume({ amount: quantity.amount, unit: quantity.unit }, 'ml')?.amount;
}

function servingCount(servings: number): string {
  return `${servings} ${servings === 1 ? 'serving' : 'servings'}`;
}

/**
 * Returns a failure per ingredient spread thinner than one drop per serving,
 * plus one when a fully volume-measured recipe's largest pour is under the
 * 10 ml floor.
 */
export function validateServings(recipe: ServingsRecipe): string[] {
  const servings = recipe.servings ?? 1;
  const failures: string[] = [];
  let largestPourMl = 0;
  let largestPourName = '';
  let measuredOnly = true;

  for (const ingredient of recipe.ingredients) {
    const ml = getMl(ingredient.quantity);
    if (ml == null) {
      measuredOnly = false;
      continue;
    }

    const perServingMl = ml / servings;
    if (perServingMl < DROP_ML - FLOOR_TOLERANCE_ML) {
      failures.push(
        `Recipe "${recipe.name}": "${ingredient.name}" (${ingredient.quantity.amount} ${ingredient.quantity.unit} across ${servingCount(servings)}) comes to ${perServingMl.toFixed(3)} ml per serving, under the one-drop floor of ${DROP_ML.toFixed(3)} ml — the servings count or the quantity is likely wrong`,
      );
    }

    if (perServingMl > largestPourMl) {
      largestPourMl = perServingMl;
      largestPourName = ingredient.name;
    }
  }

  if (measuredOnly && largestPourMl > 0 && largestPourMl < MIN_POUR_ML) {
    failures.push(
      `Recipe "${recipe.name}": every ingredient is measured by volume, but the largest pour is "${largestPourName}" at ${largestPourMl.toFixed(1)} ml (${(largestPourMl / 30).toFixed(1)} oz) per serving, under the ${MIN_POUR_ML} ml floor — the servings count is likely wrong`,
    );
  }

  return failures;
}

/**
 * Returns a warning when one serving's total volume is batch-sized — the
 * recipe likely needs the servings count its source states.
 */
export function findBatchSizedServing(recipe: ServingsRecipe): string[] {
  const servings = recipe.servings ?? 1;
  let totalMl = 0;
  let hasVolume = false;

  for (const ingredient of recipe.ingredients) {
    const ml = getMl(ingredient.quantity);
    if (ml == null) continue;
    totalMl += ml;
    hasVolume = true;
  }

  if (!hasVolume || totalMl / servings <= BATCH_ML) return [];

  const perServingOz = totalMl / servings / 30;
  return [
    `Recipe "${recipe.name}" makes ${perServingOz.toFixed(1)} oz per serving — a communal batch, not a single glass. Set "servings" from the source's stated yield if it has one`,
  ];
}

/**
 * Recipe-file pass: fails on per-serving quantities under the floors, and
 * collects batch-sized single servings for the cross-file report.
 */
export function checkServings({ data, file, schemaPath }: FileCheckInput): void {
  if (schemaPath !== 'schemas/recipe.schema.json' || data.ingredients == null) return;

  const servingsRecipe = {
    name: data.name,
    servings: data.servings,
    ingredients: data.ingredients,
  };

  for (const message of validateServings(servingsRecipe)) {
    report.fail(`${message} in ${path.basename(file)}`, file);
  }

  for (const message of findBatchSizedServing(servingsRecipe)) {
    ctx.batchSizedServings.push({ message, file });
  }
}
