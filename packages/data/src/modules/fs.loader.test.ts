import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CATEGORY_ROOT } from './constants';
import { readJSONFile } from './fs';

/**
 * What the bundler's `import.meta.glob` loader resolves to for a JSON file: a
 * module namespace carrying the file's keys as named exports plus a `default`
 * export holding the record itself. The vitest globs stub never produces that
 * shape, so this file pins the unwrapping with loaders of its own.
 */
const namespace = {
  $schema: '../../schemas/category.schema.json',
  name: 'Orgeat',
  default: {
    $schema: '../../schemas/category.schema.json',
    name: 'Orgeat',
  },
};

vi.mock(import('../../globs'), () => ({
  getJSONLoader: (relativePath: string): (() => Promise<unknown>) | undefined => {
    if (relativePath.endsWith('/namespace.json')) {
      return () => Promise.resolve(namespace);
    }
    if (relativePath.endsWith('/array.json')) {
      return () => Promise.resolve({ default: ['rye', 'sweet vermouth'] });
    }
    if (relativePath.endsWith('/record.json')) {
      return () =>
        Promise.resolve({ $schema: '../schemas/recipe.schema.json', name: 'Mojito' });
    }
    return undefined;
  },
}));

describe('readJSONFile through the bundler loader', () => {
  it('unwraps the JSON module namespace and drops its $schema pointer', async () => {
    const loaded = await readJSONFile<Record<string, unknown>>(
      path.join(CATEGORY_ROOT, 'namespace.json'),
    );

    expect(loaded).toStrictEqual({ name: 'Orgeat' });
  });

  it('unwraps a namespace whose record is an array', async () => {
    const loaded = await readJSONFile<string[]>(path.join(CATEGORY_ROOT, 'array.json'));

    expect(loaded).toStrictEqual(['rye', 'sweet vermouth']);
  });

  it('drops the pointer when the loader resolves straight to the record', async () => {
    const loaded = await readJSONFile<Record<string, unknown>>(
      path.join(CATEGORY_ROOT, 'record.json'),
    );

    expect(loaded).toStrictEqual({ name: 'Mojito' });
  });
});
