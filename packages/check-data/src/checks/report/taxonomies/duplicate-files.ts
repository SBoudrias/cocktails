import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import { updateFile } from '../../../engine/fix.ts';
import { PACKAGE_ROOT } from '../../../infra/paths.ts';
import { defineRule, type Finding } from '../../../rules/rule.ts';
import type { CategoryLike, TaxonomyNodeLike } from './taxonomy-file.ts';

/**
 * A duplicate category file merged into the node that defines the category:
 * the fields the node lacked and the file carried, and the fields both set
 * differently — a fact to reconcile before the file can go.
 */
export function mergeCategoryFileIntoNode(
  node: TaxonomyNodeLike,
  category: CategoryLike,
): { node: TaxonomyNodeLike; carried: string[]; conflicts: string[] } {
  const merged: TaxonomyNodeLike = { ...node };
  const carried: string[] = [];
  const conflicts: string[] = [];

  for (const field of ['categoryType', 'description'] as const) {
    const fromFile = category[field];
    if (fromFile === undefined) continue;
    if (merged[field] === undefined) {
      merged[field] = fromFile;
      carried.push(field);
    } else if (merged[field] !== fromFile) {
      conflicts.push(field);
    }
  }

  if (category.substitutable !== undefined) {
    if (merged.substitutable === undefined) {
      merged.substitutable = category.substitutable;
      carried.push('substitutable');
    } else if (merged.substitutable !== category.substitutable) {
      conflicts.push('substitutable');
    }
  }

  if (category.refs !== undefined) {
    if (merged.refs === undefined) {
      merged.refs = category.refs;
      carried.push('refs');
    } else if (JSON.stringify(merged.refs) !== JSON.stringify(category.refs)) {
      conflicts.push('refs');
    }
  }

  return { node: merged, carried, conflicts };
}

/**
 * The duplicate files a taxonomy node defines are dropped, carrying over
 * whatever the file holds and the node lacks. A file that disagrees with its
 * node on a field both set stays on disk and is reported instead: losing a
 * fact to an autofix is worse than a file left to reconcile.
 */
export const taxonomyDuplicateFiles = defineRule({
  id: 'taxonomy-duplicate-files',
  title: '🧹 Dropping category files a taxonomy node defines...',
  check: (corpus) => {
    const looseBySlug = new Map(
      corpus.allCategories
        .filter((category) => category.taxonomySlug === undefined)
        .map((category) => [slugify(category.name), category] as const),
    );

    return corpus.taxonomies.flatMap((taxonomy) => {
      const taxonomySlug = path.basename(taxonomy.filepath, '.json');

      return taxonomy.data.nodes.flatMap((node): Finding[] => {
        const category = looseBySlug.get(slugify(node.name));
        if (!category || category.filepath === taxonomy.filepath) return [];

        const { carried, conflicts } = mergeCategoryFileIntoNode(node, category);
        if (conflicts.length > 0) {
          return [
            {
              severity: 'error',
              file: category.filepath,
              message: `Category file ${path.relative(PACKAGE_ROOT, category.filepath)} duplicates node "${node.name}" in ${taxonomySlug}.json but disagrees with it on ${conflicts.join(', ')}: make the two agree, then the file is dropped`,
            },
          ];
        }

        const dropped: Finding = {
          severity: 'error',
          file: category.filepath,
          message: `Dropped ${path.relative(PACKAGE_ROOT, category.filepath)}: ${taxonomySlug}.json defines the category`,
          fix: { op: 'delete', file: category.filepath },
        };
        if (carried.length === 0) return [dropped];

        const moved: Finding = {
          severity: 'error',
          file: taxonomy.filepath,
          message: `Moved ${carried.join(', ')} from ${path.basename(category.filepath)} to node "${node.name}" in ${taxonomySlug}.json`,
          fix: updateFile(taxonomy, (data) => ({
            ...data,
            nodes: data.nodes.map((candidate) =>
              candidate.name === node.name
                ? mergeCategoryFileIntoNode(candidate, category).node
                : candidate,
            ),
          })),
        };
        return [moved, dropped];
      });
    });
  },
});
