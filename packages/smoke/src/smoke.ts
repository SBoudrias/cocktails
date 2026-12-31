#!/usr/bin/env -S node --no-warnings

/**
 * Post-deploy smoke test: fetch a deployed copy of the site and fail loudly
 * if it is not live, or if its pages are broken.
 *
 *   yarn workspace @cocktails/smoke smoke <deployed-base-url> [absolute-local-out-dir]
 *
 * With a local out dir, the script first waits until the deployed home page
 * references the same hashed `/_next/static/` assets as the local build, so a
 * stale copy of the previous deploy (GitHub Pages lags the push by a minute or
 * two, and a push by another PR cancels the publish in flight, so under load it
 * can take several minutes) can never pass for the new one.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const LIVE_TIMEOUT_MS = Number(process.env.SMOKE_LIVE_TIMEOUT_S ?? 8 * 60) * 1000;
const LIVE_POLL_MS = 10_000;
const FETCH_TIMEOUT_MS = 30_000;
const MIN_HTML_BYTES = 5_000;
const MIN_SEARCH_INDEX_ENTRIES = 100;

const [baseArg, outDir] = process.argv.slice(2);
if (!baseArg) {
  console.error('usage: smoke <deployed-base-url> [local-out-dir]');
  process.exit(2);
}

const base = new URL(baseArg.endsWith('/') ? baseArg : `${baseArg}/`);
// The path the app was built with, e.g. "/" in production or
// "/pr-preview/pr-12/" for a PR preview.
const basePath = base.pathname;
// Cache buster: GitHub Pages' CDN may hold the previous deploy for minutes.
const bust = String(Date.now());

async function get(path: string): Promise<{ status: number; body: string }> {
  const url = new URL(path, base);
  url.searchParams.set('smoke', bust);
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'Cache-Control': 'no-cache' },
  });
  // Only read the body of a successful response: an error page proves nothing.
  return { status: res.status, body: res.ok ? await res.text() : '' };
}

function assetsOf(html: string) {
  return new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? []);
}

async function waitUntilLive() {
  const deadline = Date.now() + LIVE_TIMEOUT_MS;
  const expected = outDir
    ? assetsOf(await readFile(join(outDir, 'index.html'), 'utf8'))
    : null;
  if (expected?.size === 0) {
    throw new Error(`${outDir}/index.html references no /_next/static assets`);
  }

  let last = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const { status, body } = await get('');
      const deployed = assetsOf(body);
      const stale = expected ? [...expected].filter((asset) => !deployed.has(asset)) : [];
      if (status === 200 && stale.length === 0) return;
      last =
        status !== 200
          ? `home page returned ${status}`
          : `home page still serves a previous deploy (missing ${stale.length} of ${expected?.size} assets, e.g. ${stale[0]})`;
    } catch (error) {
      last = `home page fetch failed: ${messageOf(error)}`;
    }
    console.log(`waiting for deploy to go live: ${last}`);
    await new Promise((resolve) => setTimeout(resolve, LIVE_POLL_MS));
  }
  throw new Error(`deploy never went live at ${base}: ${last}`);
}

const failures: string[] = [];

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function hasMarker(body: string, marker: string | RegExp) {
  return typeof marker === 'string' ? body.includes(marker) : marker.test(body);
}

async function checkPage(route: string, markers: (string | RegExp)[]) {
  // The export serves its pages with trailing slashes (next.config.ts): the
  // sitemap and search-index hrefs carry the route without one, and the
  // deploy redirects it to the slash form — fetch the canonical one.
  const path = route === '' || route.endsWith('/') ? route : `${route}/`;
  const label = `/${path}`;
  try {
    const { status, body } = await get(path);
    if (status !== 200) return failures.push(`${label}: HTTP ${status}`);
    if (body.length < MIN_HTML_BYTES) {
      return failures.push(`${label}: only ${body.length} bytes`);
    }
    // The brand rides at the end of a page's own title (the layout's title
    // template appends it; the home page's title starts with it).
    const missing = ['<header', /<title>[^<]*Indexotica/, ...markers].filter(
      (marker) => !hasMarker(body, marker),
    );
    if (missing.length > 0) {
      return failures.push(`${label}: missing marker(s) ${missing.join(', ')}`);
    }
    // The not-found boundary is embedded in every page's payload, so match the 404 <title> only.
    if (body.includes('<title>404')) {
      return failures.push(`${label}: renders the 404 page`);
    }
    console.log(`ok  ${label}`);
  } catch (error) {
    failures.push(`${label}: ${messageOf(error)}`);
  }
}

// A deploy resource that must be there and must validate: fetched, handed to
// `read` (which throws when the resource is wrong), and reported under its
// route — a failure lands in `failures` and drops the value the reader returns.
async function checkResource<T>(
  path: string,
  read: (body: string) => { detail: string; value: T },
): Promise<T | undefined> {
  try {
    const { status, body } = await get(path);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const { detail, value } = read(body);
    console.log(`ok  /${path} (${detail})`);
    return value;
  } catch (error) {
    failures.push(`/${path}: ${messageOf(error)}`);
    return undefined;
  }
}

// The search index: valid JSON, plenty of recipes with search text. Picks the
// recipe to open on its own page — the entries with no entity kind are the
// recipes, and its name must be plain (no HTML-escaped characters).
function readSearchIndex(body: string): {
  detail: string;
  value: { path: string; name: string } | undefined;
} {
  const index: Record<string, { name?: string; searchText?: string; kind?: string }> =
    JSON.parse(body);
  const entries = Object.entries(index);
  if (entries.length < MIN_SEARCH_INDEX_ENTRIES) {
    throw new Error(`only ${entries.length} entries`);
  }
  if (entries.some(([, entry]) => !entry.name || !entry.searchText)) {
    throw new Error('entries without a name or searchText');
  }
  const found = entries.find(
    ([href, entry]) =>
      entry.kind == null &&
      href.startsWith('/recipes/') &&
      /^[A-Za-z0-9 ]+$/.test(entry.name ?? ''),
  );
  const route = found?.[0].replace(/^\//, '');
  const name = found?.[1].name;

  return {
    detail: `${entries.length} recipes`,
    value: route && name ? { path: route, name } : undefined,
  };
}

// The sitemap lists every page. Its URLs carry the production origin, and
// production serves the app from its root, so the route is the URL's path.
// (The sitemap is always built from the production siteUrl, so this holds on a
// preview run too.)
function readSitemapRoutes(body: string): { detail: string; value: string[] } {
  const routes = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].flatMap((match) =>
    match[1] ? [new URL(match[1]).pathname.replace(/^\//, '')] : [],
  );
  if (routes.length === 0) throw new Error('no <loc> entries');

  return { detail: `${routes.length} urls`, value: routes };
}

function firstRouteOf(routes: string[], type: string): string | undefined {
  return routes.find((route) => route.startsWith(`${type}/`));
}

async function main() {
  await waitUntilLive();

  // Home page: the static HTML must contain the header and the nav links.
  await checkPage('', [`href="${basePath}list/recipes/"`]);

  // Search index route: a recipe to open on its own page, taken from it.
  const recipe = await checkResource('data/search-index.json', readSearchIndex);

  // Sitemap: lists every page; pick one deep page per type from it.
  const routes = (await checkResource('sitemap-0.xml', readSitemapRoutes)) ?? [];

  if (recipe) await checkPage(recipe.path, [recipe.name]);
  else if (failures.length === 0) {
    failures.push('search index has no recipe to open');
  }
  const category = firstRouteOf(routes, 'category');
  const ingredient = firstRouteOf(routes, 'ingredient');
  if (category) await checkPage(category, []);
  else failures.push('sitemap lists no /category/ page');
  if (ingredient) await checkPage(ingredient, []);
  else failures.push('sitemap lists no /ingredient/ page');
  await checkPage('list/ingredients', []);
  await checkPage('list/recipes', []);

  if (failures.length > 0) {
    for (const failure of failures) console.error(`::error::smoke: ${failure}`);
    console.error(`\nSMOKE FAILED (${failures.length}) at ${base}`);
    process.exit(1);
  }
  console.log(`\nSmoke passed at ${base}`);
}

try {
  await main();
} catch (error) {
  console.error(`::error::smoke: ${messageOf(error)}`);
  process.exit(1);
}
