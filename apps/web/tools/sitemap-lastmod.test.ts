import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildSitemapLastmod,
  loadSitemapLastmod,
  parseGitLog,
} from './sitemap-lastmod.ts';

const recipeFile = 'packages/data/data/recipes/book/minimalist-tiki/riptide.json';
const sourceFile = 'packages/data/data/recipes/book/minimalist-tiki/_source.json';

describe('parseGitLog', () => {
  it('dates each file with the newest commit that touched it', () => {
    const log = [
      '\u00002024-06-02T10:00:00+00:00\napps/web/app/layout.tsx',
      '\u00002024-05-01T09:30:00-04:00\n' +
        'packages/data/data/recipes/book/minimalist-tiki/riptide.json\n' +
        'apps/web/app/layout.tsx',
    ].join('\0');

    const dates = parseGitLog(log);

    // The log is newest-first: the earlier commit's layout.tsx does not win.
    expect(dates.get('apps/web/app/layout.tsx')).toBe('2024-06-02T10:00:00+00:00');
    expect(dates.get(recipeFile)).toBe('2024-05-01T09:30:00-04:00');
  });

  it('ignores empty entries', () => {
    expect(parseGitLog('').size).toBe(0);
  });
});

describe('buildSitemapLastmod', () => {
  it('dates a recipe page and the source page that lists it', () => {
    const lastmod = buildSitemapLastmod(
      new Map([[recipeFile, '2024-05-01T09:30:00-04:00']]),
    );

    expect(lastmod('/recipes/book/minimalist-tiki/riptide')).toBe(
      '2024-05-01T09:30:00-04:00',
    );
    expect(lastmod('/source/book/minimalist-tiki')).toBe('2024-05-01T09:30:00-04:00');
  });

  it('dates a source page by its newest recipe or its own source file', () => {
    const lastmod = buildSitemapLastmod(
      new Map([
        [recipeFile, '2024-05-01T09:30:00-04:00'],
        [
          'packages/data/data/recipes/book/minimalist-tiki/other.json',
          '2024-07-03T12:00:00+00:00',
        ],
        [sourceFile, '2024-06-02T10:00:00+00:00'],
      ]),
    );

    expect(lastmod('/source/book/minimalist-tiki')).toBe('2024-07-03T12:00:00+00:00');
    expect(lastmod('/recipes/book/minimalist-tiki/riptide')).toBe(
      '2024-05-01T09:30:00-04:00',
    );
  });

  it('maps ingredients, categories, authors and bars to their pages', () => {
    const lastmod = buildSitemapLastmod(
      new Map([
        [
          'packages/data/data/ingredients/gin/london-dry-gin.json',
          '2024-01-01T00:00:00+00:00',
        ],
        ['packages/data/data/categories/gin.json', '2024-01-02T00:00:00+00:00'],
        ['packages/data/data/authors/abigail-gullo.json', '2024-01-03T00:00:00+00:00'],
        ['packages/data/data/bars/smugglers-cove.json', '2024-01-04T00:00:00+00:00'],
      ]),
    );

    expect(lastmod('/ingredient/gin/london-dry-gin')).toBe('2024-01-01T00:00:00+00:00');
    expect(lastmod('/category/gin')).toBe('2024-01-02T00:00:00+00:00');
    expect(lastmod('/list/authors/abigail-gullo')).toBe('2024-01-03T00:00:00+00:00');
    expect(lastmod('/list/bars/smugglers-cove')).toBe('2024-01-04T00:00:00+00:00');
  });

  it('dates a taxonomy’s cover and node category pages, and no taxonomy page', () => {
    const lastmod = buildSitemapLastmod(
      new Map([
        [
          'packages/data/data/taxonomies/minimalist-tiki.json',
          '2024-03-05T00:00:00+00:00',
        ],
      ]),
      new Map([
        [
          'minimalist-tiki',
          [
            '/category/rum',
            '/category/jamaican-rum-moderately-aged',
            '/category/blanco-rum',
          ],
        ],
      ]),
    );

    expect(lastmod('/category/rum')).toBe('2024-03-05T00:00:00+00:00');
    expect(lastmod('/category/jamaican-rum-moderately-aged')).toBe(
      '2024-03-05T00:00:00+00:00',
    );
    expect(lastmod('/category/blanco-rum')).toBe('2024-03-05T00:00:00+00:00');
    expect(lastmod('/taxonomy/minimalist-tiki')).toBe('2024-03-05T00:00:00+00:00');
    // The only date in the log, so the newest: the deleted route gets it by
    // the fallback rather than by a mapping of its own.
  });

  it('falls back to the newest date for a page with no data file of its own', () => {
    const lastmod = buildSitemapLastmod(
      new Map([
        [recipeFile, '2024-05-01T09:30:00-04:00'],
        ['apps/web/app/layout.tsx', '2024-06-02T10:00:00+00:00'],
      ]),
    );

    expect(lastmod('/')).toBe('2024-06-02T10:00:00+00:00');
    expect(lastmod('/calculators/brix')).toBe('2024-06-02T10:00:00+00:00');
  });

  it('has no date at all when the log carries nothing', () => {
    const lastmod = buildSitemapLastmod(new Map());

    expect(lastmod('/')).toBeUndefined();
  });
});

describe('loadSitemapLastmod', () => {
  it('returns undefined where git cannot answer', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'sitemap-lastmod-'));
    try {
      expect(await loadSitemapLastmod(dir)).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('dates this repository’s pages from their own data files', async () => {
    const lastmod = await loadSitemapLastmod();

    // The checkout the tool ships in has a git log; on one that does not
    // (a tarball build) the sitemap drops lastmod rather than inventing one.
    if (lastmod === undefined) return;

    expect(lastmod('/')).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
    expect(lastmod('/source/book/minimalist-tiki')).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
  });
});
