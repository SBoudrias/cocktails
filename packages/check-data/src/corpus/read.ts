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
import type { BookFolders, CorpusInputs } from './corpus.ts';

/**
 * Reads what the corpus holds besides the data files, once per run: the two
 * registries — with the problems of the ones that could not be read — and
 * the folders of each book source.
 */
export async function readCorpusInputs(): Promise<Omit<CorpusInputs, 'formatKeys'>> {
  const [approvedOverlaps, exemptions, bookFolders] = await Promise.all([
    readApprovedOverlaps(),
    readTaxonomyParityExemptions(),
    readBookFolders(),
  ]);
  return {
    approvedOverlaps: approvedOverlaps.registry,
    taxonomyParityExemptions: exemptions.registry,
    registryProblems: [...approvedOverlaps.problems, ...exemptions.problems],
    bookFolders,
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
 * Reads the folders of each book source. A store of files cannot show a
 * folder that holds no file — an empty chapter, a folder of loose notes — and
 * the chapter check reports those too, so the folders are read from disk; the
 * recipes in them are read off the store, pass after pass.
 */
async function readBookFolders(): Promise<BookFolders[]> {
  const bookRoot = path.join(PACKAGE_ROOT, 'data/recipes/book');
  const books = await fs.readdir(bookRoot, { withFileTypes: true });
  return Promise.all(
    books
      .filter((book) => book.isDirectory())
      .map(async ({ name: slug }) => ({
        slug,
        folders: (await fs.readdir(path.join(bookRoot, slug), { withFileTypes: true }))
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name),
      })),
  );
}
