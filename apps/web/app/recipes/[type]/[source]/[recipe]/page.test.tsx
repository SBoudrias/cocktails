import type {
  Recipe,
  RecipeIngredient,
  YoutubeChannel,
  YoutubeRef,
} from '@cocktails/data';
import { getRecipe } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  RECIPE_CARD_SHAPES,
  recipeCardContent,
  recipeCardImage,
  recipeCardPath,
} from '#/modules/seo/recipeCard';
import {
  getAuthorRecipesUrl,
  getBarRecipesUrl,
  getIngredientUrl,
  getMilkClarificationCalculatorUrl,
  getRecipeUrl,
  getSourceUrl,
  getStyleRecipesUrl,
} from '#/modules/url';
import { getJsonLdDocument, getJsonLdDocuments } from '#/testing/jsonLd';
import { bottle } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import { setupApp } from '#/vitest.setup';
import RecipePage, { generateMetadata } from './page';

vi.mock(import('@cocktails/data/recipes'), async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getRecipe: vi.fn(),
}));

/**
 * Every recipe on these pages is synthetic: what the page renders —
 * attributions, badges, prep sections, videos, website cards — is asserted
 * against the fixtures built in this file, never against the real data
 * corpus. Adding recipes or refs to the corpus cannot break these tests;
 * the corpus itself is covered by the @cocktails/data module tests.
 */

const youtubeSource: YoutubeChannel = {
  type: 'youtube-channel',
  name: 'Test Channel',
  slug: 'test-channel',
  links: ['https://example.com'],
  description: 'Test channel description',
  recipeAmount: 1,
};

const bookSource = {
  type: 'book',
  name: 'Test Book',
  slug: 'test-book',
  link: 'https://example.com',
  description: 'Test book description',
  recipeAmount: 1,
} as const;

/** A recipe ingredient of the fixture corpus, carrying its quantity. */
function juice(
  name: string,
  amount: number,
  unit: 'oz' | 'dash' = 'oz',
): RecipeIngredient {
  return {
    ...bottle(name),
    type: 'juice',
    quantity: { amount, unit },
  };
}

// A recipe with author and bar attributions, its first video in the source
// card like every youtube recipe.
const attributedRecipe = mockRecipe('Test Attributed Drink', {
  source: youtubeSource,
  attributions: [
    { relation: 'recipe author', source: 'Test Author' },
    { relation: 'bar', source: 'Test Bar', location: 'Test City, TS' },
  ],
  ingredients: [juice('Test Gin', 2)],
});

// A book recipe with a chapter and a page number.
const chapterRecipe = mockRecipe('Test Chapter Drink', {
  source: bookSource,
  chapter: { order: 3, name: 'Test Tiki Revival' },
  refs: [{ type: 'book', title: bookSource.name, page: 96 }],
  ingredients: [juice('Test Rum', 2)],
});

// A book whose folder slug shortens its name — Death & Co: Modern Classic
// Cocktails lives under `death-and-co` — so its refs, which carry the full
// title, meet the book by its name slug only.
const longNamedBook = {
  ...bookSource,
  name: 'Test Book: Modern Classic Cocktails',
} as const;

const longNamedBookRecipe = mockRecipe('Test Long Named Book Drink', {
  source: longNamedBook,
  refs: [{ type: 'book', title: longNamedBook.name, page: 12 }],
  ingredients: [juice('Test Rum', 2)],
});

// A recipe pinning the two pages of a book spread (the same book referenced
// twice), listed out of page order and with a repeat.
const spreadRecipe = mockRecipe('Test Spread Drink', {
  source: bookSource,
  chapter: { order: 3, name: 'Test Tiki Revival' },
  refs: [
    { type: 'book', title: bookSource.name, page: 270 },
    { type: 'book', title: bookSource.name, page: 137 },
    { type: 'book', title: bookSource.name, page: 137 },
  ],
  ingredients: [juice('Test Rum', 2)],
});

// A tiki book recipe whose ref names another book: the book's page number
// must not leak into this book's card, while the chapter still shows.
const foreignRefRecipe = mockRecipe('Test Foreign Ref Drink', {
  source: bookSource,
  chapter: { order: 4, name: 'Test Long Drinks' },
  refs: [{ type: 'book', title: 'Test Other Book', page: 60 }],
  ingredients: [juice('Test Rum', 2)],
});

