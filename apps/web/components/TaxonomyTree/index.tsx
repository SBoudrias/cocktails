import type { Category } from '@cocktails/data';
import { cn } from 'cn';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { TreeBranch, TreeBranchRow } from '#/components/TreeBranch';
import { treeBoxClass, treeCountClass } from '#/components/TreeBranch/styles';
import { getCategoryUrl } from '#/modules/url';

/** A taxonomy's hierarchy, one category per node with the bottles it holds. */
export type TaxonomyTreeItem = {
  category: Category;
  /** Bottles the category classifies: its own members and its child
   * categories' (getIngredientsForCategory). */
  bottleCount: number;
  children: TaxonomyTreeItem[];
};

/** Whether any node in the tree classifies at least one bottle. */
function hasAnyBottles(items: TaxonomyTreeItem[]): boolean {
  return items.some((item) => item.bottleCount > 0 || hasAnyBottles(item.children));
}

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
  const muted = hasPopulated && item.bottleCount === 0;

  return (
    // The node and its branch are one block: the gap between boxes spaces
    // siblings, never a box from the rail hanging off it.
    <div className="flex flex-col">
      <Link
        href={getCategoryUrl(item.category)}
        className={cn(
          treeBoxClass('quiet'),
          'flex items-center gap-3 px-2.5 py-2',
          muted && 'border-border/40',
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span
            className={cn(
              'min-w-0 wrap-anywhere',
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
        <span className={treeCountClass(muted)}>{item.bottleCount}</span>
        <ChevronRight
          className={cn(
            'size-4 shrink-0',
            muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
          )}
          aria-hidden="true"
        />
      </Link>
      {children.length > 0 && (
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
 * A taxonomy's classes under one cover: one box per category linking to its
 * page with the bottles it classifies, the subcategories of a box hanging off
 * its branch on a hairline rail — the last of each branch closing the rail
 * with an L elbow. A box with a branch anchors its own branch: that rail is
 * the only hierarchy the boxes carry.
 */
export default function TaxonomyTree({ items }: { items: TaxonomyTreeItem[] }) {
  const hasPopulated = hasAnyBottles(items);

  return (
    <div className="flex flex-col gap-1.5">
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
  );
}
