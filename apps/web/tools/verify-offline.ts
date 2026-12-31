#!/usr/bin/env -S node --no-warnings

/**
 * Offline verification harness for the built static export: drives headless
 * Chrome over the DevTools protocol against a local server that mirrors
 * GitHub Pages' URL layout (route → route/index.html, the export's
 * trailing-slash layout), and asserts the full offline story of the PWA end
 * to end on the exact bytes a deploy ships.
 *
 *   node apps/web/tools/verify-offline.ts
 *
 * Run after `yarn workspace @cocktails/web build` (the export must exist and
 * its sw.js must be baked). "Offline" is real: the harness's own server
 * refuses every connection, so service worker fallbacks are exercised by
 * genuine network failures, not by emulation quirks. The matrix:
 *
 * - install: scope-namespaced cache names, a precache that holds the app
 *   shell, the catalog, the search index and the list hubs;
 * - offline on a fresh install (nothing but the home page ever visited):
 *   home, list hubs, search, the precached catalog served to pages, and the
 *   offline fallback for unvisited routes;
 * - catalog-rendered pages (category/ingredient) visited online, then offline;
 * - a simulated redeploy (new sw.js version, precache pruned of chunks the
 *   old deploy's pages reference), then offline again: pages visited before
 *   the update must still work — the runtime cache survival and the activate
 *   migration are what make that hold;
 * - the pull-to-update gesture end to end, the real component driven by
 *   raw touch events (the installed display-mode emulated through
 *   matchMedia): a pull on a page the redeploy made stale reloads onto the
 *   new deploy's bytes; a pull on the current deploy says "Up to date" and
 *   reloads nothing. The origin serves GitHub Pages' real max-age=600 the
 *   whole run, so the verdicts prove the worker fetches revalidate past
 *   the HTTP cache, not around it.
 *
 * This script FAILS LOUDLY: every failed check is named and the exit code is
 * non-zero, and a missing export, an unbaked sw.js or a missing Chrome
 * aborts before the browser starts. No new dependencies: node's built-in
 * WebSocket and fetch speak the DevTools protocol directly.
 *
 * Chrome is found via $CHROME_BIN or the usual installed paths.
 */
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connectPage, findChrome, launchChrome } from './chrome-devtools.ts';
import { listHubRoutes } from './list-hub-routes.ts';
import { sleep, untilCount, untilTrue } from './polling.ts';
import { emulateInstalledApp, pullDown } from './pull-gesture.ts';
import { startExportServer } from './static-export-server.ts';

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const outDir = path.join(repoRoot, 'apps', 'web', 'out');

// The base path the export was built with — the same variable next.config.ts
// reads, so a preview build (its own base path) verifies with the same
// command. The SW scopes everything under it; the server mirrors the deploy
// layout accordingly.
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const INSTALL_TIMEOUT_MS = 90_000;

// ---------------------------------------------------------------------------
// Pre-flight: the export must exist and be baked — this script verifies what
// a deploy ships, so it never runs against a partial output.
// ---------------------------------------------------------------------------

async function assertFile(relative: string): Promise<void> {
  try {
    await access(path.join(outDir, relative), fsConstants.F_OK);
  } catch {
    throw new Error(
      `required export file missing: apps/web/out/${relative} — run \`yarn workspace @cocktails/web build\` before this script`,
    );
  }
}

await assertFile('sw.js');
await assertFile('data/catalog.json');
await assertFile('data/search-index.json');
await assertFile('index.html');
await assertFile('offline/index.html');
// The /list/ hub pages the shell precaches, from the same derivation the
// precache baker uses (list-hub-routes.ts) — a new hub page is verified with
// no edit here, and the two can never drift apart.
const LIST_HUBS = await listHubRoutes();
await Promise.all(LIST_HUBS.map((hub) => assertFile(`${hub}/index.html`)));

const swSource = await readFile(path.join(outDir, 'sw.js'), 'utf8');
if (swSource.includes('__SW_VERSION__') || swSource.includes('const PRECACHE = [];')) {
  throw new Error(
    'out/sw.js is not baked (placeholders present) — run `yarn workspace @cocktails/web build` before this script',
  );
}
const versionMatch = swSource.match(/const VERSION = '([^']+)';/);
if (!versionMatch) throw new Error('out/sw.js carries no baked VERSION constant');
const deployAVersion = versionMatch[1]!;

