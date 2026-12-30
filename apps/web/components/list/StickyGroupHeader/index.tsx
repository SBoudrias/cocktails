'use client';

import { cn } from 'cn';
import { useRef } from 'react';
import { ListSubheader } from '#/components/ui/list';
import { useStuck } from '#/hooks/useStuck';
import { stuckGlass } from '../stuckGlass';

/**
 * A group header that sticks below the fixed app bar: transparent while it
 * scrolls in flow, and moonlit glass — the app bar's own, with a crisp bottom
 * seam — once rows slide beneath it, so they stop bleeding through it. That
 * lasts through the group's bottom edge releasing the header over its own tail
 * rows, and through the bottom overscroll's rubber-band (useStuck measures
 * between the header and the rows, two boxes that travel together).
 *
 * The metrics: asymmetric vertical padding (12px top, 8px bottom) so each
 * header sits visually attached to the `.surface` below it, 1.4rem line
 * height, and the sticky `top` at the app bar's height per orientation and
 * breakpoint (--app-bar-height).
 */
export default function StickyGroupHeader({
  id,
  caption,
  children,
}: {
  /** The id the enclosing group's aria-labelledby points at: set on the label
   * alone, so the group's accessible name ignores the caption. */
  id: string;
  /** A quiet helper line under the label. */
  caption?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useStuck(ref);

  return (
    <div
      ref={ref}
      // position: sticky inside the group; the rows scroll under it. The
      // background and bottom seam come separately (useStuck): the header stays
      // see-through in flow and only wears glass + border once rows slide
      // beneath it.
      className={cn(
        'sticky z-1',
        stuck &&
          'border-b md:rounded-b-[0.5rem] md:border-x md:border-border md:shadow-(--surface-shadow)',
      )}
      style={{ top: 'var(--app-bar-height)', ...(stuck ? stuckGlass : null) }}
    >
      <ListSubheader className="my-0 pt-3 pb-2 md:my-0" caption={caption}>
        <span id={id}>{children}</span>
      </ListSubheader>
    </div>
  );
}