// A recipe with one optional and one required ingredient: servings scale
// the quantities while the optional marker rides along.
const optionalRecipe = mockRecipe('Test Optional Drink', {
  source: youtubeSource,
  ingredients: [
    { ...juice('Test Absinthe', 2, 'dash'), optional: true },
    juice('Test Rye', 1),
  ],
});

// A milk-clarified recipe: a 19 oz batch of five servings (the floated wine
// is applied to the serving, so it is not part of the clarified mixture),
// clarified with 5 oz of whole milk — a ratio of 5/19.
const clarifiedRecipe = mockRecipe('Test Clarified Drink', {
  source: youtubeSource,
  preparation: 'stirred',
  servings: 5,
  ingredients: [
    juice('Test Rye', 10),
    juice('Test Lemon Juice', 4),
    juice('Test Syrup', 3),
    juice('Test Demerara Syrup', 2),
    {
      ...juice('Test Red Wine', 2),
      technique: { technique: 'application', method: 'float' },
    },
  ],
  techniques: [
    {
      technique: 'clarification',
      method: 'milk',
      milk_type: 'Whole milk',
      quantity: { amount: 5, unit: 'oz' },
    },
  ],
  instructions: ['Test build instruction one.'],
});

// A room-temperature fat-wash: 2 oz of bourbon washed with 6% bacon fat for
// 4 hours.
const fatWashRecipe = mockRecipe('Test Washed Old Fashioned', {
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
  instructions: ['Test build instruction one.'],
});

// A hot toddy: served warm, so it belongs to the Warm style list page alone.
const warmRecipe = mockRecipe('Test Hot Toddy', {
  source: bookSource,
  served_on: 'warm',
  ingredients: [{ ...bottle('Test Rum'), quantity: { amount: 2, unit: 'oz' } }],
});

// A spirit served on the rocks: it matches no style of the style list pages.
const straightSpiritRecipe = mockRecipe('Test Straight Spirit', {
  source: bookSource,
  preparation: 'stirred',
  served_on: 'big rock',
  glassware: 'old fashioned',
  ingredients: [{ ...bottle('Test Scotch'), quantity: { amount: 2, unit: 'oz' } }],
});

// A sous-vide fat-wash: gin washed with 10% cacao butter at 65°C for an hour.
const sousVideRecipe = mockRecipe('Test Sous-Vide Negroni', {
  source: youtubeSource,
  ingredients: [
    {
      ...bottle('Test Plymouth Gin'),
      quantity: { amount: 1, unit: 'oz' },
      technique: {
        technique: 'fat-wash',
        fat: 'cacao butter',
        method: 'sous-vide',
        percentage: 10,
        duration_minutes: 60,
        temperature_c: 65,
      },
    },
  ],
});

// A recipe with five youtube refs: the first sits in the source card, the
// other four page through the carousel.
const carouselRecipe = mockRecipe('Test Video Carousel Drink', {
  source: youtubeSource,
  refs: Array.from({ length: 5 }, (unused, index) => ({
    type: 'youtube',
    videoId: `test-video-${index + 1}`,
    channel: youtubeSource.slug,
  })),
});

// A recipe with two youtube refs: the first in the source card, the second
// a plain embed that never pages.
const singleVideoRecipe = mockRecipe('Test Single Video Drink', {
  source: youtubeSource,
  refs: [
    { type: 'youtube', videoId: 'test-video-one', channel: youtubeSource.slug },
    { type: 'youtube', videoId: 'test-video-two', channel: youtubeSource.slug },
  ],
});

// A recipe also documented on a website.
const websiteRecipe = mockRecipe('Test Documented Drink', {
  source: youtubeSource,
  refs: [
    { type: 'youtube', videoId: 'test-video-one', channel: youtubeSource.slug },
    {
      type: 'website',
      name: 'Test Site',
      url: 'https://www.test-site.com/test-documented-drink',
    },
  ],
});

const recipes: Recipe[] = [
  attributedRecipe,
  chapterRecipe,
  longNamedBookRecipe,
  spreadRecipe,
  foreignRefRecipe,
  optionalRecipe,
  clarifiedRecipe,
  fatWashRecipe,
  warmRecipe,
  straightSpiritRecipe,
  sousVideRecipe,
  carouselRecipe,
  singleVideoRecipe,
  websiteRecipe,
];

