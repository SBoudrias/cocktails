import { describe, expect, it } from 'vitest';
import type { TaxonomyLike } from './taxonomies/taxonomy-file.ts';
import {
  findTaxonomyParityProblems,
  parseTaxonomyParityExemptions,
  validateTaxonomyParityExemptions,
  type ParityBottleLike,
  type TaxonomyParityExemptions,
} from './taxonomy-parity.ts';

const smugglersCove: TaxonomyLike = {
  slug: 'smugglers-cove',
  name: "Smuggler's Cove",
  covers: ['Rum'],
  nodes: [
    { name: 'Blended aged rum (Jamaica)', parents: ['Rum'] },
    { name: 'Black blended overproof rum', parents: ['Rum'] },
  ],
};

const minimalistTiki: TaxonomyLike = {
  slug: 'minimalist-tiki',
  name: 'Minimalist Tiki',
  covers: ['Rum'],
  nodes: [
    { name: 'Jamaican rum (moderately aged)', parents: ['Rum'] },
    { name: 'Demerara rum (151 proof)', parents: ['Rum'] },
  ],
};

const ginTaxonomy: TaxonomyLike = {
  slug: 'gin',
  name: 'Gin',
  covers: ['Gin'],
  nodes: [{ name: 'London dry gin', parents: ['Gin'] }],
};

const whiskeyA: TaxonomyLike = {
  slug: 'whiskey-a',
  name: 'Whiskey A',
  covers: ['Whiskey'],
  nodes: [{ name: 'Bourbon', parents: ['Whiskey'] }],
};

const whiskeyB: TaxonomyLike = {
  slug: 'whiskey-b',
  name: 'Whiskey B',
  covers: ['Whiskey'],
  nodes: [{ name: 'American straight whiskey', parents: ['Whiskey'] }],
};

const bottle = (
  name: string,
  fileSlug: string,
  categories?: readonly string[],
): ParityBottleLike => ({
  name,
  fileSlug,
  filepath: `data/ingredients/spirit/${fileSlug}.json`,
  categories,
});

describe('parseTaxonomyParityExemptions', () => {
  it('accepts a valid registry object', () => {
    const parsed = parseTaxonomyParityExemptions({
      'minimalist-tiki': {
        'planteray-oftd': 'Listed as a bonus rum outside the nine styles.',
      },
    });
    expect(parsed).toEqual({
      ok: true,
      exemptions: {
        'minimalist-tiki': {
          'planteray-oftd': 'Listed as a bonus rum outside the nine styles.',
        },
      },
    });
  });

  it('rejects non-object top-level values', () => {
    const parsed = parseTaxonomyParityExemptions([]);
    expect(parsed.ok).toBe(false);
  });

  it('rejects non-object taxonomy entries', () => {
    const parsed = parseTaxonomyParityExemptions({ 'minimalist-tiki': ['oftd'] });
    expect(parsed.ok).toBe(false);
  });

  it('rejects non-string reasons', () => {
    const parsed = parseTaxonomyParityExemptions({
      'minimalist-tiki': { 'planteray-oftd': 42 },
    });
    expect(parsed.ok).toBe(false);
  });
});

