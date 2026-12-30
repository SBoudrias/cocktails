import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { bookChapters } from './book-chapters.ts';

describe('book-chapters', () => {
  it('fails a folder that is not a chapter, an empty chapter and a duplicate slug', () => {
    const diagnostics = bookChapters.check(
      corpusOf({
        bookSources: [
          {
            slug: 'easy-tiki',
            entries: [
              {
                kind: 'directory',
                name: '01_Classic Recipes',
                recipeSlugs: ['pendulum'],
              },
              { kind: 'directory', name: '02_Modern Recipes', recipeSlugs: ['pendulum'] },
              { kind: 'directory', name: '03_Empty Chapter', recipeSlugs: [] },
              { kind: 'directory', name: 'loose-drinks', recipeSlugs: ['parity-loose'] },
              { kind: 'recipe', slug: 'parity-flat' },
            ],
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Book "easy-tiki": Duplicate recipe "pendulum" found in "02_Modern Recipes" and "01_Classic Recipes"",
          "rule": "book-chapters",
          "severity": "error",
        },
        {
          "message": "Book "easy-tiki": Chapter "03_Empty Chapter" is empty",
          "rule": "book-chapters",
          "severity": "error",
        },
        {
          "message": "Book "easy-tiki": Directory "loose-drinks" does not match chapter pattern (##_Name)",
          "rule": "book-chapters",
          "severity": "error",
        },
        {
          "message": "Book "easy-tiki": Has chapter directories but also has flat recipe files. Move all recipes into chapter directories: parity-flat.json",
          "rule": "book-chapters",
          "severity": "error",
        },
      ]
    `);
  });

  it('accepts a book whose recipes all sit in its chapters', () => {
    const diagnostics = bookChapters.check(
      corpusOf({
        bookSources: [
          {
            slug: 'easy-tiki',
            entries: [
              {
                kind: 'directory',
                name: '01_Classic Recipes',
                recipeSlugs: ['pendulum'],
              },
            ],
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });

  it('fails a flat recipe that repeats a slug of the book root', () => {
    const diagnostics = bookChapters.check(
      corpusOf({
        bookSources: [
          {
            slug: 'coconuts-and-carnage',
            entries: [
              { kind: 'recipe', slug: 'cape-town-cooler' },
              { kind: 'recipe', slug: 'cape-town-cooler' },
            ],
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Book "coconuts-and-carnage": Duplicate recipe "cape-town-cooler" found in root and "root"",
          "rule": "book-chapters",
          "severity": "error",
        },
      ]
    `);
  });
});
