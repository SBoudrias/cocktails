import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf } from './corpus-index.ts';
import { TAXONOMY_TITLE } from './taxonomy-file.ts';

/**
 * The shape of a taxonomy file: the covers it classifies under, each one a
 * root category the hierarchy hangs from, and the mapping kept as one block at
 * the top of the file rather than on the nodes it was once read from.
 */
export const taxonomyShape = defineRule({
  id: 'taxonomy-shape',
  title: TAXONOMY_TITLE,
  check: (corpus) => {
    const { taxonomies, knownCategoryNames, coverParentsOf } = taxonomyIndexOf(corpus);
    const problems: string[] = [];

    for (const taxonomy of taxonomies) {
      const covers = taxonomy.covers ?? [];

      if (covers.length === 0) {
        problems.push(
          `Taxonomy ${taxonomy.slug} declares no covers: list the top-level categories whose members it classifies`,
        );
      }
      for (const cover of covers) {
        if (!knownCategoryNames.has(cover)) {
          problems.push(
            `Taxonomy ${taxonomy.slug} covers unknown category "${cover}": no category file or taxonomy node carries that name`,
          );
          continue;
        }
        const parents = coverParentsOf(taxonomy, cover);
        if (parents.length > 0) {
          problems.push(
            `Cover "${cover}" of ${taxonomy.slug}.json has parents (${parents.join(', ')}): a cover is the root the taxonomy's hierarchy hangs from`,
          );
        }
      }

      for (const node of taxonomy.nodes) {
        if (node.mapsTo === undefined) continue;
        problems.push(
          `Node "${node.name}" in ${taxonomy.slug}.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target taxonomy`,
        );
      }
    }

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});
