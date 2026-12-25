import type { Category } from '@cocktails/data';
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
 * meta-category sit at depth 0, each generation below them steps in one
 * level — inside the same surface block, never as a second one.
 */
type TreeRow = { item: TaxonomyTreeItem; depth: number };

/** A subtree as rows, depth first. */
function flattenRows(
  items: TaxonomyTreeItem[],
  depth: number,
  ancestors: Set<string>,
  rows: TreeRow[],
): TreeRow[] {
  for (const item of items) {
    // A hierarchy looping back on itself renders each category once per
    // branch instead of nesting forever.
    if (ancestors.has(item.category.slug)) continue;

    rows.push({ item, depth });
    flattenRows(
      item.children,
      depth + 1,
      new Set(ancestors).add(item.category.slug),
      rows,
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
            <span id={titleId}>{title}</span>
            {right}
          </span>
        </StickyGroupHeader>
        <div className="surface">
          {rows.map(({ item, depth }) => (
            <LinkListItem
              key={item.category.slug}
              href={getCategoryUrl(item.category)}
              leading={
                depth > 0 && (
                  <CornerDownRight
                    className="size-4 text-muted-foreground"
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
              muted={hasPopulated && item.bottleCount === 0}
            />
          ))}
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
      className="flex shrink-0 items-center gap-0.5 text-muted-foreground hover:text-foreground"
    >
      {item.bottleCount} {item.bottleCount === 1 ? 'bottle' : 'bottles'}
      <ChevronRight className="size-4" aria-hidden="true" />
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
  const hasPopulated = items.some((item) => item.bottleCount > 0);
  const branched = items.some((item) => item.children.length > 0);

  return (
    <List className="mt-4">
      {branched ? (
        items.map((root) =>
          root.children.length > 0 ? (
            <TreeSection
              key={root.category.slug}
              title={root.category.name}
              right={<MetaCategoryLink item={root} />}
              rows={flattenRows(root.children, 0, new Set([root.category.slug]), [])}
              hasPopulated={hasPopulated}
            />
          ) : (
            // A meta-category-less root (no taxonomy in the data has one
            // yet) lists under the flat header: the taxonomy still shows
            // every category, its meta-categories sectioned apart.
            <TreeSection
              key={root.category.slug}
              title={header}
              rows={[{ item: root, depth: 0 }]}
              hasPopulated={hasPopulated}
            />
          ),
        )
      ) : (
        <TreeSection
          title={header}
          right={<span>{items.length}</span>}
          rows={items.map((item) => ({ item, depth: 0 }))}
          hasPopulated={hasPopulated}
        />
      )}
    </List>
  );
}