// The deploy stamp every exported page must carry in its head: the
// pull-to-update gesture compares it against the origin's current page
// to decide whether anything changed. An unstamped export means the
// build never ran the stamping pass (generate-sw-precache.ts), and the
// pull's verdicts would be meaningless.
const homeSource = await readFile(path.join(outDir, 'index.html'), 'utf8');
if (!homeSource.includes(`name="deploy-version" content="${deployAVersion}"`)) {
  throw new Error(
    `out/index.html carries no deploy-version stamp matching sw.js's VERSION ${deployAVersion} — the build must run apps/web/tools/generate-sw-precache.ts, which stamps every exported page`,
  );
}

const precacheMatch = swSource.match(/const PRECACHE = (\[[\s\S]*?\n\]);/);
if (!precacheMatch) throw new Error('out/sw.js carries no baked PRECACHE array');
const precacheUrls: string[] = JSON.parse(precacheMatch[1]!);

const catalog = JSON.parse(
  await readFile(path.join(outDir, 'data/catalog.json'), 'utf8'),
) as {
  cards: Record<string, [string, string]>;
  lists: Record<string, [string, unknown][]>;
};

// The routes the harness drives, all present in the export's baked pages.
const VISITED_CATEGORY = 'category/rum';
const UNVISITED_CATEGORY = 'category/absinthe';
const VISITED_INGREDIENT = 'ingredient/juice/lime-juice';
// The author and bar pages are catalog-rendered; the non-alcoholic style
// list bakes no rows at all, so it can only render through the precached
// catalog — the strongest fresh-install offline check there is.
const NON_ALCOHOLIC_HUB = 'list/style/non-alcoholic';
const VISITED_AUTHOR = 'list/authors/anders-erickson';
const VISITED_BAR = 'list/bars/death-and-co-new-york-ny';
const rumList = catalog.lists[VISITED_CATEGORY];
const absintheList = catalog.lists[UNVISITED_CATEGORY];
if (!rumList || rumList.length < 100) {
  throw new Error(`catalog carries no usable list for ${VISITED_CATEGORY}`);
}
if (!absintheList || absintheList.length === 0) {
  throw new Error(`catalog carries no list for ${UNVISITED_CATEGORY}`);
}
if (!catalog.lists[NON_ALCOHOLIC_HUB]?.length) {
  throw new Error(`catalog carries no list for ${NON_ALCOHOLIC_HUB}`);
}
for (const route of [VISITED_AUTHOR, VISITED_BAR]) {
  const list = catalog.lists[route];
  if (!list || list.length < 20) {
    throw new Error(`catalog carries no usable list for ${route}`);
  }
}
const visitedRecipeHref = rumList[0]![0];
const visitedRecipeName = catalog.cards[visitedRecipeHref]?.[0];
const unvisitedRecipeHref =
  absintheList.map(([href]) => href).find((href) => href !== visitedRecipeHref) ?? '';
if (!visitedRecipeName || !unvisitedRecipeHref) {
  throw new Error('catalog has no recipe hrefs to drive the matrix with');
}
await assertFile(`${visitedRecipeHref.replace(/^\//, '')}/index.html`);
await assertFile(`${unvisitedRecipeHref.replace(/^\//, '')}/index.html`);
await assertFile(`${VISITED_CATEGORY}/index.html`);
await assertFile(`${VISITED_INGREDIENT}/index.html`);
await assertFile(`${UNVISITED_CATEGORY}/index.html`);
await assertFile(`${VISITED_AUTHOR}/index.html`);
await assertFile(`${VISITED_BAR}/index.html`);

// ---------------------------------------------------------------------------
// Chrome discovery, before anything else runs.
// ---------------------------------------------------------------------------

const chromePath = await findChrome();

// ---------------------------------------------------------------------------
// The server: mirrors GitHub Pages' clean-URL resolution over the export. The
// offline phase is a real network failure (the server destroys sockets), and
// for the redeploy phase an overlay directory of changed files is looked in
// first, standing in for the newly deployed build.
// ---------------------------------------------------------------------------

const server = await startExportServer({ outDir, basePath: BASE_PATH });
const { origin } = server;
const scopeUrl = `${origin}${BASE_PATH}/`;
const cachePrefix = `cocktail-index:${scopeUrl}:`;

