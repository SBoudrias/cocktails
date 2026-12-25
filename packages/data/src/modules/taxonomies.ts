import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { Ref } from '../types/Ref.ts';
import type {
  Taxonomy,
  TaxonomyMapping,
  TaxonomyNode,
  TaxonomyRef,
} from '../types/Taxonomy.ts';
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
  refs?: Ref[];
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
      refs: data.refs ?? [],
      slug: path.basename(file, '.json'),
      nodes: data.nodes.map((node) => ({ ...node, slug: slugify(node.name) })),
    });
  }

  return taxonomies.toSorted((a, b) => a.slug.localeCompare(b.slug));
});

/** One taxonomy by its page slug (e.g. `smugglers-cove`). */
export async function getTaxonomy(slug: string): Promise<Taxonomy> {
  const taxonomy = (await getTaxonomies()).find((candidate) => candidate.slug === slug);
  if (!taxonomy) throw new Error(`Taxonomy not found: ${slug}`);
  return taxonomy;
}

/**
 * The category nodes of every taxonomy file, keyed by slug. A taxonomy node is
 * a category: the taxonomy file is where its definition lives, next to the
 * loose category files the other categories still use.
 */
export const getTaxonomyNodes = memo(
  async (): Promise<
    Map<string, TaxonomyNode & { slug: string; taxonomySlug: string }>
  > => {
    const nodes = new Map<
      string,
      TaxonomyNode & { slug: string; taxonomySlug: string }
    >();

    for (const taxonomy of await getTaxonomies()) {
      for (const node of taxonomy.nodes) {
        nodes.set(node.slug, { ...node, taxonomySlug: taxonomy.slug });
      }
    }

    return nodes;
  },
);

/**
 * The other taxonomies a taxonomy maps into, resolved to name and slug: the
 * `mapsTo` targets holding at least one non-empty mapping, in taxonomy-file
 * order. Empty when the taxonomy maps every node to nothing.
 */
export const getMappedTaxonomies = memo(
  async (taxonomy: Taxonomy): Promise<TaxonomyRef[]> => {
    const targetNames = Object.entries(taxonomy.mapsTo ?? {})
      .filter(([, nodeMap]) =>
        Object.values(nodeMap).some((targetNodes) => targetNodes.length > 0),
      )
      .map(([name]) => name);
    if (targetNames.length === 0) return [];

    return (await getTaxonomies())
      .filter((target) => targetNames.includes(target.name))
      .map(({ name, slug }) => ({ name, slug }));
  },
  (taxonomy) => taxonomy.slug,
);
