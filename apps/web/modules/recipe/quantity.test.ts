import { describe, expect, it } from 'vitest';
import { formatQuantity, formatQuantityParts } from './quantity';

describe('formatQuantityParts', () => {
  it('formats imperial fractions and hides the unit label for countable units', () => {
    expect(formatQuantityParts({ amount: 0.75, unit: 'oz' }, 'oz')).toEqual({
      amount: '¾',
      roundedAmount: 0.75,
      maximum: undefined,
      modifier: undefined,
      unit: 'oz',
    });

    expect(formatQuantityParts({ amount: 6, maximum: 8, unit: 'unit' }, 'oz')).toEqual({
      amount: 6,
      roundedAmount: 6,
      maximum: 8,
      modifier: undefined,
      unit: undefined,
    });
  });

  it('converts volume quantities to friendly ml when metric is preferred', () => {
    expect(formatQuantityParts({ amount: 5, unit: 'oz' }, 'ml')).toEqual({
      amount: 150,
      roundedAmount: 150,
      maximum: undefined,
      modifier: undefined,
      unit: 'ml',
    });
  });

  it('keeps counting units unconverted when metric is preferred', () => {
    expect(formatQuantityParts({ amount: 2, unit: 'dash' }, 'ml')).toEqual({
      amount: 2,
      roundedAmount: 2,
      maximum: undefined,
      modifier: undefined,
      unit: 'dash',
    });
  });
});

describe('formatQuantity', () => {
  it('formats imperial, metric, plural cups, modifiers, and ranges', () => {
    expect(formatQuantity({ amount: 5, unit: 'oz' }, 'oz')).toBe('5 oz');
    expect(formatQuantity({ amount: 5, unit: 'oz' }, 'ml')).toBe('150 ml');
    expect(formatQuantity({ amount: 1, unit: 'cup' }, 'oz')).toBe('1 cup');
    expect(formatQuantity({ amount: 1.5, unit: 'cup' }, 'oz')).toBe('1 ½ cups');
    expect(formatQuantity({ amount: 0.5, modifier: 'scant', unit: 'oz' }, 'oz')).toBe(
      'scant ½ oz',
    );
    expect(formatQuantity({ amount: 6, maximum: 8, unit: 'unit' }, 'oz')).toBe('6 to 8');
  });
});
