import type { Taxonomy } from '../../types/Taxonomy.ts';

/**
 * The readers the per-taxonomy test files share. Each taxonomy's tests live in
 * their own file in this directory, so adding a taxonomy adds a file and never
 * edits a shared list.
 */

/** Every parent a taxonomy's nodes declare, each listing its children in file order. */
export function childrenByParent(taxonomy: Taxonomy) {
  const byParent: Record<string, string[]> = {};
  for (const node of taxonomy.nodes) {
    for (const parent of node.parents ?? []) {
      byParent[parent] = [...(byParent[parent] ?? []), node.name];
    }
  }
  return byParent;
}

/** The first parent a named node of the taxonomy declares. */
export const parentOf = (taxonomy: Taxonomy, name: string) =>
  taxonomy.nodes.find((node) => node.name === name)?.parents?.[0];

/** The `substitutable` flag a named node of the taxonomy declares. */
export const substitutable = (taxonomy: Taxonomy, name: string) =>
  taxonomy.nodes.find((node) => node.name === name)?.substitutable;
