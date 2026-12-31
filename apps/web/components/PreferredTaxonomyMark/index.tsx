'use client';

import { cn } from 'cn';
import { Bookmark } from 'lucide-react';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';

/**
 * The preferred taxonomy's bookmark: a small gold mark beside a row's name
 * when the row belongs to the taxonomy the reader reads that spirit in, with
 * the words a screen reader hears in place of the icon. Nothing renders for a
 * row outside the preference, or when the reader has none.
 */
export default function PreferredTaxonomyMark({
  taxonomySlugs,
  className,
}: {
  /** The taxonomies the row belongs to. */
  taxonomySlugs: readonly string[];
  /** The icon's own classes where the row sizes or spaces it differently. */
  className?: string;
}) {
  const preferred = usePreferredTaxonomy();
  if (preferred === null || !taxonomySlugs.includes(preferred)) return null;

  return (
    <>
      <Bookmark
        className={cn(
          'inline size-3.5 shrink-0 fill-secondary/30 text-secondary',
          className,
        )}
        aria-hidden="true"
      />
      <span className="sr-only"> (preferred taxonomy)</span>
    </>
  );
}
