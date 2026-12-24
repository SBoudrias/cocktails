import { ctx } from '../../context/data-context.ts';
import { report } from '../../infra/report.ts';

/** A categorization system node, as the check reads it off a system file. */
interface SystemNodeLike {
  name: string;
  categoryType?: string;
  description?: string;
  parents?: readonly string[];
  substitutable?: boolean;
  refs?: readonly unknown[];
  /** The removed per-node mapping, read only to flag a file still using it. */
  mapsTo?: unknown;
}

/** A categorization system definition file. */
export interface SystemLike {
  slug: string;
  name: string;
  covers?: readonly string[];
  /** Target system name -> this system's node name -> the target's node names. */
  mapsTo?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  nodes: readonly SystemNodeLike[];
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

const sameParents = (a: readonly string[] = [], b: readonly string[] = []) => {
  const sortedB = [...b].toSorted((x, y) => x.localeCompare(y));
  return (
    a.length === b.length &&
    [...a].toSorted((x, y) => x.localeCompare(y)).every((name, i) => name === sortedB[i])
  );
};

/**
 * Every problem in the categorization system files, as messages.
 *
 * A system is a taxonomy: its nodes declare parents inside the system that
 * chain up to one of the system's covers, and how each node maps into every
 * other system covering the same categories — its own statement of what the
 * same spirit is called there, so the two directions are independent.
 *
 * Nothing here knows the systems by name: adding a system is adding a file,
 * and it inherits the same requirements and the same relations.
 *
 * While the loose category files still exist alongside the system nodes
 * holding the same categories, the two copies of a category must agree: the
 * categories not yet migrated are the app's source of truth, and the
 * duplicated fields would otherwise drift silently until the migration lands.
 */
export function findCategorizationSystemProblems(
  systems: readonly SystemLike[],
  categories: readonly CategoryLike[],
): string[] {
  const problems: string[] = [];
  const categoryByName = new Map(
    categories.map((category) => [category.name, category] as const),
  );
  const systemByName = new Map<string, SystemLike>();
  const systemOfNodeName = new Map<string, SystemLike>();

  for (const system of systems) {
    systemByName.set(system.name, system);

    for (const node of system.nodes) {
      const owner = systemOfNodeName.get(node.name);
      if (owner === system) {
        problems.push(
          `Node "${node.name}" is declared twice in ${system.slug}.json: remove one of the two nodes`,
        );
      } else if (owner) {
        problems.push(
          `Node "${node.name}" is declared in both ${owner.slug}.json and ${system.slug}.json: a category belongs to one system's nodes`,
        );
      }
      systemOfNodeName.set(node.name, system);
    }
  }

  const knownCategoryNames = new Set([
    ...categoryByName.keys(),
    ...systemOfNodeName.keys(),
  ]);

  for (const system of systems) {
    const covers = system.covers ?? [];
    const nodeNames = new Set(system.nodes.map((node) => node.name));

    if (covers.length === 0) {
      problems.push(
        `System ${system.slug} declares no covers: list the top-level categories whose members it classifies`,
      );
    }
    for (const cover of covers) {
      if (!knownCategoryNames.has(cover)) {
        problems.push(
          `System ${system.slug} covers unknown category "${cover}": no category file or system node carries that name`,
        );
        continue;
      }
      const parents =
        categoryByName.get(cover)?.parents ??
        system.nodes.find((node) => node.name === cover)?.parents ??
        [];
      if (parents.length > 0) {
        problems.push(
          `Cover "${cover}" of ${system.slug}.json has parents (${parents.join(', ')}): a cover is the root the system's hierarchy hangs from`,
        );
      }
    }

    for (const node of system.nodes) {
      for (const parent of node.parents ?? []) {
        if (nodeNames.has(parent) || covers.includes(parent)) continue;
        problems.push(
          `Node "${node.name}" in ${system.slug}.json has parent "${parent}", which is neither a node of the system nor one of its covers (${covers.join(', ')}): fix the name or move the parent into the system`,
        );
      }
    }

    // Every node must reach a cover through its parents: a flat system says
    // so by naming the cover as the parent of its nodes, and a node left
    // hanging (or in a cycle) has no hierarchy to read.
    const grounded = new Set<string>(covers);
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of system.nodes) {
        if (grounded.has(node.name)) continue;
        if ((node.parents ?? []).some((parent) => grounded.has(parent))) {
          grounded.add(node.name);
          grew = true;
        }
      }
    }
    for (const node of system.nodes) {
      if (grounded.has(node.name)) continue;
      problems.push(
        `Node "${node.name}" in ${system.slug}.json never reaches a cover (${covers.join(', ')}) through its parents: give it a parent chain up to ${covers.join(' or ')}`,
      );
    }

