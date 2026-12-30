import path from 'node:path';
import type { Corpus } from '../../../corpus/corpus.ts';

/** A taxonomy node, as the check reads it off a taxonomy file. */
export interface TaxonomyNodeLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
  /** The removed per-node mapping, read only to flag a file still using it. */
  mapsTo?: unknown;
}

/** A taxonomy definition file. */
export interface TaxonomyLike {
  slug: string;
  name: string;
  covers?: readonly string[];
  /** Target taxonomy name -> this taxonomy's node name -> the target's node names. */
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly TaxonomyNodeLike[];
}

/** A loose category file, the other half of the categories being migrated. */
export interface CategoryLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
}

/**
 * A taxonomy's nodes declare parents inside it that chain up to one of its
 * covers, and how each node maps into every other taxonomy covering the same
 * categories — its own statement of what the same spirit is called there, so
 * the two directions are independent.
 *
 * Nothing here knows the taxonomies by name: adding a taxonomy is adding a
 * file, and it inherits the same requirements and the same relations.
 */

/** The banner the taxonomy rules print their lines under. */
export const TAXONOMY_TITLE = '🗂️ Checking taxonomies...';

/** The taxonomy files as the checks read them: each with its slug. */
export function taxonomiesOf(corpus: Corpus): TaxonomyLike[] {
  return corpus.taxonomies.map(({ filepath, data }) => ({
    ...data,
    slug: path.basename(filepath, '.json'),
  }));
}

/** The categories no taxonomy node defines: the loose category files. */
export function looseCategoriesOf(corpus: Corpus): CategoryLike[] {
  return corpus.allCategories.filter((category) => category.taxonomySlug === undefined);
}
