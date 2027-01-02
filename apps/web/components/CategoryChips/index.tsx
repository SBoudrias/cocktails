'use client';

import { Tag } from 'lucide-react';
import { Chip } from '#/components/ui/chip';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { leadPreferredTaxonomy } from '#/modules/preferences/preferredTaxonomy';
import { getCategoryUrl } from '#/modules/url';

/** One category chip: the category and the taxonomies classifying it. */
export type CategoryChip = {
  slug: string;
  name: string;
  /** The taxonomies classifying the category (getCategoryTaxonomies): the
   * reader's preferred one moves the chip to the front. */
  taxonomySlugs: readonly string[];
};

/** A bottle's categories as one flat run of chips, in page order — the
 * reader's preferred taxonomy's categories leading once they picked one. */
export default function CategoryChips({ categories }: { categories: CategoryChip[] }) {
  const preferred = usePreferredTaxonomy();

  if (categories.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Categories"
      className="mx-(--page-inset) -mt-1 mb-2 flex flex-wrap items-center gap-1.5"
    >
      {leadPreferredTaxonomy(categories, preferred).map((category) => (
        <Chip key={category.slug} href={getCategoryUrl(category)}>
          <Tag className="size-3.5 text-(--primary-light)" aria-hidden="true" />
          {category.name}
        </Chip>
      ))}
    </div>
  );
}
