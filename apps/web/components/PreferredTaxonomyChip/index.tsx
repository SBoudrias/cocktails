'use client';

import { Chip } from '#/components/ui/chip';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';

/** The gold "Preferred" chip a taxonomy's row wears when it is the one the
 * reader reads its spirit in; nothing for any other row. */
export default function PreferredTaxonomyChip({
  taxonomySlug,
}: {
  /** The taxonomy the row lists. */
  taxonomySlug: string;
}) {
  const preferred = usePreferredTaxonomy();
  if (preferred !== taxonomySlug) return null;

  return (
    <Chip className="shrink-0 border-secondary/40 bg-secondary/14 text-(--secondary-light)">
      Preferred
    </Chip>
  );
}