// ---------------------------------------------------------------------------
// Deploy B: the redeploy simulation. Its sw.js has a new VERSION and a
// precache pruned of two chunks the old deploy's visited recipe page
// references — faithful to a redeploy whose chunk hashes changed. After the
// update, those two chunk URLs exist only in the retired precache, so the
// post-redeploy offline checks pass solely through the activate migration
// folding it into the stable runtime cache. The home page carries a marker
// comment proving the browser picked up deploy B's HTML.
// ---------------------------------------------------------------------------

const workDir = await mkdtemp(path.join(tmpdir(), 'verify-offline-'));
const overlayDir = path.join(workDir, 'overlay');
await mkdir(overlayDir);

const recipePageHtml = await readFile(
  path.join(outDir, `${visitedRecipeHref.replace(/^\//, '')}/index.html`),
  'utf8',
);
const referencedChunks = precacheUrls.filter(
  (url) =>
    url.startsWith('./_next/') && recipePageHtml.includes(`${BASE_PATH}${url.slice(1)}`),
);
if (referencedChunks.length < 2) {
  throw new Error('the visited recipe page references fewer than two precached chunks');
}
const droppedChunks = new Set(referencedChunks.slice(0, 2));
const deployBPrecache = precacheUrls.filter((url) => !droppedChunks.has(url));
const deployBVersion = `b${deployAVersion}`;
await writeFile(
  path.join(overlayDir, 'sw.js'),
  swSource
    .replace(
      `const VERSION = '${deployAVersion}';`,
      `const VERSION = '${deployBVersion}';`,
    )
    .replace(
      /const PRECACHE = \[[\s\S]*?\n\];/,
      `const PRECACHE = ${JSON.stringify(deployBPrecache, null, 2)};`,
    ),
);
await writeFile(
  path.join(overlayDir, 'index.html'),
  (await readFile(path.join(outDir, 'index.html'), 'utf8'))
    .replace(
      `<meta name="deploy-version" content="${deployAVersion}"/>`,
      `<meta name="deploy-version" content="${deployBVersion}"/>`,
    )
    .replace('</head>', '<!--deploy-b--></head>'),
);

// ---------------------------------------------------------------------------
// Chrome + the DevTools protocol, over node's built-in WebSocket.
// ---------------------------------------------------------------------------

const chrome = await launchChrome(chromePath, path.join(workDir, 'chrome-profile'));
const page = await connectPage(chrome.browserWsUrl, scopeUrl);

// The pull-to-update gesture (and its chip) exists only in the installed app:
// emulate it before the first navigation, so every document the run loads
// sees the installed media state.
await emulateInstalledApp(page);

// Same-origin request failures, by type: what a broken offline page looks
// like (a chunk or document that no cache holds). Cross-origin requests
// (fonts, embeds) are none of the service worker's business.
const requestUrls = new Map<string, { url: string; type: string }>();
const criticalFailures: string[] = [];
page.on('Network.requestWillBeSent', (params) => {
  if (typeof params !== 'object' || params === null) return;
  const { requestId, request, type } = params as {
    requestId?: string;
    request?: { url?: string };
    type?: string;
  };
  if (typeof requestId === 'string' && typeof request?.url === 'string') {
    requestUrls.set(requestId, {
      url: request.url,
      type: typeof type === 'string' ? type : '',
    });
  }
});
page.on('Network.loadingFailed', (params) => {
  if (typeof params !== 'object' || params === null) return;
  const { requestId, errorText } = params as { requestId?: string; errorText?: string };
  if (typeof requestId !== 'string' || typeof errorText !== 'string') return;
  const request = requestUrls.get(requestId);
  if (!request?.url.startsWith(origin)) return;
  if (['Document', 'Script', 'Stylesheet'].includes(request.type)) {
    criticalFailures.push(`${request.type} ${request.url}: ${errorText}`);
  }
});

// ---------------------------------------------------------------------------
// Check plumbing.
// ---------------------------------------------------------------------------

const failures: string[] = [];
let checkCount = 0;

async function check(label: string, run: () => Promise<void>): Promise<void> {
  checkCount++;
  const startedAt = performance.now();
  try {
    await run();
    console.log(
      `ok  ${checkCount} - ${label} (${((performance.now() - startedAt) / 1000).toFixed(1)}s)`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`${label}: ${message}`);
    console.error(
      `not ok  ${checkCount} - ${label} (${((performance.now() - startedAt) / 1000).toFixed(1)}s)\n      ${message}`,
    );
  }
}

