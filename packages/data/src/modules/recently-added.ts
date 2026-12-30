import { execFile as execFileCb } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Source } from '../types/Source.ts';
import { RECIPE_ROOT } from './constants';

const execFile = promisify(execFileCb);

/**
 * A recipe file a commit added, dated by that commit: the calendar day and the
 * instant, the day in the committer's own timezone.
 */
type RecentRecipeEntry = {
  sourceType: Source['type'];
  sourceSlug: string;
  recipeSlug: string;
  chapter?: string;
  date: Date;
  /** Calendar day (YYYY-MM-DD) of the commit, in the committer's own timezone. */
  day: string;
};

/** How many recent recipes the listing shows, unless a day overflows it. */
export const recentlyAddedRecipeLimit = 30;
const githubApiMaxPages = 3;

function isSourceType(sourceType: string | undefined): sourceType is Source['type'] {
  return (
    sourceType === 'book' || sourceType === 'youtube-channel' || sourceType === 'podcast'
  );
}

function parseRecentRecipePath(
  recipeRelPath: string,
  filename: string,
  commitDate: string,
): RecentRecipeEntry | null {
  const date = new Date(commitDate);
  const day = commitDate.slice(0, 10);
  if (!filename.startsWith(`${recipeRelPath}/`)) return null;
  if (!filename.endsWith('.json') || filename.includes('_source.json')) return null;

  const parts = filename.slice(recipeRelPath.length + 1).split('/');
  const sourceType = parts[0];
  const sourceSlug = parts[1];

  if (!isSourceType(sourceType) || !sourceSlug) return null;

  if (parts.length === 3) {
    const recipeFilename = parts[2];
    if (!recipeFilename) return null;

    return {
      sourceType,
      sourceSlug,
      recipeSlug: path.basename(recipeFilename, '.json'),
      date,
      day,
    };
  }

  if (parts.length === 4) {
    const chapter = parts[2];
    const recipeFilename = parts[3];
    if (!chapter || !recipeFilename) return null;

    return {
      sourceType,
      sourceSlug,
      recipeSlug: path.basename(recipeFilename, '.json'),
      chapter,
      date,
      day,
    };
  }

  return null;
}

function getRecentRecipeKey(entry: RecentRecipeEntry): string {
  return `${entry.sourceType}/${entry.sourceSlug}/${entry.chapter ?? ''}/${entry.recipeSlug}`;
}

/**
 * The list the git log and the GitHub commits walk both fill: entries in the
 * order they arrive, each recipe path once however many commits added it.
 */
function createRecentRecipeEntries() {
  const entries: RecentRecipeEntry[] = [];
  const seen = new Set<string>();

  const record = (entry: RecentRecipeEntry): void => {
    const key = getRecentRecipeKey(entry);
    if (seen.has(key)) return;

    seen.add(key);
    entries.push(entry);
  };

  return {
    entries,
    record,
    /** Whether the list holds as many recipes as the listing shows. */
    isFull: (): boolean => entries.length >= recentlyAddedRecipeLimit,
  };
}

type RecentRecipeCollection = ReturnType<typeof createRecentRecipeEntries>;

async function resolveGitRecipeContext(): Promise<{
  repoRoot: string;
  recipeRelPath: string;
}> {
  const { stdout: repoRootRaw } = await execFile(
    'git',
    ['rev-parse', '--show-toplevel'],
    {
      cwd: RECIPE_ROOT,
    },
  );
  const repoRoot = repoRootRaw.trim();

  return {
    repoRoot,
    recipeRelPath: path.relative(repoRoot, RECIPE_ROOT),
  };
}

async function hasFullGitHistory(repoRoot: string): Promise<boolean> {
  const { stdout } = await execFile('git', ['rev-parse', '--is-shallow-repository'], {
    cwd: repoRoot,
  });

  return stdout.trim() !== 'true';
}

type GitHubRepository = { owner: string; repo: string };

function getGitHubRepository(): GitHubRepository | null {
  const [owner, repo, extra] = (process.env.GITHUB_REPOSITORY ?? '').split('/');
  if (!owner || !repo || extra) return null;

  return { owner, repo };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  return true;
}

function getObjectProperty(value: unknown, key: string): unknown {
  if (!isRecord(value)) return undefined;
  return value[key];
}

function getStringProperty(value: unknown, key: string): string | undefined {
  const property = getObjectProperty(value, key);
  return typeof property === 'string' ? property : undefined;
}

