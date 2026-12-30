import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Repository root, from this file's place: packages/check-data/tools. */
const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

/** The data the CLI checks, and the CLI itself: one copy of each fills the scratch repo. */
const DATA_DIR = 'packages/data';
const CHECK_DATA_DIR = 'packages/check-data';

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/**
 * Git configuration the scratch repo needs to be identical on every machine:
 * a global signing key, hook path or autocrlf would change what the runs see,
 * and the seeded commits carry their own identity.
 */
const GIT_CONFIG = [
  '-c',
  'user.name=check-data-parity',
  '-c',
  'user.email=parity@example.invalid',
  '-c',
  'commit.gpgsign=false',
  '-c',
  'core.autocrlf=false',
];

const GIT_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_TERMINAL_PROMPT: '0',
};

/** Fixed zone and locale so neither stream carries machine-specific wording. */
const CHECK_DATA_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  TZ: 'UTC',
  LC_ALL: 'C',
  LANG: 'C',
};

interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

/** One check-data run: its streams, its exit code, and what it changed in the data. */
export interface RunCapture extends CommandResult {
  /** `git status --porcelain` of the data tree, after the run's writes. */
  status: string;
  /** `git diff --cached` of the data tree: the changed and created files, in full. */
  diff: string;
}

/** The two check-data sources a fixture is compared between. */
export type Side =
  /** The CLI at a git ref — the behaviour the branch must keep. */
  | 'ref'
  /** The CLI in the working tree — the behaviour being changed. */
  | 'worktree';

export interface Scratch {
  /** Root of the throwaway repo both sides run inside. */
  root: string;
  /** The unseeded commit every fixture starts from. */
  baseCommit: string;
}

/** What a fixture writes into the scratch repo before a run. */
export interface Seed {
  /** Files created or overwritten, keyed by path from the scratch root. */
  write?: Readonly<Record<string, string | Record<string, unknown>>>;
  /** Corpus files moved, e.g. a bottle dropped into the wrong type folder. */
  move?: ReadonlyArray<{ from: string; to: string }>;
  /** Text replaced inside a corpus file, for seeds that corrupt one in place. */
  replace?: ReadonlyArray<{ file: string; search: string; replace: string }>;
  /** Folders to create empty, e.g. a book chapter with no recipe in it. */
  mkdir?: readonly string[];
}

function isExitWithOutput(
  error: unknown,
): error is Error & { code: number; stdout: string; stderr: string } {
  return (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'number' &&
    'stdout' in error &&
    typeof error.stdout === 'string' &&
    'stderr' in error &&
    typeof error.stderr === 'string'
  );
}

async function runCommand(
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
): Promise<CommandResult> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd: options.cwd,
      env: options.env,
      maxBuffer: MAX_OUTPUT_BYTES,
    });
    return { exitCode: 0, stdout, stderr };
  } catch (error) {
    if (isExitWithOutput(error)) {
      return { exitCode: error.code, stdout: error.stdout, stderr: error.stderr };
    }
    throw error;
  }
}

