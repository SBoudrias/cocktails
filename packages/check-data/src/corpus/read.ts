import fs from 'node:fs/promises';
import path from 'node:path';
import type { ApprovedOverlaps } from '../checks/report/approved-overlaps.ts';
import {
  parseTaxonomyParityExemptions,
  type TaxonomyParityExemptions,
} from '../checks/report/taxonomy-parity.ts';
import {
  APPROVED_OVERLAPS_PATH,
  PACKAGE_ROOT,
  TAXONOMY_PARITY_EXEMPTIONS_PATH,
} from '../infra/paths.ts';
import type { CorpusInputs } from './corpus.ts';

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
 * Reads what the corpus holds besides the data files, once per run: the two
 * registries — with the problems of the ones that could not be read — and
 * the book folders' layout.
 */
export async function readCorpusInputs(): Promise<Omit<CorpusInputs, 'formatKeys'>> {
  const [approvedOverlaps, exemptions, bookSources] = await Promise.all([
    readApprovedOverlaps(),
    readTaxonomyParityExemptions(),
    readBookSources(),
  ]);
  return {
    approvedOverlaps: approvedOverlaps.registry,
    taxonomyParityExemptions: exemptions.registry,
    registryProblems: [...approvedOverlaps.problems, ...exemptions.problems],
    bookSources,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The reviewed overlaps; empty lists, and the problem, when the file cannot be read. */
async function readApprovedOverlaps() {
  try {
    const registry: Partial<ApprovedOverlaps> = JSON.parse(
      await fs.readFile(APPROVED_OVERLAPS_PATH, 'utf8'),
    );
    return {
      registry: {
        author: registry.author ?? [],
        bar: registry.bar ?? [],
        ingredient: registry.ingredient ?? [],
      },
      problems: [],
    };
  } catch (error) {
    return {
      registry: { author: [], bar: [], ingredient: [] },
      problems: [
        {
          filepath: APPROVED_OVERLAPS_PATH,
          message: `Could not read approved overlaps registry: ${errorMessage(error)}`,
        },
      ],
    };
  }
}

/** The reviewed no-fit exemptions; undefined, and the problem, when the file cannot be read. */
async function readTaxonomyParityExemptions(): Promise<{
  registry: TaxonomyParityExemptions | undefined;
  problems: { filepath: string; message: string }[];
}> {
  try {
    const parsed = parseTaxonomyParityExemptions(
      JSON.parse(await fs.readFile(TAXONOMY_PARITY_EXEMPTIONS_PATH, 'utf8')),
    );
    if (parsed.ok) return { registry: parsed.exemptions, problems: [] };
    return {
      registry: undefined,
      problems: [
        {
          filepath: TAXONOMY_PARITY_EXEMPTIONS_PATH,
          message: `Invalid taxonomy parity exemptions registry: ${parsed.error}`,
        },
      ],
    };
  } catch (error) {
    return {
      registry: undefined,
      problems: [
        {
          filepath: TAXONOMY_PARITY_EXEMPTIONS_PATH,
          message: `Could not read taxonomy parity exemptions registry: ${errorMessage(error)}`,
        },
      ],
    };
  }
}

/**
 * Reads the book sources' folder layout. A store of files cannot show a folder
 * that holds no file — an empty chapter, a folder of loose notes — and the
 * chapter check reports those too, so the layout is read from the directories.
 */
async function readBookSources(): Promise<BookSource[]> {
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
