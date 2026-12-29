import type { Recipe, Source } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import { bottle, category } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import {
  getCategoryBreadcrumbJsonLd,
  getCategoryJsonLd,
  getOrganizationJsonLd,
  getRecipeBreadcrumbJsonLd,
  getRecipeJsonLd,
  getWebsiteJsonLd,
  serializeJsonLd,
} from './structuredData';

const youtubeSource: Source = {
  type: 'youtube-channel',
  name: 'Test Channel',
  slug: 'test-channel',
  links: ['https://example.com'],
  description: 'Test channel description',
  recipeAmount: 1,
};

const bookSource: Source = {
  type: 'book',
  name: 'Test Book',
  slug: 'test-book',
  link: 'https://example.com',
  description: 'Test book description',
  recipeAmount: 1,
};

function gin(name = 'Test Gin', amount = 2): Recipe['ingredients'][number] {
  return { ...bottle(name), type: 'spirit', quantity: { amount, unit: 'oz' } };
}

describe('getRecipeJsonLd', () => {
  it('emits the recipe name, absolute url and formatted ingredient lines', () => {
    const recipe = mockRecipe('Test Daiquiri', {
      slug: 'test-daiquiri',
      source: youtubeSource,
      ingredients: [
        gin('Test Rum', 2),
        {
          ...bottle('Test Lime Juice'),
          type: 'juice',
          quantity: { amount: 0.75, unit: 'oz' },
        },
        {
          ...bottle('Test Absinthe'),
          type: 'spirit',
          quantity: { amount: 2, unit: 'dash' },
          optional: true,
        },
      ],
    });

    expect(getRecipeJsonLd(recipe)).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "Recipe",
        "name": "Test Daiquiri",
        "publisher": {
          "@id": "https://indexoti.ca/#organization",
          "@type": "Organization",
          "logo": {
            "@type": "ImageObject",
            "height": 512,
            "url": "https://indexoti.ca/icons/icon-512.png",
            "width": 512,
          },
          "name": "Indexotica",
          "url": "https://indexoti.ca/",
        },
        "recipeIngredient": [
          "2 oz Test Rum",
          "¾ oz Test Lime Juice",
          "2 dash Test Absinthe (optional)",
        ],
        "url": "https://indexoti.ca/recipes/youtube-channel/test-channel/test-daiquiri",
      }
    `);
  });

  it('names the recipe technique on a fat-washed ingredient and orders the technique steps around the build', () => {
    const recipe = mockRecipe('Test Washed Old Fashioned', {
      slug: 'test-washed-old-fashioned',
      source: bookSource,
      ingredients: [
        {
          ...bottle('Test Bourbon'),
          quantity: { amount: 2, unit: 'oz' },
          technique: {
            technique: 'fat-wash',
            fat: 'bacon fat',
            method: 'room-temp',
            percentage: 6,
            duration_minutes: 240,
          },
        },
      ],
      instructions: ['Stir with ice and strain over a big rock.'],
    });

    const jsonLd = getRecipeJsonLd(recipe);

    expect(jsonLd.recipeIngredient).toEqual(['2 oz bacon fat–washed Test Bourbon']);
    expect(jsonLd.recipeInstructions).toEqual([
      { '@type': 'HowToStep', text: 'Warm the bacon fat until liquid.' },
      {
        '@type': 'HowToStep',
        text: 'Combine Test Bourbon with 6% bacon fat in a sealed container.',
      },
      {
        '@type': 'HowToStep',
        text: 'Infuse at room temperature for 4 hours. Stir the mixture from time to time or use a magnetic stirrer.',
      },
      {
        '@type': 'HowToStep',
        text: 'Let sit undisturbed until the fat separates, then freeze until solid.',
      },
      {
        '@type': 'HowToStep',
        text: 'Remove the solid fat cap and strain through a coffee filter.',
      },
      { '@type': 'HowToStep', text: 'Stir with ice and strain over a big rock.' },
    ]);
  });

  it('appends the milk clarification steps after the build', () => {
    const recipe = mockRecipe('Test Clarified Drink', {
      ingredients: [gin('Test Rye', 10)],
      instructions: ['Stir with ice.'],
      techniques: [
        {
          technique: 'clarification',
          method: 'milk',
          milk_type: 'Whole milk',
          quantity: { amount: 5, unit: 'oz' },
        },
      ],
    });

    const steps = getRecipeJsonLd(recipe).recipeInstructions?.map(({ text }) => text);

    expect(steps?.[0]).toBe('Stir with ice.');
    expect(steps?.slice(1)).toEqual([
      'Put 5 oz of whole milk in a large container and slowly stir in one third of the cocktail.',
      'Stop stirring when curds form, then gently add the rest without stirring.',
      'Rest for at least 15 minutes, then filter gently through a coffee filter or fine strainer without disturbing the curds.',
      'Pour the first cloudy filtrate back through the same curd bed.',
    ]);
  });

  it('drops blank instruction lines so no empty HowToStep is emitted', () => {
    const recipe = mockRecipe('Test Gapped Drink', {
      ingredients: [gin()],
      instructions: ['Shake with ice.', '', '   ', 'Garnish with a lime wheel.'],
    });

    expect(getRecipeJsonLd(recipe).recipeInstructions).toEqual([
      { '@type': 'HowToStep', text: 'Shake with ice.' },
      { '@type': 'HowToStep', text: 'Garnish with a lime wheel.' },
    ]);
  });

  it('leaves out recipeInstructions when the data has no instruction to give', () => {
    const recipe = mockRecipe('Test Data-Only Drink', { ingredients: [gin()] });

    expect(getRecipeJsonLd(recipe)).not.toHaveProperty('recipeInstructions');
  });

  it('follows the attributions: people are Persons, a bar is an Organization, a book is neither', () => {
    const recipe = mockRecipe('Test Attributed Drink', {
      ingredients: [gin()],
      attributions: [
        { relation: 'recipe author', source: 'Test Author' },
        { relation: 'adapted by', source: 'Test Adapter' },
        { relation: 'bar', source: 'Test Bar', location: 'Test City, TS' },
        { relation: 'book', source: 'Test Book', page: 96 },
      ],
    });

    expect(getRecipeJsonLd(recipe).author).toEqual([
      { '@type': 'Person', name: 'Test Author' },
      { '@type': 'Person', name: 'Test Adapter' },
      { '@type': 'Organization', name: 'Test Bar' },
    ]);
  });

  it('leaves out author when the recipe carries no attribution', () => {
    const recipe = mockRecipe('Test Unattributed Drink', { ingredients: [gin()] });

    expect(getRecipeJsonLd(recipe)).not.toHaveProperty('author');
  });

  it('carries the servings as a recipe yield, and only when the data sets one', () => {
    const withServings = mockRecipe('Test Batch Drink', {
      ingredients: [gin()],
      servings: 5,
    });
    const singleServing = mockRecipe('Test Single Drink', {
      ingredients: [gin()],
      servings: 1,
    });

    expect(getRecipeJsonLd(withServings).recipeYield).toBe('5 servings');
    expect(getRecipeJsonLd(singleServing).recipeYield).toBe('1 serving');
    expect(
      getRecipeJsonLd(mockRecipe('Test Drink', { ingredients: [gin()] })),
    ).not.toHaveProperty('recipeYield');
  });

  it('never emits an image: the catalog holds no per-recipe photo', () => {
    const recipe = mockRecipe('Test Drink', { ingredients: [gin()] });

    expect(getRecipeJsonLd(recipe)).not.toHaveProperty('image');
  });
});

describe('getRecipeBreadcrumbJsonLd', () => {
  it('walks home, the source page and the recipe', () => {
    const recipe = mockRecipe('Test Daiquiri', {
      slug: 'test-daiquiri',
      source: youtubeSource,
      ingredients: [gin()],
    });

    expect(getRecipeBreadcrumbJsonLd(recipe)).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "item": "https://indexoti.ca/",
            "name": "Indexotica",
            "position": 1,
          },
          {
            "@type": "ListItem",
            "item": "https://indexoti.ca/source/youtube-channel/test-channel",
            "name": "Test Channel",
            "position": 2,
          },
          {
            "@type": "ListItem",
            "item": "https://indexoti.ca/recipes/youtube-channel/test-channel/test-daiquiri",
            "name": "Test Daiquiri",
            "position": 3,
          },
        ],
      }
    `);
  });
});

