import path from 'node:path';
import { match } from 'ts-pattern';
import type { DataFile } from '../corpus/data-file.ts';
import type { Diagnostic } from '../infra/diagnostic.ts';
import type { DataStore } from './data-store.ts';
import type { Fix } from './fix.ts';
import type { JsonWriter } from './writer.ts';

/** What one pass's fixes did to the store. */
interface FixOutcome {
  /** The fixes that changed the store; the others did not apply to it as it stood. */
  landed: ReadonlySet<Fix>;
  /** What the store refused: a move onto an existing file, a file oxfmt could not format. */
  problems: Diagnostic[];
}

/**
 * Applies one pass's fixes to the store, in two steps: the content fixes
 * (updates and creates) in rule order, then the moves and deletes. A content
 * fix therefore always lands on the path the pass read, and the next pass
 * reads the paths back from the store. Two updates of one file compose: the
 * second receives the first one's result, and the file is written once.
 */
export async function applyFixes(
  store: DataStore,
  files: readonly DataFile[],
  fixes: readonly Fix[],
  write: JsonWriter,
): Promise<FixOutcome> {
  const problems: Diagnostic[] = [];
  const report = (problem: string | undefined, file: string) => {
    if (problem === undefined) return;
    problems.push({ rule: 'apply-fixes', severity: 'error', file, message: problem });
  };

  const { updated, landed } = composeUpdates(files, fixes);
  for (const [filepath, file] of updated) {
    if (file.kind === 'invalid') continue;
    report(await write(store, filepath, file.data), filepath);
  }

  for (const fix of fixes) {
    if (fix.op !== 'create' || store.exists(fix.path)) continue;
    landed.add(fix);
    report(await write(store, fix.path, fix.data), fix.path);
  }

  for (const fix of fixes) {
    match(fix)
      .with({ op: 'move' }, ({ file, to }) => {
        if (!store.exists(file)) return;
        if (store.exists(to)) {
          report(
            `Cannot move ${path.basename(file)} to ${to}: a file already exists there`,
            file,
          );
          return;
        }
        store.move(file, to);
        landed.add(fix);
      })
      .with({ op: 'delete' }, ({ file }) => {
        if (!store.exists(file)) return;
        store.remove(file);
        landed.add(fix);
      })
      .otherwise(() => {});
  }

  return { landed, problems };
}

/** Folds the updates of each file over the data the pass read, in rule order. */
function composeUpdates(files: readonly DataFile[], fixes: readonly Fix[]) {
  const read = new Map(files.map((file) => [file.filepath, file] as const));
  const updated = new Map<string, DataFile>();
  const landed = new Set<Fix>();

  for (const fix of fixes) {
    if (fix.op !== 'update') continue;
    const current = updated.get(fix.file) ?? read.get(fix.file);
    const next = current && fix.apply(current);
    if (next === undefined) continue;
    updated.set(fix.file, next);
    landed.add(fix);
  }

  return { updated, landed };
}