vi.mocked(getRecipe).mockImplementation(async (source, slug) => {
  const recipe = recipes.find(({ slug: recipeSlug }) => recipeSlug === slug);
  if (recipe === undefined) {
    throw new Error(`no test recipe: ${source.type}/${source.slug}/${slug}`);
  }
  return recipe;
});

/**
 * The page params a loaded recipe resolves to, for RecipePage's params
 * promise — the slugs come straight from the recipe, so a test's source
 * selector is the only place a slug typo can land.
 */
function getRecipePageParams(recipe: Recipe) {
  return Promise.resolve({
    type: recipe.source.type,
    source: recipe.source.slug,
    recipe: recipe.slug,
  });
}

describe('RecipePage', () => {
  it('heads the page with the recipe name', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Test Attributed Drink' }),
    ).toBeInTheDocument();
  });

  it('titles the page with the recipe and its source, leaving the brand to the layout', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(attributedRecipe),
    });

    expect(metadata.title).toBe('Test Attributed Drink · Test Channel');
  });

  it('describes the recipe by its first ingredients and how it is served', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(attributedRecipe),
    });

    expect(metadata.description).toBe(
      'Test Attributed Drink cocktail recipe from Test Channel: Test Gin. Shaken, served up.',
    );
  });

  it('gives the recipe its own card as the social image, in place of the brand card', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(attributedRecipe),
    });
    const card = recipeCardImage(recipeCardContent(attributedRecipe));

    expect(metadata.openGraph?.images).toEqual([card]);
    expect(metadata.twitter).toEqual({ card: 'summary_large_image', images: [card] });
    // The card the build draws for this recipe, not the layout's brand card.
    expect(card.url).toMatch(/^recipe-cards\/[\da-f]{8}\.jpg$/u);
  });

  it('lists the same card, in all three ratios, as the Recipe structured data image', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(attributedRecipe),
    });
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));
    const content = recipeCardContent(attributedRecipe);
    const card = recipeCardImage(content);

    expect(getJsonLdDocument('Recipe').image).toEqual(
      RECIPE_CARD_SHAPES.map((shape) => ({
        '@type': 'ImageObject',
        url: `https://indexoti.ca${recipeCardPath(content, shape)}`,
        width: shape.width,
        height: shape.height,
      })),
    );
    // The 16:9 card the page points its link previews at is in the list too:
    // the og:image URL is the structured data's first image.
    expect(metadata.openGraph?.images).toEqual([card]);
    expect(getJsonLdDocument('Recipe').image).toContainEqual({
      '@type': 'ImageObject',
      url: `https://indexoti.ca/${card.url}`,
      width: card.width,
      height: card.height,
    });
  });

  it('keeps a recipe with many bottles inside the description budget', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(optionalRecipe),
    });

    expect(metadata.description).toBe(
      'Test Optional Drink cocktail recipe from Test Channel: Test Absinthe, Test Rye. Shaken, served up.',
    );
    expect(
      typeof metadata.description === 'string' && metadata.description.length,
    ).toBeLessThanOrEqual(155);
  });

  it('links author and bar attributions to their list pages', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    const authorLink = screen.getByRole('link', { name: /test author/i });
    expect(authorLink).toHaveAttribute('href', getAuthorRecipesUrl('Test Author'));

    const barLink = screen.getByRole('link', { name: /test bar/i });
    expect(barLink).toHaveAttribute(
      'href',
      getBarRecipesUrl({ name: 'Test Bar', location: 'Test City, TS' }),
    );
    expect(barLink).toHaveTextContent('served at Test Bar');
    expect(barLink).toHaveTextContent('Test City, TS');
  });

  it('captions the preparation, serve and glassware badges', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    const badges = within(
      screen.getByRole('list', { name: 'Preparation, serve and glassware' }),
    ).getAllByRole('listitem');
    expect(badges.map((badge) => badge.textContent)).toEqual([
      attributedRecipe.preparation,
      attributedRecipe.served_on,
      attributedRecipe.glassware,
    ]);
  });

  it('promotes the book page and chapter into a bookmark band in the book card', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(chapterRecipe) }));

    const band = screen.getByRole('group', { name: 'Page in the book' });
    expect(band).toHaveTextContent('Page 96');
    expect(band).toHaveTextContent(chapterRecipe.chapter?.name ?? '');
  });

  it('matches a book ref by the book name when the slug shortens it', async () => {
    window.localStorage.clear();
    await setupApp(
      await RecipePage({ params: getRecipePageParams(longNamedBookRecipe) }),
    );

    const band = screen.getByRole('group', { name: 'Page in the book' });
    expect(band).toHaveTextContent('Page 12');
  });

  it('lists the pages of a spread in page order, once each', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(spreadRecipe) }));

    expect(screen.getByRole('group', { name: 'Page in the book' })).toHaveTextContent(
      'Pages 137, 270',
    );
  });

  it('leaves another book’s page number out of the card', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(foreignRefRecipe) }));

    const band = screen.getByRole('group', { name: 'Chapter in the book' });
    // The chapter still names the recipe's place in its own book; the page
    // from the other book's ref does not surface.
    expect(band).toHaveTextContent(foreignRefRecipe.chapter?.name ?? '');
    expect(band).not.toHaveTextContent('Page 60');
    expect(band).not.toHaveTextContent(/Pages/);
  });

  it('links the recipe to its book page from the card actions', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(chapterRecipe) }));

    const browseLink = screen.getByRole('link', {
      name: `Browse book (${bookSource.name})`,
    });
    expect(browseLink).toHaveAttribute('href', getSourceUrl(bookSource));
  });

  it('marks optional ingredients and preserves the marker when servings change', async () => {
    window.localStorage.clear();
    const { user } = await setupApp(
      await RecipePage({ params: getRecipePageParams(optionalRecipe) }),
    );

    const absinthe = screen.getByRole('link', {
      name: /Test Absinthe \(optional\)/i,
    });
    const rye = screen.getByRole('link', { name: /Test Rye/i });
    expect(absinthe).toHaveTextContent('2 dash');
    expect(rye).not.toHaveTextContent('(optional)');

    await user.click(screen.getByRole('button', { name: 'Increment' }));

    expect(absinthe).toHaveTextContent('4 dash');
    expect(absinthe).toHaveAccessibleName(/Test Absinthe \(optional\)/i);
    expect(rye).not.toHaveTextContent('(optional)');

    await user.click(screen.getByRole('radio', { name: 'ml' }));

    expect(absinthe).toHaveAccessibleName(/Test Absinthe \(optional\)/i);
  });

  it('renders milk clarification as an instruction section after cocktail instructions and scales with unit and servings', async () => {
    window.localStorage.clear();
    const { user } = await setupApp(
      await RecipePage({ params: getRecipePageParams(clarifiedRecipe) }),
    );

    const badges = screen.getByRole('list', { name: 'Preparation, serve and glassware' });
    expect(badges).toHaveTextContent('stirred');

    // Milk is not rendered inside the ingredient list.
    const ingredientsList = screen.getByRole('list', { name: 'Ingredients' });
    expect(ingredientsList).not.toHaveTextContent(/whole milk/i);

    const clarificationSection = screen.getByRole('region', {
      name: 'Milk clarification',
    });
    const steps = within(clarificationSection).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      '1. Put 5 oz of whole milk in a large container and slowly stir in one third of the cocktail.',
      '2. Stop stirring when curds form, then gently add the rest without stirring.',
      '3. Rest for at least 15 minutes, then filter gently through a coffee filter or fine strainer without disturbing the curds.',
      '4. Pour the first cloudy filtrate back through the same curd bed.',
    ]);

    // The milk amount renders bolded so it pops at a glance.
    expect(
      within(clarificationSection)
        .getAllByRole('strong')
        .map((emphasis) => emphasis.textContent),
    ).toEqual(['5 oz of whole milk']);

    // The Milk clarification section sits after the cocktail's own instructions.
    const instructionsSection = screen.getByRole('region', { name: 'The build' });
    expect(
      instructionsSection.compareDocumentPosition(clarificationSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    const calculatorLink = within(clarificationSection).getByRole('link', {
      name: 'Calculator',
    });
    expect(calculatorLink).toHaveTextContent(/^Calculator$/);
    expect(calculatorLink).not.toHaveAttribute('aria-label');

    const getCalculatorUrl = () =>
      new URL(calculatorLink.getAttribute('href') ?? '', 'https://cocktail-index.test');

    expect(getCalculatorUrl().pathname).toBe(
      getMilkClarificationCalculatorUrl({ milkType: 'Whole milk' }).pathname,
    );
    // The 19 oz batch the fixture defines, milk and all.
    expect([...getCalculatorUrl().searchParams.entries()]).toEqual([
      ['milkType', 'Whole milk'],
      ['amount', '19'],
      ['unit', 'oz'],
      ['ratio', '0.2632'],
    ]);

    await user.click(screen.getByRole('radio', { name: 'ml' }));

    expect(within(clarificationSection).getAllByRole('listitem')[0]).toHaveTextContent(
      '1. Put 150 ml of whole milk in a large container and slowly stir in one third of the cocktail.',
    );
    expect([...getCalculatorUrl().searchParams.entries()]).toEqual([
      ['milkType', 'Whole milk'],
      ['amount', '570'],
      ['unit', 'ml'],
      ['ratio', '0.2632'],
    ]);

    await user.click(screen.getByRole('button', { name: 'Increment' }));

    // One more serving on top of the fixture's 5-serving batch.
    expect(within(clarificationSection).getAllByRole('listitem')[0]).toHaveTextContent(
      '1. Put 180 ml of whole milk in a large container and slowly stir in one third of the cocktail.',
    );
    expect([...getCalculatorUrl().searchParams.entries()]).toEqual([
      ['milkType', 'Whole milk'],
      ['amount', '684'],
      ['unit', 'ml'],
      ['ratio', '0.2632'],
    ]);
  });

  it('links each recipe style to its list page from the Style row of the Origins card', async () => {
    window.localStorage.clear();
    const recipe = mockRecipe('Test Attributed Toddy', {
      source: bookSource,
      served_on: 'warm',
      attributions: [{ relation: 'recipe author', source: 'Test Author' }],
      ingredients: [{ ...bottle('Test Rum'), quantity: { amount: 2, unit: 'oz' } }],
    });
    vi.mocked(getRecipe).mockResolvedValueOnce(recipe);

    await setupApp(await RecipePage({ params: getRecipePageParams(recipe) }));

    const card = screen.getByRole('list', { name: 'Origins' });
    const styles = within(card).getByRole('list', { name: 'Style' });
    expect(
      within(styles)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([['Warm recipes', getStyleRecipesUrl({ slug: 'warm' })]]);
    // The chips read as tags, not rows: no chevron inside them.
    expect(styles.querySelector('svg')).toBeNull();
    // The attribution rows and the chips share the one card, under Origins.
    expect(card).toHaveTextContent('created by Test Author');
  });

  it('keeps the Style row of a recipe with no attributions under the same Origins label', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(warmRecipe) }));

    const card = screen.getByRole('list', { name: 'Origins' });
    expect(card).not.toHaveTextContent('served at');
    expect(within(card).getByRole('link', { name: 'Warm recipes' })).toHaveAttribute(
      'href',
      getStyleRecipesUrl({ slug: 'warm' }),
    );
  });

  it('leaves out the Style row on a recipe no style matches', async () => {
    window.localStorage.clear();
    await setupApp(
      await RecipePage({ params: getRecipePageParams(straightSpiritRecipe) }),
    );

    expect(screen.queryByRole('list', { name: 'Style' })).not.toBeInTheDocument();
  });

  it('links fat-washed ingredients to the bottle and renders a multi-step Fat wash section before instructions', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(fatWashRecipe) }));

    const bourbon = screen.getByRole('link', {
      name: /bacon fat–washed Test Bourbon/i,
    });
    expect(bourbon).toHaveTextContent('2 oz');
    expect(bourbon).not.toHaveTextContent('6% fat');
    const bourbonUrl = new URL(
      bourbon.getAttribute('href') ?? '',
      'https://cocktail-index.test',
    );
    expect(bourbonUrl.pathname).toBe('/ingredient/spirit/test-bourbon');

    const fatWashSection = screen.getByRole('region', { name: 'Fat wash' });
    const steps = within(fatWashSection).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      '1. Warm the bacon fat until liquid.',
      '2. Combine Test Bourbon with 6% bacon fat in a sealed container.',
      '3. Infuse at room temperature for 4 hours. Stir the mixture from time to time or use a magnetic stirrer.',
      '4. Let sit undisturbed until the fat separates, then freeze until solid.',
      '5. Remove the solid fat cap and strain through a coffee filter.',
    ]);

    // The measurements and ingredient names render bolded so they pop at a glance.
    expect(
      within(fatWashSection)
        .getAllByRole('strong')
        .map((emphasis) => emphasis.textContent),
    ).toEqual(['bacon fat', 'Test Bourbon', '6% bacon fat', '4 hours']);

    // The fat the wash names is itself an ingredient page: the section links it.
    const fatLink = within(fatWashSection).getByRole('link', {
      name: 'bacon fat ingredient',
    });
    expect(fatLink).toHaveAttribute(
      'href',
      getIngredientUrl(bottle('bacon fat', { type: 'other' })),
    );

    const calculatorLink = within(fatWashSection).getByRole('link', {
      name: 'Calculator',
    });
    const calculatorUrl = new URL(
      calculatorLink.getAttribute('href') ?? '',
      'https://cocktail-index.test',
    );
    expect(calculatorUrl.pathname).toBe('/calculators/fat-wash');
    expect([...calculatorUrl.searchParams.entries()]).toEqual([
      ['fat', 'bacon fat'],
      ['method', 'room-temp'],
      ['percentage', '6'],
      ['duration', '240'],
    ]);

    // The Fat wash prep section sits before the cocktail's own instructions.
    const instructionsSection = screen.getByRole('region', { name: 'The build' });
    expect(
      fatWashSection.compareDocumentPosition(instructionsSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('renders sous-vide fat-wash steps and calculator params on sous-vide recipes', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(sousVideRecipe) }));

    const fatWashSection = screen.getByRole('region', { name: 'Fat wash' });
    const steps = within(fatWashSection).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      '1. Melt the cacao butter gently.',
      '2. Seal Test Plymouth Gin with 10% cacao butter in a sous-vide bag.',
      '3. Cook sous-vide at 65°C (149°F) for 1 hour.',
      '4. Let sit undisturbed until the fat separates, then freeze until solid.',
      '5. Remove the solid fat cap and strain through a coffee filter.',
    ]);

    const calculatorLink = within(fatWashSection).getByRole('link', {
      name: 'Calculator',
    });
    const calculatorUrl = new URL(
      calculatorLink.getAttribute('href') ?? '',
      'https://cocktail-index.test',
    );
    expect([...calculatorUrl.searchParams.entries()]).toEqual([
      ['fat', 'cacao butter'],
      ['method', 'sous-vide'],
      ['percentage', '10'],
      ['duration', '60'],
      ['temp', '65'],
    ]);
  });

  it('renders the extra videos as a named carousel, one video per slide', async () => {
    window.localStorage.clear();
    const videos = carouselRecipe.refs.filter(
      (ref): ref is YoutubeRef => ref.type === 'youtube',
    );
    await setupApp(await RecipePage({ params: getRecipePageParams(carouselRecipe) }));

    const carousel = screen.getByRole('region', { name: 'Video' });
    expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');

    const slides = within(carousel).getAllByRole('group');
    expect(slides).toHaveLength(videos.length - 1);
    // Slides name their position and keep the embedded players, in the
    // refs' order — the same videos the old stack showed.
    slides.forEach((slide, index) => {
      expect(slide).toHaveAccessibleName(`${index + 1} of ${videos.length - 1}`);
      expect(slide.querySelector('lite-youtube')).toHaveAttribute(
        'videoid',
        videos[index + 1]?.videoId,
      );
    });

    // The controls are named buttons; with loop, neither end ever disables
    // (Next on the last wraps to the first). happy-dom's flat layout
    // measures a single page, so the wrap itself is probed on the built
    // export instead of asserted here.
    const previous = within(carousel).getByRole('button', {
      name: 'Previous video',
    });
    expect(previous).toHaveAttribute('type', 'button');
    expect(within(carousel).getByRole('button', { name: 'Next video' })).toHaveAttribute(
      'type',
      'button',
    );

    // One indicator per extra video, the first standing for the shown page.
    const indicators = within(carousel).getAllByRole('tab', { hidden: true });
    expect(indicators).toHaveLength(videos.length - 1);
    indicators.forEach((indicator, index) => {
      // aria-label, not the accessible name: slides beyond the measured
      // page (all of them under happy-dom's flat layout) carry hidden,
      // and a hidden element has no accessible name to compute.
      expect(indicator).toHaveAttribute('aria-label', `Video ${index + 1}`);
    });
    expect(indicators[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps a single extra video as a plain embed, no carousel', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(singleVideoRecipe) }));

    const cardTitle = screen.getByRole('heading', { name: 'Video' });
    expect(cardTitle).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Video' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tablist', { name: 'Choose a video' }),
    ).not.toBeInTheDocument();
  });

  it('renders the Origins card before the source card, keeping lists and cards apart', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    const originsCard = screen.getByRole('list', { name: 'Origins' });
    const aboutCard = screen.getByRole('link', { name: /go to channel/i });

    // The list layout precedes the card flow: no jumpiness when the card
    // renders between list-styled sections and the mui cards.
    expect(
      originsCard.compareDocumentPosition(aboutCard) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('links the source card back to every recipe of its channel or podcast', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    expect(
      screen.getByRole('link', { name: 'All 1 recipe from Test Channel' }),
    ).toHaveAttribute('href', getSourceUrl(youtubeSource));
  });

  it('renders website refs in an also-documented-at card', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(websiteRecipe) }));

    // The card names the site; the accessible name carries the full url.
    const websiteLink = screen.getByRole('link', {
      name: 'https://www.test-site.com/test-documented-drink',
    });
    expect(websiteLink).toHaveTextContent('Test Site');
  });

  it('emits the recipe as Recipe structured data, with its ingredients and build steps', async () => {
    window.localStorage.clear();
    const instructions = ['Shake with ice and strain into a coupe.'];
    const recipe = mockRecipe('Test Structured Drink', {
      slug: 'test-structured-drink',
      source: youtubeSource,
      ingredients: [juice('Test Gin', 2)],
      instructions,
      attributions: [{ relation: 'recipe author', source: 'Test Author' }],
      servings: 2,
    });
    vi.mocked(getRecipe).mockResolvedValueOnce(recipe);

    await setupApp(await RecipePage({ params: getRecipePageParams(recipe) }));

    const jsonLd = getJsonLdDocument('Recipe');

    expect(jsonLd).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Test Structured Drink',
      description:
        'Test Structured Drink cocktail recipe from Test Channel: Test Gin. Shaken, served up.',
      url: `https://indexoti.ca${getRecipeUrl(recipe)}/`,
      recipeIngredient: ['2 oz Test Gin'],
      recipeInstructions: [{ '@type': 'HowToStep', text: instructions[0] }],
      author: [{ '@type': 'Person', name: 'Test Author' }],
      recipeYield: '2 servings',
      publisher: { '@type': 'Organization', name: 'Indexotica' },
    });
  });

  it('names the styles the recipe belongs to as its recipe cuisine', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(warmRecipe) }));

    expect(getJsonLdDocument('Recipe').recipeCuisine).toEqual(['Warm']);
  });

  it('leaves recipeCuisine out on a recipe no style matches', async () => {
    window.localStorage.clear();
    await setupApp(
      await RecipePage({ params: getRecipePageParams(straightSpiritRecipe) }),
    );

    expect(getJsonLdDocument('Recipe')).not.toHaveProperty('recipeCuisine');
  });

  it('describes the Recipe structured data with the same text as the page metadata', async () => {
    window.localStorage.clear();
    const metadata = await generateMetadata({
      params: getRecipePageParams(attributedRecipe),
    });
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    expect(getJsonLdDocument('Recipe').description).toBe(metadata.description);
  });

  it('emits a BreadcrumbList from the home page through the source to the recipe', async () => {
    window.localStorage.clear();
    await setupApp(await RecipePage({ params: getRecipePageParams(attributedRecipe) }));

    const breadcrumb = getJsonLdDocument('BreadcrumbList');

    expect(breadcrumb['itemListElement']).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Indexotica',
        item: 'https://indexoti.ca/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: attributedRecipe.source.name,
        item: `https://indexoti.ca${getSourceUrl(attributedRecipe.source)}/`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: attributedRecipe.name,
        item: `https://indexoti.ca${getRecipeUrl(attributedRecipe)}/`,
      },
    ]);
  });

  it('leaves out recipeInstructions when the recipe has no instructions', async () => {
    window.localStorage.clear();
    const recipe = mockRecipe('Test Data-Only Drink', {
      source: youtubeSource,
      ingredients: [juice('Test Gin', 2)],
    });
    vi.mocked(getRecipe).mockResolvedValueOnce(recipe);

    await setupApp(await RecipePage({ params: getRecipePageParams(recipe) }));

    const documents = getJsonLdDocuments();
    expect(documents.map((document_) => document_['@type'])).toEqual([
      'Recipe',
      'BreadcrumbList',
    ]);
    expect(documents[0]).not.toHaveProperty('recipeInstructions');

    // No instruction section either: the list owns its empty state.
    expect(screen.queryByRole('region', { name: 'The build' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Also documented at' }),
    ).not.toBeInTheDocument();
  });
});