const cacheNamesExpr = 'caches.keys()';
const recipeRowsExpr = `document.querySelectorAll('a[href*="${BASE_PATH}/recipes/"]').length`;

// ---------------------------------------------------------------------------
// Phase 0 — install on a fresh profile, then inspect the caches.
// ---------------------------------------------------------------------------

await page.navigate('/');
await untilTrue(
  page,
  'the service worker to control the page',
  '(async () => { const r = await navigator.serviceWorker.ready; return r.active !== null && navigator.serviceWorker.controller !== null; })()',
  INSTALL_TIMEOUT_MS,
);

await check('service worker installed and controlling the page', async () => {
  const scriptUrl = await page.evaluateString(
    '(async () => (await navigator.serviceWorker.ready).active.scriptURL)()',
  );
  if (!scriptUrl.endsWith(`${BASE_PATH}/sw.js`)) {
    throw new Error(`unexpected service worker script URL: ${scriptUrl}`);
  }
});

await check('every cache name is namespaced under the SW scope', async () => {
  const names = await page.evaluateStrings(cacheNamesExpr);
  const strays = names.filter((name) => !name.startsWith(cachePrefix));
  if (strays.length > 0) {
    throw new Error(`caches outside the scope prefix: ${strays.join(', ')}`);
  }
  if (!names.includes(`${cachePrefix}precache-${deployAVersion}`)) {
    throw new Error(
      `no precache cache for version ${deployAVersion}: ${names.join(', ')}`,
    );
  }
});

const precacheEntries = await page.evaluateStrings(
  `(async () => { const c = await caches.open('${cachePrefix}precache-${deployAVersion}'); return (await c.keys()).map(k => new URL(k.url).pathname); })()`,
);

await check(
  `precache holds the manifest (${precacheUrls.length} URLs), the catalog, the search index and every list hub`,
  async () => {
    if (precacheEntries.length !== precacheUrls.length) {
      throw new Error(
        `precache has ${precacheEntries.length} entries, the manifest bakes ${precacheUrls.length}`,
      );
    }
    const precacheEntryPaths = new Set(precacheEntries);
    for (const required of [
      `${BASE_PATH}/data/catalog.json`,
      `${BASE_PATH}/data/search-index.json`,
      `${BASE_PATH}/offline/`,
      ...LIST_HUBS.map((hub) => `${BASE_PATH}/${hub}/`),
    ]) {
      if (!precacheEntryPaths.has(required)) {
        throw new Error(`precache is missing ${required}`);
      }
    }
  },
);

// ---------------------------------------------------------------------------
// Phase 1 — offline, fresh install: nothing but the home page was ever visited.
// ---------------------------------------------------------------------------

server.setOnline(false);

await check('the home page renders offline', async () => {
  await page.navigate('/');
  await untilTrue(
    page,
    'the home page to render',
    'document.title.includes("Indexotica")',
  );
});

await check('a list hub renders its rows offline (baked list)', async () => {
  await page.navigate('/list/recipes');
  // The A–Z list is virtualized (react-virtuoso) and the baked HTML carries
  // only through letter "B": rows past B render offline only if the
  // precached search index hydrated the whole list. Virtuoso grows the page
  // as it measures rows, so a single jump lands short of the end — jump to
  // the bottom repeatedly from inside the page until a "Z" recipe row
  // materializes (it does so immediately once the list is complete).
  await untilCount(page, 'recipe rows', recipeRowsExpr, (rows) => rows >= 15);
  const reachedEnd = await page.evaluateValue(
    `(async () => {
      for (let jump = 0; jump < 150; jump++) {
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise((resolve) => setTimeout(resolve, 100));
        const rows = [...document.querySelectorAll('a[href*="${BASE_PATH}/recipes/"]')];
        if (rows.some((row) => row.textContent.trim().startsWith('Z'))) return true;
      }
      return false;
    })()`,
  );
  if (reachedEnd !== true) {
    throw new Error(
      'scrolled the full list without reaching the end of the alphabet — ' +
        'rows beyond the baked first letters do not render offline',
    );
  }
});

