import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf, type TaxonomyIndex } from './corpus-index.ts';
import { TAXONOMY_TITLE, type TaxonomyLike } from './taxonomy-file.ts';

/**
 * Cross-taxonomy mapping: a mapping names another taxonomy, every node of this
 * one gets an entry for it, and each target lists the nodes holding the same
 * spirit. Two taxonomies covering the same categories must both carry a
 * mapping block for the other.
 */
export const taxonomyMapping = defineRule({
  id: 'taxonomy-mapping',
  title: TAXONOMY_TITLE,
  check: (corpus) => {
    const index = taxonomyIndexOf(corpus);
    const problems = index.taxonomies.flatMap((taxonomy) => [
      ...mappingProblems(taxonomy, index),
      ...unmappedCoverProblems(taxonomy, index),
    ]);

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});

/**
 * The problems of a taxonomy's `mapsTo` blocks: each names another taxonomy,
 * has an entry for every node of this one, and points only at nodes that other
 * taxonomy declares.
 */
function mappingProblems(taxonomy: TaxonomyLike, index: TaxonomyIndex): string[] {
  const ownNodeNames = index.nodeNamesOf(taxonomy);
  const problems: string[] = [];

  for (const [targetName, mapping] of Object.entries(taxonomy.mapsTo ?? {})) {
    const block = `mapsTo["${targetName}"] in ${taxonomy.slug}.json`;

    if (targetName === taxonomy.name) {
      problems.push(
        `mapsTo in ${taxonomy.slug}.json maps into its own taxonomy: a mapping names another taxonomy`,
      );
      continue;
    }
    const target = index.taxonomyByName.get(targetName);
    if (!target) {
      problems.push(
        `mapsTo in ${taxonomy.slug}.json maps to unknown taxonomy "${targetName}": use the name of one of the taxonomy files`,
      );
      continue;
    }
    const targetNodeNames = index.nodeNamesOf(target);

    for (const ownNode of ownNodeNames) {
      if (Object.hasOwn(mapping, ownNode)) continue;
      problems.push(
        `${block} has no entry for node "${ownNode}": list the ${target.name} nodes holding the same spirit, or [] when ${ownNode} maps to nothing there`,
      );
    }

    for (const [ownNode, targetNodes] of Object.entries(mapping)) {
      if (!ownNodeNames.has(ownNode)) {
        problems.push(
          `${block} has an entry "${ownNode}", which is not a node of the taxonomy: rename it to the node it describes`,
        );
        continue;
      }
      const seen = new Set<string>();
      for (const targetNode of targetNodes) {
        if (!targetNodeNames.has(targetNode)) {
          problems.push(
            `${block} maps "${ownNode}" to "${targetNode}", which is not a node of ${target.slug}.json: fix the name`,
          );
        }
        if (seen.has(targetNode)) {
          problems.push(
            `${block} lists "${targetNode}" twice for "${ownNode}": keep one`,
          );
        }
        seen.add(targetNode);
      }
    }
  }

  return problems;
}

/** The problems of the taxonomies covering the same categories with no block to map into. */
function unmappedCoverProblems(taxonomy: TaxonomyLike, index: TaxonomyIndex): string[] {
  const mapsTo = taxonomy.mapsTo ?? {};
  const covers = taxonomy.covers ?? [];
  const problems: string[] = [];

  for (const other of index.coverSiblingsOf(taxonomy)) {
    if (Object.hasOwn(mapsTo, other.name)) continue;
    problems.push(
      `Taxonomy ${taxonomy.slug} has no mapsTo block for ${other.name}, which covers the same (${covers.join(', ')}): add "mapsTo": { "${other.name}": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there`,
    );
  }

  return problems;
}
