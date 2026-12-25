import type { Category, TaxonomyRef } from '@cocktails/data';
import {
  getCategoryTaxonomies,
  getDirectChildCategories,
  getMappedCategories,
  getSiblingGroups,
} from '@cocktails/data/categories';
import { getCategoryBottleCounts } from '@cocktails/data/ingredients';
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import ListDrawer from '#/components/ListDrawer';
import { List, ListSubheader } from '#/components/ui/list';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

/** How many direct subcategories the block lists before the see-all row:
 * the most populated ones lead, the drawer holds the rest. */
const CHILD_PREVIEW_COUNT = 5;

/** How many siblings still show as chips inside the block; a broader family
 * gets a row per parent instead. */
const SIBLING_CHIP_LIMIT = 4;

const chipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 text-[0.8125rem] text-foreground hover:bg-primary/30';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/**
 * A category's ancestor paths: the chain from a root down to each parent, so
 * a category naming two parents trails both. A cycle in the data is clipped
 * instead of looping forever.
 */
function ancestorChains(category: Category): Category[][] {
  const chainsTo = (node: Category, path: Set<string>): Category[][] => {
    const parents = node.parents.filter((parent) => !path.has(parent.slug));
    if (parents.length === 0) return [[node]];

    const branch = new Set(path).add(node.slug);
    return parents.flatMap((parent) =>
      chainsTo(parent, branch).map((chain) => [...chain, node]),
    );
  };

  return category.parents.flatMap((parent) => chainsTo(parent, new Set([category.slug])));
}

/** Everything the hierarchy block draws. */
export type CategoryHierarchyData = {
  category: Category;
  /** Bottles the category classifies, its child categories included. */
  bottleCount: number;
  /** The ancestor trails above the category, one per parent path. */
  chains: Category[][];
  /** The direct subcategories, most populated first, with their counts. */
  children: { category: Category; bottleCount: number }[];
  /** Siblings under each parent whose children substitute for each other. */
  siblingGroups: { parent: Category; siblings: Category[] }[];
  /** Every sibling once, alphabetical. */
  siblings: Category[];
  taxonomies: TaxonomyRef[];
  mappings: Awaited<ReturnType<typeof getMappedCategories>>;
};

/**
 * What the hierarchy block needs, loaded by the page: a category's lineage in
 * the category tree, the taxonomies it belongs to and what the other
 * taxonomies call it. Undefined when the category sits alone — no parents, no
 * children, no siblings, no taxonomy and no mapping — the page then draws no
 * block at all.
 */
