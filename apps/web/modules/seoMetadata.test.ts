import { getAllAuthors } from '@cocktails/data/authors';
import { getAllBars } from '@cocktails/data/bars';
import { getAllCategories } from '@cocktails/data/categories';
import {
  getAllIngredients,
  getIngredientsForCategory,
  getRecipesForIngredient,
  getSubstitutesForIngredient,
} from '@cocktails/data/ingredients';
import {
  getAllRecipes,
  getRecipeByCategory,
  getRecipesByAuthor,
  getRecipesByBar,
} from '@cocktails/data/recipes';
import { getAllSources } from '@cocktails/data/sources';
import { getRecipeStyles, getRecipesByStyle } from '@cocktails/data/styles';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { describe, expect, it } from 'vitest';
import { bottle, category } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import {
  authorDescription,
  authorTitle,
  barDescription,
  barTitle,
  categoryDescription,
  categoryTitle,
  clip,
  formatBarName,
  ingredientDescription,
  ingredientTitle,
  pageTitle,
  recipeDescription,
  recipeTitle,
  SITE_TITLE,
  sourceDescription,
  sourceTitle,
  styleDescription,
  styleTitle,
  taxonomyDescription,
  taxonomyTitle,
  TITLE_TEMPLATE,
} from './seoMetadata';

/** A page's title as the root layout's template renders it. */
const withBrand = (title: string) => TITLE_TEMPLATE.replace('%s', () => title);

/** The book the recipe fixtures come from: a name with a subtitle. */
const book = {
  type: 'book',
  name: 'Death & Co: Modern Classic Cocktails',
  slug: 'death-and-co',
  link: 'https://example.com',
  description: 'A book.',
  recipeAmount: 1,
} as const;

describe('clip', () => {
  it('returns text that already fits unchanged', () => {
    expect(clip('Shaken, served up.', 20)).toBe('Shaken, served up.');
  });

  it('cuts at a word boundary and marks the cut', () => {
    expect(clip('A long sentence that runs past the budget', 20)).toBe(
      'A long sentence…',
    );
  });

  it('drops the punctuation the cut leaves behind', () => {
    expect(clip('one, two, three, four', 14)).toBe('one, two…');
  });

  it('ends on the last full sentence when one keeps most of the text', () => {
    // The ellipsis would land mid-clause: end the sentence instead.
    expect(
      clip('First sentence here, and it runs long. Second one would be cut midway.', 45),
    ).toBe('First sentence here, and it runs long.');
  });
});

describe('pageTitle', () => {
  it('joins the parts with a middle dot', () => {
    expect(pageTitle('Mai Tai', 'Smuggler’s Cove')).toBe('Mai Tai · Smuggler’s Cove');
  });

  it('drops trailing parts to fit the 47 characters the brand leaves', () => {
    const long = 'An exceptionally long cocktail name that fills the budget';
    expect(pageTitle(long, 'Death & Co')).toBe(
      'An exceptionally long cocktail name that…',
    );
  });

  it('keeps the first part whole when it fits alone', () => {
    expect(pageTitle('Mai Tai', 'A book title long enough to push the pair over')).toBe(
      'Mai Tai',
    );
  });
});

describe('recipeTitle', () => {
  it('names the source in full when the title fits', () => {
    const recipe = mockRecipe('Mai Tai', { source: { ...book } });

    expect(recipeTitle(recipe)).toBe('Mai Tai · Death & Co: Modern Classic Cocktails');
    expect(withBrand(recipeTitle(recipe)).length).toBeLessThanOrEqual(60);
  });

  it('falls back to the source name before its subtitle when the full one overruns', () => {
    const recipe = mockRecipe('Blue Hawaiian', { source: { ...book } });

    expect(recipeTitle(recipe)).toBe('Blue Hawaiian · Death & Co');
  });

  it('drops the source entirely when the recipe name needs the whole budget', () => {
    const recipe = mockRecipe(
      'An exceptionally long cocktail name that needs the budget',
      {
        source: { ...book },
      },
    );

    expect(recipeTitle(recipe)).toBe('An exceptionally long cocktail name that…');
  });
});

