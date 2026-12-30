import { defineRule } from '../../../rules/rule.ts';
import { taxonomyIndexOf } from './corpus-index.ts';
import { TAXONOMY_TITLE } from './taxonomy-file.ts';

/**
 * A category has one home: the node of its taxonomy file, or its loose
 * category file when no taxonomy defines it. A loose file carrying a node's
 * name duplicates the node, which already defines the category.
 */
export const taxonomyCategoryHome = defineRule({
  id: 'taxonomy-category-home',
  title: TAXONOMY_TITLE,
  check: (corpus) => {
    const { taxonomies, categoryByName } = taxonomyIndexOf(corpus);
    const problems: string[] = [];

    for (const taxonomy of taxonomies) {
      for (const node of taxonomy.nodes) {
        if (!categoryByName.has(node.name)) continue;
        problems.push(
          `Node "${node.name}" in ${taxonomy.slug}.json also has a loose category file: delete the file, the taxonomy node defines the category`,
        );
      }
    }

    return problems.map((message) => ({ severity: 'error' as const, message }));
  },
});
