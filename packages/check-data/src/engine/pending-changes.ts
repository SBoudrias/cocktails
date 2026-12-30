import fs from 'node:fs/promises';
import path from 'node:path';
import type { Diagnostic } from '../infra/diagnostic.ts';
import type { DataStore } from './data-store.ts';

/** The rule id the files a `--check` run would change are reported under. */
const CHECK_MODE = 'check-mode';

/** One file the store would change, read against the disk it would write to. */
interface PendingFile {
  /** The path relative to the root the store was dumped from. */
  relative: string;
  /** The bytes the disk holds now; null when there is no file there. */
  disk: string | null;
  /** The bytes the store would write; null when it would delete the file. */
  next: string | null;
}

/** The text a file holds on disk; null when there is no file there. */
async function diskContents(filepath: string): Promise<string | null> {
  try {
    return await fs.readFile(filepath, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/** One line the report prints for a file the run would change, and the path it names. */
interface PendingLine {
  /** The path the report shows; the lines are ordered by it. */
  relative: string;
  filepath: string;
  message: string;
}

/** Orders paths the way the disk lists a folder: by code unit, not by locale. */
function byPath(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** One pending file, as the line that names it and the path it orders by. */
function lineFor(root: string, relative: string, message: string): PendingLine {
  return { relative, filepath: path.resolve(root, relative), message };
}

/**
 * The files a `--check` run would change on disk, as the errors that fail it:
 * what the store holds pending, minus the writes whose bytes the disk already
 * holds (`commit` skips those too, so a run that would write nothing reports
 * nothing). A rename is the delete of one path and the write of another with
 * the very same bytes, and prints as the single move it is.
 */
export async function pendingChanges(
  store: DataStore,
  root: string,
): Promise<Diagnostic[]> {
  const pending: PendingFile[] = await Promise.all(
    Object.entries(store.pending(root)).map(async ([relative, file]) => ({
      relative,
      disk: await diskContents(path.resolve(root, relative)),
      next: file.contents,
    })),
  );

  const removed = pending.filter((file) => file.next === null && file.disk !== null);
  const written = pending.filter((file) => file.next !== null && file.next !== file.disk);
  const created = written.filter((file) => file.disk === null);

  /** The write each delete turned into: the two halves of one rename. */
  const movedTo = new Map<PendingFile, PendingFile>();
  for (const creation of created) {
    const source = removed.find(
      (file) => file.disk === creation.next && !movedTo.has(file),
    );
    if (source !== undefined) movedTo.set(source, creation);
  }

  const moves = [...movedTo].map(([source, target]) =>
    lineFor(
      root,
      source.relative,
      `${source.relative} would be moved to ${target.relative}`,
    ),
  );
  const landed = new Set(movedTo.values());
  const writes = written
    .filter((file) => !landed.has(file))
    .map((file) =>
      lineFor(
        root,
        file.relative,
        `${file.relative} would be ${file.disk === null ? 'created' : 'changed'}`,
      ),
    );
  const deletes = removed
    .filter((file) => !movedTo.has(file))
    .map((file) => lineFor(root, file.relative, `${file.relative} would be deleted`));

  return [...moves, ...writes, ...deletes]
    .toSorted((a, b) => byPath(a.relative, b.relative))
    .map(({ filepath, message }) => ({
      rule: CHECK_MODE,
      severity: 'error',
      file: filepath,
      message,
    }));
}
