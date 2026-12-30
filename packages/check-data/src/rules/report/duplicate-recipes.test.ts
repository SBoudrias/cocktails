import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import {
  duplicateRecipes,
  findDuplicateRecipePairs,
  type CategoryIndex,
  type RecipeEntry,
} from './duplicate-recipes.ts';

const index: CategoryIndex = {
  categoryNamesLower: new Set(['amaretto', 'tequila reposado', 'aromatic bitters']),
  ingredientFirstCategory: new Map([
    ['lazzaroni amaretto', 'amaretto'],
    ['siete leguas reposado tequila', 'tequila reposado'],
    ['fee brothers whiskey barrel-aged bitters', 'aromatic bitters'],
  ]),
};

function recipe(file: string, overrides: Partial<RecipeEntry> = {}): RecipeEntry {
  return {
    file,
    name: 'Almond Brother',
    attributions: [
      { relation: 'recipe author', source: 'Jason Littrell' },
      { relation: 'bar', source: 'Death & Co' },
    ],
    ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto')],
    ...overrides,
  };
}

/** A quantity of an ingredient, in the unit most cases transcribe. */
function oz(
  name: string,
  {
    amount = 0.25,
    unit = 'oz',
    maximum,
  }: { amount?: number; unit?: string; maximum?: number } = {},
) {
  return {
    name,
    quantity: maximum == null ? { amount, unit } : { amount, unit, maximum },
  };
}

