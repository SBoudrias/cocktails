import type { Category, TaxonomyRef } from '@cocktails/data';
import { BookOpen, Tag } from 'lucide-react';
import Link from 'next/link';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

const chipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 text-[0.8125rem] text-foreground hover:bg-primary/30';

/**
 * Category membership as pill chips right under the page title — every
 * category passed in, each linking to its category page — and, on a taxonomy
 * node's category page, the taxonomy that defines the category, linking to
 * its taxonomy page. Ingredient pages list the ingredient's categories;
 * category pages list its parents.
 */
export default function CategoryChips({
  categories,
  label = 'Categories',
  taxonomy,
}: {
  categories: Category[];
  /** Accessible name of the chips group. */
  label?: string;
  /** The taxonomy the page's category is a node of, chipped next to the rest. */
  taxonomy?: TaxonomyRef;
}) {
  if (categories.length === 0 && taxonomy === undefined) return null;

  return (
    <div className="mx-4 -mt-1 mb-2 flex flex-wrap items-center gap-1.5">
      {categories.length > 0 && (
        <div
          role="group"
          aria-label={label}
          className="flex flex-wrap items-center gap-1.5"
        >
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={getCategoryUrl(category)}
              className={chipClass}
            >
              <Tag className="size-3.5 text-muted-foreground" />
              {category.name}
            </Link>
          ))}
        </div>
      )}
      {taxonomy && (
        <div
          role="group"
          aria-label="Taxonomy"
          className="flex flex-wrap items-center gap-1.5"
        >
          <Link href={getTaxonomyUrl(taxonomy)} className={chipClass}>
            <BookOpen className="size-3.5 text-muted-foreground" />
            {taxonomy.name}
          </Link>
        </div>
      )}
    </div>
  );
}
