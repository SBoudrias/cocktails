import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { fixmeMarkers } from './fixme-markers.ts';

const recipeFile = (slug: string) => `/data/recipes/book/sippin-safari/${slug}.json`;

describe('fixme-markers', () => {
  it('errors on every FIXME marker, naming the file and the field it sits in', () => {
    const diagnostics = fixmeMarkers.check(
      corpusOf({
        recipes: [
          {
            filepath: recipeFile('southern-nights'),
            data: { name: 'Southern Nights', instructions: ['FIXME'] },
          },
          {
            filepath: recipeFile('rain-killer'),
            data: {
              name: 'Rain Killer',
              instructions: [
                'Blend all ingredients with 4 oz of crushed ice.',
                'Pour unstrained into a glass. fixme: glassware is unknown.',
              ],
            },
          },
          {
            filepath: recipeFile('empty-name'),
            data: { name: 'Let me FIXME the name' },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/data/recipes/book/sippin-safari/southern-nights.json",
          "message": "/data/recipes/book/sippin-safari/southern-nights.json: FIXME marker in instructions[0], a placeholder the source must fill: "FIXME". Write the recipe's real value, or resolve the uncertainty out of the data.",
          "rule": "fixme-markers",
          "severity": "error",
        },
        {
          "file": "/data/recipes/book/sippin-safari/rain-killer.json",
          "message": "/data/recipes/book/sippin-safari/rain-killer.json: FIXME marker in instructions[1], a placeholder the source must fill: "Pour unstrained into a glass. fixme: glassware is unknown.". Write the recipe's real value, or resolve the uncertainty out of the data.",
          "rule": "fixme-markers",
          "severity": "error",
        },
        {
          "file": "/data/recipes/book/sippin-safari/empty-name.json",
          "message": "/data/recipes/book/sippin-safari/empty-name.json: FIXME marker in name, a placeholder the source must fill: "Let me FIXME the name". Write the recipe's real value, or resolve the uncertainty out of the data.",
          "rule": "fixme-markers",
          "severity": "error",
        },
      ]
    `);
  });

  it('stays silent on a clean recipe and on a word that merely holds the letters', () => {
    const diagnostics = fixmeMarkers.check(
      corpusOf({
        recipes: [
          {
            filepath: recipeFile('big-bamboo'),
            data: {
              name: 'Big Bamboo',
              ingredients: [
                {
                  name: 'Grenadine',
                  type: 'syrup',
                  quantity: { amount: 0.25, unit: 'oz' },
                },
              ],
              instructions: [
                'Blend all ingredients with 4 oz crushed ice for about 5 seconds.',
                'Pour unstrained into a bamboo mug or tall glass.',
              ],
            },
          },
          {
            filepath: recipeFile('big-prefix-me'),
            data: {
              name: 'Prefix Me',
              instructions: ['The prefixmesh note stays as prose.'],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
