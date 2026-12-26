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
 * One section of the taxonomy tree: a sticky header over a single `.surface`
 * block of rows. When `category` is set (a covered category like Rum, Tequila,
 * Mezcal, or Whiskey), the header's right edge links to that category page
 * with its bottle count; otherwise the right edge stays empty (the category
 * count already lives in the header chips).
 */
export type TaxonomyTreeSection = {
  title: string;
  category?: Category;
  bottleCount?: number;
  items: TaxonomyTreeItem[];
};

/**
 * One node's row inside its section: depth 0 is the section's direct rows,
 * stepping in per generation (`indent={depth}`, `pl-7` / `pl-10` / `pl-12`)
 * with a `CornerDownRight` marker — inside the same surface block, never as a
 * second one.
 */
type TreeRow = {
  item: TaxonomyTreeItem;
  /** 0 for the section's direct rows, stepping in per generation below them. */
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
    <li className="mt-2 first:mt-0">
      <List role="group" aria-labelledby={titleId} className="my-0">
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
            const isParent = item.children.length > 0;

            return (
              <LinkListItem
                key={path}
                href={getCategoryUrl(item.category)}
                indent={depth}
                compact
                highlighted={isParent}
                leading={
                  depth > 0 && (
                    <CornerDownRight
                      className={cn(
                        'size-3.5',
                        muted ? 'text-muted-foreground/50' : 'text-(--primary-light)/70',
                      )}
                      aria-hidden="true"
                    />
                  )
                }
                primary={item.category.name}
                secondary={
                  !muted &&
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

/** A section header's bottle count, linking to its own category page. */
function SectionCategoryLink({
  category,
  bottleCount,
}: {
  category: Category;
  bottleCount: number;
}) {
  return (
    <Link
      href={getCategoryUrl(category)}
      className="-my-1 -mr-1 flex min-h-8 shrink-0 items-center gap-0.5 rounded-md p-1 text-xs font-normal text-muted-foreground tabular-nums transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {bottleCount} {bottleCount === 1 ? 'bottle' : 'bottles'}
      <ChevronRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}

/**
 * A taxonomy's own hierarchy, one category per row linking to its category
 * page with its bottle count: one StickyGroupHeader + `.surface` block per
 * covered category (e.g. Rum on Smuggler's Cove, Tequila & Mezcal on Agave),
 * or a single fallback section when no cover is declared. Nodes with children
 * inside a section stay as highlighted parent rows with their descendants
 * stepped in below them inside the same `.surface`.
 */
export default function TaxonomyTree({ sections }: { sections: TaxonomyTreeSection[] }) {
  const hasPopulated = sections.some((section) => hasAnyBottles(section.items));

  return (
    <List className="my-0">
      {sections.map((section) => {
        const key = section.category?.slug ?? section.title;
        const rows = flattenRows(
          section.items,
          0,
          new Set(section.category ? [section.category.slug] : []),
          [],
          key,
        );

        return (
          <TreeSection
            key={key}
            title={section.title}
            right={
              section.category && (
                <SectionCategoryLink
                  category={section.category}
                  bottleCount={section.bottleCount ?? 0}
                />
              )
            }
            rows={rows}
            hasPopulated={hasPopulated}
          />
        );
      })}
    </List>
  );
}
