import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACKAGE_ROOT } from '../infra/paths.ts';
import { corpusOf } from './corpus.ts';

describe('corpusOf', () => {
  it('derives the poured slugs from recipes, sub-recipes, fat-washes and milk', () => {
    const corpus = corpusOf({
      recipes: [
        {
          filepath: '/data/recipes/pour.json',
          data: {
            name: 'Pour',
            ingredients: [
              { name: 'Lime juice', type: 'juice', quantity: { amount: 1, unit: 'oz' } },
              {
                name: 'London dry gin',
                type: 'category',
                quantity: { amount: 2, unit: 'oz' },
              },
              {
                name: 'Bourbon',
                type: 'spirit',
                quantity: { amount: 2, unit: 'oz' },
                technique: { technique: 'fat-wash', fat: 'Bacon fat' },
              },
            ],
            techniques: [
              {
                technique: 'clarification',
                method: 'milk',
                milk_type: 'Whole milk',
                quantity: { amount: 1, unit: 'oz' },
              },
            ],
          },
        },
      ],
      ingredients: [
        {
          filepath: '/data/ingredients/other/gardenia-mix.json',
          data: {
            name: 'Gardenia mix',
            type: 'other',
            ingredients: [
              { name: 'Orgeat', type: 'syrup', quantity: { amount: 1, unit: 'oz' } },
            ],
          },
        },
      ],
    });

    expect(corpus.referencedIngredientSlugs).toEqual(
      new Set(['whole-milk', 'bacon-fat', 'lime-juice', 'bourbon', 'orgeat']),
    );
  });

  it('reads nothing off a file the schema rejects', () => {
    const corpus = corpusOf({
      files: [
        {
          kind: 'invalid',
          filepath: '/data/recipes/invalid.json',
          problem: { reason: 'schema', errors: [] },
        },
      ],
    });

    expect(corpus.recipes).toEqual([]);
    expect(corpus.referencedIngredientSlugs).toEqual(new Set());
  });

  it('keeps the first file of an ingredient slug', () => {
    const corpus = corpusOf({
      ingredients: [
        {
          filepath: '/data/ingredients/syrup/cordial.json',
          data: { name: 'Cordial', type: 'syrup' },
        },
        {
          filepath: '/data/ingredients/other/cordial.json',
          data: { name: 'Cordial', type: 'other' },
        },
      ],
    });

    expect(corpus.ingredients.map((file) => file.filepath)).toEqual([
      '/data/ingredients/syrup/cordial.json',
    ]);
  });

  it('collects bar usages with the bar entities before the recipe attributions', () => {
    const corpus = corpusOf({
      bars: [
        {
          filepath: '/data/bars/francine-paris-france.json',
          data: { name: 'Francine', location: 'Paris, France' },
        },
      ],
      recipes: [
        {
          filepath: '/data/recipes/pour.json',
          data: {
            name: 'Pour',
            attributions: [
              { relation: 'bar', source: 'francine', location: 'Paris' },
              { relation: 'recipe author', source: 'Ada Lovelace' },
            ],
          },
        },
      ],
    });

    expect(corpus.barLocationUsages).toMatchInlineSnapshot(`
      [
        {
          "filepath": "/data/bars/francine-paris-france.json",
          "location": "Paris, France",
          "name": "Francine",
        },
        {
          "filepath": "/data/recipes/pour.json",
          "location": "Paris",
          "name": "francine",
        },
      ]
    `);
    expect(corpus.barNameCasings).toMatchInlineSnapshot(`
      Map {
        "francine" => Map {
          "francine" => [
            "/data/recipes/pour.json",
          ],
        },
      }
    `);
  });

  it('counts the youtube channels off the folders their recipes live in', () => {
    const channelFolder = path.join(PACKAGE_ROOT, 'data/recipes/youtube-channel');
    const corpus = corpusOf({
      recipes: [
        {
          filepath: path.join(channelFolder, 'anders-erickson/pour.json'),
          data: { name: 'Pour' },
        },
        { filepath: '/data/recipes/book/easy-tiki/pour.json', data: { name: 'Pour' } },
      ],
    });

    expect(corpus.youtubeChannels).toEqual(new Set(['anders-erickson']));
  });

  it('lists the categories that carry a categoryType, loose files before taxonomy nodes', () => {
    const corpus = corpusOf({
      categories: [
        {
          filepath: '/data/categories/gin.json',
          data: { name: 'Gin', categoryType: 'spirit' },
        },
        { filepath: '/data/categories/rum.json', data: { name: 'Rum' } },
      ],
      taxonomies: [
        {
          filepath: '/data/taxonomies/minimalist-tiki.json',
          data: {
            name: 'Minimalist Tiki',
            covers: ['Rum'],
            nodes: [{ name: 'Aged Jamaican rum', categoryType: 'spirit' }],
          },
        },
      ],
    });

    expect(corpus.allCategories).toMatchInlineSnapshot(`
      [
        {
          "categoryType": "spirit",
          "description": undefined,
          "filepath": "/data/categories/gin.json",
          "name": "Gin",
          "parents": undefined,
          "refs": undefined,
          "substitutable": undefined,
        },
        {
          "categoryType": "spirit",
          "description": undefined,
          "filepath": "/data/taxonomies/minimalist-tiki.json",
          "name": "Aged Jamaican rum",
          "parents": undefined,
          "refs": undefined,
          "substitutable": undefined,
          "taxonomySlug": "minimalist-tiki",
        },
      ]
    `);
  });
});