describe('findTaxonomyParityProblems', () => {
  it('accepts bottles carrying a category from both sibling taxonomies', () => {
    const bottles = [
      bottle('Appleton 8', 'appleton-8', [
        'Blended aged rum (Jamaica)',
        'Jamaican rum (moderately aged)',
      ]),
    ];
    expect(
      findTaxonomyParityProblems([smugglersCove, minimalistTiki], bottles, {}),
    ).toEqual([]);
  });

  it('leaves bottles on loose categories outside any taxonomy alone', () => {
    const bottles = [
      bottle('Malibu', 'malibu', ['Coconut rum']),
      bottle('Plain Sugar', 'plain-sugar'),
    ];
    expect(
      findTaxonomyParityProblems([smugglersCove, minimalistTiki], bottles, {}),
    ).toEqual([]);
  });

  it('leaves bottles in a taxonomy with no sibling alone', () => {
    const bottles = [bottle('Beefeater', 'beefeater', ['London dry gin'])];
    expect(
      findTaxonomyParityProblems(
        [smugglersCove, minimalistTiki, ginTaxonomy],
        bottles,
        {},
      ),
    ).toEqual([]);
  });

  it('fails when a bottle carries Smuggler’s Cove but no Minimalist Tiki category', () => {
    const bottles = [bottle('Appleton 8', 'appleton-8', ['Blended aged rum (Jamaica)'])];
    const [problem] = findTaxonomyParityProblems(
      [smugglersCove, minimalistTiki],
      bottles,
      {},
    );
    expect(problem).toMatchInlineSnapshot(
      `"Bottle "Appleton 8" (data/ingredients/spirit/appleton-8.json) carries Smuggler's Cove categories but no Minimalist Tiki category: add a Minimalist Tiki category, or if it genuinely fits none, exempt "appleton-8" with a one-line reason under "minimalist-tiki" in packages/data/taxonomy-parity-exemptions.json"`,
    );
  });

  it('is symmetric: fails when a bottle carries Minimalist Tiki but no Smuggler’s Cove category', () => {
    const bottles = [
      bottle('Appleton 8', 'appleton-8', ['Jamaican rum (moderately aged)']),
    ];
    const [problem] = findTaxonomyParityProblems(
      [smugglersCove, minimalistTiki],
      bottles,
      {},
    );
    expect(problem).toMatchInlineSnapshot(
      `"Bottle "Appleton 8" (data/ingredients/spirit/appleton-8.json) carries Minimalist Tiki categories but no Smuggler's Cove category: add a Smuggler's Cove category, or if it genuinely fits none, exempt "appleton-8" with a one-line reason under "smugglers-cove" in packages/data/taxonomy-parity-exemptions.json"`,
    );
  });

  it('works generically for any two taxonomies sharing a cover', () => {
    const bottles = [bottle('Buffalo Trace', 'buffalo-trace', ['Bourbon'])];
    const [problem] = findTaxonomyParityProblems([whiskeyA, whiskeyB], bottles, {});
    expect(problem).toMatchInlineSnapshot(
      `"Bottle "Buffalo Trace" (data/ingredients/spirit/buffalo-trace.json) carries Whiskey A categories but no Whiskey B category: add a Whiskey B category, or if it genuinely fits none, exempt "buffalo-trace" with a one-line reason under "whiskey-b" in packages/data/taxonomy-parity-exemptions.json"`,
    );
  });

  it('suppresses failure when the bottle is exempted with a non-empty reason for that taxonomy', () => {
    const bottles = [
      bottle('Planteray OFTD', 'planteray-oftd', ['Black blended overproof rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': {
        'planteray-oftd': 'Listed as a bonus rum outside the nine styles.',
      },
    };
    expect(
      findTaxonomyParityProblems([smugglersCove, minimalistTiki], bottles, exemptions),
    ).toEqual([]);
  });

  it('does not suppress failure when the exemption reason is blank', () => {
    const bottles = [
      bottle('Planteray OFTD', 'planteray-oftd', ['Black blended overproof rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': { 'planteray-oftd': '   ' },
    };
    expect(
      findTaxonomyParityProblems([smugglersCove, minimalistTiki], bottles, exemptions),
    ).toHaveLength(1);
  });

  it('scopes exemptions per taxonomy so exempting one sibling still checks another', () => {
    const thirdRumTaxonomy: TaxonomyLike = {
      slug: 'third-rum',
      name: 'Third Rum',
      covers: ['Rum'],
      nodes: [{ name: 'Overproof dark blend', parents: ['Rum'] }],
    };
    const bottles = [
      bottle('Planteray OFTD', 'planteray-oftd', ['Black blended overproof rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': {
        'planteray-oftd': 'Listed as a bonus rum outside the nine styles.',
      },
    };
    const problems = findTaxonomyParityProblems(
      [smugglersCove, minimalistTiki, thirdRumTaxonomy],
      bottles,
      exemptions,
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('Third Rum');
  });

  it('recognizes bottles filed under a loose subcategory whose parent is a taxonomy node', () => {
    const looseCategories = [
      {
        name: 'Blended aged rum (Jamaica, high ester)',
        parents: ['Blended aged rum (Jamaica)'],
      },
    ];
    const untagged = [
      bottle('Wray & Nephew', 'wray-and-nephew', [
        'Blended aged rum (Jamaica, high ester)',
      ]),
    ];
    const problems = findTaxonomyParityProblems(
      [smugglersCove, minimalistTiki],
      untagged,
      {},
      looseCategories,
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('Wray & Nephew');
    expect(problems[0]).toContain('Minimalist Tiki');

    const tagged = [
      bottle('Wray & Nephew', 'wray-and-nephew', [
        'Blended aged rum (Jamaica, high ester)',
        'Jamaican rum (moderately aged)',
      ]),
    ];
    expect(
      findTaxonomyParityProblems(
        [smugglersCove, minimalistTiki],
        tagged,
        {},
        looseCategories,
      ),
    ).toEqual([]);
  });

  it('handles parent cycles in loose categories without looping', () => {
    const cyclicCategories = [
      { name: 'Cycle A', parents: ['Cycle B'] },
      { name: 'Cycle B', parents: ['Cycle A'] },
    ];
    const bottles = [bottle('Mystery Rum', 'mystery-rum', ['Cycle A'])];
    expect(
      findTaxonomyParityProblems(
        [smugglersCove, minimalistTiki],
        bottles,
        {},
        cyclicCategories,
      ),
    ).toEqual([]);
  });

  it('does not treat Object.prototype keys as exemptions', () => {
    const bottles = [
      bottle('Constructor Rum', 'constructor', ['Blended aged rum (Jamaica)']),
    ];
    expect(
      findTaxonomyParityProblems([smugglersCove, minimalistTiki], bottles, {
        'minimalist-tiki': {},
      }),
    ).toHaveLength(1);
  });
});

describe('validateTaxonomyParityExemptions', () => {
  const taxonomies = [smugglersCove, minimalistTiki, ginTaxonomy];

  it('accepts a clean exemption registry', () => {
    const bottles = [
      bottle('Planteray OFTD', 'planteray-oftd', ['Black blended overproof rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': {
        'planteray-oftd': 'Listed as a bonus rum outside the nine styles.',
      },
    };
    expect(validateTaxonomyParityExemptions(exemptions, taxonomies, bottles)).toEqual([]);
  });

  it('warns on unknown taxonomy slugs and non-normalized keys', () => {
    const exemptions: TaxonomyParityExemptions = {
      'Minimalist Tiki': {},
      'unknown-tax': {},
    };
    const warnings = validateTaxonomyParityExemptions(exemptions, taxonomies, []);
    expect(warnings).toContain(
      'Taxonomy parity exemption key "Minimalist Tiki" is not normalized; use "minimalist-tiki"',
    );
    expect(warnings).toContain(
      'Taxonomy parity exemption key "unknown-tax" does not match any known taxonomy slug',
    );
  });

  it('warns on non-normalized bottle slugs, empty reasons, and multi-line reasons', () => {
    const bottles = [
      bottle('Planteray OFTD', 'planteray-oftd', ['Black blended overproof rum']),
      bottle('Don Q 151', 'don-q-151', ['Black blended overproof rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': {
        'Planteray OFTD': 'Not in the nine styles.',
        'planteray-oftd': '   ',
        'don-q-151': 'Line one\nLine two',
      },
    };
    const warnings = validateTaxonomyParityExemptions(exemptions, taxonomies, bottles);
    expect(warnings).toContain(
      'Taxonomy parity exemption "minimalist-tiki" → "Planteray OFTD" is not normalized; use "planteray-oftd"',
    );
    expect(warnings).toContain(
      'Taxonomy parity exemption "minimalist-tiki" → "planteray-oftd" has an empty reason: add a one-line reason explaining why the bottle fits none of Minimalist Tiki',
    );
    expect(warnings).toContain(
      'Taxonomy parity exemption "minimalist-tiki" → "don-q-151" has a multi-line reason: keep it to a single line',
    );
  });

  it('warns on missing bottles, bottles that now carry the taxonomy, and loose-only bottles', () => {
    const bottles = [
      bottle('Appleton 8', 'appleton-8', [
        'Blended aged rum (Jamaica)',
        'Jamaican rum (moderately aged)',
      ]),
      bottle('Malibu', 'malibu', ['Coconut rum']),
    ];
    const exemptions: TaxonomyParityExemptions = {
      'minimalist-tiki': {
        'deleted-bottle': 'Gone.',
        'appleton-8': 'Already tagged.',
        malibu: 'Loose category only.',
      },
    };
    const warnings = validateTaxonomyParityExemptions(exemptions, taxonomies, bottles);
    expect(warnings).toContain(
      'Taxonomy parity exemption "minimalist-tiki" → "deleted-bottle" does not match any known ingredient file slug',
    );
    expect(warnings).toContain(
      'Stale taxonomy parity exemption "minimalist-tiki" → "appleton-8": bottle now carries a Minimalist Tiki category and can be removed from packages/data/taxonomy-parity-exemptions.json',
    );
    expect(warnings).toContain(
      'Stale taxonomy parity exemption "minimalist-tiki" → "malibu": bottle carries no sibling taxonomy of Minimalist Tiki and can be removed from packages/data/taxonomy-parity-exemptions.json',
    );
  });

  it('emits only the taxonomy-level warning when an exempted taxonomy has no sibling', () => {
    const bottles = [bottle('Beefeater', 'beefeater', ['London dry gin'])];
    const exemptions: TaxonomyParityExemptions = {
      gin: { beefeater: 'No sibling taxonomy.' },
    };
    const warnings = validateTaxonomyParityExemptions(exemptions, taxonomies, bottles);
    expect(warnings).toEqual([
      'Taxonomy parity exemption key "gin" has no sibling taxonomy sharing a cover, so exemptions under it have no effect',
    ]);
  });
});
