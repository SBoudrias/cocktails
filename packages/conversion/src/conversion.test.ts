import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Quantity, tryConvertVolume } from './conversion';

describe('tryConvertVolume', () => {
  it('converts supported quantities to the requested unit', () => {
    expect(tryConvertVolume({ amount: 2, unit: 'tbsp' }, 'ml')).toEqual({
      amount: 30,
      unit: 'ml',
    });
    expect(tryConvertVolume({ amount: 1, unit: 'cup' }, 'oz')).toEqual({
      amount: 8,
      unit: 'oz',
    });
  });

  it('preserves quantity details while converting a range', () => {
    expect(
      tryConvertVolume(
        {
          amount: 0.5,
          maximum: 0.75,
          modifier: 'scant',
          unit: 'oz',
        },
        'ml',
      ),
    ).toEqual({
      amount: 15,
      maximum: 22.5,
      modifier: 'scant',
      unit: 'ml',
    });
  });

  it('returns undefined for non-volume units', () => {
    expect(tryConvertVolume({ amount: 100, unit: 'gram' }, 'oz')).toBeUndefined();
  });

  it('converts tiny volume units', () => {
    expect(tryConvertVolume({ amount: 4, unit: 'dash' }, 'oz')).toEqual({
      amount: 0.125,
      unit: 'oz',
    });
    expect(tryConvertVolume({ amount: 3, unit: 'drop' }, 'oz')?.amount).toBeCloseTo(
      3 / 576,
    );
    expect(tryConvertVolume({ amount: 2, unit: 'spray' }, 'ml')).toEqual({
      amount: 0.375,
      unit: 'ml',
    });
  });
});

describe('tryConvertVolume properties', () => {
  const volumeUnits = [
    'ml',
    'tsp',
    'tbsp',
    'oz',
    'cup',
    'dash',
    'drop',
    'spray',
  ] as const;
  // From a drop to a party punch, as a range: the amount's conversion is
  // the single-quantity case, the maximum's the range case.
  const volume = fc
    .record({
      amount: fc.double({ min: 1e-3, max: 1e5, noNaN: true }),
      spread: fc.double({ min: 0, max: 1e3, noNaN: true }),
      unit: fc.constantFrom(...volumeUnits),
    })
    .map(({ amount, spread, unit }): Quantity => ({
      amount,
      maximum: amount + spread,
      unit,
    }));

  // How far a converted amount drifts from the expected one, relative to its
  // size; a missing amount reads as NaN, which fails every bound.
  const drift = (actual: number | undefined, expected: number | undefined) =>
    Math.abs((actual ?? Number.NaN) - (expected ?? Number.NaN)) /
    Math.abs(expected ?? Number.NaN);

  // Float error stays within a few ulps: a part in a trillion, whatever the
  // magnitude.
  const maxDrift = 1e-12;

  // Invariant: converting is path-independent — going through oz on the way
  // to ml lands on the direct ml amount (and the reverse), so the oz and ml
  // views of a quantity never disagree.
  it('gives the same amount directly or through the other unit', async () => {
    await fc.assert(
      fc.property(volume, (quantity) => {
        const ml = tryConvertVolume(quantity, 'ml');
        const oz = tryConvertVolume(quantity, 'oz');
        const mlViaOz = oz && tryConvertVolume(oz, 'ml');
        const ozViaMl = ml && tryConvertVolume(ml, 'oz');

        expect(drift(mlViaOz?.amount, ml?.amount)).toBeLessThanOrEqual(maxDrift);
        expect(drift(ozViaMl?.amount, oz?.amount)).toBeLessThanOrEqual(maxDrift);
        expect(drift(mlViaOz?.maximum, ml?.maximum)).toBeLessThanOrEqual(maxDrift);
      }),
    );
  });

  // Invariant: a range stays a range — the maximum never drops below the
  // amount after converting, and the modifier rides along untouched.
  it('keeps a range ordered and its modifier', async () => {
    await fc.assert(
      fc.property(volume, fc.constantFrom('ml', 'oz'), (quantity, target) => {
        const converted = tryConvertVolume({ ...quantity, modifier: 'scant' }, target);
        expect(converted?.modifier).toBe('scant');
        expect(converted?.maximum).toBeGreaterThanOrEqual(
          converted?.amount ?? Number.NaN,
        );
      }),
    );
  });
});
