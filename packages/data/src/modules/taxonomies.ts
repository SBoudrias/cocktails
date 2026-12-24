import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { Taxonomy, TaxonomyMapping, TaxonomyNode } from '../types/Taxonomy.ts';
import { TAXONOMY_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';

/**
 * A taxonomy definition file as written: one taxonomy's nodes
 * (e.g. Smuggler's Cove, Minimalist Tiki) in a single file, each node naming
 * its parents inside the taxonomy, and the file's own mapping of those nodes
 * into the other taxonomies covering the same spirit.
 */
interface TaxonomyFile {
  name: string;
  description?: string;
  covers?: string[];
  mapsTo?: TaxonomyMapping;
  nodes: TaxonomyNode[];
}

/**
 * Every taxonomy definition in the data directory, with its nodes slugified.
 * Adding a taxonomy is adding a file: nothing here knows the taxonomies by
 * name.
 */
export const getTaxonomies = memo(async (): Promise<Taxonomy[]> => {
  let files: string[];
  try {
    files = await fs.readdir(TAXONOMY_ROOT);
  } catch {
    return [];
  }

  const taxonomies: Taxonomy[] = [];
  for (const file of files) {
    const data = await readJSONFile<TaxonomyFile>(path.join(TAXONOMY_ROOT, file));
    if (!data) continue;

    taxonomies.push({
      ...data,
      slug: path.basename(file, '.json'),
      nodes: data.nodes.map((node) => ({ ...node, slug: slugify(node.name) })),
    });
  }

  return taxonomies.toSorted((a, b) => a.slug.localeCompare(b.slug));
});
