import { match } from 'ts-pattern';
import type { DataByKind, DataFile, DataKind, FileOfKind } from '../corpus/data-file.ts';

/**
 * A fix is data: what a rule would change, for the engine to apply. Rules
 * never write; `applyFixes` is the only code that changes the store.
 *
 * - update: rewrites one file's data. The closure receives the file as the
 *   pass holds it — after the fixes before it in rule order — and returns
 *   undefined when the file is no longer the kind the rule read, so the fix
 *   does not land. A quiet update lands without a line of output (the
 *   display order of a recipe's ingredients, the key order).
 * - create: adds a file that does not exist yet.
 * - move: renames a file; its content fixes of the same pass land first.
 * - delete: removes a file.
 */
export type Fix =
  | {
      op: 'update';
      file: string;
      apply: (current: DataFile) => DataFile | undefined;
      quiet?: true;
    }
  | { op: 'create'; path: string; data: object }
  | { op: 'move'; file: string; to: string }
  | { op: 'delete'; file: string };

type Updaters = {
  [K in DataKind]: (
    current: DataFile,
    apply: (data: DataByKind[K]) => DataByKind[K],
  ) => DataFile | undefined;
};

/** One narrowing per kind: the file the pass holds, if it is still of that kind. */
const updaters: Updaters = {
  recipe: (current, apply) =>
    match(current)
      .with({ kind: 'recipe' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  ingredient: (current, apply) =>
    match(current)
      .with({ kind: 'ingredient' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  category: (current, apply) =>
    match(current)
      .with({ kind: 'category' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  taxonomy: (current, apply) =>
    match(current)
      .with({ kind: 'taxonomy' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  author: (current, apply) =>
    match(current)
      .with({ kind: 'author' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  bar: (current, apply) =>
    match(current)
      .with({ kind: 'bar' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
  source: (current, apply) =>
    match(current)
      .with({ kind: 'source' }, (file) => ({ ...file, data: apply(file.data) }))
      .otherwise(() => undefined),
};

/** An update of one file's data, typed on the kind the rule read it as. */
export function updateFile<K extends DataKind>(
  file: FileOfKind<K>,
  apply: (data: DataByKind[K]) => DataByKind[K],
  options: { quiet?: true } = {},
): Fix {
  const update = updaters[file.kind];
  return {
    op: 'update',
    file: file.filepath,
    apply: (current) => update(current, apply),
    ...options,
  };
}

/** Writes a file back unchanged: the writer puts its keys in schema order. */
export function rewriteFile(file: { filepath: string }): Fix {
  return { op: 'update', file: file.filepath, apply: (current) => current, quiet: true };
}
