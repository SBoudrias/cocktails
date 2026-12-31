import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORY_ROOT } from './constants';
import { readJSONFile } from './fs';

/** A shipped category file: the bundler-loader branch when vitest's data bundle serves it. */
const categoryFile = path.join(CATEGORY_ROOT, 'grapefruit-bitters.json');

/** A scratch file outside the corpus, so no loader knows it and the node:fs read runs. */
async function withScratchFile(
  contents: unknown,
  run: (filepath: string) => Promise<void>,
): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cocktails-fs-test-'));
  const filepath = path.join(dir, 'scratch.json');
  await fs.writeFile(filepath, JSON.stringify(contents));
  try {
    await run(filepath);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

describe('readJSONFile', () => {
  it('drops the $schema pointer the file carries and keeps everything else', async () => {
    const raw: Record<string, unknown> = JSON.parse(
      await fs.readFile(categoryFile, 'utf8'),
    );
    expect(raw.$schema).toBe('../../schemas/category.schema.json');

    const loaded = await readJSONFile<Record<string, unknown>>(categoryFile);

    expect(loaded).not.toHaveProperty('$schema');
    const { $schema: _schema, ...rest } = raw;
    expect(loaded).toEqual(rest);
    expect(loaded?.name).toBe(raw.name);
  });

  it('drops it on the node:fs read too', async () => {
    await withScratchFile(
      {
        $schema: '../../../schemas/ingredient.schema.json',
        name: 'Orgeat',
        type: 'syrup',
      },
      async (filepath) => {
        const loaded = await readJSONFile<Record<string, unknown>>(filepath);
        expect(loaded).toEqual({ name: 'Orgeat', type: 'syrup' });
      },
    );
  });

  it('keeps an array root an array instead of spreading its indexes', async () => {
    await withScratchFile(['rye', 'sweet vermouth'], async (filepath) => {
      const loaded = await readJSONFile<string[]>(filepath);
      expect(loaded).toStrictEqual(['rye', 'sweet vermouth']);
    });
  });

  it('returns undefined for a missing file', async () => {
    const missing = path.join(CATEGORY_ROOT, 'no-such-category.json');
    expect(await readJSONFile(missing)).toBeUndefined();
  });

  it('hands every caller its own object', async () => {
    const first = await readJSONFile<Record<string, unknown>>(categoryFile);
    const second = await readJSONFile<Record<string, unknown>>(categoryFile);
    if (!first || !second) throw new Error('category file missing');
    first.name = 'Mutated';
    expect(second.name).not.toBe('Mutated');
  });
});