describe('findDuplicateRecipePairs', () => {
  it('flags the same drink transcribed under two sources', () => {
    const book = recipe(
      'data/recipes/book/death-and-co/06_Agave Shaken/almond-brother.json',
    );
    const channel = recipe(
      'data/recipes/youtube-channel/make-and-drink/almond-brother.json',
      {
        // The channel copy names the generic category, the book names the
        // specific bottle — same drink once bottles collapse to categories.
        ingredients: [oz('Orgeat'), oz('Amaretto')],
      },
    );

    expect(findDuplicateRecipePairs([book, channel], index)).toEqual([
      {
        name: 'Almond Brother',
        fileA: book.file,
        fileB: channel.file,
        sharedAttributions: ['recipe author: Jason Littrell', 'bar: Death & Co'],
      },
    ]);
  });

  it('ignores same-name recipes with no attribution in common', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      attributions: [{ relation: 'recipe author', source: 'Alice' }],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      attributions: [{ relation: 'recipe author', source: 'Bob' }],
    });

    expect(findDuplicateRecipePairs([a, b], index)).toEqual([]);
  });

  it('flags a transcription that renames a bottle (brandless vs branded)', () => {
    // Old Ironsides case: the video names the bitters brandlessly, the book
    // names the Fee Brothers product — same quantities, same drink.
    const book = recipe(
      'data/recipes/book/death-and-co/05_Rum Stirred/old-ironsides.json',
      {
        ingredients: [
          oz('Fee Brothers Whiskey Barrel-Aged Bitters', { unit: 'dash', amount: 1 }),
          oz('Lazzaroni Amaretto', { unit: 'tsp', amount: 1 }),
        ],
      },
    );
    const channel = recipe(
      'data/recipes/youtube-channel/make-and-drink/old-ironsides.json',
      {
        ingredients: [
          oz('Whiskey Barrel-Aged Bitters', { unit: 'dash', amount: 1 }),
          oz('Lazzaroni Amaretto', { unit: 'tsp', amount: 1 }),
        ],
      },
    );

    expect(findDuplicateRecipePairs([book, channel], index)).toHaveLength(1);
  });

  it('flags one swapped bottle within the same category when quantities match', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto')],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Disaronno Amaretto')],
    });
    const bothBottlesMapped: CategoryIndex = {
      ...index,
      ingredientFirstCategory: new Map(index.ingredientFirstCategory).set(
        'disaronno amaretto',
        'amaretto',
      ),
    };

    expect(findDuplicateRecipePairs([a, b], bothBottlesMapped)).toHaveLength(1);
  });

  it('also surfaces one swapped bottle when every quantity matches', () => {
    // At the same quantities, a bottle swap (two unmatched names) can be a
    // transcription using the house bottle or a substitution — the check is
    // warning-level, so it surfaces the pair for review rather than staying
    // quiet and missing a rename like the Old Ironsides brandless bitters.
    const a = recipe('data/recipes/book/a/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto')],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Siete Leguas Reposado Tequila')],
    });

    expect(findDuplicateRecipePairs([a, b], index)).toHaveLength(1);
  });

  it('ignores a different take on the same drink (quantities differ)', () => {
    const a = recipe('data/recipes/book/a/recipe.json');
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Orgeat', { amount: 0.5 }), oz('Amaretto')],
    });

    expect(findDuplicateRecipePairs([a, b], index)).toEqual([]);
  });

  it('ignores the same drink filed under a distinct display name', () => {
    const a = recipe('data/recipes/book/a/recipe.json');
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      name: 'Almond Brother (Make and Drink)',
    });

    expect(findDuplicateRecipePairs([a, b], index)).toEqual([]);
  });

  it('ignores two bottles swapped for two others, even at equal quantities', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto')],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Honey syrup'), oz('Siete Leguas Reposado Tequila')],
    });

    // Four unmatched names — a different drink, not a transcription.
    expect(findDuplicateRecipePairs([a, b], index)).toEqual([]);
  });

  it('treats a matching amount range as the same quantity', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto', { maximum: 0.5 })],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Amaretto', { maximum: 0.5 }), oz('Orgeat')],
    });

    expect(findDuplicateRecipePairs([a, b], index)).toHaveLength(1);
  });

  it('separates drinks whose ranges differ', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      ingredients: [oz('Orgeat'), oz('Lazzaroni Amaretto', { maximum: 0.5 })],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      ingredients: [oz('Amaretto', { maximum: 0.75 }), oz('Orgeat')],
    });

    expect(findDuplicateRecipePairs([a, b], index)).toEqual([]);
  });

  it('is case-insensitive on names and attributions', () => {
    const a = recipe('data/recipes/book/a/recipe.json', {
      attributions: [{ relation: 'Recipe Author', source: 'jason littrell' }],
    });
    const b = recipe('data/recipes/youtube-channel/b/recipe.json', {
      name: 'almond brother',
    });

    expect(findDuplicateRecipePairs([a, b], index)).toHaveLength(1);
  });
});

describe('duplicate-recipes rule', () => {
  it('warns on the same drink transcribed under two sources, off the corpus it reads', () => {
    const twin = {
      name: 'Parity Twin',
      attributions: [{ relation: 'recipe author', source: 'Parity Twin Author' }],
      ingredients: [
        { name: 'Lime juice', type: 'juice', quantity: { amount: 1, unit: 'oz' } },
        { name: 'Simple syrup', type: 'syrup', quantity: { amount: 0.5, unit: 'oz' } },
      ],
    };
    const diagnostics = duplicateRecipes.check(
      corpusOf({
        recipes: [
          {
            filepath: path.join(
              PACKAGE_ROOT,
              'data/recipes/book/easy-tiki/01_Classic Recipes/parity-twin.json',
            ),
            data: twin,
          },
          {
            filepath: path.join(
              PACKAGE_ROOT,
              'data/recipes/youtube-channel/anders-erickson/parity-twin.json',
            ),
            data: twin,
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Possible duplicate recipe "Parity Twin":
      data/recipes/book/easy-tiki/01_Classic Recipes/parity-twin.json and data/recipes/youtube-channel/anders-erickson/parity-twin.json have the same ingredient spec and share recipe author: Parity Twin Author.
      Keep one canonical file and merge the other's refs into it.",
          "rule": "duplicate-recipes",
          "severity": "warn",
        },
      ]
    `);
  });
});
