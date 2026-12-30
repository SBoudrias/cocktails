import fs from 'node:fs/promises';
import path from 'node:path';
import { create } from 'mem-fs';
import { create as createEditor, type MemFsEditor } from 'mem-fs-editor';
import { PACKAGE_ROOT } from '../infra/paths.ts';

/** One entry of a book source's folder: a chapter, or a recipe sitting at the book's root. */
type BookEntry =
  | { kind: 'recipe'; slug: string }
  | { kind: 'directory'; name: string; recipeSlugs: readonly string[] };

/** A book source's folder, entry by entry, in directory order. */
export interface BookSource {
  slug: string;
  entries: readonly BookEntry[];
}

/**
 * Opens the in-memory store holding every data file: the file list is read
 * from disk once, in glob order — the order every rule then visits the corpus
 * in, which the messages that name one file of a group depend on.
 */
export async function openDataStore(): Promise<MemFsEditor> {
  const editor = createEditor(create());
  const files = await Array.fromAsync(fs.glob(path.join(PACKAGE_ROOT, 'data/**/*.json')));
  for (const file of files) editor.read(file);
  return editor;
}

/**
 * Reads the book sources' folder layout. A store of files cannot show a folder
 * that holds no file — an empty chapter, a folder of loose notes — and the
 * chapter check reports those too, so the layout is read from the directories.
 */
export async function readBookSources(): Promise<BookSource[]> {
  const bookRoot = path.join(PACKAGE_ROOT, 'data/recipes/book');
  return Promise.all(
    (await fs.readdir(bookRoot)).map(async (slug) => ({
      slug,
      entries: await readBookEntries(path.join(bookRoot, slug)),
    })),
  );
}

async function readBookEntries(bookPath: string): Promise<BookEntry[]> {
  const entries: BookEntry[] = [];

  for (const entry of await fs.readdir(bookPath)) {
    if (entry === '_source.json') continue;

    const entryPath = path.join(bookPath, entry);
    if (!(await fs.stat(entryPath)).isDirectory()) {
      if (entry.endsWith('.json')) {
        entries.push({ kind: 'recipe', slug: path.basename(entry, '.json') });
      }
      continue;
    }

    entries.push({
      kind: 'directory',
      name: entry,
      recipeSlugs: (await fs.readdir(entryPath))
        .filter((name) => name.endsWith('.json'))
        .map((name) => path.basename(name, '.json')),
    });
  }

  return entries;
}
