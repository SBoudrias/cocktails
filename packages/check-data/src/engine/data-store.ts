import fs from 'node:fs/promises';
import path from 'node:path';
import { create as createStore } from 'mem-fs';
import { create as createEditor, type MemFsEditor } from 'mem-fs-editor';

/** One live file of the store: its path and its bytes. */
interface StoredFile {
  path: string;
  contents: Buffer | null;
}

/**
 * The data files of a run, in memory: read from disk once, changed only by
 * the fixes, written back once. The one place allowed to change the data —
 * the engine applies fixes through it, the corpus reads its files, and no
 * rule ever holds it.
 */
export class DataStore {
  readonly #editor: MemFsEditor;

  private constructor(editor: MemFsEditor) {
    this.#editor = editor;
  }

  /** A store with no file and no disk behind it, for the engine's tests. */
  static empty(): DataStore {
    return new DataStore(createEditor(createStore()));
  }

  /**
   * The store of every file the pattern matches on disk, in glob order — the
   * order every rule then visits the corpus in, which the messages that name
   * one file of a group depend on.
   */
  static async read(pattern: string): Promise<DataStore> {
    const store = DataStore.empty();
    for await (const file of fs.glob(pattern)) store.#editor.read(file);
    return store;
  }

  /** The files the store holds, deleted ones left out, in store order. */
  files(): readonly StoredFile[] {
    return this.#editor.store
      .all()
      .filter((file) => file.state !== 'deleted' && file.contents !== null);
  }

  exists(filepath: string): boolean {
    return this.#editor.exists(filepath);
  }

  write(filepath: string, text: string): void {
    this.#editor.write(filepath, text);
  }

  move(from: string, to: string): void {
    this.#editor.move(from, to, { noGlob: true });
  }

  remove(filepath: string): void {
    this.#editor.delete(filepath);
  }

  /** The changes not on disk yet, keyed by their path relative to `root`. */
  pending(root: string): Record<string, { contents: string | null; state?: string }> {
    return this.#editor.dump(path.resolve(root));
  }

  /** Writes the pending changes to disk. */
  async commit(): Promise<void> {
    await this.#editor.commit();
  }
}
