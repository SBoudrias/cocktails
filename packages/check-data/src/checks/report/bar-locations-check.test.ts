import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import {
  barLocations,
  inconsistentBarLocations,
  similarBarNames,
} from './bar-locations-check.ts';

const barFile = (slug: string) => path.join(PACKAGE_ROOT, `data/bars/${slug}.json`);

describe('bar-locations', () => {
  it('fails a spelled-out state and suggests its code', () => {
    const diagnostics = barLocations.check(
      corpusOf({
        bars: [
          {
            filepath: barFile('parity-bar-brooklyn-new-york'),
            data: { name: 'Parity Bar', location: 'Brooklyn, New York' },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/Users/simon.boudrias/.bise/worktrees/cocktails-8c282b7a/check-data-corpus/cocktails/packages/data/data/bars/parity-bar-brooklyn-new-york.json",
          "message": "Bar "Parity Bar" has a non-standard location "Brooklyn, New York" in data/data/bars/parity-bar-brooklyn-new-york.json. Use the 2-letter code instead, e.g. "Brooklyn, NY".",
          "rule": "bar-locations",
          "severity": "error",
        },
      ]
    `);
  });

  it('accepts a city, state code and a city, country', () => {
    const diagnostics = barLocations.check(
      corpusOf({
        bars: [
          { filepath: barFile('a'), data: { name: 'A', location: 'Austin, TX' } },
          { filepath: barFile('b'), data: { name: 'B', location: 'Paris, France' } },
          { filepath: barFile('c'), data: { name: 'C', location: 'Sweden' } },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});

describe('inconsistent-bar-locations', () => {
  it('warns when the same bar is credited at two locations', () => {
    const diagnostics = inconsistentBarLocations.check(
      corpusOf({
        bars: [
          {
            filepath: barFile('parity-bar'),
            data: { name: 'Parity Bar', location: 'Brooklyn, NY' },
          },
        ],
        recipes: [
          {
            filepath: path.join(PACKAGE_ROOT, 'data/recipes/one.json'),
            data: {
              name: 'Recipe',
              attributions: [
                { relation: 'bar', source: 'Parity Bar', location: 'Brooklyn' },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Bar "Parity Bar" is credited with inconsistent locations:
      "Brooklyn, NY" (1 use(s), e.g. data/data/bars/parity-bar.json), "Brooklyn" (1 use(s), e.g. data/data/recipes/one.json)
      Standardize the location across attributions and entity files. If these are genuinely different venues, register the name in the "bar" list of approved-overlaps.json.",
          "rule": "inconsistent-bar-locations",
          "severity": "warn",
        },
      ]
    `);
  });

  it('stays quiet about a name the registry approves', () => {
    const diagnostics = inconsistentBarLocations.check(
      corpusOf({
        bars: [
          {
            filepath: barFile('parity-bar'),
            data: { name: 'Parity Bar', location: 'Brooklyn, NY' },
          },
        ],
        recipes: [
          {
            filepath: path.join(PACKAGE_ROOT, 'data/recipes/one.json'),
            data: {
              name: 'Recipe',
              attributions: [
                { relation: 'bar', source: 'Parity Bar', location: 'Brooklyn' },
              ],
            },
          },
        ],
        approvedOverlaps: { author: [], bar: ['parity bar'], ingredient: [] },
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});

describe('similar-bar-names', () => {
  it('warns when one venue is credited at two precisions', () => {
    const diagnostics = similarBarNames.check(
      corpusOf({
        bars: [
          {
            filepath: barFile('parity-lounge'),
            data: { name: 'Parity Lounge', location: 'Miami, FL' },
          },
          {
            filepath: barFile('parity-lounge-hotel'),
            data: { name: 'Parity Lounge Hotel', location: 'Miami, FL' },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Similar bar names — possible duplicate:
      "Parity Lounge" vs "Parity Lounge Hotel" (adds: hotel)
      Review whether these are the same venue recorded at two precisions. If genuinely different venues, register both names in the "bar" list of approved-overlaps.json.",
          "rule": "similar-bar-names",
          "severity": "warn",
        },
      ]
    `);
  });

  it('stays quiet about a pair the registry approves', () => {
    const diagnostics = similarBarNames.check(
      corpusOf({
        bars: [
          {
            filepath: barFile('parity-lounge'),
            data: { name: 'Parity Lounge', location: 'Miami, FL' },
          },
          {
            filepath: barFile('parity-lounge-hotel'),
            data: { name: 'Parity Lounge Hotel', location: 'Miami, FL' },
          },
        ],
        approvedOverlaps: {
          author: [],
          bar: ['parity lounge', 'parity lounge hotel'],
          ingredient: [],
        },
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