await check(
  'a catalog-only list hub renders offline on a fresh install (no baked rows)',
  async () => {
    // The non-alcoholic hub bakes no rows at all: every row comes from the
    // catalog fetch, so this only renders offline through the precached
    // data — a plain (non-virtualized) list, so rows count high.
    await page.navigate(`/${NON_ALCOHOLIC_HUB}`);
    await untilCount(
      page,
      'non-alcoholic rows',
      recipeRowsExpr,
      (count) => count >= catalog.lists[NON_ALCOHOLIC_HUB]!.length,
    );
  },
);

await check(
  'offline search filters rows through the precached search index',
  async () => {
    // "flip" is rare enough to cut the list hard (a handful of the ~2,600
    // recipes), so a short render proves filtering — not the whole list.
    await page.navigate('/list/recipes?search=flip');
    await untilTrue(
      page,
      'the URL to settle on the search',
      `(() => { const params = new URLSearchParams(location.search); return params.get('search') === 'flip'; })()`,
    );
    await untilCount(
      page,
      'filtered rows',
      recipeRowsExpr,
      (count) => count > 0 && count < 100,
    );
    const matched = await page.evaluateValue(
      `(() => { const rows = [...document.querySelectorAll('a[href*="${BASE_PATH}/recipes/"]')]; return rows.some((row) => row.textContent.toLowerCase().includes('flip')); })()`,
    );
    if (matched !== true) {
      throw new Error('rendered rows do not mention flip');
    }
  },
);

await check('the precached catalog serves pages offline', async () => {
  // The exact fetch the catalog-rendered pages issue: network-first over a
  // refused connection must fall back to the precached catalog.json.
  const result = await page.evaluateString(
    `(async () => {
      const response = await fetch('${scopeUrl}data/catalog.json');
      if (!response.ok) return 'http ' + response.status;
      const catalog = await response.json();
      return 'ok ' + Object.keys(catalog.lists ?? {}).length + ' lists';
    })()`,
  );
  if (!result.startsWith('ok ')) throw new Error(`fetch fell back badly: ${result}`);
  const listCount = Number(result.split(' ')[1]);
  if (listCount < 50) throw new Error(`catalog carries only ${listCount} lists`);
});

await check('an unvisited category page falls back to the offline page', async () => {
  await page.navigate(`/${UNVISITED_CATEGORY}`);
  await untilTrue(
    page,
    'the offline fallback',
    'document.body.innerText.includes("You are offline")',
  );
});

await check('an unvisited recipe page falls back to the offline page', async () => {
  await page.navigate(unvisitedRecipeHref);
  await untilTrue(
    page,
    'the offline fallback',
    'document.body.innerText.includes("You are offline")',
  );
});

// ---------------------------------------------------------------------------
// Phase 2 — back online, visit the catalog-rendered pages and a recipe page.
// ---------------------------------------------------------------------------

server.setOnline(true);

await check('a category page renders its rows online', async () => {
  await page.navigate(`/${VISITED_CATEGORY}`);
  await untilCount(page, 'category rows', recipeRowsExpr, (count) => count > 100);
});

await check('an ingredient page renders its rows online', async () => {
  await page.navigate(`/${VISITED_INGREDIENT}`);
  await untilCount(page, 'ingredient rows', recipeRowsExpr, (count) => count > 100);
});

await check('an author page renders its rows online from the catalog', async () => {
  await page.navigate(`/${VISITED_AUTHOR}`);
  await untilCount(
    page,
    'author rows',
    recipeRowsExpr,
    (count) => count >= catalog.lists[VISITED_AUTHOR]!.length,
  );
});

await check('a bar page renders its rows online from the catalog', async () => {
  await page.navigate(`/${VISITED_BAR}`);
  await untilCount(
    page,
    'bar rows',
    recipeRowsExpr,
    (count) => count >= catalog.lists[VISITED_BAR]!.length,
  );
});

await check('a recipe page opens online', async () => {
  await page.navigate(visitedRecipeHref);
  await untilTrue(
    page,
    'the recipe to render',
    `document.body.innerText.includes(${JSON.stringify(visitedRecipeName)})`,
  );
});

// Also visit the unvisited category page, so its HTML lands in the runtime
// cache before the redeploy — it must survive the redeploy offline.
await page.navigate(`/${UNVISITED_CATEGORY}`);
await untilCount(page, 'category rows', recipeRowsExpr, (count) => count > 0);

