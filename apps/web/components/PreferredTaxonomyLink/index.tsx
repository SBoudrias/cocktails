'use client';

import { SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { getPreferencesUrl } from '#/modules/url';

/**
 * The way into the preference from the taxonomy list: the reader's preferred
 * taxonomy when they set one, and a prompt to set one otherwise. The page
 * below the link is the setting itself.
 */
export default function PreferredTaxonomyLink({
  taxonomies,
}: {
  /** Every taxonomy the list names, to read the preferred slug back as the
   * name the reader picked. */
  taxonomies: { slug: string; name: string }[];
}) {
  const preferred = usePreferredTaxonomy();
  const preferredName = taxonomies.find(({ slug }) => slug === preferred)?.name;

  return (
    <p className="mt-3 px-(--page-inset)">
      <Link
        href={getPreferencesUrl()}
        className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-xs wrap-anywhere text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <SlidersHorizontal
          className="size-3.5 shrink-0 text-(--primary-light)"
          aria-hidden="true"
        />
        {preferredName === undefined
          ? 'Set preferred taxonomy'
          : `Preferred taxonomy: ${preferredName}`}
      </Link>
    </p>
  );
}
