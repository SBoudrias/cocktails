import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { Ref } from '../types/Ref.ts';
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
 * Where each taxonomy node sits in the authors' declared node order, keyed by
 * node slug: one running index across the taxonomies in file order, a node
 * keeping the first place it was seen — check-data's taxonomy-node-identity
 * rule declares every node in exactly one taxonomy, so no slug has two
 * places. Category lists read this order for the children a taxonomy lists,
 * alphabetical order for the loose ones.
 */
export const getTaxonomyNodeOrder = memo(async (): Promise<Map<string, number>> => {
  const order = new Map<string, number>();

  for (const taxonomy of await getTaxonomies()) {
    for (const node of taxonomy.nodes) {
      if (!order.has(node.slug)) order.set(node.slug, order.size);
    }
  }

  return order;
});
