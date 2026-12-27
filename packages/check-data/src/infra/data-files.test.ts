import { describe, expect, it } from 'vitest';
import { dataExtensionOfSchema, dataFileStem, isSourceFileName } from './data-files.ts';

describe('dataFileStem', () => {
  it('drops the data extension from the file name only', () => {
    expect(dataFileStem('data/recipes/book/source/slug.recipe.json')).toBe('slug.recipe');
    expect(dataFileStem('data/recipes/podcast/cocktail-college/_source.podcast')).toBe(
      '_source',
    );
  });
});

describe('isSourceFileName', () => {
  it('accepts a _source data file whatever its extension', () => {
    expect(isSourceFileName('_source.json')).toBe(true);
    expect(
      isSourceFileName('data/recipes/podcast/cocktail-college/_source.podcast'),
    ).toBe(true);
  });

  it('rejects other names and non-data files', () => {
    expect(isSourceFileName('source.json')).toBe(false);
    expect(isSourceFileName('_source.txt')).toBe(false);
  });
});

describe('dataExtensionOfSchema', () => {
  it('gives a schema with a content mapper extension its own extension', () => {
    expect(dataExtensionOfSchema('podcast.schema.json')).toBe('.podcast');
  });

  it('keeps .json for every other schema', () => {
    expect(dataExtensionOfSchema('recipe.schema.json')).toBe('.json');
    expect(dataExtensionOfSchema('ingredient.schema.json')).toBe('.json');
  });
});
