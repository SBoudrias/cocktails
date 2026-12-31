'use client';

import { cn } from 'cn';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import PreferredTaxonomyMark from '#/components/PreferredTaxonomyMark';
import { treeBoxClass, treeCountClass } from '#/components/TreeBranch/styles';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { getCategoryUrl } from '#/modules/url';

/** A category the hierarchy card draws as a row, with the taxonomies that
 * classify it: the reader's preferred one marks the row in gold. */
export type HierarchyRow = {
  slug: string;
  name: string;
  /** The taxonomies classifying the category (getCategoryTaxonomies). */
  taxonomySlugs: readonly string[];
};

/**
 * An ancestor box on the path down to the current category: a quiet box the
 * next level hangs off on a rail, in gold when the category belongs to the
 * reader's preferred taxonomy.
 */
export function AncestorBox({ slug, name, taxonomySlugs }: HierarchyRow) {
  const preferred = usePreferredTaxonomy();
  const isPreferred = preferred !== null && taxonomySlugs.includes(preferred);

  return (
    <Link
      href={getCategoryUrl({ slug })}
      className={cn(
        treeBoxClass(isPreferred ? 'preferred' : 'quiet'),
        'flex items-center gap-2 text-sm wrap-anywhere',
      )}
    >
      <span className="min-w-0 flex-1 wrap-anywhere">
        {name}
        <PreferredTaxonomyMark taxonomySlugs={taxonomySlugs} className="ml-1" />
      </span>
      <ChevronRight
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * One direct subcategory of the current category: a quiet box with its count,
 * in gold when it belongs to the reader's preferred taxonomy; a subcategory
 * holding no bottle steps back while its siblings hold bottles.
 */
export function ChildBox({
  slug,
  name,
  taxonomySlugs,
  bottleCount,
  muted,
}: HierarchyRow & { bottleCount: number; muted: boolean }) {
  const preferred = usePreferredTaxonomy();
  const isPreferred = preferred !== null && taxonomySlugs.includes(preferred);

  return (
    <Link
      href={getCategoryUrl({ slug })}
      className={cn(
        treeBoxClass(isPreferred ? 'preferred' : 'quiet'),
        'flex items-center gap-2 text-sm wrap-anywhere',
      )}
    >
      <span
        className={cn(
          'min-w-0 flex-1 wrap-anywhere',
          muted ? 'text-foreground/55' : 'text-foreground',
        )}
      >
        {name}
        <PreferredTaxonomyMark taxonomySlugs={taxonomySlugs} className="ml-1" />
      </span>
      <span className={treeCountClass(muted)}>{bottleCount}</span>
      <ChevronRight
        className={cn(
          'size-3.5 shrink-0',
          muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
        )}
        aria-hidden="true"
      />
    </Link>
  );
}
