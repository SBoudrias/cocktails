import type { Dirent } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * The /list/ hub pages the offline shell precaches, derived from the app's
 * route tree and the built export instead of a hand-kept URL list — a new
 * hub page (a new `app/list/<name>/page.tsx`, e.g. /list/taxonomies) joins
 * the precache and the offline verifier with no edit to either.
 *
 * Two halves:
 * - every route under `app/list` with no dynamic segment is a hub index page
 *   (list/recipes, list/authors, ...). The route tree is the source of truth,
 *   so a hub missing from the export stays a loud failure at the caller
 *   rather than silently dropping out of the list.
 * - the leaf pages of the families named in PRECACHED_LEAF_FAMILIES are read
 *   from the built export (`out/list/style/<slug>/index.html` — the export
 *   serves trailing slashes): their params come from a code-defined closed
 *   set (the ~14 styles), so a new style is precached on the next build.
 *
 * Both the precache baker (generate-sw-precache.ts) and the offline verifier
 * (verify-offline.ts) call this, so the manifest they check cannot drift from
 * what the app actually ships.
 */

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

/**
 * Dynamic /list/ families precached leaf by leaf. Only a family whose pages
 * are a small, closed set defined in code belongs here: the ~14 styles are
 * tens of KB each and are nav destinations (the offline fallback and the
 * fresh-install checks land on them). The author (264 pages) and bar (150)
 * leaves are per-entity pages, catalog-rendered like recipes, and stay out of
 * the precache — they work offline through the runtime cache once visited.
 */
const PRECACHED_LEAF_FAMILIES = ['list/style'];

const isDynamicSegment = (segment: string) => segment.startsWith('[');

/**
 * Every page route under a list app dir, as its route path ("list/recipes").
 * Dynamic segments are not walked: a param route yields one page per record,
 * never a single hub page.
 */
async function listIndexRoutes(dir: string, segments: string[]): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });

  const routes = entries.some((entry) => entry.isFile() && entry.name === 'page.tsx')
    ? [segments.join('/')]
    : [];

  const nested = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && !isDynamicSegment(entry.name))
      .map((entry) =>
        listIndexRoutes(path.join(dir, entry.name), [...segments, entry.name]),
      ),
  );

  return [...routes, ...nested.flat()];
}

/** The route patterns under a list app dir, dynamic segments included. */
async function listRoutePatterns(dir: string, segments: string[]): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });

  const patterns = entries.some((entry) => entry.isFile() && entry.name === 'page.tsx')
    ? [segments.join('/')]
    : [];

  const nested = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map((entry) =>
        listRoutePatterns(path.join(dir, entry.name), [...segments, entry.name]),
      ),
  );

  return [...patterns, ...nested.flat()];
}

/**
 * The exported leaf pages of a precached family ("list/style/tiki"). The
 * export is the only place the family's params are enumerated: they come
 * from @cocktails/data (getRecipeStyles), which a plain node script cannot
 * load.
 */
async function listLeafRoutes(outDir: string, family: string): Promise<string[]> {
  const familyDir = path.join(outDir, ...family.split('/'));

  let entries: Dirent[];
  try {
    entries = await readdir(familyDir, { withFileTypes: true });
  } catch {
    throw new Error(
      `precached list family ${family} has no exported pages: ${familyDir} not found — run \`yarn workspace @cocktails/web build\` before this script`,
    );
  }

  // Each exported page is its own directory holding an index.html (the
  // trailing-slash export layout); a directory without one is not a page.
  const leaves = (
    await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map(async (entry) => {
          const indexHtml = path.join(familyDir, entry.name, 'index.html');
          const isPage = (await stat(indexHtml).catch(() => undefined))?.isFile();
          return isPage ? `${family}/${entry.name}` : undefined;
        }),
    )
  ).filter((route) => route !== undefined);

  if (leaves.length === 0) {
    throw new Error(
      `precached list family ${family} exported no pages in ${familyDir} — the export is incomplete`,
    );
  }

  return leaves;
}

/**
 * The hub routes ("list/recipes", "list/style/tiki") the offline experience
 * precaches, sorted for a stable manifest.
 */
export async function listHubRoutes(
  listAppDir: string = path.join(repoRoot, 'apps', 'web', 'app', 'list'),
  outDir: string = path.join(repoRoot, 'apps', 'web', 'out'),
): Promise<string[]> {
  const [indexRoutes, patterns] = await Promise.all([
    listIndexRoutes(listAppDir, ['list']),
    listRoutePatterns(listAppDir, ['list']),
  ]);

  const leaves = await Promise.all(
    PRECACHED_LEAF_FAMILIES.map(async (family) => {
      // A family declared here but gone from the route tree is a stale
      // declaration, not an empty list: fail loudly instead of precaching
      // nothing where the offline story expects those pages.
      const hasDynamicRoute = patterns.some(
        (pattern) =>
          pattern.startsWith(`${family}/`) &&
          isDynamicSegment(pattern.slice(family.length + 1)),
      );
      if (!hasDynamicRoute) {
        throw new Error(
          `precached list family ${family} has no dynamic route in ${listAppDir} — update PRECACHED_LEAF_FAMILIES in apps/web/tools/list-hub-routes.ts`,
        );
      }

      return listLeafRoutes(outDir, family);
    }),
  );

  if (indexRoutes.length === 0) {
    throw new Error(
      `no list page routes found in ${listAppDir} — the app router directory moved or emptied`,
    );
  }

  return [...indexRoutes, ...leaves.flat()].toSorted();
}
