import type { Category } from './Category.ts';
import type { Ref } from './Ref.ts';

/**
 * How a taxonomy maps into another taxonomy for the same spirit: keyed by the
 * target taxonomy's name, then by this taxonomy's node name, each listing the
 * target's node names holding the same spirit. An empty list says the node
 * deliberately maps to nothing there.
 */
export type TaxonomyMapping = Record<string, Record<string, string[]>>;

export type TaxonomyNode = {
  name: string;
  categoryType?: Category['categoryType'];
  description?: string;
  /** Parent categories: this taxonomy's own node names, or one of its covers. */
  parents?: string[];
  substitutable?: boolean;
  refs?: Ref[];
};

/** A taxonomy as a chip or a link names it: its name and page slug. */
export type TaxonomyRef = { name: string; slug: string };

/**
 * A loose category file's own mapping into the taxonomies covering the same
 * spirit: the target taxonomy's name, then the target's node names holding
 * the same spirit. An empty list says the category deliberately maps to
 * nothing there.
 */
export type CategoryMapsTo = Record<string, string[]>;

export type Taxonomy = {
  name: string;
  slug: string;
  description?: string;
  /** Sources the taxonomy's node list is based on. */
  refs: Ref[];
  /** Top-level categories whose members this taxonomy classifies. */
  covers?: string[];
  mapsTo?: TaxonomyMapping;
  nodes: (TaxonomyNode & { slug: string })[];
};
