import type { Category } from '@cocktails/data';
import { useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import { ListSubheader } from '#/components/ui/list';
import { getCategoryUrl } from '#/modules/url';

/** A taxonomy's hierarchy, one category per node with the bottles it holds. */
export type TaxonomyTreeItem = {
  category: Category;
  /** Bottles the category classifies: its own members and its child
   * categories' (getIngredientsForCategory). */
  bottleCount: number;
  children: TaxonomyTreeItem[];
};

function TreeLevel({
  items,
  ancestors,
  surface = false,
}: {
  items: TaxonomyTreeItem[];
  /** The categories on the branch above this level: a hierarchy looping back
   * on itself renders each category once instead of nesting forever. */
  ancestors: Set<string>;
  /** The root level paints the surface block; nested levels sit inside it. */
  surface?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <ul className={surface ? 'surface' : undefined}>
      {items.map((item) => {
        if (ancestors.has(item.category.slug)) return null;
        const branch = new Set(ancestors).add(item.category.slug);

        return (
          <LinkListItem
            key={item.category.slug}
            href={getCategoryUrl(item.category)}
            primary={item.category.name}
            count={item.bottleCount}
          >
            {item.children.length > 0 && (
              <div className="ml-4 border-l">
                <TreeLevel items={item.children} ancestors={branch} />
              </div>
            )}
          </LinkListItem>
        );
      })}
    </ul>
  );
}

/**
 * A taxonomy's own hierarchy as a nested tree: every node a row linking to
 * its category page with its bottle count, its children indented under it.
 * One column, so it reads the same on a phone as on a desktop. A flat
 * taxonomy (Minimalist Tiki's styles hang straight off Rum) is a single
 * level of rows.
 */
export default function TaxonomyTree({
  items,
  header,
}: {
  items: TaxonomyTreeItem[];
  /** The group's header, e.g. "Rum categories". */
  header: string;
}) {
  const headerId = useId();

  return (
    <section aria-labelledby={headerId} className="my-2">
      <ListSubheader>
        <span id={headerId}>{header}</span>
      </ListSubheader>
      <TreeLevel items={items} ancestors={new Set()} surface />
    </section>
  );
}
