import { BookOpen, Tag } from 'lucide-react';
import Link from 'next/link';
import type { CategoryChipGroup } from '#/modules/categoryTaxonomy';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

const chipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 text-[0.8125rem] text-foreground hover:bg-primary/30';

/**
 * Category membership as pill chips right under the page title, in groups: a
 * bottle page passes one group per taxonomy that classifies its categories —
 * the taxonomy's own chip closing the group, so the reader sees whose class
 * each one is and can open the taxonomy's page — then the loose categories no
 * taxonomy classifies. Category pages pass the category's parents.
 */
export default function CategoryChips({ groups }: { groups: CategoryChipGroup[] }) {
  const filled = groups.filter(({ categories }) => categories.length > 0);
  if (filled.length === 0) return null;

  return (
    <div className="mx-4 -mt-1 mb-2 flex flex-wrap items-center gap-1.5">
      {filled.map((group) => (
        <div
          key={group.taxonomy?.slug ?? group.label}
          role="group"
          aria-label={group.label}
          className="flex flex-wrap items-center gap-1.5"
        >
          {group.categories.map((category) => (
            <Link
              key={category.slug}
              href={getCategoryUrl(category)}
              className={chipClass}
            >
              <Tag className="size-3.5 text-muted-foreground" />
              {category.name}
            </Link>
          ))}
          {group.taxonomy && (
            <Link href={getTaxonomyUrl(group.taxonomy)} className={chipClass}>
              <BookOpen className="size-3.5 text-muted-foreground" />
              {group.taxonomy.name}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
