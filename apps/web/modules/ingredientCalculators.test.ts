import { getIngredient } from '@cocktails/data/ingredients';
import { describe, expect, it } from 'vitest';
import { getIngredientCalculators } from './ingredientCalculators';

describe('getIngredientCalculators', () => {
  it('gives a juice the acid adjusting and clarification calculators', async () => {
    const appleJuice = await getIngredient('juice', 'apple-juice');

    expect(getIngredientCalculators(appleJuice)).toMatchInlineSnapshot(`
      [
        {
          "href": "/calculators/acid-adjusting",
          "icon": "acid-adjusting",
          "label": "Acid adjusting calculator",
        },
        {
          "href": "/calculators/juice-clarification",
          "icon": "juice-clarification",
          "label": "Juice clarification calculator",
        },
      ]
    `);
  });

  it('adds the super juice calculator to the citrus whose peel it is made of', async () => {
    const limeJuice = await getIngredient('juice', 'lime-juice');

    expect(getIngredientCalculators(limeJuice).map(({ href }) => href)).toContain(
      '/calculators/super-juice',
    );
  });

  it('gives a syrup the sugar adjusting calculator', async () => {
    const simpleSyrup = await getIngredient('syrup', 'simple-syrup');

    expect(getIngredientCalculators(simpleSyrup)).toMatchInlineSnapshot(`
      [
        {
          "href": "/calculators/brix",
          "icon": "brix",
          "label": "Sugar adjusting calculator",
        },
      ]
    `);
  });

  it('gives Saline the saline solution calculator', async () => {
    const saline = await getIngredient('other', 'saline');

    expect(getIngredientCalculators(saline)).toMatchInlineSnapshot(`
      [
        {
          "href": "/calculators/saline",
          "icon": "saline",
          "label": "Saline solution calculator",
        },
      ]
    `);
  });

  it('gives a bottle no calculator', async () => {
    const rum = await getIngredient('spirit', 'appleton-signature');

    expect(getIngredientCalculators(rum)).toEqual([]);
  });
});
