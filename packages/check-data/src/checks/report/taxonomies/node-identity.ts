import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf } from './corpus-index.ts';
import { TAXONOMY_TITLE, type TaxonomyLike } from './taxonomy-file.ts';

/**
 * Node identity: a category is one node of one taxonomy. A name declared twice
 * in the same file, or in two files, has no single category to resolve to.
 */
export const taxonomyNodeIdentity = defineRule({
  id: 'taxonomy-node-identity',
  title: TAXONOMY_TITLE,
  check: (corpus) => {
    const { taxonomies } = taxonomyIndexOf(corpus);
    const problems: string[] = [];
    const owner = new Map<string, TaxonomyLike>();

    for (const taxonomy of taxonomies) {
      for (const node of taxonomy.nodes) {
        const declaredIn = owner.get(node.name);
        if (declaredIn === taxonomy) {
          problems.push(
            `Node "${node.name}" is declared twice in ${taxonomy.slug}.json: remove one of the two nodes`,
          );
        } else if (declaredIn) {
          problems.push(
            `Node "${node.name}" is declared in both ${declaredIn.slug}.json and ${taxonomy.slug}.json: a category belongs to one taxonomy's nodes`,
          );
        }
        owner.set(node.name, taxonomy);
      }
    }

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});
