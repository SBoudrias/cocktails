import { cn } from 'cn';
import type { ReactNode } from 'react';

// The split's proportions: `even` for two peers (home's links and hub
// columns), `aside` for a narrower workbench beside its reading — the recipe's
// badges and ingredients beside the build, and the calculators' input card
// beside their steps.
const RATIO_CLASS = {
  even: 'lg:grid-cols-2',
  aside: 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
} as const;

/**
 * Two columns inside a wide PageColumn: side by side from lg, one column below
 * it, where the page reads as the single column it always has. The first
 * column can pin under the app bar — a workbench that stays in view while the
 * other column scrolls — keeping its natural height: a tall first column (a
 * twelve-ingredient tiki spec) scrolls with the page like a short one, rather
 * than inside a nested scrollbar that would hide its bottom controls.
 */
export default function SplitColumns({
  first,
  second,
  ratio = 'even',
  stickyFirst = false,
  className,
}: {
  first: ReactNode;
  second: ReactNode;
  ratio?: keyof typeof RATIO_CLASS;
  stickyFirst?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('lg:grid lg:items-start lg:gap-6', RATIO_CLASS[ratio], className)}>
      {/* A pinned column starts one group header down when it sticks: the
          list's own subheader margin (md:mt-6) is the gap under the app bar. */}
      <div className={cn(stickyFirst && 'lg:sticky lg:top-(--app-bar-height)')}>
        {first}
      </div>
      <div>{second}</div>
    </div>
  );
}
