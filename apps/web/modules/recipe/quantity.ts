import { tryConvertVolume } from '@cocktails/conversion';
import type { RecipeIngredient } from '@cocktails/data';
import { match } from 'ts-pattern';
import type { Unit } from '#/components/Quantity/Selector';
import {
  roundToFriendlyFraction,
  roundToFriendlyMl,
} from '#/modules/recipe/friendly-rounding';

const displayFraction: Record<number, string> = {
  0.125: '⅛',
  0.12: '⅛',
  0.13: '⅛',
  0.17: '⅙',
  0.167: '⅙',
  0.25: '¼',
  0.3: '⅓',
  0.33: '⅓',
  0.37: '⅜',
  0.375: '⅜',
  0.38: '⅜',
  0.5: '½',
  0.62: '⅝',
  0.625: '⅝',
  0.63: '⅝',
  0.66: '⅔',
  0.67: '⅔',
  0.75: '¾',
  0.83: '⅚',
  0.833: '⅚',
  0.87: '⅞',
  0.875: '⅞',
  0.88: '⅞',
};

const unitType: Record<
  RecipeIngredient['quantity']['unit'],
  'imperial' | 'metric' | 'weight' | 'counting'
> = {
  oz: 'imperial',
  tsp: 'imperial',
  tbsp: 'imperial',
  cup: 'imperial',
  unit: 'imperial',
  ml: 'metric',
  gram: 'weight',
  bottle: 'counting',
  dash: 'counting',
  drop: 'counting',
  pinch: 'counting',
  spray: 'counting',
  part: 'counting',
};

// Amounts that sit on a fraction glyph (an eighth of a teaspoon of absinthe)
// render as that fraction. (Ported from #712's inline guards into this
// extracted module.)
function formatSubMeasure(amount: number) {
  const rounded = Math.round(amount * 1000) / 1000;
  return displayFraction[rounded] ?? rounded;
}

/** The amount at the friendly step its unit family lands on. */
function roundToFriendlyStep(
  amount: number,
  unit: RecipeIngredient['quantity']['unit'],
): number {
  return match(unitType[unit])
    .with('imperial', () => roundToFriendlyFraction(amount, unit))
    .with('metric', () => roundToFriendlyMl(amount))
    .with('weight', () => Math.round(amount * 10) / 10)
    .with('counting', () => Math.round(amount))
    .exhaustive();
}

/**
 * An imperial amount reads as its whole units, the fraction glyph it snapped to
 * (¾), or both (1 ½).
 */
function formatImperialAmount(rounded: number): number | string {
  const base = Math.floor(rounded);
  const fraction = Math.round((rounded - base + Number.EPSILON) * 100) / 100;
  if (fraction === 0) {
    return base;
  }
  const glyph = displayFraction[fraction];
  if (glyph == null) {
    return rounded;
  }
  return base > 0 ? `${base} ${glyph}` : glyph;
}

function formatQuantityAmount(
  amount: number,
  unit: RecipeIngredient['quantity']['unit'],
): number | string {
  const rounded = roundToFriendlyStep(amount, unit);
  // A scaled-down amount can fall below the unit's smallest friendly step
  // (a tenth of an egg, a twentieth of a pinch): keep the decimal instead of
  // letting the rounding collapse it to a bare 0.
  if (rounded === 0 && amount > 0) {
    return formatSubMeasure(amount);
  }
  return unitType[unit] === 'imperial' ? formatImperialAmount(rounded) : rounded;
}

function shouldConvertForDisplay(quantity: RecipeIngredient['quantity']) {
  return unitType[quantity.unit] !== 'counting';
}

function resolveDisplayQuantity(
  quantity: RecipeIngredient['quantity'],
  preferredUnit: Unit,
) {
  return match(preferredUnit)
    .with('ml', () =>
      shouldConvertForDisplay(quantity)
        ? (tryConvertVolume(quantity, 'ml') ?? quantity)
        : quantity,
    )
    .with('oz', () =>
      match(quantity)
        .with(
          { unit: 'ml' },
          (metricQuantity) => tryConvertVolume(metricQuantity, 'oz') ?? metricQuantity,
        )
        .otherwise((imperialQuantity) => imperialQuantity),
    )
    .exhaustive();
}

export function formatQuantityParts(
  quantity: RecipeIngredient['quantity'],
  preferredUnit: Unit,
) {
  const { amount, maximum, modifier, unit } = resolveDisplayQuantity(
    quantity,
    preferredUnit,
  );
  const roundedAmount =
    unitType[unit] === 'imperial' ? roundToFriendlyFraction(amount, unit) : amount;

  return {
    amount: formatQuantityAmount(amount, unit),
    roundedAmount,
    maximum: maximum == null ? undefined : formatQuantityAmount(maximum, unit),
    modifier,
    unit: unit === 'unit' ? undefined : unit,
  };
}

/** Formats a recipe quantity as a single prose string (e.g. "5 oz", "150 ml", "1 cup"). */
export function formatQuantity(
  quantity: RecipeIngredient['quantity'],
  preferredUnit: Unit,
): string {
  const { amount, roundedAmount, maximum, modifier, unit } = formatQuantityParts(
    quantity,
    preferredUnit,
  );
  const displayUnit = unit === 'cup' && roundedAmount > 1 ? 'cups' : unit;

  return [
    modifier,
    String(amount),
    maximum == null ? undefined : `to ${maximum}`,
    displayUnit,
  ]
    .filter(Boolean)
    .join(' ');
}
