import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { listHubRoutes } from './list-hub-routes.ts';

// The offline shell precaches the /list/ hub pages. Both the precache baker
// and the offline verifier read them from listHubRoutes, so the pair cannot
// drift — and a new hub page joins the precache with no edit to either. The
// fixtures below are miniature app routers plus miniature exports.

/** A throwaway folder on disk for one test, removed when the test ends. */
async function tempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** The two fixture trees a test reads: the app router and the export. */
async function tempTrees(): Promise<{ appListDir: string; exportDir: string }> {
  return {
    appListDir: await tempDir('list-app-'),
    exportDir: await tempDir('list-export-'),
  };
}

async function writePage(root: string, relativePath: string): Promise<void> {
  const full = path.join(root, relativePath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, '<!doctype html><html><body></body></html>');
}

/** A miniature app router: the hub pages plus a dynamic style leaf route. */
async function writeAppRoutes(
  appListDir: string,
  extraHubPages: string[] = [],
): Promise<void> {
  for (const hub of ['recipes', 'authors', ...extraHubPages]) {
    await writePage(appListDir, `${hub}/page.tsx`);
  }
  await writePage(appListDir, 'style/page.tsx');
  await writePage(appListDir, 'style/[slug]/page.tsx');
  await writePage(appListDir, 'authors/[name]/page.tsx');
}

async function writeStyleLeaves(exportDir: string, slugs: string[]): Promise<void> {
  // The export writes each route as its own directory with an index.html.
  for (const slug of slugs) {
    await writePage(exportDir, `list/style/${slug}/index.html`);
  }
}

describe('listHubRoutes', () => {
  it('derives every static list route plus the exported style leaves', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writeAppRoutes(appListDir);
    await writeStyleLeaves(exportDir, ['tiki', 'non-alcoholic']);

    expect(await listHubRoutes(appListDir, exportDir)).toEqual([
      'list/authors',
      'list/recipes',
      'list/style',
      'list/style/non-alcoholic',
      'list/style/tiki',
    ]);
  });

  it('picks up a new hub page with no list to edit', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writeAppRoutes(appListDir, ['taxonomies']);
    await writeStyleLeaves(exportDir, ['tiki']);

    expect(await listHubRoutes(appListDir, exportDir)).toContain('list/taxonomies');
  });

  it('never walks dynamic routes: a per-entity page is not a hub', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writeAppRoutes(appListDir);
    await writeStyleLeaves(exportDir, ['tiki']);

    const routes = await listHubRoutes(appListDir, exportDir);
    expect(routes.filter((route) => route.includes('['))).toEqual([]);
    expect(routes).not.toContain('list/authors/[name]');
  });

  it('fails loudly when the precached family has no exported pages', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writeAppRoutes(appListDir);

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /precached list family list\/style has no exported pages/,
    );
  });

  it('fails loudly when a precached family lost its route', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writePage(appListDir, 'recipes/page.tsx');
    await writePage(appListDir, 'style/page.tsx');
    await writeStyleLeaves(exportDir, ['tiki']);

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /precached list family list\/style has no dynamic route/,
    );
  });

  it('fails loudly when the app router holds no list page at all', async () => {
    const { appListDir, exportDir } = await tempTrees();
    await writePage(appListDir, 'style/[slug]/page.tsx');
    await writeStyleLeaves(exportDir, ['tiki']);

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /no list page routes found/,
    );
  });
});
