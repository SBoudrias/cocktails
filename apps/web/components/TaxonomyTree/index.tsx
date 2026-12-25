import type { Category } from '@cocktails/data';
import { cn } from 'cn';
import { ChevronRight, CornerDownRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import { List } from '#/components/ui/list';
import { getCategoryUrl } from '#/modules/url';

/** A taxonomy's hierarchy, one category per node with the bottles it holds. */
export type TaxonomyTreeItem = {
  category: Category;
  /** Bottles the category classifies: its own members and its child
   * categories' (getIngredientsForCategory). */
  bottleCount: number;
  children: TaxonomyTreeItem[];
};

/**
 * One node's row inside its section: the direct children of the section's
 * meta-category sit at depth 0, every generation below them carries one
 * step-in marker — inside the same surface block, never as a second one.
 */
type TreeRow = {
  item: TaxonomyTreeItem;
  /** 0 for the section's own children, 1 for their descendants. */
  depth: number;
  /** The row's branch path of category slugs: a category reached through two
   * branches of a diamond gets a row per branch, each with its own key. */
  path: string;
};

/** Sort sibling categories so populated ones lead (most bottles first, ties alphabetical). */
function sortByBottles(items: TaxonomyTreeItem[]): TaxonomyTreeItem[] {
  return items.toSorted(
    (a, b) =>
      b.bottleCount - a.bottleCount || a.category.name.localeCompare(b.category.name),
  );
}

/** Whether any node in the tree classifies at least one bottle. */
function hasAnyBottles(items: TaxonomyTreeItem[]): boolean {
  return items.some((item) => item.bottleCount > 0 || hasAnyBottles(item.children));
}

/** A subtree as rows, depth first, populated categories leading at each level. */
function flattenRows(
  items: TaxonomyTreeItem[],
  depth: number,
  ancestors: Set<string>,
  rows: TreeRow[],
  parentPath: string,
): TreeRow[] {
  for (const item of sortByBottles(items)) {
    // A hierarchy looping back on itself renders each category once per
    // branch instead of nesting forever.
    if (ancestors.has(item.category.slug)) continue;

    const path = `${parentPath}/${item.category.slug}`;
    rows.push({ item, depth, path });
    flattenRows(
      item.children,
      depth + 1,
      new Set(ancestors).add(item.category.slug),
      rows,
      path,
    );
  }

  return rows;
}

/**
 * One section of the tree: a native sticky group header over a single
 * full-width surface block of rows — the app's grouped-list shape.
 *
 * The header is a meta-category of the taxonomy (its own page one tap away,
 * with the bottles its subtree holds) or, for a flat taxonomy, the whole
 * list's header. Deeper nodes keep to the same surface, stepped in.
 */
function TreeSection({
  title,
  right,
  rows,
  hasPopulated,
}: {
  title: string;
  /** What sits at the header's right edge: the meta-category's link. */
  right?: React.ReactNode;
  rows: TreeRow[];
  /** Whether any category of the taxonomy holds a bottle: only then do the
   * empty rows step back, never in a taxonomy that holds nothing at all. */
  hasPopulated: boolean;
}) {
  const titleId = useId();
  const headerId = useId();

  return (
    <li>
      <List role="group" aria-labelledby={titleId}>
        <StickyGroupHeader id={headerId}>
          <span className="flex items-center justify-between gap-2">
            <span id={titleId} className="font-semibold text-(--primary-light)">
              {title}
            </span>
            {right}
          </span>
        </StickyGroupHeader>
        <div className="surface">
          {rows.map(({ item, depth, path }) => {
            const muted = hasPopulated && item.bottleCount === 0;

            return (
              <LinkListItem
                key={path}
                href={getCategoryUrl(item.category)}
                indent={depth}
                leading={
                  depth > 0 && (
                    <CornerDownRight
                      className={cn(
                        'size-3.5',
                        muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
                      )}
                      aria-hidden="true"
                    />
                  )
                }
                primary={item.category.name}
                secondary={
                  item.category.description && (
                    <span className="line-clamp-1">{item.category.description}</span>
                  )
                }
                count={item.bottleCount}
                muted={muted}
              />
            );
          })}
        </div>
      </List>
    </li>
  );
}

/** A meta-category's bottle count, linking to its own category page. */
function MetaCategoryLink({ item }: { item: TaxonomyTreeItem }) {
  return (
    <Link
      href={getCategoryUrl(item.category)}
      className="flex shrink-0 items-center gap-0.5 text-xs font-normal text-muted-foreground transition-colors hover:text-foreground"
    >
      {item.bottleCount} {item.bottleCount === 1 ? 'bottle' : 'bottles'}
      <ChevronRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}

/**
 * A taxonomy's own hierarchy, one category per row linking to its category
 * page with its bottle count: a section per meta-category (a StickyGroupHeader
 * whose right side links the meta-category, over a surface block of its
 * categories), or — a flat taxonomy, whose categories all hang off the cover —
 * one section of every style.
 */
export default function TaxonomyTree({
  items,
  header,
}: {
  items: TaxonomyTreeItem[];
  /** The section's header when the taxonomy has no meta-categories, e.g.
   * "Rum categories". */
  header: string;
}) {
  const hasPopulated = hasAnyBottles(items);
  const metaCategories = items.filter((item) => item.children.length > 0);
  // A root with no children of its own (no taxonomy in the data mixes the
  // two shapes yet) keeps the flat section, one trailing block after the
  // meta-categories rather than a section each.
  const standaloneRoots = sortByBottles(
    items.filter((item) => item.children.length === 0),
  );

  return (
    <List className="mt-4">
      {metaCategories.length > 0 ? (
        <>
          {metaCategories.map((root) => (
            <TreeSection
              key={root.category.slug}
              title={root.category.name}
              right={<MetaCategoryLink item={root} />}
              rows={flattenRows(
                root.children,
                0,
                new Set([root.category.slug]),
                [],
                root.category.slug,
              )}
              hasPopulated={hasPopulated}
            />
          ))}
          {standaloneRoots.length > 0 && (
            <TreeSection
              title={header}
              rows={standaloneRoots.map((item) => ({
                item,
                depth: 0,
                path: item.category.slug,
              }))}
              hasPopulated={hasPopulated}
            />
          )}
        </>
      ) : (
        <TreeSection
          title={header}
          right={
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {items.length}
            </span>
          }
          rows={sortByBottles(items).map((item) => ({
            item,
            depth: 0,
            path: item.category.slug,
          }))}
          hasPopulated={hasPopulated}
        />
      )}
    </List>
  );
}
