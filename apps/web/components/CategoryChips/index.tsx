import type { Category } from '@cocktails/data';
import { Tag } from 'lucide-react';
import { Chip } from '#/components/ui/chip';
import { getCategoryUrl } from '#/modules/url';

// Stable empty default: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_CATEGORIES: Category[] = [];

/** A bottle's categories as one flat run of chips, in page order. */
export default function CategoryChips({
  categories = NO_CATEGORIES,
}: {
  /** The categories chipped, in page order. */
  categories?: Category[];
}) {
  if (categories.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Categories"
      className="mx-(--page-inset) -mt-1 mb-2 flex flex-wrap items-center gap-1.5"
    >
      {categories.map((category) => (
        <Chip key={category.slug} href={getCategoryUrl(category)}>
          <Tag className="size-3.5 text-(--primary-light)" aria-hidden="true" />
          {category.name}
        </Chip>
      ))}
    </div>
  );
}
