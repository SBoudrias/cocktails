import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { findFloatingIngredients, floatingIngredients } from './floating-ingredients.ts';

const ingredients = [
  {
    name: 'Lime juice',
    type: 'juice',
    slug: 'lime-juice',
    filepath: '/ingredients/juice/lime-juice.json',
  },
  {
    name: 'Unused syrup',
    type: 'syrup',
    slug: 'unused-syrup',
    filepath: '/ingredients/syrup/unused-syrup.json',
  },
  {
    name: 'Alternative rum',
    type: 'spirit',
    slug: 'alternative-rum',
    filepath: '/ingredients/spirit/alternative-rum.json',
  },
  {
    name: 'Alternative curaçao',
    type: 'liqueur',
    slug: 'alternative-curacao',
    filepath: '/ingredients/liqueur/alternative-curacao.json',
  },
];

describe('findFloatingIngredients', () => {
  it('finds unreferenced ingredients while ignoring spirits and liqueurs', () => {
    const floatingIngredients = findFloatingIngredients(
      ingredients,
      new Set(['lime-juice']),
    );

    expect(floatingIngredients).toEqual([
      {
        name: 'Unused syrup',
        type: 'syrup',
        slug: 'unused-syrup',
        filepath: '/ingredients/syrup/unused-syrup.json',
      },
    ]);
  });

  it('ignores every alcoholic type — a shelf bottle no recipe pours yet — and still watches the pantry', () => {
    const floatingIngredients = findFloatingIngredients(
      [
        {
          name: 'Lustau Palo Cortado Península',
          type: 'wine',
          slug: 'lustau-palo-cortado-peninsula',
          filepath: '/ingredients/wine/lustau-palo-cortado-peninsula.json',
        },
        {
          name: 'Orval',
          type: 'beer',
          slug: 'orval',
          filepath: '/ingredients/beer/orval.json',
        },
        {
          name: 'Unused bitter',
          type: 'bitter',
          slug: 'unused-bitter',
          filepath: '/ingredients/bitter/unused-bitter.json',
        },
        {
          name: 'Unused tincture',
          type: 'tincture',
          slug: 'unused-tincture',
          filepath: '/ingredients/tincture/unused-tincture.json',
        },
        {
          name: 'Unused syrup',
          type: 'syrup',
          slug: 'unused-syrup',
          filepath: '/ingredients/syrup/unused-syrup.json',
        },
      ],
      new Set(),
    );

    expect(floatingIngredients).toEqual([
      {
        name: 'Unused syrup',
        type: 'syrup',
        slug: 'unused-syrup',
        filepath: '/ingredients/syrup/unused-syrup.json',
      },
    ]);
  });
});

describe('floating-ingredients rule', () => {
  it('reports a pantry bottle no recipe pours, off the corpus it reads', () => {
    const diagnostics = floatingIngredients.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/pour.json',
            data: {
              name: 'Pour',
              ingredients: [
                {
                  name: 'Lime juice',
                  type: 'juice',
                  quantity: { amount: 1, unit: 'oz' },
                },
              ],
            },
          },
        ],
        ingredients: [
          {
            filepath: '/data/ingredients/syrup/lime-juice.json',
            data: { name: 'Lime juice', type: 'syrup' },
          },
          {
            filepath: '/data/ingredients/syrup/unused-syrup.json',
            data: { name: 'Unused syrup', type: 'syrup' },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/data/ingredients/syrup/unused-syrup.json",
          "message": "Floating ingredient "Unused syrup" in /data/ingredients/syrup/unused-syrup.json is not referenced by any recipe",
          "rule": "floating-ingredients",
          "severity": "error",
        },
      ]
    `);
  });
});
