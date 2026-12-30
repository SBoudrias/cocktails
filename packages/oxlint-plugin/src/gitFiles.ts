/**
 * The repository root and the file list the whole-tree scans of the lint
 * pipeline read (`scan-conflicts.ts`, `scan-absolute-paths.ts`,
 * `scan-duplicate-keys.ts`).
 *
 * The list comes from git (tracked files plus untracked-but-not-ignored), so
 * ignored trees — node_modules, .worktrees, build output, the tmp scratch
 * dir — are never scanned, and what CI checks out is exactly what these gates
 * see locally.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/** Three levels up from `packages/oxlint-plugin/src/`. */
export const ROOT = new URL('../../../', import.meta.url).pathname;

/** Every file git knows about, as repo-root-relative POSIX paths. */
export async function listGitFiles(): Promise<string[]> {
  const { stdout } = await promisify(execFile)(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8' },
  );

  return stdout.split('\n').filter((path) => path !== '');
}
