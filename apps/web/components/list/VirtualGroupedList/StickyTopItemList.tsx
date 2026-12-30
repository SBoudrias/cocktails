'use client';

import { useEffect, useRef } from 'react';
import type { ContextProp, TopItemListProps } from 'react-virtuoso';
import { useStuck } from '#/hooks/useStuck';
import { stuckGlass } from '../stuckGlass';

/**
 * What the sticky slot reads from the list: the observer's report channel,
 * and the registration of its own current-group reader (the flight asks it
 * where the list really stopped).
 */
export type VirtuosoContext = {
  onActiveGroupChange: (groupIndex: number) => void;
  /** Registers the sticky slot's current-group reader, so the list's settle
   * timer can paint wherever the list really stopped. */
  registerTopGroupReader: (read: () => number | undefined) => void;
};

// The fixed app bar covers the top of the window: this wrapper is the sticky
// element — it carries the app bar's height as its top offset (per
// orientation and breakpoint) and, once rows slide beneath it, the moonlit
// glass that keeps them from bleeding through. It also reports whichever group
// virtuoso pins at the top so the index bar tracks the visible header (not
// rangeChanged's startIndex, which leads by the 800px overscan buffer).
export function StickyTopItemList({
  children,
  style,
  context,
}: TopItemListProps & ContextProp<VirtuosoContext>) {
  const ref = useRef<HTMLDivElement>(null);
  const onActiveGroupChangeRef = useRef(context?.onActiveGroupChange);
  const registerTopGroupReaderRef = useRef(context?.registerTopGroupReader);
  useEffect(() => {
    onActiveGroupChangeRef.current = context?.onActiveGroupChange;
    registerTopGroupReaderRef.current = context?.registerTopGroupReader;
  });

  // The scroller that follows spans empty space above its first row (its
  // box carries the full list height), so resolve to the rows it has
  // actually rendered: they say where painted content is.
  const stuck = useStuck(ref, (el) => [
    ...(el.nextElementSibling?.querySelectorAll('[data-item-index]') ?? []),
  ]);

  // Virtuoso updates the single sticky group element inside this wrapper only
  // when the topmost visible group changes. Observing mutations on that slot
  // fires at most once per group boundary, with zero scroll-time layout reads.
  useEffect(() => {
    const el = ref.current;
    if (el == null) return;

    const readTopGroup = () => {
      const raw = el.querySelector('[data-item-index]')?.getAttribute('data-item-index');
      if (raw == null) return undefined;
      const groupIndex = Number(raw);
      return Number.isInteger(groupIndex) ? groupIndex : undefined;
    };

    const reportTopGroup = () => {
      const groupIndex = readTopGroup();
      if (groupIndex != null) {
        onActiveGroupChangeRef.current?.(groupIndex);
      }
    };

    registerTopGroupReaderRef.current?.(readTopGroup);
    reportTopGroup();
    const observer = new MutationObserver(reportTopGroup);
    observer.observe(el, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-item-index'],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={
        stuck
          ? 'sticky z-1 border-b md:rounded-b-[0.5rem] md:border-x md:border-border md:shadow-(--surface-shadow)'
          : 'sticky z-1'
      }
      style={{ ...style, top: 'var(--app-bar-height)', ...(stuck ? stuckGlass : null) }}
    >
      {children}
    </div>
  );
}
