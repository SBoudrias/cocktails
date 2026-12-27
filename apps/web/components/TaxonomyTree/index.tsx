import type { Category } from '@cocktails/data';
import { cn } from 'cn';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import { TreeBranch, TreeBranchRow } from '#/components/TreeBranch';
import { treeBoxClass, treeCountClass } from '#/components/TreeBranch/styles';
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
 * One section of the taxonomy tree: a sticky header over its block of node
 * boxes. When `category` is set (a covered category like Rum, Tequila,
 * Mezcal, or Whiskey), the header's right edge links to that category page
 * with its bottle count; otherwise the right edge stays empty.
 */
export type TaxonomyTreeSection = {
  title: string;
  category?: Category;
  bottleCount?: number;
  items: TaxonomyTreeItem[];
};

/** Whether any node in the tree classifies at least one bottle. */
function hasAnyBottles(items: TaxonomyTreeItem[]): boolean {
  return items.some((item) => item.bottleCount > 0 || hasAnyBottles(item.children));
}

/**
 * One node of the tree: its box, and when it holds subcategories the branch
 * those hang from, one rail generation deeper. A box with a branch is the
 * anchor (tinted); a leaf box stays quiet.
 */
function TaxonomyNode({
  item,
  ancestors,
  path,
  hasPopulated,
}: {
  item: TaxonomyTreeItem;
  /** The slugs above this node: a hierarchy looping back on itself renders
   * each category once per branch instead of nesting forever. */
  ancestors: Set<string>;
  /** The node's branch path of category slugs: a category reached through
   * two branches of a diamond gets a box per branch, each with its own key. */
  path: string;
  /** Whether any category of the taxonomy holds a bottle: only then do the
   * empty boxes step back, never in a taxonomy that holds nothing at all. */
  hasPopulated: boolean;
}) {
  const nextAncestors = new Set(ancestors).add(item.category.slug);
  const children = item.children.filter(
    (child) => !nextAncestors.has(child.category.slug),
  );
  const isParent = children.length > 0;
  const muted = hasPopulated && item.bottleCount === 0;

  return (
    // The node and its branch are one block: the section's gap spaces
    // siblings, never a box from the rail hanging off it.
    <div className="flex flex-col">
      <Link
        href={getCategoryUrl(item.category)}
        className={cn(
          treeBoxClass(isParent ? 'anchor' : 'quiet'),
          'flex items-center gap-3 px-2.5 py-2',
          muted && 'border-border/40',
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span
            className={cn(
              'min-w-0 wrap-anywhere',
              isParent && 'font-medium',
              muted ? 'text-foreground/55' : 'text-foreground',
            )}
          >
            {item.category.name}
          </span>
          {!muted && item.category.description && (
            <span className="line-clamp-1 text-xs leading-[1.35] text-muted-foreground">
              {item.category.description}
            </span>
          )}
        </span>
        <span
          className={cn(
            treeCountClass(muted),
            isParent && !muted && 'font-medium text-(--primary-light)',
          )}
        >
          {item.bottleCount}
        </span>
        <ChevronRight
          className={cn(
            'size-4 shrink-0',
            muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
          )}
          aria-hidden="true"
        />
      </Link>
      {isParent && (
        <TreeBranch label={`${item.category.name} subcategories`} className="ml-3">
          {children.map((child, index) => (
            <TreeBranchRow
              key={`${path}/${child.category.slug}`}
              last={index === children.length - 1}
            >
              <TaxonomyNode
                item={child}
                ancestors={nextAncestors}
                path={`${path}/${child.category.slug}`}
                hasPopulated={hasPopulated}
              />
            </TreeBranchRow>
          ))}
        </TreeBranch>
      )}
    </div>
  );
}

/**
 * One section of the tree: a sticky group header over its block of node
 * boxes. The boxes carry the grouping, so they sit straight on the page with
 * no panel behind them; the header wears the app's glass while it is stuck
 * and reads as the group's heading in flow.
 *
 * The header is a covered category (its own page one tap away, with the
 * bottles its subtree holds) or, for a flat taxonomy, the whole list's
 * header. Deeper nodes hang off their parent box on a hairline rail.
 */
function TreeSection({
  title,
  right,
  items,
  hasPopulated,
}: {
  title: string;
  /** What sits at the header's right edge: the covered category's link. */
  right?: React.ReactNode;
  items: TaxonomyTreeItem[];
  /** Whether any category of the taxonomy holds a bottle: only then do the
   * empty boxes step back, never in a taxonomy that holds nothing at all. */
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
        {/* The boxes are the group's frame: no panel of their own, just the
            page inset matching the cards above and below. */}
        <div className="flex flex-col gap-1.5 px-2">
          {items.map((item) => (
            <TaxonomyNode
              key={item.category.slug}
              item={item}
              ancestors={new Set()}
              path={item.category.slug}
              hasPopulated={hasPopulated}
            />
          ))}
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
 * A taxonomy's own hierarchy, one category per box linking to its category
 * page with its bottle count: one sticky header and block of node boxes per
 * covered category (e.g. Rum on Smuggler's Cove, Tequila & Mezcal on Agave),
 * or a single fallback section when no cover is declared. A box with
 * subcategories anchors a branch: they hang below it on a hairline rail, the
 * last of each branch closing the rail with an L elbow. The block keeps a
 * bottom margin so the list's last box clears the footer's top edge instead
 * of sitting on it.
 */
export default function TaxonomyTree({ sections }: { sections: TaxonomyTreeSection[] }) {
  const hasPopulated = sections.some((section) => hasAnyBottles(section.items));

  return (
    <List className="mt-0 mb-4">
      {sections.map((section) => (
        <TreeSection
          key={section.category?.slug ?? section.title}
          title={section.title}
          right={
            section.category && (
              <SectionCategoryLink
                category={section.category}
                bottleCount={section.bottleCount ?? 0}
              />
            )
          }
          items={section.items}
          hasPopulated={hasPopulated}
        />
      ))}
    </List>
  );
}
