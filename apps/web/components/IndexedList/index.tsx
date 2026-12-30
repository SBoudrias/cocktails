'use client';

import { cn } from 'cn';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import IndexBar from '#/components/IndexBar';
import { LinkList } from '#/components/list/LinkList';
import type { ListConfig } from '#/modules/lists/type';

/** How long a rail jump's flight holds the marker before an unconfirmed
 * one expires and the observer's truth paints again. Long enough for an
 * instant scrollIntoView's observer callback (a frame or two), short
 * enough that the marker never lingers on a missed jump. */
const FLIGHT_MS = 500;

/**
 * The active-group observer and index bar as a sibling of LinkList so
 * active-dot updates during scroll or drag scrub never re-render the list's
 * rows, and single-group lists never allocate an IntersectionObserver.
 */
function ListIndexBar({
  listRef,
  headers,
}: {
  listRef: RefObject<HTMLDivElement | null>;
  headers: string[];
}) {
  const [activeIndex, setActiveIndex] = useState<string | undefined>(undefined);
  const groupElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  // The marker's owner while a rail jump settles. Each scrollIntoView fires
  // the observer a frame later, reporting the PREVIOUS landing while a fast
  // drag has already moved on — and the two sources interleave, flickering
  // the marker between the finger's zone and a stale report. A jump opens
  // a flight: reports that don't match the jump's target are dropped while
  // the flight is live (a matching report confirms it and hands the marker
  // back); a flight that never confirms expires, and the observer's truth
  // paints again.
  const jumpFlightRef = useRef<{ label: string; at: number } | null>(null);

  // Track the topmost group crossing a band near the top of the viewport.
  // Observing whole groups (not their sticky headers, which also avoids
  // WebKit's negative-rootMargin bug on sticky elements) keeps the active dot
  // right while scrolling up through a long group, when no header is in the
  // band. Cache header -> element in a Map once per headers change so drag
  // scrubs resolve targets in O(1) without querying the DOM per move.
  useEffect(() => {
    const validHeaders = new Set(headers);
    const groups = [
      ...(listRef.current?.querySelectorAll<HTMLElement>('[data-header]') ?? []),
    ];
    const byHeader = new Map<string, HTMLElement>();
    for (const group of groups) {
      const header = group.dataset.header;
      if (header && validHeaders.has(header)) byHeader.set(header, group);
    }
    groupElementsRef.current = byHeader;

    // The band starts at the sticky line — the app bar's bottom edge,
    // measured from the real bar — so the first group crossing it is the
    // group whose header the browser pins: the dot and the pinned header
    // agree at every group boundary, never leading it by a row or more.
    const stickyLine = Math.round(
      document.querySelector('header')?.getBoundingClientRect().height ?? 0,
    );

    const crossing = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            crossing.add(entry.target);
          } else {
            crossing.delete(entry.target);
          }
        }

        // Groups are in document order: the first one crossing is the topmost
        const header = groups.find((group) => crossing.has(group))?.dataset.header;
        if (!header || !byHeader.has(header)) return;

        // While a jump's flight is live, only its own target confirms it —
        // stale reports of other landings flicker nothing
        const flight = jumpFlightRef.current;
        if (
          flight != null &&
          performance.now() - flight.at < FLIGHT_MS &&
          header !== flight.label
        ) {
          return;
        }
        jumpFlightRef.current = null;
        setActiveIndex(header);
      },
      { rootMargin: `-${stickyLine}px 0px -80% 0px` },
    );

    for (const group of byHeader.values()) {
      observer.observe(group);
    }

    return () => {
      observer.disconnect();
      groupElementsRef.current = new Map();
    };
  }, [listRef, headers]);

  const handleIndexSelect = (header: string, { focus }: { focus: boolean }) => {
    const group = groupElementsRef.current.get(header);
    if (!group) return;

    group.scrollIntoView({ behavior: 'instant', block: 'start' });
    // A keyboard jump brings focus along, so Tab continues inside the section
    if (focus) {
      group.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
    }
    // The jump owns the marker until its own landing confirms the flight
    jumpFlightRef.current = { label: header, at: performance.now() };
    setActiveIndex(header);
  };

  return (
    <IndexBar
      indexes={headers}
      activeIndex={activeIndex}
      onIndexSelect={handleIndexSelect}
    />
  );
}

/**
 * A grouped list with the floating index bar beside it: LinkList's groups,
 * plus the rail of dots that jumps between them and tracks the topmost one
 * while scrolling. One dot per group, in the order the list renders them;
 * the list scrolling live under the finger is the drag's own feedback.
 */
export default function IndexedList<const T>({
  items,
  renderItem,
  config,
}: {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  config: ListConfig<T>;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  // The groups in the order LinkList renders them: unique non-empty headers,
  // sorted by the same comparator. The bar draws one dot per entry
  const headers = useMemo(() => {
    const unique = new Set<string>();
    for (const item of items) {
      const header = config.groupBy(item);
      if (header) unique.add(header);
    }
    return [...unique].toSorted(config.sortHeaderBy);
  }, [items, config]);

  // A single group has nothing to jump between, so there is no rail — and
  // no second grid column either: a rail-less list stays centered.
  const hasRail = headers.length > 1;

  return (
    <div
      ref={listRef}
      className={cn(
        hasRail &&
          'md:grid md:grid-cols-[2.25rem_minmax(0,var(--reading-max-w))_2.25rem] md:justify-center md:gap-3',
      )}
    >
      {/* More than one group to jump between. Before the list, so keyboard
        users reach it without tabbing through every row */}
      {hasRail && <ListIndexBar listRef={listRef} headers={headers} />}
      <LinkList
        items={items}
        renderItem={renderItem}
        config={config}
        className={cn(hasRail && 'md:col-start-2 md:row-start-1')}
      />
    </div>
  );
}
