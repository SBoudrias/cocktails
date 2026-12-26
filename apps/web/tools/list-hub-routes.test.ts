import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listHubRoutes } from './list-hub-routes.ts';

// The offline shell precaches the /list/ hub pages. Both the precache baker
// and the offline verifier read them from listHubRoutes, so the pair cannot
// drift — and a new hub page joins the precache with no edit to either. The
// fixtures below are miniature app routers plus miniature exports.

let appListDir: string;
let exportDir: string;

beforeEach(async () => {
  appListDir = await mkdtemp(path.join(tmpdir(), 'list-app-'));
  exportDir = await mkdtemp(path.join(tmpdir(), 'list-export-'));
});

afterEach(async () => {
  await rm(appListDir, { recursive: true, force: true });
  await rm(exportDir, { recursive: true, force: true });
});

async function writePage(root: string, relativePath: string): Promise<void> {
  const full = path.join(root, relativePath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, '<!doctype html><html><body></body></html>');
}

/** A miniature app router: the hub pages plus a dynamic style leaf route. */
async function writeAppRoutes(extraHubPages: string[] = []): Promise<void> {
  for (const hub of ['recipes', 'authors', ...extraHubPages]) {
    await writePage(appListDir, `${hub}/page.tsx`);
  }
  await writePage(appListDir, 'style/page.tsx');
  await writePage(appListDir, 'style/[slug]/page.tsx');
  await writePage(appListDir, 'authors/[name]/page.tsx');
}

async function writeStyleLeaves(slugs: string[]): Promise<void> {
  for (const slug of slugs) {
    await writePage(exportDir, `list/style/${slug}.html`);
  }
}

describe('listHubRoutes', () => {
  it('derives every static list route plus the exported style leaves', async () => {
    await writeAppRoutes();
    await writeStyleLeaves(['tiki', 'non-alcoholic']);

    expect(await listHubRoutes(appListDir, exportDir)).toEqual([
      'list/authors',
      'list/recipes',
      'list/style',
      'list/style/non-alcoholic',
      'list/style/tiki',
    ]);
  });

  it('picks up a new hub page with no list to edit', async () => {
    await writeAppRoutes(['taxonomies']);
    await writeStyleLeaves(['tiki']);

    expect(await listHubRoutes(appListDir, exportDir)).toContain('list/taxonomies');
  });

  it('never walks dynamic routes: a per-entity page is not a hub', async () => {
    await writeAppRoutes();
    await writeStyleLeaves(['tiki']);

    const routes = await listHubRoutes(appListDir, exportDir);
    expect(routes.filter((route) => route.includes('['))).toEqual([]);
    expect(routes).not.toContain('list/authors/[name]');
  });

  it('fails loudly when the precached family has no exported pages', async () => {
    await writeAppRoutes();

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /precached list family list\/style has no exported pages/,
    );
  });

  it('fails loudly when a precached family lost its route', async () => {
    await writePage(appListDir, 'recipes/page.tsx');
    await writePage(appListDir, 'style/page.tsx');
    await writeStyleLeaves(['tiki']);

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /precached list family list\/style has no dynamic route/,
    );
  });

  it('fails loudly when the app router holds no list page at all', async () => {
    await writePage(appListDir, 'style/[slug]/page.tsx');
    await writeStyleLeaves(['tiki']);

    await expect(listHubRoutes(appListDir, exportDir)).rejects.toThrow(
      /no list page routes found/,
    );
  });
});