describe('getWebsiteJsonLd', () => {
  it('describes the site with a search action on the recipe list page', () => {
    expect(getWebsiteJsonLd()).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@id": "https://indexoti.ca/#website",
        "@type": "WebSite",
        "name": "Indexotica",
        "potentialAction": {
          "@type": "SearchAction",
          "query-input": "required name=search_term_string",
          "target": {
            "@type": "EntryPoint",
            "urlTemplate": "https://indexoti.ca/list/recipes?search={search_term_string}",
          },
        },
        "publisher": {
          "@id": "https://indexoti.ca/#organization",
          "@type": "Organization",
          "logo": {
            "@type": "ImageObject",
            "height": 512,
            "url": "https://indexoti.ca/icons/icon-512.png",
            "width": 512,
          },
          "name": "Indexotica",
          "url": "https://indexoti.ca/",
        },
        "url": "https://indexoti.ca/",
      }
    `);
  });
});

describe('getOrganizationJsonLd', () => {
  it('names the site organization with its logo', () => {
    expect(getOrganizationJsonLd()).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@id": "https://indexoti.ca/#organization",
        "@type": "Organization",
        "logo": {
          "@type": "ImageObject",
          "height": 512,
          "url": "https://indexoti.ca/icons/icon-512.png",
          "width": 512,
        },
        "name": "Indexotica",
        "url": "https://indexoti.ca/",
      }
    `);
  });
});

