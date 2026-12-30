import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { bookChapters } from './book-chapters.ts';

/** Recipe files at these paths below a book's folder, as the store holds them. */
function recipesIn(book: string, files: readonly string[]) {
  return files.map((file) => ({
    filepath: path.join(PACKAGE_ROOT, 'data/recipes/book', book, file),
    data: { name: path.basename(file, '.json') },
  }));
}

describe('book-chapters', () => {
  it('fails a folder that is not a chapter, an empty chapter and a duplicate slug', () => {
    const diagnostics = bookChapters.check(
      corpusOf({
        bookFolders: [
          {
            slug: 'easy-tiki',
            folders: [
              '01_Classic Recipes',
              '02_Modern Recipes',
              '03_Empty Chapter',
              'loose-drinks',
            ],
          },
        ],
        recipes: recipesIn('easy-tiki', [
          '01_Classic Recipes/pendulum.json',
          '02_Modern Recipes/pendulum.json',
          'loose-drinks/parity-loose.json',
          'parity-flat.json',
          '_source.json',
        ]),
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
        bookFolders: [{ slug: 'easy-tiki', folders: ['01_Classic Recipes'] }],
        recipes: recipesIn('easy-tiki', ['01_Classic Recipes/pendulum.json']),
      }),
    );

    expect(diagnostics).toEqual([]);
  });

  it('sees a recipe under the name the store holds it, after a rename', () => {
    const diagnostics = bookChapters.check(
      corpusOf({
        bookFolders: [
          { slug: 'easy-tiki', folders: ['01_Classic Recipes', '02_Modern Recipes'] },
        ],
        // A file-name fix renamed 01_Classic Recipes/wrong-slug.json to
        // pendulum.json in the store; the disk still holds the old name.
        recipes: recipesIn('easy-tiki', [
          '02_Modern Recipes/pendulum.json',
          '01_Classic Recipes/pendulum.json',
        ]),
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Book "easy-tiki": Duplicate recipe "pendulum" found in "02_Modern Recipes" and "01_Classic Recipes"",
      ]
    `);
  });
});
