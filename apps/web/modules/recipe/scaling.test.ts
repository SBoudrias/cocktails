import { describe, it, expect } from 'vitest';
import { scaleQuantity, getOptimalUnit, calculateScaleFactor } from './scaling';

describe('scaling module', () => {
  describe('calculateScaleFactor', () => {
    it('should calculate correct scale factor for normal values', () => {
      expect(calculateScaleFactor(1, 2)).toBe(2);
      expect(calculateScaleFactor(2, 1)).toBe(0.5);
      expect(calculateScaleFactor(4, 8)).toBe(2);
    });

    it('should return 1 for invalid inputs', () => {
      expect(calculateScaleFactor(0, 2)).toBe(1);
      expect(calculateScaleFactor(2, 0)).toBe(1);
      expect(calculateScaleFactor(-1, 2)).toBe(1);
    });
  });

  describe('scaleQuantity', () => {
    it('should scale quantities correctly', () => {
      const quantity = { amount: 2, unit: 'oz' as const };
      const result = scaleQuantity(quantity, 2);

      expect(result.amount).toBe(4);
      expect(result.unit).toBe('oz');
      expect(result.originalAmount).toBe(2);
      expect(result.originalUnit).toBe('oz');
    });

    it('should scale and optimize units', () => {
      const quantity = { amount: 1, unit: 'tbsp' as const };
      const result = scaleQuantity(quantity, 2);

      expect(result.amount).toBe(1);
      expect(result.unit).toBe('oz');
      expect(result.originalAmount).toBe(1);
      expect(result.originalUnit).toBe('tbsp');
    });

    it('should handle fractional scaling', () => {
      const quantity = { amount: 4, unit: 'oz' as const };
      const result = scaleQuantity(quantity, 0.5);

      expect(result.amount).toBe(2);
      expect(result.unit).toBe('oz');
    });

    it('should preserve modifiers and scale both ends of a range', () => {
      expect(
        scaleQuantity(
          {
            amount: 6,
            maximum: 8,
            modifier: 'scant',
            unit: 'unit',
          },
          2,
        ),
      ).toEqual({
        amount: 12,
        maximum: 16,
        modifier: 'scant',
        unit: 'unit',
        originalAmount: 6,
        originalUnit: 'unit',
      });
    });
  });

  describe('getOptimalUnit', () => {
    it('should convert 2 tbsp to 1 oz', () => {
      const result = getOptimalUnit(2, 'tbsp');
      expect(result.amount).toBe(1);
      expect(result.unit).toBe('oz');
    });

    it('should convert 3 tsp to 1 tbsp', () => {
      const result = getOptimalUnit(3, 'tsp');
      expect(result.amount).toBe(1);
      expect(result.unit).toBe('tbsp');
    });

    it('should convert 6 tsp to 1 oz (recursive conversion)', () => {
      const result = getOptimalUnit(6, 'tsp');
      expect(result.amount).toBe(1);
      expect(result.unit).toBe('oz');
    });

    it('should convert 8 oz to 1 cup', () => {
      const result = getOptimalUnit(8, 'oz');
      expect(result.amount).toBe(1);
      expect(result.unit).toBe('cup');
    });

    it('should not convert amounts below threshold', () => {
      const result = getOptimalUnit(1, 'tbsp');
      expect(result.amount).toBe(1);
      expect(result.unit).toBe('tbsp');
    });

    it('steps amounts below the smallest measurable fraction down to a smaller unit', () => {
      // 0.05 oz is a sixteenth of a jigger mark: 0.1 tbsp, still below a
      // quarter tablespoon, lands on 0.3 tsp instead.
      const result = getOptimalUnit(0.05, 'oz');
      expect(result.amount).toBe(0.3);
      expect(result.unit).toBe('tsp');
    });

    it('converts sub-measure cups down to oz (the after-eight bug)', () => {
      // Scaling a 10-serving cup-based batch to 1 serving divides by 10.
      expect(getOptimalUnit(0.05, 'cup')).toEqual({ amount: 0.4, unit: 'oz' });
      expect(getOptimalUnit(0.1, 'cup')).toEqual({ amount: 0.8, unit: 'oz' });
      expect(getOptimalUnit(0.025, 'cup')).toEqual({ amount: 0.2, unit: 'oz' });
      expect(getOptimalUnit(0.15, 'cup')).toEqual({ amount: 1.2, unit: 'oz' });
    });

    it('keeps a quarter cup in cups: the floor of the measuring grid', () => {
      const result = getOptimalUnit(0.25, 'cup');
      expect(result).toEqual({ amount: 0.25, unit: 'cup' });
    });

    it('steps ounces below an eighth down through tablespoons to teaspoons', () => {
      // 0.1 oz is 0.2 tbsp, still below a quarter tablespoon: it lands on
      // 0.6 tsp, the first measurable step.
      expect(getOptimalUnit(0.1, 'oz')).toEqual({ amount: 0.6, unit: 'tsp' });
    });

    it('steps teaspoons below a quarter down to drops', () => {
      expect(getOptimalUnit(0.2, 'tsp')).toEqual({ amount: 19.2, unit: 'drop' });
    });

    it('steps fractional dashes down to drops', () => {
      expect(getOptimalUnit(0.5, 'dash')).toEqual({ amount: 9, unit: 'drop' });
    });

    it('leaves counting units and zero amounts untouched', () => {
      expect(getOptimalUnit(0.05, 'unit')).toEqual({ amount: 0.05, unit: 'unit' });
      expect(getOptimalUnit(0, 'oz')).toEqual({ amount: 0, unit: 'oz' });
    });

    it('should not convert non-optimizable units', () => {
      const result = getOptimalUnit(10, 'dash');
      expect(result.amount).toBe(10);
      expect(result.unit).toBe('dash');
    });

    it('should round to reasonable precision', () => {
      const result = getOptimalUnit(2.666666, 'oz');
      expect(result.amount).toBe(2.67);
      expect(result.unit).toBe('oz');
    });

    it('should handle ml units without conversion', () => {
      const result = getOptimalUnit(100, 'ml');
      expect(result.amount).toBe(100);
      expect(result.unit).toBe('ml');
    });
  });

  describe('edge cases', () => {
    it('should handle zero amounts', () => {
      const quantity = { amount: 0, unit: 'oz' as const };
      const result = scaleQuantity(quantity, 5);

      expect(result.amount).toBe(0);
      expect(result.unit).toBe('oz');
    });

    it('should handle large scale factors', () => {
      const quantity = { amount: 1, unit: 'tsp' as const };
      const result = scaleQuantity(quantity, 50);

      // 50 tsp = 16.67 tbsp = 8.33 oz
      expect(result.amount).toBe(1.04);
      expect(result.unit).toBe('cup');
    });

    it('should handle units that cannot be optimized', () => {
      const quantity = { amount: 5, unit: 'dash' as const };
      const result = scaleQuantity(quantity, 3);

      expect(result.amount).toBe(15);
      expect(result.unit).toBe('dash');
    });
  });
});
