'use client';

import { cn } from 'cn';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import PreferredTaxonomyMark from '#/components/PreferredTaxonomyMark';
import { treeBoxClass, treeCountClass } from '#/components/TreeBranch/styles';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { getCategoryUrl } from '#/modules/url';

/**
 * One box of a taxonomy's tree: the class name linking to its page, the
 * description under it and the bottles it classifies. In the reader's
 * preferred taxonomy every box carries the gold frame and the bookmark; the
 * other taxonomies' trees keep the quiet one.
 */
export default function TaxonomyNodeBox({
  slug,
  name,
  description,
  bottleCount,
  muted,
  taxonomySlug,
}: {
  slug: string;
  name: string;
  description?: string;
  bottleCount: number;
  /** A class holding no bottle, in a taxonomy that holds some: it steps back. */
  muted: boolean;
  /** The taxonomy whose tree draws this box. */
  taxonomySlug: string;
}) {
  const preferred = usePreferredTaxonomy();
  const isPreferred = preferred === taxonomySlug;

  return (
    <Link
      href={getCategoryUrl({ slug })}
      className={cn(
        treeBoxClass(isPreferred ? 'preferred' : 'quiet'),
        'flex items-center gap-3 px-2.5 py-2',
        muted && !isPreferred && 'border-border/40',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span
          className={cn(
            'min-w-0 wrap-anywhere',
            muted ? 'text-foreground/55' : 'text-foreground',
          )}
        >
          {name}
          <PreferredTaxonomyMark taxonomySlugs={[taxonomySlug]} className="ml-1" />
        </span>
        {!muted && description && (
          <span className="line-clamp-1 text-xs leading-[1.35] text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      <span className={treeCountClass(muted)}>{bottleCount}</span>
      <ChevronRight
        className={cn(
          'size-4 shrink-0',
          muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
        )}
        aria-hidden="true"
      />
    </Link>
  );
}