async function fetchGitHubJson(url: URL): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API request failed: ${response.status}`);
  }

  return response.json();
}

function getGitHubCommitDate(commit: unknown): string | null {
  const commitData = getObjectProperty(commit, 'commit');
  const committer = getObjectProperty(commitData, 'committer');
  const date = getStringProperty(committer, 'date');
  return date ?? null;
}

async function getRecentlyAddedRecipesFromGit({
  repoRoot,
  recipeRelPath,
}: {
  repoRoot: string;
  recipeRelPath: string;
}): Promise<RecentRecipeEntry[]> {
  // --diff-filter=A: only commits that first introduced each file.
  const { stdout: gitLog } = await execFile(
    'git',
    [
      '-c',
      'core.quotePath=false',
      'log',
      '--diff-filter=A',
      '--name-only',
      '--format=COMMIT %cI',
      '--',
      recipeRelPath,
    ],
    { cwd: repoRoot },
  );

  const { entries: recent, record } = createRecentRecipeEntries();
  let currentDate: string | null = null;

  for (const raw of gitLog.split('\n')) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('COMMIT ')) {
      currentDate = line.slice(7);
    } else if (currentDate) {
      const entry = parseRecentRecipePath(recipeRelPath, line, currentDate);
      if (entry) record(entry);
    }
  }

  return recent;
}

function getGitHubApiUrl(path: string): URL {
  const apiRoot = process.env.GITHUB_API_URL ?? 'https://api.github.com';
  return new URL(path, apiRoot);
}

/**
 * One page of the commits that touched the recipe directory, or null when the
 * API answers with no commit to read (a malformed body or an exhausted page
 * list) — the end of the paging.
 */
async function fetchGitHubCommitsPage(
  repository: GitHubRepository,
  recipeRelPath: string,
  page: number,
): Promise<unknown[] | null> {
  const commitsUrl = getGitHubApiUrl(
    `/repos/${repository.owner}/${repository.repo}/commits`,
  );
  commitsUrl.searchParams.set('path', recipeRelPath);
  commitsUrl.searchParams.set('per_page', '100');
  commitsUrl.searchParams.set('page', String(page));
  if (process.env.GITHUB_SHA) {
    commitsUrl.searchParams.set('sha', process.env.GITHUB_SHA);
  }

  const commits = await fetchGitHubJson(commitsUrl);
  return Array.isArray(commits) && commits.length > 0 ? commits : null;
}

/**
 * The files one commits API entry added, with the date the entry carries:
 * null when the entry has no sha or date, or the API answers with no file
 * list — the malformed shapes the walk skips.
 */
async function fetchCommitAddedFiles(
  repository: GitHubRepository,
  commit: unknown,
): Promise<{ date: string; filenames: string[] } | null> {
  const sha = getStringProperty(commit, 'sha');
  const date = getGitHubCommitDate(commit);
  if (!sha || !date) return null;

  const commitDetails = await fetchGitHubJson(
    getGitHubApiUrl(`/repos/${repository.owner}/${repository.repo}/commits/${sha}`),
  );
  const files = getObjectProperty(commitDetails, 'files');
  if (!Array.isArray(files)) return null;

  const filenames = files.flatMap((file) => {
    if (getStringProperty(file, 'status') !== 'added') return [];

    const filename = getStringProperty(file, 'filename');
    return filename ? [filename] : [];
  });

  return { date, filenames };
}

/**
 * Record the recipes one commit added, in the order the API lists them, and
 * report whether the list still has room — the caller's cue to keep paging.
 * The list is never full on entry: the caller stops as soon as this answers
 * false.
 */
async function recordCommitRecipes(
  repository: GitHubRepository,
  commit: unknown,
  recipeRelPath: string,
  collection: RecentRecipeCollection,
): Promise<boolean> {
  const added = await fetchCommitAddedFiles(repository, commit);
  if (!added) return true;

  for (const filename of added.filenames) {
    const entry = parseRecentRecipePath(recipeRelPath, filename, added.date);
    if (entry) collection.record(entry);
    if (collection.isFull()) return false;
  }

  return true;
}

/** The GitHub REST fallback for "recently added": page over commits, then over their files. */
async function getRecentlyAddedRecipesFromGitHub(
  recipeRelPath: string,
): Promise<RecentRecipeEntry[]> {
  const repository = getGitHubRepository();
  if (!repository) return [];

  const collection = createRecentRecipeEntries();

  try {
    for (let page = 1; page <= githubApiMaxPages; page++) {
      if (collection.isFull()) break;

      const commits = await fetchGitHubCommitsPage(repository, recipeRelPath, page);
      if (commits === null) break;

      for (const commit of commits) {
        const hasRoom = await recordCommitRecipes(
          repository,
          commit,
          recipeRelPath,
          collection,
        );
        if (!hasRoom) break;
      }
    }
  } catch {
    return [];
  }

  return collection.entries;
}

/**
 * The recipe files git history added, newest first, with the calendar day
 * (YYYY-MM-DD) each was first committed. The date of a recipe is the commit
 * that first introduced its file path, so a recipe that is later edited keeps
 * its date. A shallow checkout has no history to read, so the GitHub commits
 * API stands in for it.
 */
export async function getRecentRecipeEntries(): Promise<RecentRecipeEntry[]> {
  const { repoRoot, recipeRelPath } = await resolveGitRecipeContext();
  const recent = (await hasFullGitHistory(repoRoot))
    ? await getRecentlyAddedRecipesFromGit({ repoRoot, recipeRelPath })
    : await getRecentlyAddedRecipesFromGitHub(recipeRelPath);

  return recent.toSorted((a, b) => b.date.getTime() - a.date.getTime());
}
