import type { Category } from './Category.ts';
import type { Ref } from './Ref.ts';

/**
 * How a node maps into another categorization system for the same spirit: the
 * target system's node names holding the same spirit, keyed by that system's
 * name. An empty list says the target system has no node for it.
 */
export type CategorizationSystemMapping = Record<string, string[]>;

export type CategorizationSystemNode = {
  name: string;
  categoryType?: Category['categoryType'];
  description?: string;
  /** Parent categories: this system's own node names, or one of its covers. */
  parents?: string[];
  substitutable?: boolean;
  refs?: Ref[];
  mapsTo?: CategorizationSystemMapping;
};

export type CategorizationSystem = {
  name: string;
  slug: string;
  description?: string;
  /** Top-level categories whose members this system classifies. */
  covers?: string[];
  nodes: (CategorizationSystemNode & { slug: string })[];
};
