import type { RecipeIngredient } from '@cocktails/data';

type QuantityUnit = RecipeIngredient['quantity']['unit'];

type ScaledQuantity = {
  amount: number;
  maximum?: number;
  modifier?: RecipeIngredient['quantity']['modifier'];
  unit: QuantityUnit;
  originalAmount: number;
  originalUnit: QuantityUnit;
};

type UpwardConversion = {
  to: 'tbsp' | 'oz' | 'cup';
  factor: number;
  threshold: number;
};

type DownwardConversion = {
  to: 'oz' | 'tbsp' | 'tsp' | 'drop';
  factor: number;
  floor: number;
};

// Unit conversion constants for optimization
const IMPERIAL_CONVERSIONS: Partial<Record<QuantityUnit, UpwardConversion>> = {
  tsp: { to: 'tbsp', factor: 1 / 3, threshold: 3 },
  tbsp: { to: 'oz', factor: 1 / 2, threshold: 2 },
  oz: { to: 'cup', factor: 1 / 8, threshold: 8 },
};

// Scaling a batch down can leave an amount below the smallest measure anyone
// pours in the source unit (a tenth of a cup). Step it down to the unit where
// it stays measurable: 0.05 cup reads as 0.4 oz, a tenth of a tsp as 10 drops.
// Floors are the display grid's smallest step (¼ cup, ⅛ oz, ¼ tsp…); dashes
// convert to drops below one whole dash.
const SMALL_MEASURE_CONVERSIONS: Partial<Record<QuantityUnit, DownwardConversion>> = {
  cup: { to: 'oz', factor: 8, floor: 0.25 },
  oz: { to: 'tbsp', factor: 2, floor: 0.125 },
  tbsp: { to: 'tsp', factor: 3, floor: 0.25 },
  tsp: { to: 'drop', factor: 96, floor: 0.25 },
  dash: { to: 'drop', factor: 18, floor: 1 },
};

const roundToHundredth = (amount: number) => Math.round(amount * 100) / 100;

/**
 * Scales a quantity by the given scale factor
 */
export function scaleQuantity(
  quantity: RecipeIngredient['quantity'],
  scaleFactor: number,
): ScaledQuantity {
  const scaledAmount = quantity.amount * scaleFactor;
  if (quantity.maximum != null) {
    return {
      amount: Math.round(scaledAmount * 100) / 100,
      maximum: Math.round(quantity.maximum * scaleFactor * 100) / 100,
      modifier: quantity.modifier,
      unit: quantity.unit,
      originalAmount: quantity.amount,
      originalUnit: quantity.unit,
    };
  }

  const optimized = getOptimalUnit(scaledAmount, quantity.unit);

  return {
    amount: optimized.amount,
    modifier: quantity.modifier,
    unit: optimized.unit,
    originalAmount: quantity.amount,
    originalUnit: quantity.unit,
  };
}

/**
 * Converts quantities to the largest reasonable unit
 * For example: 2 tbsp becomes 1 oz, 3 tsp becomes 1 tbsp, and — when
 * scaling a batch down — a fifth of a cup becomes 1.6 oz
 */
export function getOptimalUnit(
  amount: number,
  unit: RecipeIngredient['quantity']['unit'],
): { amount: number; unit: RecipeIngredient['quantity']['unit'] } {
  if (amount <= 0) {
    return { amount, unit };
  }

  const smallMeasure = SMALL_MEASURE_CONVERSIONS[unit];

  if (smallMeasure != null && amount < smallMeasure.floor) {
    const converted = amount * smallMeasure.factor;

    // Recursively step further down: 0.05 oz goes tbsp → tsp → 4.8 drops,
    // not oz → 0.1 tbsp where it would stall below the next floor.
    return getOptimalUnit(roundToHundredth(converted), smallMeasure.to);
  }

  // Don't optimize very small amounts or non-convertible units
  if (amount < 0.1 || !shouldOptimizeUnit(unit)) {
    return { amount: roundToHundredth(amount), unit };
  }

  const conversion = IMPERIAL_CONVERSIONS[unit];

  if (conversion && amount >= conversion.threshold) {
    const convertedAmount = amount * conversion.factor;
    // Round to reasonable precision
    const roundedAmount = Math.round(convertedAmount * 100) / 100;

    // Recursively check if we can optimize further
    return getOptimalUnit(roundedAmount, conversion.to);
  }

  // Round to reasonable precision for display
  return {
    amount: Math.round(amount * 100) / 100,
    unit,
  };
}

/**
 * Determines if a unit can be optimized to a larger unit
 */
function shouldOptimizeUnit(
  unit: RecipeIngredient['quantity']['unit'],
): unit is keyof typeof IMPERIAL_CONVERSIONS {
  return unit in IMPERIAL_CONVERSIONS;
}

/**
 * Calculates the scale factor from current servings to target servings
 */
export function calculateScaleFactor(
  currentServings: number,
  targetServings: number,
): number {
  if (currentServings <= 0 || targetServings <= 0) {
    return 1;
  }
  return targetServings / currentServings;
}
