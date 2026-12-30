import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { DataStore } from './data-store.ts';
import { pendingChanges } from './pending-changes.ts';

/** A throwaway folder on disk: the store reads its files and --check reads
 * them back. Removed when the test ends. */
async function makeRoot(): Promise<string> {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'check-data-pending-'));
  onTestFinished(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

/** The text of one data file of the throwaway corpus. */
const text = (name: string): string => JSON.stringify({ name }, null, 2) + '\n';

/** Writes the corpus a test starts from, and opens the store those files. */
async function storeOf(root: string, files: Record<string, string>): Promise<DataStore> {
  for (const [relative, contents] of Object.entries(files)) {
    const filepath = path.join(root, relative);
    await fs.mkdir(path.dirname(filepath), { recursive: true });
    await fs.writeFile(filepath, contents);
  }
  return DataStore.read(path.join(root, 'data/**/*.json'));
}

/** The messages of the pending lines, the part of a diagnostic a person reads. */
function messagesOf(diagnostics: readonly { message: string }[]): string[] {
  return diagnostics.map(({ message }) => message);
}

describe('pendingChanges', () => {
  it('reports the files the store would create, change and delete, in path order', async () => {
    const root = await makeRoot();
    const store = await storeOf(root, {
      'data/changed.json': text('Changed'),
      'data/removed.json': text('Removed'),
    });

    store.write(path.join(root, 'data/changed.json'), text('Changed twice'));
    store.write(path.join(root, 'data/created.json'), text('Created'));
    store.remove(path.join(root, 'data/removed.json'));

    const pending = await pendingChanges(store, root);

    expect(messagesOf(pending)).toMatchInlineSnapshot(`
      [
        "data/changed.json would be changed",
        "data/created.json would be created",
        "data/removed.json would be deleted",
      ]
    `);
    expect(pending[0]).toMatchObject({
      rule: 'check-mode',
      severity: 'error',
      file: path.join(root, 'data/changed.json'),
    });
  });

  it('reports nothing for a write whose bytes the disk already holds', async () => {
    const root = await makeRoot();
    const store = await storeOf(root, { 'data/kept.json': text('Kept') });

    // A rule that rewrites a file the writer formats back to the same bytes:
    // `commit` skips the write, so a check run must not report it.
    store.write(path.join(root, 'data/kept.json'), text('Kept'));

    expect(await pendingChanges(store, root)).toEqual([]);
  });

  it('reads a rename as one move, and a rename with a content change as delete plus create', async () => {
    const root = await makeRoot();
    const store = await storeOf(root, {
      'data/old.json': text('Old'),
      'data/renamed.json': text('Renamed'),
    });

    store.move(path.join(root, 'data/old.json'), path.join(root, 'data/new.json'));
    store.move(path.join(root, 'data/renamed.json'), path.join(root, 'data/moved.json'));
    store.write(path.join(root, 'data/moved.json'), text('Moved and rewritten'));

    expect(messagesOf(await pendingChanges(store, root))).toMatchInlineSnapshot(`
      [
        "data/moved.json would be created",
        "data/old.json would be moved to data/new.json",
        "data/renamed.json would be deleted",
      ]
    `);
  });

  it('reports nothing when the store holds no change', async () => {
    const root = await makeRoot();
    const store = await storeOf(root, { 'data/kept.json': text('Kept') });

    expect(await pendingChanges(store, root)).toEqual([]);
  });
});
