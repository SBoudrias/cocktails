import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { verifyInternalLinks } from './verify-internal-links.ts';

// The export gate behind the About-card bar links fix: a plain `<a>` once
// shipped without the basePath, so author pages linked to a path no deploy
// serves. The fixtures below are miniature exports, each
// exercising one verdict the gate must hand back.

const BASE_PATH = '/cocktails';

/** A throwaway export folder for one test, removed when the test ends. */
async function exportDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'export-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function writePage(dir: string, relativePath: string, body: string): Promise<void> {
  const full = path.join(dir, relativePath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, `<!doctype html><html><body>${body}</body></html>`);
}

describe('verifyInternalLinks', () => {
  it('passes an export whose links carry the basePath and resolve', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/cocktails/list/bars/death-and-co-new-york-ny">Death &amp; Co</a>',
    );
    await writePage(
      dir,
      'list/bars/death-and-co-new-york-ny.html',
      '<a href="/cocktails">home</a><a href="https://github.com">repo</a><a href="#top">top</a>',
    );

    expect(await verifyInternalLinks(dir, BASE_PATH)).toEqual([]);
  });

  it('passes a root-served export and still fails its dead links', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/list/bars/death-and-co-new-york-ny">Death &amp; Co</a><a href="/">home</a>',
    );
    await writePage(
      dir,
      'list/bars/death-and-co-new-york-ny.html',
      '<a href="/list/bars/no-such-bar">ghost bar</a>',
    );

    expect(await verifyInternalLinks(dir, '')).toEqual([
      '/list/bars/death-and-co-new-york-ny: href="/list/bars/no-such-bar" — the export has no page at /list/bars/no-such-bar',
    ]);
  });

  it('fails a link missing the basePath — the shipped bug', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'list/authors/alex-day.html',
      '<a href="/list/bars/death-and-co-new-york-ny">Death &amp; Co</a>',
    );
    await writePage(dir, 'list/bars/death-and-co-new-york-ny.html', '<p>ok</p>');

    const failures = await verifyInternalLinks(dir, BASE_PATH);
    expect(failures).toEqual([
      '/list/authors/alex-day: href="/list/bars/death-and-co-new-york-ny" is missing the basePath /cocktails',
    ]);
  });

  it('fails a basePath link to a page the export does not contain', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/cocktails/list/bars/no-such-bar">ghost bar</a>',
    );

    const failures = await verifyInternalLinks(dir, BASE_PATH);
    expect(failures).toEqual([
      '/: href="/cocktails/list/bars/no-such-bar" — the export has no page at /list/bars/no-such-bar',
    ]);
  });

  it('skips query strings and hash-only hrefs, and decodes %20', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/cocktails/list/bars/mai%20tai?search=x">query</a><a href="?page=2">pagination</a><a href="#section">anchor</a>',
    );
    await writePage(dir, 'list/bars/mai tai.html', '<p>ok</p>');

    expect(await verifyInternalLinks(dir, BASE_PATH)).toEqual([]);
  });

  it('reports an empty export rather than passing vacuously', async () => {
    const dir = await exportDir();
    const failures = await verifyInternalLinks(dir, BASE_PATH);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain('holds no HTML pages');
  });
});

describe('verifyInternalLinks on the trailing-slash export', () => {
  // The export serves its pages with trailing slashes (next.config.ts
  // `trailingSlash`): every route is written as `<route>/index.html` and
  // every internal href carries the slash. The gate must resolve that layout
  // and still fail a dead link.
  it('resolves trailing-slash hrefs against the directory export', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/list/bars/death-and-co-new-york-ny/">Death &amp; Co</a><a href="/">home</a>',
    );
    await writePage(
      dir,
      'list/bars/death-and-co-new-york-ny/index.html',
      '<a href="/list/bars/no-such-bar/">ghost bar</a>',
    );

    expect(await verifyInternalLinks(dir, '')).toEqual([
      '/list/bars/death-and-co-new-york-ny: href="/list/bars/no-such-bar/" — the export has no page at /list/bars/no-such-bar',
    ]);
  });

  it('carries the basePath on a preview build', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'index.html',
      '<a href="/pr-preview/pr-12/list/recipes/">All recipes</a>',
    );
    await writePage(
      dir,
      'list/recipes/index.html',
      '<a href="/pr-preview/pr-12/">home</a>',
    );

    expect(await verifyInternalLinks(dir, '/pr-preview/pr-12')).toEqual([]);
  });

  it('fails a trailing-slash link missing the basePath', async () => {
    const dir = await exportDir();
    await writePage(
      dir,
      'list/recipes/index.html',
      '<a href="/list/ingredients/">All ingredients</a>',
    );
    await writePage(dir, 'list/ingredients/index.html', '<p>ok</p>');

    expect(await verifyInternalLinks(dir, '/pr-preview/pr-12')).toEqual([
      '/list/recipes: href="/list/ingredients/" is missing the basePath /pr-preview/pr-12',
    ]);
  });
});
