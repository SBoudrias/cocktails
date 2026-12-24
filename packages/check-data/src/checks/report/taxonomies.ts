import { ctx } from '../../context/data-context.ts';
import { report } from '../../infra/report.ts';

/** A taxonomy node, as the check reads it off a taxonomy file. */
interface TaxonomyNodeLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
  /** The removed per-node mapping, read only to flag a file still using it. */
  mapsTo?: unknown;
}

/** A taxonomy definition file. */
export interface TaxonomyLike {
  slug: string;
  name: string;
  covers?: readonly string[];
  /** Target taxonomy name -> this taxonomy's node name -> the target's node names. */
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly TaxonomyNodeLike[];
}

/** A loose category file, the other half of the categories being migrated. */
export interface CategoryLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
}

/**
 * Every problem in the taxonomy files, as messages.
 *
 * A taxonomy's nodes declare parents inside it that chain up to one of its
 * covers, and how each node maps into every other taxonomy covering the same
 * categories — its own statement of what the same spirit is called there, so
 * the two directions are independent.
 *
 * Nothing here knows the taxonomies by name: adding a taxonomy is adding a
 * file, and it inherits the same requirements and the same relations.
 *
 * While the loose category files still exist alongside the taxonomy nodes
 * holding the same categories, the two copies of a category must agree on
 * what a category is — its type, description, substitutability and refs. Not
 * on its parents: a taxonomy file carries the taxonomy's own hierarchy (e.g.
 * Smuggler's Cove's production families), while the loose category files
 * still carry the catalog's substitution tree, which groups the styles by
 * age and origin instead.
 */
export function findTaxonomyProblems(
  taxonomies: readonly TaxonomyLike[],
  categories: readonly CategoryLike[],
): string[] {
  const problems: string[] = [];
  const categoryByName = new Map(
    categories.map((category) => [category.name, category] as const),
  );
  const taxonomyByName = new Map<string, TaxonomyLike>();
  const taxonomyOfNodeName = new Map<string, TaxonomyLike>();

  for (const taxonomy of taxonomies) {
    taxonomyByName.set(taxonomy.name, taxonomy);

    for (const node of taxonomy.nodes) {
      const owner = taxonomyOfNodeName.get(node.name);
      if (owner === taxonomy) {
        problems.push(
          `Node "${node.name}" is declared twice in ${taxonomy.slug}.json: remove one of the two nodes`,
        );
      } else if (owner) {
        problems.push(
          `Node "${node.name}" is declared in both ${owner.slug}.json and ${taxonomy.slug}.json: a category belongs to one taxonomy's nodes`,
        );
      }
      taxonomyOfNodeName.set(node.name, taxonomy);
    }
  }

  const knownCategoryNames = new Set([
    ...categoryByName.keys(),
    ...taxonomyOfNodeName.keys(),
  ]);

  for (const taxonomy of taxonomies) {
    const covers = taxonomy.covers ?? [];
    const nodeNames = new Set(taxonomy.nodes.map((node) => node.name));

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
      const parents =
        categoryByName.get(cover)?.parents ??
        taxonomy.nodes.find((node) => node.name === cover)?.parents ??
        [];
      if (parents.length > 0) {
        problems.push(
          `Cover "${cover}" of ${taxonomy.slug}.json has parents (${parents.join(', ')}): a cover is the root the taxonomy's hierarchy hangs from`,
        );
      }
    }

    for (const node of taxonomy.nodes) {
      for (const parent of node.parents ?? []) {
        if (nodeNames.has(parent) || covers.includes(parent)) continue;
        problems.push(
          `Node "${node.name}" in ${taxonomy.slug}.json has parent "${parent}", which is neither a node of the taxonomy nor one of its covers (${covers.join(', ')}): fix the name or move the parent into the taxonomy`,
        );
      }
    }

    // Every node must reach a cover through its parents: a flat taxonomy says
    // so by naming the cover as the parent of its nodes, and a node left
    // hanging (or in a cycle) has no hierarchy to read.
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
    for (const node of taxonomy.nodes) {
      if (grounded.has(node.name)) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json never reaches a cover (${covers.join(', ')}) through its parents: give it a parent chain up to ${covers.join(' or ')}`,
      );
    }

    for (const node of taxonomy.nodes) {
      if (node.mapsTo === undefined) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target taxonomy`,
      );
    }

    const related = taxonomies.filter(
      (other) =>
        other !== taxonomy &&
        (other.covers ?? []).some((cover) => covers.includes(cover)),
    );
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
      const targetNodeNames = new Set(target.nodes.map((node) => node.name));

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

    for (const other of related) {
      if (Object.hasOwn(mapsTo, other.name)) continue;
      problems.push(
        `Taxonomy ${taxonomy.slug} has no mapsTo block for ${other.name}, which covers the same (${covers.join(', ')}): add "mapsTo": { "${other.name}": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there`,
      );
    }
  }

  for (const taxonomy of taxonomies) {
    for (const node of taxonomy.nodes) {
      const category = categoryByName.get(node.name);
      if (!category) continue;
      const drifted: string[] = [];
      if (node.categoryType !== category.categoryType) drifted.push('categoryType');
      if ((node.description ?? '') !== (category.description ?? '')) {
        drifted.push('description');
      }
      if ((node.substitutable ?? true) !== (category.substitutable ?? true)) {
        drifted.push('substitutable');
      }
      if (JSON.stringify(node.refs ?? []) !== JSON.stringify(category.refs ?? [])) {
        drifted.push('refs');
      }
      if (drifted.length === 0) continue;
      problems.push(
        `Node "${node.name}" in ${taxonomy.slug}.json disagrees with the category file of the same name on ${drifted.join(', ')}: keep the two copies in step until the category files migrate into the taxonomy`,
      );
    }
  }

  return problems;
}

export function reportTaxonomies(): void {
  for (const problem of findTaxonomyProblems(ctx.taxonomies, ctx.allCategories)) {
    report.fail(problem);
  }
}