async function git(cwd: string, args: readonly string[]): Promise<string> {
  const result = await runCommand('git', [...GIT_CONFIG, ...args], {
    cwd,
    env: GIT_ENV,
  });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${result.stderr}`);
  }
  return result.stdout;
}

/**
 * Builds the throwaway repo every run happens in: a copy of the data, the
 * repo's oxfmt config (the CLI formats what it writes), and a `node_modules`
 * symlink to the repo's install so the workspace packages (`@cocktails/conversion`,
 * `ingredient-sorting`, `jsonschema-formatter`) resolve for both sides without
 * an install of their own.
 *
 * Only the data is tracked by git: check-data's writes are the diff a run is
 * judged on, and the CLI source is swapped between the two sides rather than
 * committed.
 */
export async function createScratch(): Promise<Scratch> {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'check-data-parity-'));
  await fs.cp(path.join(REPO_ROOT, DATA_DIR), path.join(root, DATA_DIR), {
    recursive: true,
  });
  await fs.copyFile(
    path.join(REPO_ROOT, '.oxfmtrc.json'),
    path.join(root, '.oxfmtrc.json'),
  );
  await fs.symlink(path.join(REPO_ROOT, 'node_modules'), path.join(root, 'node_modules'));
  await fs.writeFile(
    path.join(root, '.gitignore'),
    `node_modules
${CHECK_DATA_DIR}
`,
  );
  await git(root, ['init', '--quiet', '--initial-branch=main']);
  await git(root, ['add', '--all']);
  await git(root, ['commit', '--quiet', '--message', 'base']);
  const baseCommit = (await git(root, ['rev-parse', 'HEAD'])).trim();
  return { root, baseCommit };
}

/**
 * The merge-base of HEAD and origin/main: the code a branch started from, and
 * so the behaviour the branch must not move by itself.
 */
export async function mergeBaseWithMain(): Promise<string> {
  const result = await runCommand(
    'git',
    [...GIT_CONFIG, 'merge-base', 'HEAD', 'origin/main'],
    {
      cwd: REPO_ROOT,
      env: GIT_ENV,
    },
  );
  if (result.exitCode !== 0) {
    throw new Error(
      `Could not resolve the merge-base of HEAD and origin/main: pass --against <ref>
${result.stderr}`,
    );
  }
  return result.stdout.trim();
}

/**
 * Puts one side's check-data source at the path both sides run from: the
 * working tree's copy, or the copy committed at `ref` (unpacked with
 * `git archive`, so uncommitted local edits never leak into the ref run).
 */
export async function prepareSide(
  scratch: Scratch,
  side: Side,
  ref: string,
): Promise<void> {
  const target = path.join(scratch.root, CHECK_DATA_DIR);
  await fs.rm(target, { recursive: true, force: true });

  if (side === 'worktree') {
    await fs.cp(path.join(REPO_ROOT, CHECK_DATA_DIR), target, {
      recursive: true,
      filter: (source) => path.basename(source) !== 'node_modules',
    });
    return;
  }

  const archive = path.join(scratch.root, 'check-data-at-ref.tar');
  await git(REPO_ROOT, [
    'archive',
    '--format=tar',
    '--output',
    archive,
    ref,
    CHECK_DATA_DIR,
  ]);
  const untarred = await runCommand('tar', ['-xf', archive, '-C', scratch.root], {
    cwd: scratch.root,
    env: GIT_ENV,
  });
  await fs.rm(archive);
  if (untarred.exitCode !== 0) {
    throw new Error(`Could not unpack ${CHECK_DATA_DIR} at ${ref}: ${untarred.stderr}`);
  }
}

/** Returns the data tree to its unseeded state, dropping anything a run left behind. */
export async function resetScratch(scratch: Scratch): Promise<void> {
  await git(scratch.root, ['reset', '--quiet', '--hard', scratch.baseCommit]);
  await git(scratch.root, ['clean', '--quiet', '--force', '-d']);
}

async function applySeed(scratch: Scratch, seed: Seed): Promise<void> {
  for (const { from, to } of seed.move ?? []) {
    const target = path.join(scratch.root, to);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(path.join(scratch.root, from), target);
  }

  for (const { file, search, replace } of seed.replace ?? []) {
    const target = path.join(scratch.root, file);
    const content = await fs.readFile(target, 'utf8');
    if (!content.includes(search)) {
      throw new Error(`Seed replacement not found in ${file}: ${search}`);
    }
    await fs.writeFile(target, content.replace(search, replace));
  }

  for (const [file, content] of Object.entries(seed.write ?? {})) {
    const target = path.join(scratch.root, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(
      target,
      typeof content === 'string'
        ? content
        : `${JSON.stringify(content, null, 2)}
`,
    );
  }

  // Git does not track an empty folder, so a seed that needs one (a book
  // chapter with no recipe) creates it after the writes.
  for (const folder of seed.mkdir ?? []) {
    await fs.mkdir(path.join(scratch.root, folder), { recursive: true });
  }
}

/**
 * Seeds one fixture's breakages and commits them, so the run starts from a
 * clean tree: everything git shows afterwards was written by check-data.
 */
export async function seedScratch(
  scratch: Scratch,
  seed: Seed,
  message: string,
): Promise<void> {
  await applySeed(scratch, seed);
  await git(scratch.root, ['add', '--all']);
  await git(scratch.root, ['commit', '--quiet', '--allow-empty', '--message', message]);
}

/** Runs the CLI in the scratch repo and captures its streams and its writes. */
export async function runCheckData(
  scratch: Scratch,
  args: readonly string[] = [],
): Promise<RunCapture> {
  const entry = path.join(scratch.root, CHECK_DATA_DIR, 'src/check-data.ts');
  const run = await runCommand(process.execPath, ['--no-warnings', entry, ...args], {
    cwd: scratch.root,
    env: CHECK_DATA_ENV,
  });
  await git(scratch.root, ['add', '--all']);
  return {
    ...run,
    status: await git(scratch.root, ['status', '--porcelain']),
    diff: await git(scratch.root, ['diff', '--cached', '--no-renames', '--no-color']),
  };
}

/** A node crash dump: the module header and everything node prints after it. */
const CRASH_DUMP = /^node:internal.*$/m;
const ERROR_LINE = /^\w*Error: /;

/**
 * Drops the two things that move between two runs of the same code: the
 * elapsed time on the closing line, and a node crash dump — its stack frames
 * and node-internal offsets follow the source, while the error line (with the
 * path it names) is the signal.
 */
function normalizeStream(text: string): string {
  const masked = text.replaceAll(/⏱️ \d+\.\d+s/g, '⏱️ <elapsed>');
  const crash = CRASH_DUMP.exec(masked);
  if (!crash) return masked.trimEnd();
  const dump = masked.slice(crash.index).split('\n');
  const errorLine = dump.find((line) => ERROR_LINE.test(line)) ?? dump[0];
  return `${masked.slice(0, crash.index)}! crashed: ${errorLine}`.trimEnd();
}

/**
 * The part of a run that is always compared byte for byte: the exit code and
 * the files it wrote. A regrouping of the output must leave all of it alone.
 */
export function exactReport(capture: RunCapture): string {
  return [
    `exit code: ${capture.exitCode}`,
    '--- git status ---',
    capture.status.trimEnd(),
    '--- git diff ---',
    capture.diff.trimEnd(),
  ].join('\n');
}

/** The comparable text of one run: what it printed, what it exited with, what it wrote. */
export function runReport(capture: RunCapture): string {
  return [
    `exit code: ${capture.exitCode}`,
    '--- stdout ---',
    normalizeStream(capture.stdout),
    '--- stderr ---',
    normalizeStream(capture.stderr),
    '--- git status ---',
    capture.status.trimEnd(),
    '--- git diff ---',
    capture.diff.trimEnd(),
  ].join('\n');
}

/**
 * What a diagnostic line leads with. The marker carries the severity, so it
 * becomes a tag rather than being dropped with the rest of the decoration —
 * a failure demoted to a warning must not read as the same item.
 */
const SEVERITY_MARKERS = [
  { marker: '❌', tag: '[error]' },
  { marker: '⚠️', tag: '[warn]' },
  { marker: '🔄', tag: '[fix]' },
] as const;

/** A leading pictograph, and the joiner/variation bytes that follow one. */
const LEADING_PICTOGRAPH = /^\s*\p{Extended_Pictographic}[\uFE0F\u200D]?\s*/u;

/** The severity a message leads with, and the message without that marker. */
function tagSeverity(text: string): { tag: string; message: string } {
  const trimmed = text.trimStart();
  for (const { marker, tag } of SEVERITY_MARKERS) {
    if (trimmed.startsWith(marker)) {
      return { tag, message: trimmed.slice(marker.length) };
    }
  }
  return { tag: '[plain]', message: trimmed };
}

/**
 * A message with its leading decoration gone and its spacing collapsed. Only
 * the leading icon is dropped: a pictograph inside a message stays text.
 */
function undecorated(text: string): string {
  return text.replace(LEADING_PICTOGRAPH, '').replaceAll(/\s+/g, ' ').trim();
}

/**
 * One stream as its diagnostic items, each tagged with the stream and the
 * severity it printed with, and with the grouping thrown away: a `├` line
 * opens an item, its `│` continuations belong to it, and a section banner,
 * its `Done!` footer and the closing summary (which restates the exit code)
 * are grouping rather than a diagnostic. A line check-data printed bare —
 * `console.error(validate.errors)`, a crash — is a `[plain]` item of its own.
 */
function streamItems(stream: string, streamName: 'stdout' | 'stderr'): string[] {
  const items: string[] = [];
  for (const line of normalizeStream(stream).split('\n')) {
    const trimmed = line.trimEnd();
    if (trimmed === '') continue;
    if (trimmed.startsWith('╭ ') || trimmed.startsWith('╰ ')) continue;
    if (/^[✅❌] /.test(trimmed)) continue;

    const continuation = trimmed.startsWith('│ ');
    const text = isItemLine(trimmed) ? trimmed.slice(2) : trimmed;
    if (continuation && items.length > 0) {
      items[items.length - 1] = `${items.at(-1)} ${undecorated(text)}`;
      continue;
    }
    const { tag, message } = tagSeverity(text);
    items.push(`${streamName} ${tag} ${undecorated(message)}`);
  }
  return items;
}

function isItemLine(line: string): boolean {
  return line.startsWith('├ ') || line.startsWith('│ ');
}

/** Every diagnostic item of a run — both streams — as a sorted list with repeats. */
export function diagnosticItems(capture: RunCapture): string[] {
  return [
    ...streamItems(capture.stdout, 'stdout'),
    ...streamItems(capture.stderr, 'stderr'),
  ].toSorted();
}

/**
 * The items only one side printed. The order and the grouping are ignored —
 * that is what a regrouping changes — while a message printed twice stays
 * distinguishable from one printed once.
 */
export function itemDifference(
  ref: readonly string[],
  worktree: readonly string[],
): { onlyInRef: string[]; onlyInWorktree: string[] } {
  const count = (items: readonly string[]) => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
    return counts;
  };
  const refCounts = count(ref);
  const worktreeCounts = count(worktree);
  const extra = (own: Map<string, number>, other: Map<string, number>) =>
    Array.from(own.entries())
      .flatMap(([item, total]) => {
        const missing = total - (other.get(item) ?? 0);
        if (missing <= 0) return [];
        return [missing > 1 ? `(×${missing}) ${item}` : item];
      })
      .toSorted();

  return {
    onlyInRef: extra(refCounts, worktreeCounts),
    onlyInWorktree: extra(worktreeCounts, refCounts),
  };
}

/**
 * The line diff between the two sides' reports, or undefined when they
 * printed and wrote the same thing.
 */
export async function diffReports(
  scratch: Scratch,
  fixture: string,
  ref: string,
  reports: { ref: string; worktree: string },
): Promise<string | undefined> {
  const dir = path.join(scratch.root, 'reports');
  await fs.mkdir(dir, { recursive: true });
  const paths = {
    ref: path.join(dir, `${fixture}.ref.txt`),
    worktree: path.join(dir, `${fixture}.worktree.txt`),
  };
  await fs.writeFile(paths.ref, reports.ref);
  await fs.writeFile(paths.worktree, reports.worktree);

  const result = await runCommand(
    'git',
    ['diff', '--no-index', '--no-color', '--unified=3', paths.ref, paths.worktree],
    { cwd: dir, env: GIT_ENV },
  );
  if (result.exitCode === 0) return undefined;
  if (result.exitCode !== 1) {
    throw new Error(`Could not diff the two reports of ${fixture}: ${result.stderr}`);
  }

  // git names the two temp files in the header; the labels say which is which.
  const body = result.stdout
    .split('\n')
    .filter((line) => !line.startsWith('diff --git ') && !line.startsWith('index '))
    .map((line) => {
      if (line.startsWith('--- ')) return `--- ${fixture} at ${ref}`;
      if (line.startsWith('+++ ')) return `+++ ${fixture} in the working tree`;
      return line;
    });
  return body.join('\n').trimEnd();
}

/** Removes the scratch repo. */
export async function removeScratch(scratch: Scratch): Promise<void> {
  await fs.rm(scratch.root, { recursive: true, force: true });
}
