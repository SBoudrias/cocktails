import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { areSimilarNames, levenshtein } from './name-similarity';

describe('levenshtein', () => {
  it('returns 0 for identical strings', () => {
    expect(levenshtein('Death Co', 'Death Co')).toBe(0);
    expect(levenshtein('', '')).toBe(0);
  });

  it('counts single insertion', () => {
    expect(levenshtein('Jared', 'Jarred')).toBe(1);
  });

  it('counts single substitution', () => {
    expect(levenshtein('Mariano Licudine', 'Mariano Licuidine')).toBe(1);
  });

  it('counts two edits for Javel Taft vs Javelle Taft', () => {
    expect(levenshtein('Javel Taft', 'Javelle Taft')).toBe(2);
  });

  it('counts two edits for Death Co vs Deatch Co.', () => {
    expect(levenshtein('Death Co', 'Deatch Co.')).toBe(2);
  });

  it('returns high distance for completely different strings', () => {
    expect(levenshtein('John Smith', 'Jane Doe')).toBeGreaterThan(4);
  });
});

describe('areSimilarNames', () => {
  it('detects all known real-world duplicate pairs', () => {
    expect(areSimilarNames('Jared Weigand', 'Jarred Weigand')).toBe(true);
    expect(areSimilarNames('Javel Taft', 'Javelle Taft')).toBe(true);
    expect(areSimilarNames('Mariano Licudine', 'Mariano Licuidine')).toBe(true);
    expect(areSimilarNames('Death Co', 'Deatch Co.')).toBe(true);
  });

  it('is case-insensitive', () => {
    expect(areSimilarNames('jared weigand', 'Jarred Weigand')).toBe(true);
  });

  it('returns false for identical strings', () => {
    expect(areSimilarNames('Jared Weigand', 'Jared Weigand')).toBe(false);
  });

  it('returns false for same string with different casing', () => {
    expect(areSimilarNames('Death Co', 'death co')).toBe(false);
  });

  it('returns false for clearly different names', () => {
    expect(areSimilarNames('John Smith', 'Jane Doe')).toBe(false);
    expect(areSimilarNames('Hemingway', 'Smugglers Cove')).toBe(false);
  });

  it('returns false for very short names (below min length guard)', () => {
    expect(areSimilarNames('Bob', 'Rob')).toBe(false);
    expect(areSimilarNames('Ann', 'Ian')).toBe(false);
  });

  it('returns false when edit distance exceeds threshold', () => {
    expect(areSimilarNames('Giuseppe Gonzalez', 'Abigail Guimaraes')).toBe(false);
  });
});

describe('areSimilarNames properties', () => {
  // A small alphabet makes near-collisions common; 'İ' lowercases to two
  // UTF-16 units, so the lowercased lengths differ from the input lengths.
  const letter = fc.constantFrom('a', 'b', 'c', 'A', 'B', ' ', 'é', 'İ');

  // One edit at a position (wrapped to the name's length): inserting a
  // letter, replacing one, or deleting one.
  const edit = fc.oneof(
    fc
      .tuple(fc.nat(), letter, fc.constantFrom(0, 1))
      .map(([position, char, replaced]) => (name: string) => {
        const at = position % (name.length + 1);
        return name.slice(0, at) + char + name.slice(at + replaced);
      }),
    fc.nat().map((position) => (name: string) => {
      const at = position % (name.length + 1);
      return name.slice(0, at) + name.slice(at + 1);
    }),
  );

  const applyEdits = (name: string, edits: readonly ((name: string) => string)[]) =>
    edits.reduce((current, apply) => apply(current), name);

  // Pairs a name with a copy one to four edits away, so both sides of the
  // distance and length thresholds (4, 8) come up; long names (past the 128-wide scratch
  // buffers) exercise the band's growth.
  const namePair = fc
    .tuple(
      fc.oneof(
        {
          arbitrary: fc.string({ unit: letter, minLength: 3, maxLength: 12 }),
          weight: 4,
        },
        {
          arbitrary: fc.string({ unit: letter, minLength: 120, maxLength: 160 }),
          weight: 1,
        },
      ),
      fc.array(edit, { minLength: 1, maxLength: 4 }),
    )
    .map(([name, edits]) => [name, applyEdits(name, edits)] as const);

  // Invariant: the banded, prefix/suffix-trimmed search is exactly the
  // documented rule on the plain Levenshtein distance — distinct names at
  // least 4 long, at most 2 edits apart and at most a quarter of the longer
  // name changed. The band is an optimization; it must never change a verdict.
  it('agrees with the plain Levenshtein rule', async () => {
    await fc.assert(
      fc.property(namePair, ([a, b]) => {
        const la = a.toLowerCase();
        const lb = b.toLowerCase();
        const distance = levenshtein(la, lb);
        const expected =
          la !== lb &&
          Math.min(la.length, lb.length) >= 4 &&
          distance <= 2 &&
          distance / Math.max(la.length, lb.length) <= 0.25;

        expect(areSimilarNames(a, b)).toBe(expected);
      }),
    );
  });

  // Invariant: similarity is symmetric, so the check-data scans that only
  // visit each pair once (i < j) never miss a pair in the other order.
  it('is symmetric', async () => {
    await fc.assert(
      fc.property(namePair, ([a, b]) => {
        expect(areSimilarNames(a, b)).toBe(areSimilarNames(b, a));
      }),
    );
  });
});