// Home, loaded from deploy A while deploy A still serves: the pull below
// runs on this page after the redeploy flips — the exact state a
// suspended installed app is in when its user pulls.
await page.navigate('/');
await untilTrue(page, 'the home page to render', 'document.title.includes("Indexotica")');

// ---------------------------------------------------------------------------
// Phase 3 — redeploy: serve deploy B and let its service worker take over.
// ---------------------------------------------------------------------------

server.setServingRoots([overlayDir, outDir]);

// The pull-to-update gesture, the real component driven by raw touches
// (pullDown): the page on screen was loaded from deploy A and the origin
// now serves deploy B — and Chrome's HTTP cache still holds deploy A's
// index.html well inside the max-age=600 window the server sends (GitHub
// Pages' real header). The pull must reload this stale page onto deploy
// B's bytes, which proves its verdict probe revalidates past the HTTP
// cache instead of reading it.
await check(
  'a pull on a page the redeploy made stale reloads onto the new deploy',
  async () => {
    await page.evaluateValue('window.__prePull = "deploy A was here"; true');
    await pullDown(page);
    await untilTrue(
      page,
      'the reloaded home page to serve deploy B',
      'document.documentElement.innerHTML.includes("deploy-b")',
    );
    // A reload, not a swap: the old document's context is gone.
    const gone = await page.evaluateValue('window.__prePull === undefined');
    if (gone !== true) {
      throw new Error(
        'deploy B is on screen but the old JS context survived — no reload ran',
      );
    }
  },
);

await check('the redeployed home page is served', async () => {
  await page.navigate('/');
  await untilTrue(
    page,
    'deploy B to be served',
    'document.documentElement.innerHTML.includes("deploy-b")',
  );
});

await check(
  'the updated service worker installs, retires the old precache and keeps the runtime cache',
  async () => {
    // The pull already ran the worker's update check (check 16), and the
    // reloaded page registered it again on load — re-registering here
    // would only fetch sw.js once more. What the check actually waits
    // for is deploy B's takeover. The install finishes by itself
    // (skipWaiting is in its install handler), but the takeover needs
    // the waiting worker to actually take over — left alone, that waits
    // for Chrome to terminate the old active worker at its ~30s idle
    // timeout, which is the 36s stall this used to be. The app's own
    // takeover path (PullToUpdate's refreshApp) tells the waiting
    // worker to skip waiting through the same SKIP_WAITING message
    // pwa-toasts sends; do exactly that, then wait for convergence.
    await page.evaluateValue(
      `(async () => {
        const reg = await navigator.serviceWorker.getRegistration('${scopeUrl}');
        if (reg) {
          const w = reg.waiting || reg.installing;
          if (w && navigator.serviceWorker.controller) {
            w.postMessage({ type: 'SKIP_WAITING' });
          }
        }
        return true;
      })()`,
    );
    const deadline = Date.now() + INSTALL_TIMEOUT_MS;
    let names: string[] = [];
    let cacheNames: Set<string> = new Set();
    while (Date.now() < deadline) {
      names = await page.evaluateStrings(cacheNamesExpr);
      cacheNames = new Set(names);
      const hasB = cacheNames.has(`${cachePrefix}precache-${deployBVersion}`);
      const goneA = !cacheNames.has(`${cachePrefix}precache-${deployAVersion}`);
      if (hasB && goneA && cacheNames.has(`${cachePrefix}runtime`)) break;
      await sleep(250);
    }
    const expected = [
      `${cachePrefix}precache-${deployBVersion}`,
      `${cachePrefix}runtime`,
    ];
    for (const name of expected) {
      if (!cacheNames.has(name)) {
        throw new Error(
          `expected cache ${name} after the redeploy; caches: ${names.join(', ')}`,
        );
      }
    }
    if (cacheNames.has(`${cachePrefix}precache-${deployAVersion}`)) {
      throw new Error(`the old precache was never retired: ${names.join(', ')}`);
    }
  },
);

await check('the runtime cache kept the pages visited before the redeploy', async () => {
  const kept = await page.evaluateValue(
    `(async () => { const c = await caches.open('${cachePrefix}runtime'); return (await c.match('${scopeUrl}${visitedRecipeHref.slice(1)}')) !== undefined; })()`,
  );
  if (kept !== true) {
    throw new Error('the visited recipe page HTML is gone from the runtime cache');
  }
});