describe('serializeJsonLd', () => {
  it('parses back to the document it was given', () => {
    const data = getWebsiteJsonLd();

    expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
  });

  it('escapes a less-than sign so a data string can never close the script element', () => {
    const serialized = serializeJsonLd({ name: '</script><script>alert(1)</script>' });

    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual({
      name: '</script><script>alert(1)</script>',
    });
  });
});

describe('getCategoryJsonLd', () => {
  it('describes the category page as a collection of its member bottles, one ListItem each', () => {
    const gin = category('Test gin', { description: 'Test gin description' });
    const members = [
      bottle('Test member gin', { categories: [gin] }),
      bottle('Test member vodka', { categories: [gin], type: 'spirit' }),
    ];

    expect(getCategoryJsonLd(gin, members)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test gin',
      url: 'https://indexoti.ca/category/test-gin',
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
            name: 'Test member gin',
            url: 'https://indexoti.ca/ingredient/spirit/test-member-gin',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test member vodka',
            url: 'https://indexoti.ca/ingredient/spirit/test-member-vodka',
          },
        ],
      },
    });
  });

  it('leaves the description and the item list out when the category has neither', () => {
    const bare = category('Test bare gin');
    const barePage = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test bare gin',
      url: 'https://indexoti.ca/category/test-bare-gin',
      isPartOf: {
        '@type': 'WebSite',
        '@id': 'https://indexoti.ca/#website',
        name: 'Indexotica',
        url: 'https://indexoti.ca/',
      },
    };

    expect(getCategoryJsonLd(bare, [])).toEqual(barePage);
    // A blank description says nothing either, so it emits no property.
    expect(getCategoryJsonLd({ ...bare, description: '' }, [])).toEqual(barePage);
  });

  it('never emits ratings, reviews or prices: the catalog holds none', () => {
    const gin = category('Test gin');
    const jsonLd = getCategoryJsonLd(gin, [
      bottle('Test member gin', { categories: [gin] }),
    ]);
    const serialized = JSON.stringify(jsonLd);

    for (const term of ['aggregateRating', 'review', 'offers', 'price']) {
      expect(serialized).not.toContain(term);
    }
  });
});

describe('getCategoryBreadcrumbJsonLd', () => {
  it('walks home and the category', () => {
    const gin = category('Test gin');

    expect(getCategoryBreadcrumbJsonLd(gin)).toEqual({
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
          name: 'Test gin',
          item: 'https://indexoti.ca/category/test-gin',
        },
      ],
    });
  });
});
