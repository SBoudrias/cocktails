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
 * other column scrolls — and is then capped to the viewport with its own
 * scroll, so a tall first column (a twelve-ingredient tiki spec) never leaves
 * its bottom controls below the fold.
 */
export default function SplitColumns({
  first,
  second,
  ratio = 'even',
  stickyFirst = false,
}: {
  first: ReactNode;
  second: ReactNode;
  ratio?: keyof typeof RATIO_CLASS;
  stickyFirst?: boolean;
}) {
  return (
    <div className={cn('lg:grid lg:items-start lg:gap-6', RATIO_CLASS[ratio])}>
      <div
        className={cn(
          stickyFirst &&
            // The scroll container would also clip the column's own shadows
            // and focus rings on its side edges; a 4px padded margin gives
            // them room without moving the content off the track.
            'lg:sticky lg:top-[calc(var(--app-bar-height)+1rem)] lg:-mx-1 lg:max-h-[calc(100dvh-var(--app-bar-height)-2rem)] lg:overflow-y-auto lg:px-1',
        )}
      >
        {first}
      </div>
      <div>{second}</div>
    </div>
  );
}
