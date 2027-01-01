import type { Recipe, Source } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  RECIPE_CARD_SHAPES,
  recipeCardContent,
  recipeCardPath,
} from '#/modules/seo/recipeCard';
import { recipeDescription } from '#/modules/seo/seoMetadata';
import {
  getRecipeBreadcrumbJsonLd,
  getRecipeJsonLd,
} from '#/modules/structuredData/recipe';
import { bottle } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';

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
        "description": "Test Daiquiri cocktail recipe from Test Channel: Test Rum, Test Lime Juice, Test Absinthe. Shaken, served up.",
        "image": [
          {
            "@type": "ImageObject",
            "height": 630,
            "url": "https://indexoti.ca/recipe-cards/7328be4e.jpg",
            "width": 1200,
          },
          {
            "@type": "ImageObject",
            "height": 900,
            "url": "https://indexoti.ca/recipe-cards/eaaa950c.jpg",
            "width": 1200,
          },
          {
            "@type": "ImageObject",
            "height": 1200,
            "url": "https://indexoti.ca/recipe-cards/349adc46.jpg",
            "width": 1200,
          },
        ],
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
        "url": "https://indexoti.ca/recipes/youtube-channel/test-channel/test-daiquiri/",
      }
    `);
  });

  it('lists the recipe card in all three aspect ratios Google asks for, each with its size', () => {
    const recipe = mockRecipe('Test Daiquiri', {
      slug: 'test-daiquiri',
      source: youtubeSource,
      ingredients: [gin('Test Rum', 2)],
    });
    const content = recipeCardContent(recipe);

    expect(getRecipeJsonLd(recipe).image).toEqual(
      RECIPE_CARD_SHAPES.map((shape) => ({
        '@type': 'ImageObject',
        url: `https://indexoti.ca${recipeCardPath(content, shape)}`,
        width: shape.width,
        height: shape.height,
      })),
    );
    // The shapes Google's Recipe results name: 16:9, 4:3 and 1:1, all printable
    // as a thumbnail and each over the 50K pixels the doc asks for.
    expect(RECIPE_CARD_SHAPES.map((shape) => shape.width / shape.height)).toEqual([
      1200 / 630,
      4 / 3,
      1,
    ]);
    expect(
      RECIPE_CARD_SHAPES.every((shape) => shape.width * shape.height >= 50_000),
    ).toBe(true);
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

  it('emits the recipe card as its image: the catalog holds no per-recipe photo', () => {
    const recipe = mockRecipe('Test Drink', { ingredients: [gin()] });

    expect(getRecipeJsonLd(recipe).image).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          '@type': 'ImageObject',
          width: 1200,
          height: 630,
          url: expect.stringMatching(
            /^https:\/\/indexoti\.ca\/recipe-cards\/[\da-f]{8}\.jpg$/u,
          ),
        }),
      ]),
    );
  });

  it('names the styles the recipe derives as its recipe cuisine', () => {
    const punch = mockRecipe('Test Rum Punch', {
      ingredients: [
        gin('Test Rum', 2),
        {
          ...bottle('Test Lime Juice'),
          type: 'juice',
          quantity: { amount: 0.75, unit: 'oz' },
        },
        {
          ...bottle('Test Syrup'),
          type: 'syrup',
          quantity: { amount: 0.75, unit: 'oz' },
        },
      ],
      servings: 8,
    });

    expect(getRecipeJsonLd(punch).recipeCuisine).toEqual(['Daiquiri family', 'Punch']);
  });

  it('leaves out recipeCuisine when the recipe belongs to no style', () => {
    const recipe = mockRecipe('Test Unstyled Drink', { ingredients: [gin()] });

    expect(getRecipeJsonLd(recipe)).not.toHaveProperty('recipeCuisine');
  });

  it('describes the recipe with the same text the page carries as its meta description', () => {
    const recipe = mockRecipe('Test Clipped Drink', {
      source: bookSource,
      ingredients: [gin('Test Gin', 2), gin('Test Vermouth', 1), gin('Test Campari', 1)],
    });

    expect(getRecipeJsonLd(recipe).description).toBe(recipeDescription(recipe));
    expect(getRecipeJsonLd(recipe).description).toBe(
      'Test Clipped Drink cocktail recipe from Test Book: Test Gin, Test Vermouth, Test Campari. Shaken, served up.',
    );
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
            "item": "https://indexoti.ca/source/youtube-channel/test-channel/",
            "name": "Test Channel",
            "position": 2,
          },
          {
            "@type": "ListItem",
            "item": "https://indexoti.ca/recipes/youtube-channel/test-channel/test-daiquiri/",
            "name": "Test Daiquiri",
            "position": 3,
          },
        ],
      }
    `);
  });
});
