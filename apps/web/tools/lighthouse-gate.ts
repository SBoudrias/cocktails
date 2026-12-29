#!/usr/bin/env -S node --no-warnings

/**
 * Lighthouse regression guardrail for a deployed preview.
 *
 *   node apps/web/tools/lighthouse-gate.ts <deployed-base-url>
 *
 * Audits one page of each key type (home, recipe, category, ingredient, the
 * ingredient list, an author, a bar) on mobile and desktop and fails when a
 * category score drops below budget. The pages are picked from the deploy's
 * own sitemap (the first route of each type, like the smoke suite), so the
 * gate never rots when a recipe or an ingredient is renamed.
 *
 * Why budgets instead of a comparison to the previous run: Lighthouse scores
 * are integers and a single run moves by a couple of points from network and
 * CPU jitter alone (the same page scored 91 and 98 on two consecutive mobile
 * runs in #826). The floors are calibrated on the 13 runs the job recorded
 * between #830 and #838 (every run of every branch, 91 mobile samples): the
 * swing is mostly the runner, not the page. The median mobile score of a run
 * moved between 81 and 94 across those 13, while a page's own distance from
 * its run's median stayed inside 4 points (sd 1.4-3.7) — so a run that lands
 * on a slow runner drags every page down together, and nothing on the page
 * explains it. Each floor is therefore the lowest score that page type
 * recorded in those runs, less 5 points: 85 was chasing the runner's noise
 * (two PRs that could not move performance — #836's JSON data, #835's two
 * CSS classes — went red on it), while 65-80 still catches a real regression
 * (the 300 ms server delay that validated the gate in #830 cost 18-30 mobile
 * points).
 *
 * A page that misses a budget is re-run twice more and judged on the median
 * of the three runs: the first score alone can be a noisy sample, three
 * samples one-sided noisy is not. Every failing page is named with its
 * scores and the audits that cost it the points, so the job log says what to
 * fix.
 *
 * SEO on a preview: Netlify's alias deploys carry X-Robots-Tag: noindex on
 * purpose (netlify.toml), which fails the `is-crawlable` audit and pins the
 * SEO category at ~63 whatever the page does. That one audit is skipped:
 * every other SEO audit (title, meta description, canonical, link text,
 * image alt, crawlable anchors, HTTP status) still runs and the category is
 * scored over them.
 *
 * Environment:
 *   LIGHTHOUSE_BIN          lighthouse executable (default: `lighthouse` on PATH —
 *                           `yarn lighthouse-gate <url>` resolves the pinned
 *                           devDependency in node_modules/.bin)
 *   LIGHTHOUSE_WAIT_TIMEOUT_S  how long to wait for the preview to answer (default 300)
 *   LIGHTHOUSE_REPORT       write the markdown report to this path
 *   GITHUB_STEP_SUMMARY     the report is appended here too when set
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// `new URL` throws on a malformed string; the gate takes the URL from the
// command line and the routes from a fetched sitemap, so a bad one should say
// so rather than surface as a TypeError.
function parseUrl(input: string, base?: string | URL): URL {
  try {
    return new URL(input, base);
  } catch {
    throw new Error(`not a valid URL: ${input}`);
  }
}

const baseArg = process.argv[2];
if (!baseArg) {
  console.error('usage: lighthouse-gate <deployed-base-url>');
  process.exit(2);
}
// The app's own base path: "/" in production, "/pr-preview/pr-12/" on a preview.
let base: URL;
try {
  base = parseUrl(baseArg.endsWith('/') ? baseArg : `${baseArg}/`);
} catch (error) {
  console.error(
    `lighthouse-gate: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(2);
}

const LIGHTHOUSE_BIN = process.env.LIGHTHOUSE_BIN ?? 'lighthouse';
const WAIT_TIMEOUT_MS = Number(process.env.LIGHTHOUSE_WAIT_TIMEOUT_S ?? 300) * 1000;
const REPORT_PATH = process.env.LIGHTHOUSE_REPORT;
const FETCH_TIMEOUT_MS = 30_000;
const LIGHTHOUSE_TIMEOUT_MS = 120_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type FormFactor = 'mobile' | 'desktop';
type Scores = { performance: number; accessibility: number; seo: number };

// The budgets, per form factor. Every mobile performance floor is the lowest
// score its page type recorded in those 13 CI runs, less 5 points and rounded
// down to a multiple of 5. They sit that low on purpose: the runner's mood,
// not the page, sets the score. Two of the 13 runs landed on a slow runner and
// dropped every page type ~10 points at once (run medians 81 and 82 against
// 89-94 for the other eleven) — and those two runs are the reason the old 85
// mobile floor went red on PRs whose diff cannot move performance. The 5
// points of headroom is what keeps that inside the budget while a real
// regression still lands under it: the 300 ms server delay that validated the
// gate in #830 cost 18-30 mobile points.
//
// Desktop keeps its 95: it measured 99-100 in every run of every page type —
// the desktop preset throttles far less, so the runner's CPU has no say.
//
// Accessibility and SEO are deterministic on the same DOM and measured 100 in
// every run of every page type, so there is no jitter for their floor to
// absorb. The accessibility floor is 100 on purpose: a single failing audit
// costs as little as half a point (the 76 audits are weighted over 191), so
// 95 would let a color-contrast regression through. SEO scores over nine
// unit-weight audits, so any one of them failing costs ~11 points and lands
// under 95.
const BUDGETS: Record<FormFactor, Scores> = {
  mobile: { performance: 80, accessibility: 100, seo: 95 },
  desktop: { performance: 95, accessibility: 100, seo: 95 },
};

// Mobile performance floors, per page type, from the distribution of the 13
// recorded runs (min → floor = min - 5):
//   home 87 → 80, recipe 86 → 80, category 74 → 65, ingredient 79 → 70,
//   ingredient list 75 → 70, author 83 → 75, bar 81 → 75.
// The three heavy shells (a category, an ingredient, the whole ingredient
// list) carry the low floors: they render the most rows and measured lowest
// in every run. Raise a floor once its page type gets lighter — they are
// measured, not chosen.
const PAGE_BUDGETS: Record<FormFactor, Partial<Record<string, Partial<Scores>>>> = {
  mobile: {
    category: { performance: 65 },
    ingredient: { performance: 70 },
    'ingredient list': { performance: 70 },
    author: { performance: 75 },
    bar: { performance: 75 },
  },
  desktop: {},
};

function budgetFor(label: string, formFactor: FormFactor): Scores {
  return { ...BUDGETS[formFactor], ...PAGE_BUDGETS[formFactor][label] };
}

const FORM_FACTORS: FormFactor[] = ['mobile', 'desktop'];

// One page per type, picked from the sitemap so a data change cannot turn the
// gate red. `match` is the route prefix the sitemap lists; a fixed route
// stands in where there is only one page of the type.
const PAGE_TYPES: { label: string; match: string; fixed?: string }[] = [
  { label: 'home', match: '', fixed: '' },
  { label: 'recipe', match: 'recipes/' },
  { label: 'category', match: 'category/' },
  { label: 'ingredient', match: 'ingredient/' },
  { label: 'ingredient list', match: '', fixed: 'list/ingredients' },
  { label: 'author', match: 'list/authors/' },
  { label: 'bar', match: 'list/bars/' },
];

type Page = { label: string; route: string; url: string };

async function waitForPreview() {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  let last = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(base, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) return;
      last = `home page returned ${res.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    console.log(`waiting for the preview to answer at ${base.href}: ${last}`);
    await sleep(5_000);
  }
  throw new Error(`the preview never answered at ${base.href}: ${last}`);
}

async function pickPages(): Promise<Page[]> {
  const sitemapUrl = new URL('sitemap-0.xml', base);
  const res = await fetch(sitemapUrl, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!res.ok) throw new Error(`${sitemapUrl.href} returned ${res.status}`);
  const sitemap = await res.text();
  // The sitemap carries the production origin whatever the deploy (the build
  // always builds it from indexoti.ca), so only its paths are used.
  const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .flatMap((match) =>
      match[1] ? [parseUrl(match[1]).pathname.replace(/^\//, '')] : [],
    )
    .filter((route) => route !== '');
  if (routes.length === 0) throw new Error(`${sitemapUrl.href} lists no routes`);

  return PAGE_TYPES.map(({ label, match, fixed }) => {
    const route = fixed ?? routes.find((candidate) => candidate.startsWith(match));
    if (route === undefined) throw new Error(`the sitemap lists no ${label} page`);
    const url = parseUrl(route, base);
    return { label, route, url: url.href };
  });
}

// Lighthouse's JSON is only read for the three category scores and the audits
// that failed; this is the shape those paths touch.
type Lhr = {
  categories: Record<string, { score: number | null } | undefined>;
  audits: Record<
    string,
    { id: string; score: number | null; scoreDisplayMode: string } | undefined
  >;
};

type Run = Scores & { failing: string[] };

async function audit(url: string, formFactor: FormFactor, outPath: string): Promise<Run> {
  const args = [
    url,
    '--only-categories=performance,accessibility,seo',
    // A preview is noindex by design (netlify.toml): without this, every page
    // would score ~63 SEO whatever its content.
    '--skip-audits=is-crawlable',
    '--throttling-method=simulate',
    '--chrome-flags=--headless=new --no-sandbox --disable-gpu',
    `--output-path=${outPath}`,
    '--output=json',
    '--quiet',
    ...(formFactor === 'desktop' ? ['--preset=desktop'] : ['--form-factor=mobile']),
  ];
  await execFileAsync(LIGHTHOUSE_BIN, args, {
    maxBuffer: 64 * 1024 * 1024,
    timeout: LIGHTHOUSE_TIMEOUT_MS,
    env: process.env,
  });
  const lhr: Lhr = JSON.parse(await readFile(outPath, 'utf8'));
  const score = (category: string) => {
    const value = lhr.categories[category]?.score;
    if (value == null) {
      throw new Error(`lighthouse reported no ${category} score for ${url}`);
    }
    return Math.round(value * 100);
  };
  const failing = Object.values(lhr.audits)
    .filter((audit) => audit && audit.score !== null && audit.score < 1)
    .filter((audit) => audit?.scoreDisplayMode !== 'informative')
    .map((audit) => `${audit?.id}=${audit?.score}`);
  return {
    performance: score('performance'),
    accessibility: score('accessibility'),
    seo: score('seo'),
    failing,
  };
}

const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const CATEGORIES: (keyof Scores)[] = ['performance', 'accessibility', 'seo'];

function missedBudgets(run: Scores, label: string, formFactor: FormFactor): string[] {
  const budget = budgetFor(label, formFactor);
  return CATEGORIES.filter((category) => run[category] < budget[category]).map(
    (category) => `${category} ${run[category]} < ${budget[category]}`,
  );
}

type Result = {
  label: string;
  route: string;
  url: string;
  formFactor: FormFactor;
  scores: Scores;
  runs: number;
  failing: string[];
  missed: string[];
};

async function measure(
  page: Page,
  formFactor: FormFactor,
  workDir: string,
): Promise<Result> {
  const name = `${formFactor}-${page.label.replaceAll(' ', '-')}`;
  const attempt = (index: number) =>
    audit(page.url, formFactor, path.join(workDir, `${name}.${index}.json`));

  const runs: Run[] = [await attempt(0)];
  const first = runs[0] ?? { performance: 0, accessibility: 0, seo: 0, failing: [] };
  let missed = missedBudgets(first, page.label, formFactor);
  if (missed.length > 0) {
    // A miss can be jitter: give the page two more runs and judge the median
    // of the three (the middle sample of an odd count needs no interpolation).
    console.log(
      `${formFactor} /${page.route}: ${missed.join(', ')} on the first run — retrying twice for the median`,
    );
    runs.push(await attempt(1), await attempt(2));
  }
  const scores: Scores = {
    performance: median(runs.map((run) => run.performance)),
    accessibility: median(runs.map((run) => run.accessibility)),
    seo: median(runs.map((run) => run.seo)),
  };
  missed = missedBudgets(scores, page.label, formFactor);
  return {
    label: page.label,
    route: page.route,
    url: page.url,
    formFactor,
    scores,
    runs: runs.length,
    // The union over the runs: a genuinely failing audit fails in all of
    // them, and the extra ids a noisy run adds cost nothing in a log line.
    failing: [...new Set(runs.flatMap((run) => run.failing))],
    missed,
  };
}

function renderReport(results: Result[], ok: boolean): string {
  const lines: string[] = [
    // The heading is also the marker the workflow matches the PR comment on.
    `### Lighthouse guardrail ${ok ? '✅ passed' : '❌ failed'} — ${base.href}`,
    '',
  ];
  for (const formFactor of FORM_FACTORS) {
    const budget = BUDGETS[formFactor];
    lines.push(
      // The performance floor is per page type, so it is read off each row
      // rather than from this line (the desktop form factor has one floor,
      // the mobile one has five).
      `**${formFactor[0]?.toUpperCase()}${formFactor.slice(1)}** — budget: performance ≥ the floor per page, accessibility ≥ ${budget.accessibility}, SEO ≥ ${budget.seo}`,
      '',
      '| Page | Route | Perf ≥ floor | A11y | SEO | Runs | |',
      '| --- | --- | --- | --- | --- | --- | --- |',
    );
    for (const result of results.filter((r) => r.formFactor === formFactor)) {
      const status = result.missed.length === 0 ? '✅' : `❌ ${result.missed.join(', ')}`;
      const floor = budgetFor(result.label, formFactor).performance;
      lines.push(
        `| ${result.label} | \`/${result.route}\` | ${result.scores.performance} ≥ ${floor} | ${result.scores.accessibility} | ${result.scores.seo} | ${result.runs} | ${status} |`,
      );
    }
    lines.push('');
  }
  const failed = results.filter((result) => result.missed.length > 0);
  if (failed.length > 0) {
    // What to fix, in the comment itself: the audits that cost the points.
    lines.push('Over budget:', '');
    for (const result of failed) {
      lines.push(
        `- **${result.formFactor} \`/${result.route}\`** — ${result.missed.join(', ')}; failing audits: ${result.failing.join(' ') || 'none'}`,
      );
    }
    lines.push('');
  }
  lines.push(
    "<sub>SEO is scored without the `is-crawlable` audit: previews are `noindex` by design, so that one audit always fails there and says nothing about the page. Each mobile performance floor is the lowest score its page type recorded in the job's first 13 CI runs, less 5 points — a slow CI runner moves every page by ~10 points at once, so a higher floor fails PRs that cannot have regressed. A page that misses a budget is re-run twice and judged on the median of its three runs.</sub>",
  );
  return lines.join('\n');
}

async function main() {
  await waitForPreview();
  const pages = await pickPages();
  console.log(
    `auditing ${pages.length} pages × ${FORM_FACTORS.length} form factors at ${base.href}`,
  );
  for (const page of pages) console.log(`  ${page.label}: ${page.url}`);

  const workDir = await mkdtemp(path.join(tmpdir(), 'lighthouse-gate-'));
  const results: Result[] = [];
  try {
    // One Lighthouse at a time, on purpose: Lighthouse's mobile score is a
    // simulation fed by the run's own observed timings, so two Chrome
    // instances sharing the runner's CPU would each measure the other's load
    // and report numbers that are neither page's. The 14 runs take ~4 minutes
    // serially, which is the price of numbers that compare run to run.
    for (const formFactor of FORM_FACTORS) {
      for (const page of pages) {
        const result = await measure(page, formFactor, workDir);
        results.push(result);
        const scores = `${result.scores.performance}/${result.scores.accessibility}/${result.scores.seo}`;
        console.log(
          `${result.missed.length === 0 ? 'ok  ' : 'FAIL'} ${formFactor.padEnd(7)} ${page.route || '/'} — perf/a11y/seo ${scores} (${result.runs} run${result.runs === 1 ? '' : 's'})`,
        );
      }
    }
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }

  const failures = results.filter((result) => result.missed.length > 0);
  const ok = failures.length === 0;
  const report = renderReport(results, ok);
  console.log(`\n${report}`);
  if (REPORT_PATH) await writeFile(REPORT_PATH, `${report}\n`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    await writeFile(summary, `${report}\n`, { flag: 'a' });
  }

  if (!ok) {
    for (const failure of failures) {
      console.error(
        `::error::lighthouse: ${failure.formFactor} /${failure.route} over budget: ${failure.missed.join(', ')} (failing audits: ${failure.failing.join(' ') || 'none'})`,
      );
    }
    process.exit(1);
  }
}

/** Surface a fatal failure to the step summary and fail the step. */
function failStep(error: unknown): never {
  console.error(
    `::error::lighthouse: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}

main().catch(failStep);
