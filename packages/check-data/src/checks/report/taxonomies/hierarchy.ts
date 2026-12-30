import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf } from './corpus-index.ts';
import { TAXONOMY_TITLE, type TaxonomyLike } from './taxonomy-file.ts';

/** Parents a node names that are neither a node of the taxonomy nor one of its covers. */
function unknownParentProblems(
  taxonomy: TaxonomyLike,
  covers: readonly string[],
  nodeNames: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];

  for (const node of taxonomy.nodes) {
    for (const parent of node.parents ?? []) {
      if (nodeNames.has(parent) || covers.includes(parent)) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json has parent "${parent}", which is neither a node of the taxonomy nor one of its covers (${covers.join(', ')}): fix the name or move the parent into the taxonomy`,
      );
    }
  }

  return problems;
}

/**
 * The nodes that never reach a cover through their parents: walk the parents
 * out from the covers, and whatever stays ungrounded hangs or sits in a cycle.
 */
function ungroundedProblems(taxonomy: TaxonomyLike, covers: readonly string[]): string[] {
  const grounded = new Set<string>(covers);
  let grew = true;
  while (grew) {
    grew = false;
    for (const node of taxonomy.nodes) {
      if (grounded.has(node.name)) continue;
      if ((node.parents ?? []).some((parent) => grounded.has(parent))) {
        grounded.add(node.name);
        grew = true;
      }
    }
  }

  return taxonomy.nodes
    .filter((node) => !grounded.has(node.name))
    .map(
      (node) =>
        `Node "${node.name}" in ${taxonomy.slug}.json never reaches a cover (${covers.join(', ')}) through its parents: give it a parent chain up to ${covers.join(' or ')}`,
    );
}

/**
 * The hierarchy of a taxonomy: every node's parents are its own nodes or its
 * covers, and every node reaches a cover through them. A flat taxonomy says so
 * by naming the cover as the parent of its nodes; a node left hanging, or in a
 * cycle, has no hierarchy to read.
 */
export const taxonomyHierarchy = defineRule({
  id: 'taxonomy-hierarchy',
  title: TAXONOMY_TITLE,
  check: (corpus) => {
    const { taxonomies, nodeNamesOf } = taxonomyIndexOf(corpus);
    const problems: string[] = [];

    for (const taxonomy of taxonomies) {
      const covers = taxonomy.covers ?? [];
      problems.push(
        ...unknownParentProblems(taxonomy, covers, nodeNamesOf(taxonomy)),
        ...ungroundedProblems(taxonomy, covers),
      );
    }

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});