describe('recipeDescription', () => {
  const ingredients = ['Jamaican rum', 'Lime juice', 'Orgeat', 'Angostura bitters'].map(
    (name) => ({ ...bottle(name), quantity: { amount: 1, unit: 'oz' as const } }),
  );

  it('lists the first three ingredients and counts the rest', () => {
    const recipe = mockRecipe('Mai Tai', { ingredients, source: { ...book } });

    expect(recipeDescription(recipe)).toBe(
      'Mai Tai cocktail recipe from Death & Co: Modern Classic Cocktails: Jamaican rum, Lime juice, Orgeat and 1 more. Shaken, served up.',
    );
  });

  it('adds how the drink is mixed and served when the room is there', () => {
    const recipe = mockRecipe('Daiquiri', {
      ingredients: ingredients.slice(0, 2),
      source: { ...book },
    });

    expect(recipeDescription(recipe)).toBe(
      'Daiquiri cocktail recipe from Death & Co: Modern Classic Cocktails: Jamaican rum, Lime juice. Shaken, served up.',
    );
  });

  it('drops ingredients, not the source, when the list overruns', () => {
    const recipe = mockRecipe('Mai Tai', {
      ingredients: ingredients.map((ingredient) => ({
        ...ingredient,
        name: `${ingredient.name} from a small-batch producer`,
      })),
      source: { ...book },
    });

    expect(recipeDescription(recipe)).toBe(
      'Mai Tai cocktail recipe from Death & Co: Modern Classic Cocktails: Jamaican rum from a small-batch producer and 3 more. Shaken, served up.',
    );
  });

  it('cuts the source when the recipe name alone fills a description', () => {
    const recipe = mockRecipe('A'.repeat(120), { source: { ...book } });

    const description = recipeDescription(recipe);

    expect(description.length).toBeLessThanOrEqual(155);
    expect(description.endsWith('…')).toBe(true);
  });
});

describe('ingredientDescription', () => {
  const campari = bottle('Campari', {
    categories: [category('Bitter liqueur'), category('Aperitivo')],
  });
  const example = mockRecipe('Negroni Sbagliato', { source: { ...book } });

  it('names the category, the recipe count, an example and the substitutes', () => {
    expect(
      ingredientDescription(campari, {
        recipeCount: 12,
        exampleRecipe: example,
        substituteCount: 3,
      }),
    ).toBe(
      'Campari — Bitter liqueur, Aperitivo: 12 cocktail recipes use it, such as the Negroni Sbagliato from Death & Co, and 3 bottles can substitute.',
    );
  });

  it('speaks in the singular for a bottle one recipe uses', () => {
    expect(
      ingredientDescription(campari, {
        recipeCount: 1,
        exampleRecipe: example,
        substituteCount: 0,
      }),
    ).toBe(
      'Campari — Bitter liqueur, Aperitivo: 1 cocktail recipe uses it, such as the Negroni Sbagliato from Death & Co.',
    );
  });

  it('falls back to the bottle type and the catalog for a bottle no recipe uses', () => {
    expect(
      ingredientDescription(bottle('Campari'), { recipeCount: 0, substituteCount: 0 }),
    ).toBe(
      'Campari — a spirit in the Indexotica ingredient catalog: no cocktail recipe uses it yet.',
    );
  });

  it('leads with the bottle’s own description when the data has one', () => {
    const withDescription = bottle('Campari', { description: 'An Italian bitter' });

    expect(
      ingredientDescription(withDescription, { recipeCount: 12, substituteCount: 3 }),
    ).toBe(
      'An Italian bitter. 12 cocktail recipes use it, and 3 bottles can substitute.',
    );
  });
});

