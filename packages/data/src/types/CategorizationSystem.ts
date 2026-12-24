import type { Category } from './Category.ts';
import type { Ref } from './Ref.ts';

/**
 * How a system maps into another categorization system for the same spirit:
 * keyed by the target system's name, then by this system's node name, each
 * listing the target system's node names holding the same spirit. An empty
 * list says the node deliberately maps to nothing there.
 */
export type CategorizationSystemMapping = Record<string, Record<string, string[]>>;

export type CategorizationSystemNode = {
  name: string;
  categoryType?: Category['categoryType'];
  /** True when this catalog added the category: the system's source has no such category. */
  extension?: boolean;
  description?: string;
  /** Parent categories: this system's own node names, or one of its covers. */
  parents?: string[];
  substitutable?: boolean;
  refs?: Ref[];
};

export type CategorizationSystem = {
  name: string;
  slug: string;
  description?: string;
  /** Top-level categories whose members this system classifies. */
  covers?: string[];
  mapsTo?: CategorizationSystemMapping;
  nodes: (CategorizationSystemNode & { slug: string })[];
};