    for (const node of system.nodes) {
      if (node.mapsTo === undefined) continue;
      problems.push(
        `Node "${node.name}" in ${system.slug}.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target system`,
      );
    }

    const related = systems.filter(
      (other) =>
        other !== system && (other.covers ?? []).some((cover) => covers.includes(cover)),
    );
    const mapsTo = system.mapsTo ?? {};

    for (const [targetName, mapping] of Object.entries(mapsTo)) {
      if (targetName === system.name) {
        problems.push(
          `mapsTo in ${system.slug}.json maps into its own system: a mapping names another system`,
        );
        continue;
      }
      const target = systemByName.get(targetName);
      if (!target) {
        problems.push(
          `mapsTo in ${system.slug}.json maps to unknown system "${targetName}": use the name of one of the system files`,
        );
        continue;
      }
      const targetNodeNames = new Set(target.nodes.map((node) => node.name));

      for (const ownNode of nodeNames) {
        if (Object.hasOwn(mapping, ownNode)) continue;
        problems.push(
          `mapsTo["${targetName}"] in ${system.slug}.json has no entry for node "${ownNode}": list the ${target.name} nodes holding the same spirit, or [] when ${ownNode} maps to nothing there`,
        );
      }

      for (const [ownNode, targetNodes] of Object.entries(mapping)) {
        if (!nodeNames.has(ownNode)) {
          problems.push(
            `mapsTo["${targetName}"] in ${system.slug}.json has an entry "${ownNode}", which is not a node of the system: rename it to the node it describes`,
          );
          continue;
        }
        const seen = new Set<string>();
        for (const targetNode of targetNodes) {
          if (!targetNodeNames.has(targetNode)) {
            problems.push(
              `mapsTo["${targetName}"] in ${system.slug}.json maps "${ownNode}" to "${targetNode}", which is not a node of ${target.slug}.json: fix the name`,
            );
          }
          if (seen.has(targetNode)) {
            problems.push(
              `mapsTo["${targetName}"] in ${system.slug}.json lists "${targetNode}" twice for "${ownNode}": keep one`,
            );
          }
          seen.add(targetNode);
        }
      }
    }

    for (const other of related) {
      if (Object.hasOwn(mapsTo, other.name)) continue;
      problems.push(
        `System ${system.slug} has no mapsTo block for ${other.name}, which covers the same (${covers.join(', ')}): add "mapsTo": { "${other.name}": { ... } } — every node of the system gets an entry, [] when it maps to nothing there`,
      );
    }
  }

  for (const system of systems) {
    for (const node of system.nodes) {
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
      if (!sameParents(node.parents, category.parents)) drifted.push('parents');
      if (JSON.stringify(node.refs ?? []) !== JSON.stringify(category.refs ?? [])) {
        drifted.push('refs');
      }
      if (drifted.length === 0) continue;
      problems.push(
        `Node "${node.name}" in ${system.slug}.json disagrees with the category file of the same name on ${drifted.join(', ')}: keep the two copies in step until the category files migrate into the system`,
      );
    }
  }

  return problems;
}

export function reportCategorizationSystems(): void {
  for (const problem of findCategorizationSystemProblems(
    ctx.categorizationSystems,
    ctx.allCategories,
  )) {
    report.fail(problem);
  }
}
