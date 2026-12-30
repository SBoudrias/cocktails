import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf } from './corpus-index.ts';
import { TAXONOMY_TITLE } from './taxonomy-file.ts';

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
    const { taxonomies, taxonomyByName, nodeNamesOf, coverSiblingsOf } =
      taxonomyIndexOf(corpus);
    const problems: string[] = [];

    for (const taxonomy of taxonomies) {
      const nodeNames = nodeNamesOf(taxonomy);
      const mapsTo = taxonomy.mapsTo ?? {};

      for (const [targetName, mapping] of Object.entries(mapsTo)) {
        if (targetName === taxonomy.name) {
          problems.push(
            `mapsTo in ${taxonomy.slug}.json maps into its own taxonomy: a mapping names another taxonomy`,
          );
          continue;
        }
        const target = taxonomyByName.get(targetName);
        if (!target) {
          problems.push(
            `mapsTo in ${taxonomy.slug}.json maps to unknown taxonomy "${targetName}": use the name of one of the taxonomy files`,
          );
          continue;
        }
        const targetNodeNames = nodeNamesOf(target);

        for (const ownNode of nodeNames) {
          if (Object.hasOwn(mapping, ownNode)) continue;
          problems.push(
            `mapsTo["${targetName}"] in ${taxonomy.slug}.json has no entry for node "${ownNode}": list the ${target.name} nodes holding the same spirit, or [] when ${ownNode} maps to nothing there`,
          );
        }

        for (const [ownNode, targetNodes] of Object.entries(mapping)) {
          if (!nodeNames.has(ownNode)) {
            problems.push(
              `mapsTo["${targetName}"] in ${taxonomy.slug}.json has an entry "${ownNode}", which is not a node of the taxonomy: rename it to the node it describes`,
            );
            continue;
          }
          const seen = new Set<string>();
          for (const targetNode of targetNodes) {
            if (!targetNodeNames.has(targetNode)) {
              problems.push(
                `mapsTo["${targetName}"] in ${taxonomy.slug}.json maps "${ownNode}" to "${targetNode}", which is not a node of ${target.slug}.json: fix the name`,
              );
            }
            if (seen.has(targetNode)) {
              problems.push(
                `mapsTo["${targetName}"] in ${taxonomy.slug}.json lists "${targetNode}" twice for "${ownNode}": keep one`,
              );
            }
            seen.add(targetNode);
          }
        }
      }

      const covers = taxonomy.covers ?? [];
      for (const other of coverSiblingsOf(taxonomy)) {
        if (Object.hasOwn(mapsTo, other.name)) continue;
        problems.push(
          `Taxonomy ${taxonomy.slug} has no mapsTo block for ${other.name}, which covers the same (${covers.join(', ')}): add "mapsTo": { "${other.name}": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there`,
        );
      }
    }

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});