// The unchanged verdict: the page on screen is deploy B's, the origin
// serves deploy B, so a pull must say "Up to date" and reload nothing —
// the user asked for the reload to be conditional on a real change.
await check(
  'a pull on the current deploy says up to date, without reloading',
  async () => {
    await page.navigate('/');
    await untilTrue(
      page,
      'the home page to render',
      'document.title.includes("Indexotica")',
    );
    await page.evaluateValue('window.__stayed = "still here"; true');
    await pullDown(page);
    await untilTrue(
      page,
      'the chip to give its verdict',
      `document.querySelector('[data-slot="ptr-chip"]')?.textContent.includes('Up to date')`,
    );
    const stayed = await page.evaluateValue('window.__stayed === "still here"');
    if (stayed !== true) {
      throw new Error(
        'the JS context was torn down — the pull reloaded an unchanged page',
      );
    }
  },
);

// ---------------------------------------------------------------------------
// Phase 4 — offline again, after the redeploy.
// ---------------------------------------------------------------------------

server.setOnline(false);

await check(
  'the recipe page visited before the redeploy still renders offline (migrated chunks)',
  async () => {
    criticalFailures.length = 0;
    await page.navigate(visitedRecipeHref);
    await untilTrue(
      page,
      'the recipe to render',
      `document.body.innerText.includes(${JSON.stringify(visitedRecipeName)})`,
    );
    await sleep(2000); // let any broken subresource surface
    if (criticalFailures.length > 0) {
      throw new Error(`same-origin load failures: ${criticalFailures.join('; ')}`);
    }
  },
);

await check(
  'the category page visited before the redeploy still renders offline (migrated chunks)',
  async () => {
    criticalFailures.length = 0;
    await page.navigate(`/${UNVISITED_CATEGORY}`);
    await untilCount(page, 'category rows', recipeRowsExpr, (count) => count > 0);
    await sleep(2000);
    if (criticalFailures.length > 0) {
      throw new Error(`same-origin load failures: ${criticalFailures.join('; ')}`);
    }
  },
);

await check('a list hub renders offline from the new deploy precache', async () => {
  criticalFailures.length = 0;
  await page.navigate('/list/ingredients');
  // The hub's static HTML carries every row, but the virtualized list mounts
  // only the rows near the viewport once it hydrates — so the row count is
  // polled against the mounted rows, not the whole list. The offline
  // fallback renders no ingredient row at all (and carries another title).
  await untilCount(
    page,
    'ingredient hub rows',
    `document.querySelectorAll('a[href*="${BASE_PATH}/ingredient/"]').length`,
    (count) => count > 10,
  );
  const title = await page.evaluateString('document.title');
  if (!title.includes('Ingredients')) {
    throw new Error(`the offline fallback was served instead: title "${title}"`);
  }
  await sleep(2000);
  if (criticalFailures.length > 0) {
    throw new Error(`same-origin load failures: ${criticalFailures.join('; ')}`);
  }
});

await check(
  'the author page visited before the redeploy still renders offline',
  async () => {
    criticalFailures.length = 0;
    await page.navigate(`/${VISITED_AUTHOR}`);
    await untilCount(
      page,
      'author rows',
      recipeRowsExpr,
      (count) => count >= catalog.lists[VISITED_AUTHOR]!.length,
    );
    await sleep(2000);
    if (criticalFailures.length > 0) {
      throw new Error(`same-origin load failures: ${criticalFailures.join('; ')}`);
    }
  },
);

// ---------------------------------------------------------------------------
// Report and clean up.
// ---------------------------------------------------------------------------

console.log(
  `\nverify-offline: ${checkCount - failures.length}/${checkCount} checks passed`,
);
console.log(
  `precache: ${precacheUrls.length} URLs, catalog.json ${(
    (await stat(path.join(outDir, 'data/catalog.json'))).size / 1024
  ).toFixed(0)} KB`,
);

page.close();
await chrome.stop();

// The profile removal is retried a few times: the harness must exit with the
// checks' verdict, not die in cleanup.
for (let attempt = 0; ; attempt++) {
  try {
    await rm(workDir, { recursive: true, force: true });
    break;
  } catch (error) {
    const transient = error instanceof Error && error.message.includes('ENOTEMPTY');
    if (!transient || attempt >= 4) throw error;
    await sleep(500);
  }
}
await server.close();

if (failures.length > 0) {
  console.error(`\nverify-offline FAILED (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('verify-offline passed');
process.exit(0);
