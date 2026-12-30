import type { Corpus } from '../../../corpus/corpus.ts';
import {
  looseCategoriesOf,
  taxonomiesOf,
  type CategoryLike,
  type TaxonomyLike,
} from './taxonomy-file.ts';

/**
 * What the taxonomy rules read off one corpus, indexed once and handed to
 * every rule: the taxonomies and loose categories by name, the taxonomy that
 * declares each node, and the taxonomies sharing a cover. Pure: building it
 * reads the corpus and nothing else, so each pass builds its own.
 */
export interface TaxonomyIndex {
  /** Every taxonomy file, in corpus order. */
  readonly taxonomies: readonly TaxonomyLike[];
  /** The taxonomy of each name; the last in corpus order when two share a name. */
  readonly taxonomyByName: ReadonlyMap<string, TaxonomyLike>;
  /** The taxonomy declaring a node; the last in corpus order when two declare it. */
  readonly taxonomyOfNodeName: ReadonlyMap<string, TaxonomyLike>;
  /** The loose category file of each name; the last in corpus order when two share it. */
  readonly categoryByName: ReadonlyMap<string, CategoryLike>;
  /** Every name a cover may carry: a loose category file's or a taxonomy node's. */
  readonly knownCategoryNames: ReadonlySet<string>;
  /** The names of a taxonomy's nodes. */
  readonly nodeNamesOf: (taxonomy: TaxonomyLike) => ReadonlySet<string>;
  /** The taxonomies covering at least one category in common with this one, in corpus order. */
  readonly coverSiblingsOf: (taxonomy: TaxonomyLike) => readonly TaxonomyLike[];
  /** A cover's parents: the loose category's, else the node's, else none. */
  readonly coverParentsOf: (taxonomy: TaxonomyLike, cover: string) => readonly string[];
}

/** Indexes the taxonomies and loose categories of one corpus. */
export function taxonomyIndexOf(corpus: Corpus): TaxonomyIndex {
  const taxonomies = taxonomiesOf(corpus);
  const looseCategories = looseCategoriesOf(corpus);
  const taxonomyByName = new Map(
    taxonomies.map((taxonomy) => [taxonomy.name, taxonomy] as const),
  );
  const categoryByName = new Map(
    looseCategories.map((category) => [category.name, category] as const),
  );
  const taxonomyOfNodeName = new Map<string, TaxonomyLike>();
  for (const taxonomy of taxonomies) {
    for (const node of taxonomy.nodes) taxonomyOfNodeName.set(node.name, taxonomy);
  }

  const nodeNamesByTaxonomy = new Map(
    taxonomies.map(
      (taxonomy) => [taxonomy, new Set(taxonomy.nodes.map((node) => node.name))] as const,
    ),
  );
  const coverSiblingsByTaxonomy = new Map(
    taxonomies.map((taxonomy) => {
      const covers = taxonomy.covers ?? [];
      const siblings = taxonomies.filter(
        (other) =>
          other !== taxonomy &&
          (other.covers ?? []).some((cover) => covers.includes(cover)),
      );
      return [taxonomy, siblings] as const;
    }),
  );

  return {
    taxonomies,
    taxonomyByName,
    taxonomyOfNodeName,
    categoryByName,
    knownCategoryNames: new Set([...categoryByName.keys(), ...taxonomyOfNodeName.keys()]),
    nodeNamesOf: (taxonomy) => nodeNamesByTaxonomy.get(taxonomy) ?? new Set(),
    coverSiblingsOf: (taxonomy) => coverSiblingsByTaxonomy.get(taxonomy) ?? [],
    coverParentsOf: (taxonomy, cover) =>
      categoryByName.get(cover)?.parents ??
      taxonomy.nodes.find((node) => node.name === cover)?.parents ??
      [],
  };
}
