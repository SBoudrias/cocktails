import type { Source } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  getIngredientBreadcrumbJsonLd,
  getIngredientJsonLd,
  getIngredientPreparationJsonLd,
} from '#/modules/structuredData/ingredient';
import { bottle, category } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';

const youtubeSource: Source = {
  type: 'youtube-channel',
  name: 'Test Channel',
  slug: 'test-channel',
  links: ['https://example.com'],
  description: 'Test channel description',
  recipeAmount: 1,
};

describe('getIngredientJsonLd', () => {
  const gin = bottle('Test Gin', { description: 'Test gin description' });

  it('describes the bottle page as the collection of recipes using it, one ListItem each', () => {
    const recipes = [
      mockRecipe('Test Daiquiri', { slug: 'test-daiquiri', source: youtubeSource }),
      mockRecipe('Test Gimlet', { slug: 'test-gimlet', source: youtubeSource }),
    ];

    expect(getIngredientJsonLd(gin, recipes)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test Gin',
      url: 'https://indexoti.ca/ingredient/spirit/test-gin/',
      description: 'Test gin description',
      isPartOf: {
        '@type': 'WebSite',
        '@id': 'https://indexoti.ca/#website',
        name: 'Indexotica',
        url: 'https://indexoti.ca/',
      },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: 2,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Test Daiquiri',
            url: 'https://indexoti.ca/recipes/youtube-channel/test-channel/test-daiquiri/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test Gimlet',
            url: 'https://indexoti.ca/recipes/youtube-channel/test-channel/test-gimlet/',
          },
        ],
      },
    });
  });

  it('leaves the description out when the bottle has none, and the list when no recipe uses it', () => {
    const jsonLd = getIngredientJsonLd(bottle('Test Orphan'), []);

    expect(jsonLd).not.toHaveProperty('description');
    expect(jsonLd).not.toHaveProperty('mainEntity');
  });

  it('names at most 50 recipes, counting the ones it names', () => {
    const recipes = Array.from({ length: 51 }, (unused, index) =>
      mockRecipe(`Test Drink ${index + 1}`, {
        slug: `test-drink-${index + 1}`,
        source: youtubeSource,
      }),
    );

    const { mainEntity } = getIngredientJsonLd(gin, recipes);

    // The 51st recipe is the one left out; the count is the items named, not
    // the catalog behind them.
    expect(mainEntity?.itemListElement).toHaveLength(recipes.length - 1);
    expect(mainEntity?.numberOfItems).toBe(mainEntity?.itemListElement.length);
  });
});

describe('getIngredientBreadcrumbJsonLd', () => {
  it('trails home, the bottle’s leading category chip, then the bottle', () => {
    const leading = category('Test aged rum');
    const gin = bottle('Test Gin', {
      categories: [leading, category('Test broad rum')],
    });

    expect(getIngredientBreadcrumbJsonLd(gin)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Indexotica',
          item: 'https://indexoti.ca/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Test aged rum',
          item: 'https://indexoti.ca/category/test-aged-rum/',
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Test Gin',
          item: 'https://indexoti.ca/ingredient/spirit/test-gin/',
        },
      ],
    });
  });

  it('drops the category step for a bottle that declares none', () => {
    expect(getIngredientBreadcrumbJsonLd(bottle('Test Gin'))).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Indexotica',
          item: 'https://indexoti.ca/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Test Gin',
          item: 'https://indexoti.ca/ingredient/spirit/test-gin/',
        },
      ],
    });
  });
});

describe('getIngredientPreparationJsonLd', () => {
  const blend = bottle('Test House Blend', {
    ingredients: [
      {
        ...bottle('Test component one'),
        type: 'bitter',
        quantity: { amount: 2, unit: 'part' },
      },
      {
        ...bottle('Test component two'),
        type: 'bitter',
        quantity: { amount: 1, unit: 'part' },
      },
    ],
    instructions: [
      'Combine 2 parts Test component one with 1 part Test component two.',
      '  ',
    ],
  });

  it('emits a house blend’s components and steps as a Recipe', () => {
    expect(getIngredientPreparationJsonLd(blend)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Test House Blend',
      url: 'https://indexoti.ca/ingredient/spirit/test-house-blend/',
      recipeIngredient: ['2 part Test component one', '1 part Test component two'],
      recipeInstructions: [
        {
          '@type': 'HowToStep',
          text: 'Combine 2 parts Test component one with 1 part Test component two.',
        },
      ],
      publisher: {
        '@type': 'Organization',
        '@id': 'https://indexoti.ca/#organization',
        name: 'Indexotica',
        url: 'https://indexoti.ca/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://indexoti.ca/icons/icon-512.png',
          width: 512,
          height: 512,
        },
      },
    });
  });

  it('is undefined for a bottle carrying no steps', () => {
    expect(getIngredientPreparationJsonLd(bottle('Test Gin'))).toBeUndefined();
  });
});