export async function getCategoryHierarchy(
  category: Category,
  bottleCount: number,
): Promise<CategoryHierarchyData | undefined> {
  const [childCategories, siblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const siblings = [
    ...new Map(
      siblingGroups
        .flatMap(({ siblings: groupSiblings }) => groupSiblings)
        .map((sibling) => [sibling.slug, sibling] as const),
    ).values(),
  ].toSorted((a, b) => a.name.localeCompare(b.name));

  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    siblings.length === 0 &&
    taxonomies.length === 0 &&
    mappings.length === 0
  ) {
    return undefined;
  }

  const counts = await getCategoryBottleCounts([...childCategories, ...siblings]);
  const children = childCategories
    // The most populated subcategories lead; ties go by name.
    .toSorted(
      (a, b) =>
        (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .map((child) => ({ category: child, bottleCount: counts.get(child.slug) ?? 0 }));

  return {
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    siblings,
    taxonomies,
    mappings,
  };
}

/** One chain of the ancestor trail: each ancestor a link, › between them. */
function AncestorTrail({ chain }: { chain: Category[] }) {
  return (
    <li className="flex flex-wrap items-center gap-1 border-b px-4 py-3 text-sm text-muted-foreground">
      {chain.map((ancestor, index) => (
        <Fragment key={ancestor.slug}>
          {index > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
          <Link
            href={getCategoryUrl(ancestor)}
            className="transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {ancestor.name}
          </Link>
        </Fragment>
      ))}
    </li>
  );
}

/** A row of category chips under a small section label. */
function ChipRow({ label, categories }: { label: string; categories: Category[] }) {
  return (
    <li className="border-b px-4 py-3">
      <div className="text-sm text-muted-foreground">{label}</div>
      <ul className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link href={getCategoryUrl(category)} className={chipClass}>
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The taxonomies the category belongs to, each a link to its taxonomy page. */
function TaxonomyLinks({ taxonomies }: { taxonomies: TaxonomyRef[] }) {
  if (taxonomies.length === 0) return null;

  return (
    <span className="flex shrink-0 items-center gap-2">
      {taxonomies.map((taxonomy) => (
        <Link
          key={taxonomy.slug}
          href={getTaxonomyUrl(taxonomy)}
          className="flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
        >
          <BookOpen className="size-3.5" aria-hidden="true" />
          {taxonomy.name}
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      ))}
    </span>
  );
}

/**
 * Where a category sits, in the taxonomy page's own list grammar: a sticky
 * "Hierarchy" section over one surface block holding the ancestor trail(s)
 * from the root, the category itself ("you are here"), its direct
 * subcategories with the bottles each classifies, the other taxonomies' names
 * for it and its siblings.
 */
export default function CategoryHierarchy({ data }: { data: CategoryHierarchyData }) {
  const {
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    siblings,
    taxonomies,
    mappings,
  } = data;

  const previewChildren = children.slice(0, CHILD_PREVIEW_COUNT);
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);

  const titleId = useId();
  const headerId = useId();
  const sheetId = `${titleId}-sheet`;

  const renderChild = ({
    category: child,
    bottleCount: childCount,
  }: CategoryHierarchyData['children'][number]) => (
    <LinkListItem
      key={child.slug}
      href={getCategoryUrl(child)}
      primary={child.name}
      secondary={
        child.description && <span className="line-clamp-1">{child.description}</span>
      }
      count={childCount}
      muted={childrenHaveBottles && childCount === 0}
    />
  );

  return (
    <List>
      <li>
        <List role="group" aria-labelledby={titleId}>
          <StickyGroupHeader id={headerId}>
            <span className="flex items-center justify-between gap-2">
              <span id={titleId}>Hierarchy</span>
              <TaxonomyLinks taxonomies={taxonomies} />
            </span>
          </StickyGroupHeader>
          <div className="surface">
            {chains.map((chain) => (
              <AncestorTrail
                key={chain.map((ancestor) => ancestor.slug).join('/')}
                chain={chain}
              />
            ))}
            <li className="flex w-full items-center gap-2 border-b bg-primary/8 px-4 py-3 text-base">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-primary"
              />
              <span className="min-w-0 flex-1">{category.name}</span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {bottlesLabel(bottleCount)}
              </span>
            </li>
            {previewChildren.map(renderChild)}
            {children.length > CHILD_PREVIEW_COUNT && (
              <li>
                <ListDrawer
                  title={`${category.name} subcategories`}
                  description={`Every direct subcategory of ${category.name}, with the bottles each classifies.`}
                  keepContentMounted
                  trigger={`See all ${children.length} direct subcategories`}
                  triggerClassName="flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <List>
                    <li>
                      <List role="group" aria-labelledby={sheetId}>
                        <li id={sheetId}>
                          <ListSubheader>Subcategories of {category.name}</ListSubheader>
                        </li>
                        <div className="surface">{children.map(renderChild)}</div>
                      </List>
                    </li>
                  </List>
                </ListDrawer>
              </li>
            )}
            {mappings.map(({ taxonomy, categories }) => (
              <ChipRow
                key={taxonomy.slug}
                label={`Also called in ${taxonomy.name}`}
                categories={categories}
              />
            ))}
            {siblings.length > 0 &&
              (siblings.length <= SIBLING_CHIP_LIMIT ? (
                <ChipRow
                  label={
                    siblingGroups.length === 1
                      ? `Siblings under ${siblingGroups[0]!.parent.name}`
                      : 'Sibling categories'
                  }
                  categories={siblings}
                />
              ) : (
                siblingGroups.map(({ parent, siblings: groupSiblings }) => (
                  <LinkListItem
                    key={parent.slug}
                    href={getCategoryUrl(parent)}
                    primary={`${groupSiblings.length} sibling ${
                      groupSiblings.length === 1 ? 'category' : 'categories'
                    } under ${parent.name}`}
                  />
                ))
              ))}
          </div>
        </List>
      </li>
    </List>
  );
}
