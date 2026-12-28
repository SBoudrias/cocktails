import { describe, expect, it } from 'vitest';
import { findFloatingIngredients } from './floating-ingredients.ts';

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
