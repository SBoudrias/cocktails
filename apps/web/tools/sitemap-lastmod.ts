import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import slugify from '@sindresorhus/slugify';
import { P, match } from 'ts-pattern';

const execFileAsync = promisify(execFile);

/**
 * The `lastmod` next-sitemap stamps on every URL in the sitemap: the date the
 * page's own content last changed, from the git history of the data file the
 * page is generated from (recipes/<type>/<source>/<slug>.json for a recipe
 * page, and so on).
 *
 * The build date next-sitemap writes by default is not a signal Google can
 * use — it moves on every deploy, including the ones that changed nothing —
 * so the sitemap transform replaces it with this. Pages with no data file of
 * their own (the home page, the calculators, the list hubs) take the newest
 * commit in the log: they are the app code that renders them.
 *
 * A page is dated by its own data only: a template change rebuilds every
 * page's HTML without changing what the page says, so it does not move a
 * date. (And it would collapse the sitemap back to one date for every URL.)
 *
 * The history it reads is the git log of the checkout. A shallow clone
 * (deploy's `fetch-depth: 1`) has only the tip commit — every file the tip
 * touched gets its date, and pages whose data predates the clone fall back to
 * the tip's own date, which is what the sitemap carried before.
 */

/** Where the corpus lives, relative to the repo root. */
const DATA_ROOT = 'packages/data/data';

/**
 * One git pass over the whole history of the files the site is built from:
 * each commit's committer date, NUL-separated from its changed-file list.
 * `core.quotePath=false` keeps non-ASCII paths unescaped.
 */
const GIT_LOG_ARGS = [
  '-c',
  'core.quotePath=false',
  'log',
  '--name-only',
  '--format=%x00%cI',
  '--',
  DATA_ROOT,
  'apps/web',
];

/** Both dates are git's `%cI` (ISO 8601 with an offset); offsets differ, so
 * the comparison is by instant, not by string. */
function latest(a: string | undefined, b: string | undefined): string | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/**
 * The last commit date of every file in a `git log --name-only --format=%x00%cI`
 * pass: the log is newest-first, so the first date a file appears under is
 * its last change.
 */
export function parseGitLog(output: string): Map<string, string> {
  const dates = new Map<string, string>();

  for (const chunk of output.split('\0')) {
    const [date, ...files] = chunk
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (date === undefined) continue;

    for (const file of files) {
      if (!dates.has(file)) dates.set(file, date);
    }
  }

  return dates;
}

const withoutJson = (name: string) => name.replace(/\.json$/u, '');

/** The sitemap path of a page generated from one data file. */
function dataUrls(file: string, taxonomyCategoryUrls: Map<string, string[]>): string[] {
  if (!file.startsWith(`${DATA_ROOT}/`)) return [];

  const [bucket = '', ...rest] = file.slice(DATA_ROOT.length + 1).split('/');
  const [first = '', second = ''] = rest;
  const leaf = withoutJson(rest.at(-1) ?? '');

  return (
    match(bucket)
      .with('recipes', () => {
        if (leaf === '_source') return [`/source/${first}/${second}`];
        // The source page lists its recipes, so a recipe's change is its page's
        // change too.
        return [`/recipes/${first}/${second}/${leaf}`, `/source/${first}/${second}`];
      })
      .with('ingredients', () => [`/ingredient/${first}/${leaf}`])
      .with('categories', () => [`/category/${leaf}`])
      // A taxonomy has no page of its own: its cover categories' pages draw its
      // tree, so a change to the classification moves those pages. Its nodes are
      // category pages whose definition lives in the taxonomy file (getCategory
      // falls back to the taxonomy nodes).
      .with('taxonomies', () => taxonomyCategoryUrls.get(leaf) ?? [])
      .with('authors', () => [`/list/authors/${leaf}`])
      .with('bars', () => [`/list/bars/${leaf}`])
      .otherwise(() => [])
  );
}

/**
 * The per-URL `lastmod` lookup. `fileDates` is the parsed git log and
 * `taxonomyCategoryUrls` maps each taxonomy file's slug to the category pages
 * its file generates — its covers' and its nodes'; a URL with no data file
 * behind it takes the newest date in the log.
 */
export function buildSitemapLastmod(
  fileDates: Map<string, string>,
  taxonomyCategoryUrls: Map<string, string[]> = new Map(),
): (sitemapPath: string) => string | undefined {
  const byPath = new Map<string, string>();
  let newestDate: string | undefined;

  for (const [file, date] of fileDates) {
    newestDate = latest(newestDate, date);

    for (const url of dataUrls(file, taxonomyCategoryUrls)) {
      const known = byPath.get(url);
      // Page dates accumulate: a source page takes the newest of its recipes.
      if (latest(known, date) !== known) byPath.set(url, date);
    }
  }

  return (sitemapPath) => byPath.get(sitemapPath) ?? newestDate;
}

/** The node names a taxonomy file declares, or none for a file that has none. */
function nodeNames(taxonomy: unknown): string[] {
  return match(taxonomy)
    .with({ nodes: P.array({ name: P.string }) }, ({ nodes }) =>
      nodes.map((node) => node.name),
    )
    .otherwise(() => []);
}

/** The covers a taxonomy file declares, or none for a file that has none. */
function coverNames(taxonomy: unknown): string[] {
  return match(taxonomy)
    .with({ covers: P.array(P.string) }, ({ covers }) => covers)
    .otherwise(() => []);
}

/** Every taxonomy file's slug mapped to the category pages its file draws:
 * its covers' pages and its own node pages. */
async function readTaxonomyCategoryUrls(
  repoRoot: string,
): Promise<Map<string, string[]>> {
  const taxonomyRoot = path.join(repoRoot, DATA_ROOT, 'taxonomies');
  const pages = new Map<string, string[]>();

  for (const file of await readdir(taxonomyRoot)) {
    if (!file.endsWith('.json')) continue;

    const parsed: unknown = JSON.parse(
      await readFile(path.join(taxonomyRoot, file), 'utf8'),
    );
    pages.set(
      withoutJson(file),
      [...coverNames(parsed), ...nodeNames(parsed)].map(
        (name) => `/category/${slugify(name)}`,
      ),
    );
  }

  return pages;
}

/**
 * Read the checkout's own history and return the lookup the sitemap transform
 * calls per URL. `undefined` when git cannot answer (no git binary, not a
 * repository): the sitemap then carries no `lastmod` rather than a date
 * invented by the build.
 */
export async function loadSitemapLastmod(
  repoRoot = path.resolve(import.meta.dirname, '..', '..', '..'),
): Promise<((sitemapPath: string) => string | undefined) | undefined> {
  let log: string;
  try {
    log = (
      await execFileAsync('git', GIT_LOG_ARGS, {
        cwd: repoRoot,
        encoding: 'utf8',
        // The full history's name-only listing runs to megabytes.
        maxBuffer: 64 * 1024 * 1024,
      })
    ).stdout;
  } catch {
    return undefined;
  }

  const fileDates = parseGitLog(log);
  if (fileDates.size === 0) return undefined;

  // A checkout with no corpus is not the site's repo (or a build that has no
  // data to date): no lastmod rather than a throw inside the sitemap build.
  let taxonomyCategoryUrls: Map<string, string[]>;
  try {
    taxonomyCategoryUrls = await readTaxonomyCategoryUrls(repoRoot);
  } catch {
    return undefined;
  }

  return buildSitemapLastmod(fileDates, taxonomyCategoryUrls);
}