describe('categoryDescription', () => {
  const rum = category('Aged rum', { description: 'Rum kept in wood.' });
  const bitters = category('Aromatic bitters');
  const bottles = [bottle('Angostura'), bottle('Peychaud’s'), bottle('Boker’s')];

  it('keeps a described category to its definition', () => {
    expect(
      categoryDescription(rum, { bottles: bottles.slice(0, 2), recipeCount: 14 }),
    ).toBe(
      'Rum kept in wood. 2 bottles in the Indexotica catalog (Angostura, Peychaud’s), used in 14 cocktail recipes.',
    );
  });

  it('counts the bottles and recipes of a category nobody described', () => {
    expect(categoryDescription(bitters, { bottles, recipeCount: 1 })).toBe(
      'Aromatic bitters — 3 bottles in the Indexotica catalog (Angostura, Peychaud’s and 1 more), used in 1 cocktail recipe.',
    );
  });

  it('says so when no bottle sits in the category yet', () => {
    const empty = category('Cava');

    expect(categoryDescription(empty, { bottles: [], recipeCount: 2 })).toBe(
      'Cava — no bottle in the Indexotica catalog yet, but 2 cocktail recipes call for it.',
    );
  });
});

describe('authorDescription', () => {
  const recipes = [
    mockRecipe('Mai Tai', { source: { ...book } }),
    mockRecipe('Zombie', { source: { ...book } }),
  ];
  const bar = { name: 'Death & Co', slug: 'death-and-co' };
  const author = {
    name: 'Brian Maxwell',
    slug: 'brian-maxwell',
    description: 'Tiki blogger',
    bars: [{ ...bar }, { name: 'Existing Conditions', slug: 'existing-conditions' }],
  };

  it('names the author, their bio, their recipes’ sources and the bars they worked at', () => {
    // The bar the source already names is not named twice.
    expect(authorDescription(author, recipes)).toBe(
      'Cocktail recipes created or adapted by Brian Maxwell, Tiki blogger: 2 cocktail recipes from Death & Co, known for work at Existing Conditions.',
    );
  });

  it('cuts a long bio rather than leave the description over budget', () => {
    const long = {
      ...author,
      description: 'Tiki blogger behind Shaker of Spirits and a rum columnist',
    };

    expect(authorDescription(long, recipes)).toBe(
      'Cocktail recipes created or adapted by Brian Maxwell, Tiki blogger behind Shaker of Spirits and a rum columnist: 2 cocktail recipes from Death & Co…',
    );
  });

  it('leaves out a bar the description already names', () => {
    expect(
      authorDescription(
        {
          name: 'Brian Maxwell',
          slug: 'brian-maxwell',
          description: 'Death & Co bartender',
        },
        recipes,
      ),
    ).toBe(
      'Cocktail recipes created or adapted by Brian Maxwell, Death & Co bartender: 2 cocktail recipes from Death & Co.',
    );
  });

  it('gives the authors who share a bio their own description', () => {
    const sharedBio = { description: 'Death & Co bartender' };

    const descriptions = ['Brian Maxwell', 'Eryn Reece', 'Alex Day'].map((name) =>
      authorDescription({ name, slug: name.toLowerCase(), ...sharedBio }, recipes),
    );

    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
});

describe('barDescription', () => {
  const recipes = [mockRecipe('Mai Tai'), mockRecipe('Zombie')];

  it('joins the bar name and its location, then the recipe count', () => {
    expect(
      barDescription(
        { name: 'Death & Co', slug: 'death-and-co', location: 'New York, NY' },
        recipes,
      ),
    ).toBe(
      'Death & Co, New York, NY: 2 cocktail recipes attributed to this bar, with the ingredients each drink calls for.',
    );
  });

  it('leads with the bar’s description when the data has one', () => {
    const bar = {
      name: 'Don the Beachcomber',
      slug: 'don-the-beachcomber',
      location: 'Hollywood, CA',
      description: 'Donn Beach’s foundational tiki bar',
    };

    expect(barDescription(bar, recipes.slice(0, 1))).toBe(
      'Don the Beachcomber, Hollywood, CA — Donn Beach’s foundational tiki bar. 1 cocktail recipe on Indexotica.',
    );
  });

  it('names a bar with no location by its name alone', () => {
    expect(formatBarName({ name: 'Sway', slug: 'sway' })).toBe('Sway');
  });
});

describe('the remaining page builders', () => {
  it('titles the source page by its kind', () => {
    expect(sourceTitle({ ...book })).toBe('Death & Co: Modern Classic Cocktails · Book');
    expect(
      sourceTitle({
        type: 'youtube-channel',
        name: 'Make and Drink',
        slug: 'make-and-drink',
        links: ['https://example.com'],
        description: 'A channel.',
        recipeAmount: 10,
      }),
    ).toBe('Make and Drink · YouTube channel');
  });

  it('says how many recipes the source brings before its description', () => {
    expect(sourceDescription({ ...book })).toBe(
      'Death & Co: Modern Classic Cocktails — 1 cocktail recipe indexed from this book. A book.',
    );
  });

  it('titles the taxonomy page and keeps its description', () => {
    const taxonomy = {
      name: 'Minimalist Tiki',
      slug: 'minimalist-tiki',
      description: 'Matt Pietrek’s rum classes for tiki drinks.',
      refs: [],
      nodes: [],
    };

    expect(taxonomyTitle(taxonomy)).toBe('Minimalist Tiki · Taxonomy');
    expect(taxonomyDescription(taxonomy)).toBe(
      'Matt Pietrek’s rum classes for tiki drinks.',
    );
  });

  it('counts a taxonomy’s categories when it carries no description', () => {
    const taxonomy = {
      name: 'Smuggler’s Cove',
      slug: 'smugglers-cove',
      refs: [],
      nodes: [],
    };

    expect(taxonomyDescription(taxonomy)).toBe(
      'Smuggler’s Cove — a classification of 0 categories in the catalog.',
    );
  });

  it('gives each style its description and its recipe count', () => {
    const style = {
      slug: 'tiki',
      name: 'Tiki',
      description: 'Rum, orgeat and crushed ice: the mid-century Polynesian pop style.',
    };

    expect(styleTitle(style)).toBe('Tiki · Cocktail style');
    expect(styleDescription(style, 104)).toBe(
      'Rum, orgeat and crushed ice: the mid-century Polynesian pop style. 104 cocktail recipes in the Tiki style on Indexotica.',
    );
  });

  it('titles the ingredient and category pages with what the page is about', () => {
    expect(ingredientTitle(bottle('Lime'))).toBe('Lime · Cocktail recipes');
    expect(categoryTitle(category('Aged rum'))).toBe('Aged rum · Bottles & recipes');
  });

  it('titles the author and bar pages by the recipes they hold', () => {
    expect(authorTitle({ name: 'Brian Maxwell', slug: 'brian-maxwell' })).toBe(
      'Recipes by Brian Maxwell',
    );
    expect(
      barTitle({ name: 'Death & Co', slug: 'death-and-co', location: 'New York, NY' }),
    ).toBe('Recipes from Death & Co, New York, NY');
  });

  it('pins the brand the layout’s template appends', () => {
    expect(withBrand(pageTitle('All Recipes'))).toBe('All Recipes | Indexotica');
    expect(withBrand(SITE_TITLE)).toBe('Indexotica: Tiki & Cocktails | Indexotica');
  });
});

/**
 * The audit's findings, checked against the whole corpus: every title fits a
 * search result once the brand is appended, every description sits in the
 * 70–155 character band, and no two pages of a family share a description.
 */
const recipes = await getAllRecipes();
const ingredients = await getAllIngredients();
const categories = await getAllCategories();
const authors = await getAllAuthors();
const bars = await getAllBars();
const sources = await getAllSources();
const taxonomies = await getTaxonomies();
const styles = getRecipeStyles();

const ingredientDescriptions = await Promise.all(
  ingredients.map(async (ingredient) => {
    const [recipesFor, substitution] = await Promise.all([
      getRecipesForIngredient(ingredient),
      getSubstitutesForIngredient(ingredient),
    ]);

    return ingredientDescription(ingredient, {
      recipeCount: recipesFor.length,
      exampleRecipe: recipesFor[0],
      substituteCount: substitution?.substitutes.length ?? 0,
    });
  }),
);
const categoryDescriptions = await Promise.all(
  categories.map(async (categoryFor) => {
    const [bottles, recipesFor] = await Promise.all([
      getIngredientsForCategory(categoryFor),
      getRecipeByCategory(categoryFor),
    ]);

    return categoryDescription(categoryFor, {
      bottles,
      recipeCount: recipesFor.length,
    });
  }),
);
const authorDescriptions = await Promise.all(
  authors.map(async (author) =>
    authorDescription(author, await getRecipesByAuthor(author)),
  ),
);
const barDescriptions = await Promise.all(
  bars.map(async (bar) => barDescription(bar, await getRecipesByBar(bar))),
);
const styleDescriptions = await Promise.all(
  styles.map(async (style) =>
    styleDescription(style, (await getRecipesByStyle(style.slug)).length),
  ),
);

const titles = [
  ...recipes.map((recipe) => recipeTitle(recipe)),
  ...ingredients.map((ingredient) => ingredientTitle(ingredient)),
  ...categories.map((categoryFor) => categoryTitle(categoryFor)),
  ...authors.map((author) => authorTitle(author)),
  ...bars.map((bar) => barTitle(bar)),
  ...sources.map((source) => sourceTitle(source)),
  ...taxonomies.map((taxonomy) => taxonomyTitle(taxonomy)),
  ...styles.map((style) => styleTitle(style)),
].map(withBrand);

const descriptions = [
  ...recipes.map((recipe) => recipeDescription(recipe)),
  ...ingredientDescriptions,
  ...categoryDescriptions,
  ...authorDescriptions,
  ...barDescriptions,
  ...sources.map((source) => sourceDescription(source)),
  ...taxonomies.map((taxonomy) => taxonomyDescription(taxonomy)),
  ...styleDescriptions,
];

describe('the corpus', () => {
  it('keeps every page title within 60 characters, brand included', () => {
    expect(titles.filter((title) => title.length > 60)).toEqual([]);
    expect(titles.length).toBeGreaterThan(4000);
  });

  it('caps every description at 155 characters', () => {
    expect(descriptions.filter((description) => description.length > 155)).toEqual([]);
  });

  it('gives every description the 70 characters a search result shows', () => {
    expect(descriptions.filter((description) => description.length < 70)).toEqual([]);
  });

  it('never writes the brand into a page’s own title', () => {
    expect(titles.filter((title) => !title.endsWith(' | Indexotica'))).toEqual([]);
  });

  it('gives the authors who share a bio distinct descriptions', () => {
    const shared = authors.filter(
      (author) => author.description === 'Death & Co bartender',
    );
    const distinct = new Set(
      shared.map((author) => authorDescriptions[authors.indexOf(author)]),
    );

    expect(shared.length).toBeGreaterThan(1);
    expect(distinct.size).toBe(shared.length);
  });

  it('writes a distinct title for every page', () => {
    // A source and the taxonomy of the same name (Minimalist Tiki, Smuggler's
    // Cove) once shared a title: the source's own kind is what tells them apart.
    const duplicates = titles.filter((title, index) => titles.indexOf(title) !== index);

    expect(duplicates).toEqual([]);
  });

  it('writes a distinct description for every page of a family', () => {
    const families: [string, string[]][] = [
      ['recipes', recipes.map((recipe) => recipeDescription(recipe))],
      ['ingredients', ingredientDescriptions],
      ['categories', categoryDescriptions],
      ['authors', authorDescriptions],
      ['bars', barDescriptions],
      ['sources', sources.map((source) => sourceDescription(source))],
      ['taxonomies', taxonomies.map((taxonomy) => taxonomyDescription(taxonomy))],
      ['styles', styleDescriptions],
    ];

    for (const [family, list] of families) {
      const duplicates = list.filter(
        (description, index) => list.indexOf(description) !== index,
      );
      expect({ family, duplicates }).toEqual({ family, duplicates: [] });
    }
  });

  it('describes a recipe by its first ingredients, never all of them', () => {
    const longest = recipes
      .map((recipe) => ({ recipe, description: recipeDescription(recipe) }))
      .toSorted((a, b) => b.description.length - a.description.length)[0];

    expect(longest?.description.length).toBeLessThanOrEqual(155);
    expect(longest?.recipe.ingredients.length).toBeGreaterThan(3);
  });
});
