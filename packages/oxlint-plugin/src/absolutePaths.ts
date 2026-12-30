/**
 * Detection of absolute local paths baked into test files, shared by the
 * whole-tree scanner (`scan-absolute-paths.ts`) and its tests.
 *
 * A test whose fixture, snapshot or expected value spells out an absolute
 * path from the machine that generated it passes there and fails everywhere
 * else — the run that produced it is the only one whose home and temp
 * directories match. The fix is always to build the path at runtime
 * (`path.join(os.tmpdir(), …)`, `import.meta.dirname`), so only literal
 * absolute paths are reported: a test that *calls* `os.tmpdir()` and joins
 * the pieces carries no path text and stays silent.
 *
 * `/tmp/` is deliberately not a pattern: it is the same directory name on
 * every POSIX machine, so a test using it does not pass on one laptop and
 * fail on another. What differs per machine or per OS is the home directory
 * (`/Users/<name>`, `/home/<name>`, `C:\Users\<name>`) and macOS's temp
 * directory (`/var/folders/…`, which `os.tmpdir()` and `mkdtemp` report as
 * `/private/var/folders/…`).
 */

export type LocalPathHit = {
  /** 1-based line number. */
  line: number;
  /** The path text that matched. */
  text: string;
};

/**
 * One alternation of every machine-specific absolute path shape, matched
 * anywhere in a line — including the dotted relative form a `path.relative`
 * against a temp directory produces (`../../../Users/<name>/…`), which is the
 * same baked-in worktree path. The lookbehind only refuses a host name glued
 * straight onto the segment (`https://example.com/home/x`), never a path
 * separator or a `..`.
 */
const LOCAL_PATH_PATTERN =
  /(?<![A-Za-z0-9])\/(?:Users|home)\/[A-Za-z0-9._-]+|\/(?:private\/)?var\/folders\/[A-Za-z0-9._-]+|[A-Za-z]:[\\/]+Users[\\/]/;

/** Files whose content ends up in a test's fixtures, expectations or snapshots. */
const TEST_FILE_PATTERNS: readonly RegExp[] = [
  /\.test\.[cm]?[jt]sx?$/,
  /\.snap$/,
  /(?:^|\/)__snapshots__\//,
  /^apps\/web\/testing\//,
];

/** True for the files a test's own paths can bake themselves into. */
export function isTestFilePath(path: string): boolean {
  return TEST_FILE_PATTERNS.some((pattern) => pattern.test(path));
}

/** Every absolute local path literal in `content`, one hit per matched line. */
export function findAbsolutePaths(content: string): LocalPathHit[] {
  const hits: LocalPathHit[] = [];

  for (const [index, line] of content.split(/\r?\n/).entries()) {
    const match = LOCAL_PATH_PATTERN.exec(line);
    if (match) hits.push({ line: index + 1, text: match[0] });
  }

  return hits;
}
