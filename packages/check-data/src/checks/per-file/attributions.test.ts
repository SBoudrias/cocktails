import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { combinedAuthors } from './attributions.ts';
import { authorSources } from './author-sources.ts';
import { servingsFloors } from './servings.ts';

describe('combined-authors', () => {
  it('fails on an author credit naming several people, sparing a short name', () => {
    const diagnostics = combinedAuthors.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/sour.json',
            data: {
              name: 'Sour',
              attributions: [
                { relation: 'recipe author', source: 'Parity Person and Parity Other' },
                { relation: 'adapted by', source: 'Make and Drink' },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Combined authors in sour.json: "Parity Person and Parity Other". Split into separate attributions, one per person.",
      ]
    `);
  });
});

describe('author-sources', () => {
  it('fails on an author source that resolves to no entity or source folder', () => {
    const diagnostics = authorSources.check(
      corpusOf({
        authors: [
          {
            filepath: '/data/authors/ada.json',
            data: {
              name: 'Ada',
              sources: [
                { type: 'bar', slug: 'ghost-bar' },
                { type: 'book', slug: 'ghost-book' },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Author "Ada" references unknown bar "ghost-bar" in ada.json. Use the slug of a bar entity file (name and location).",
        "Author "Ada" references unknown book source "ghost-book" in ada.json.",
      ]
    `);
  });
});

describe('servings', () => {
  it('fails on an ingredient spread under one drop per serving', () => {
    const diagnostics = servingsFloors.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/floored.json',
            data: {
              name: 'Floored',
              servings: 50,
              ingredients: [
                {
                  name: 'Bitters',
                  type: 'bitter',
                  quantity: { amount: 1, unit: 'dash' },
                },
                {
                  name: 'Lime juice',
                  type: 'juice',
                  quantity: { amount: 50, unit: 'oz' },
                },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Recipe "Floored": "Bitters" (1 dash across 50 servings) comes to 0.019 ml per serving, under the one-drop floor of 0.052 ml — the servings count or the quantity is likely wrong in floored.json",
      ]
    `);
  });
});
