'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ContextProp,
  GroupedVirtuosoHandle,
  StateSnapshot,
  TopItemListProps,
} from 'react-virtuoso';
import { GroupedVirtuoso } from 'react-virtuoso';
import IndexBar from '#/components/IndexBar';
import { ListSubheader } from '#/components/ui/list';
import { useStuck } from '#/hooks/useStuck';
import { stuckGlass } from '#/modules/stuckGlass';

type VirtuosoContext = {
  onActiveGroupChange: (groupIndex: number) => void;
};

/** How long a rail jump's flight holds the marker before an unconfirmed
 * one expires and the observer's truth paints again. Long enough for a
 * far scrollToIndex to travel on estimates and land measured (several
 * frames), short enough that the marker never lingers on a missed jump. */
const FLIGHT_MS = 500;

/**
 * Where each list was when the user left it, for a soft navigation back:
 * react-virtuoso's snapshot (measured sizes and scroll), and the topmost
 * visible row with its viewport position, which corrects what the snapshot
 * misses down to the pixel. Module state, so it outlives the unmount.
 */
const positions = new Map<
  string,
  { state: StateSnapshot; href: string; top: number; scrolledPast: boolean }
>();

// The fixed app bar covers the top of the window: this wrapper is the sticky
// element — it carries the app bar's height as its top offset (per
// orientation and breakpoint) and, once rows slide beneath it, the moonlit
// glass that keeps them from bleeding through. It also reports whichever group
// virtuoso pins at the top so the index bar tracks the visible header (not
// rangeChanged's startIndex, which leads by the 800px overscan buffer).
function StickyTopItemList({
  children,
  style,
  context,
}: TopItemListProps & ContextProp<VirtuosoContext>) {
  const ref = useRef<HTMLDivElement>(null);
  const onActiveGroupChangeRef = useRef(context?.onActiveGroupChange);
  useEffect(() => {
    onActiveGroupChangeRef.current = context?.onActiveGroupChange;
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

    const reportTopGroup = () => {
      const raw = el.querySelector('[data-item-index]')?.getAttribute('data-item-index');
      if (raw == null) return;
      const groupIndex = Number(raw);
      if (Number.isInteger(groupIndex)) {
        onActiveGroupChangeRef.current?.(groupIndex);
      }
    };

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
      className="sticky z-1"
      style={{ ...style, top: 'var(--app-bar-height)', ...(stuck ? stuckGlass : null) }}
    >
      {children}
    </div>
  );
}

const virtuosoComponents = { TopItemList: StickyTopItemList };

/**
 * Isolated index-bar state as a sibling of GroupedVirtuoso so active-dot
 * changes during scrolling or drag scrubbing never re-render the virtualized
 * list.
 */
function VirtuosoIndexBar({
  indexes,
  subscribe,
  onIndexSelect,
}: {
  indexes: string[];
  subscribe: (listener: (label: string | undefined) => void) => () => void;
  onIndexSelect: (label: string, options: { focus: boolean }) => void;
}) {
  const [activeIndex, setActiveIndex] = useState<string | undefined>(undefined);

  useEffect(() => subscribe(setActiveIndex), [subscribe]);

  return (
    <IndexBar
      indexes={indexes}
      activeIndex={activeIndex}
      onIndexSelect={onIndexSelect}
      ariaLabel="Alphabet index"
    />
  );
}

// Same footprint as a two-line link row, until the row's data loads.
const placeholder = (
  <li className="flex w-full items-center border-b px-4 py-3 text-base">
    <span className="flex flex-1 flex-col gap-1">
      <span className="leading-[1.5]">…</span>
      <span className="text-xs leading-[1.35] text-muted-foreground">…</span>
    </span>
  </li>
);

/**
 * A long list grouped under sticky headers, rendered with react-virtuoso
 * against the window scroll: only the rows near the viewport are in the DOM.
 *
 * `groups` gives the shape of the whole list up front, so its full height
 * exists from the first render and rows loading later never move the page.
 * `items` holds the rows in list order; it may be shorter than the list (rows
 * still loading render as placeholders), and the first `items` are rendered
 * in the static HTML.
 */
export default function VirtualGroupedList<const T extends { href: string }>({
  groups,
  items,
  renderItem,
}: {
  groups: { label: string; count: number }[];
  items: T[];
  renderItem: (item: T) => ReactNode;
}) {
  const pathname = usePathname();
  const ref = useRef<GroupedVirtuosoHandle>(null);
  const [restore] = useState(() => positions.get(pathname));
  const mountedAt = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingFocusHrefRef = useRef<string | null>(null);

  const { groupCounts, groupStarts, groupLabels, groupIndexByLabel, totalCount } =
    useMemo(() => {
      const counts: number[] = [];
      const starts: number[] = [];
      const labels: string[] = [];
      const indexByLabel = new Map<string, number>();
      let offset = 0;

      for (const [index, group] of groups.entries()) {
        counts.push(group.count);
        starts.push(offset);
        labels.push(group.label);
        indexByLabel.set(group.label, index);
        offset += group.count;
      }

      return {
        groupCounts: counts,
        groupStarts: starts,
        groupLabels: labels,
        groupIndexByLabel: indexByLabel,
        totalCount: offset,
      };
    }, [groups]);

  // Push active-group updates straight to VirtuosoIndexBar without re-rendering
  // this component or GroupedVirtuoso.
  const activeListenerRef = useRef<((label: string | undefined) => void) | null>(null);
  const lastActiveLabelRef = useRef<string | undefined>(undefined);
  const groupLabelsRef = useRef(groupLabels);
  useEffect(() => {
    groupLabelsRef.current = groupLabels;
  }, [groupLabels]);

  // While a rail jump's flight is live, the jump owns the marker: virtuoso
  // first travels a far scrollToIndex on size estimates, and the sticky-slot
  // observer faithfully reports those landings mid-flight (an overshoot can
  // pin the list's very bottom for a frame). Reports that don't match the
  // jump's target are dropped while the flight is live; a matching report
  // confirms it and hands the marker back. An unconfirmed flight expires.
  const jumpFlightRef = useRef<{ label: string; at: number } | null>(null);

  const notifyActiveLabel = useCallback((label: string | undefined) => {
    lastActiveLabelRef.current = label;
    activeListenerRef.current?.(label);
  }, []);

  const subscribeActiveLabel = useCallback(
    (listener: (label: string | undefined) => void) => {
      activeListenerRef.current = listener;
      if (lastActiveLabelRef.current !== undefined) {
        listener(lastActiveLabelRef.current);
      }
      return () => {
        if (activeListenerRef.current === listener) {
          activeListenerRef.current = null;
        }
      };
    },
    [],
  );

  const virtuosoContext = useMemo<VirtuosoContext>(
    () => ({
      onActiveGroupChange: (groupIndex) => {
        const label = groupLabelsRef.current[groupIndex];
        // While a rail jump's flight is live, only its own target confirms
        // it — mid-flight landings (estimate overshoots, stale reports)
        // flicker nothing. Confirmation hands the marker back.
        const flight = jumpFlightRef.current;
        if (flight != null && label !== flight.label) {
          if (performance.now() - flight.at < FLIGHT_MS) return;
          jumpFlightRef.current = null;
        } else if (flight != null) {
          jumpFlightRef.current = null;
        }
        notifyActiveLabel(label);
      },
    }),
    [notifyActiveLabel],
  );

  // Save the position right before a click on a row navigates away (a
  // capture listener runs before the link's own navigation).
  useEffect(() => {
    const list = listRef.current;
    if (list == null) return;

    const savePosition = () => {
      const anchor = [...list.querySelectorAll<HTMLElement>('[data-item-index] a[href]')]
        .map((link) => ({
          href: link.getAttribute('href'),
          top: link.getBoundingClientRect().top,
        }))
        .find((link) => link.top > getAppBarHeight());
      ref.current?.getState((state) => {
        if (anchor?.href) {
          positions.set(pathname, {
            state,
            href: anchor.href,
            top: anchor.top,
            scrolledPast: false,
          });
        }
      });
    };

    list.addEventListener('click', savePosition, { capture: true });
    return () => list.removeEventListener('click', savePosition, { capture: true });
  }, [pathname]);

  const focusLinkByHref = (href: string) => {
    const link = listRef.current?.querySelector<HTMLElement>(
      `[data-item-index] a[href="${CSS.escape(href)}"]`,
    );
    if (link == null) return false;
    link.focus({ preventScroll: true });
    return true;
  };

  // While the restored list settles (measurements, rows swapping in), keep
  // the anchor row where it was — but only until the user scrolls: their
  // first touch, wheel, or key wins, the position is theirs, and the
  // restore never fights the finger again (the flag lives on the saved
  // entry, so a remount stays stood down; only a fresh row click, saving a
  // new position, re-arms it). Also fulfills a deferred keyboard-jump
  // focus once virtuoso mounts the virtualized target row.
  useEffect(() => {
    if (restore == null) return;

    const yieldToUser = () => {
      restore.scrolledPast = true;
    };
    // capture: the finger lands on the list long before any inner handler
    window.addEventListener('touchstart', yieldToUser, { capture: true, passive: true });
    window.addEventListener('wheel', yieldToUser, { capture: true, passive: true });
    window.addEventListener('keydown', yieldToUser, { capture: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', yieldToUser, { capture: true });
      window.removeEventListener('wheel', yieldToUser, { capture: true });
      window.removeEventListener('keydown', yieldToUser, { capture: true });
    };
  }, [restore]);

  const handleItemsRendered = () => {
    const pendingHref = pendingFocusHrefRef.current;
    if (pendingHref != null && focusLinkByHref(pendingHref)) {
      pendingFocusHrefRef.current = null;
    }

    if (restore == null) return;
    if (restore.scrolledPast) return;
    if (mountedAt.current === 0) mountedAt.current = performance.now();
    if (performance.now() - mountedAt.current > 1500) return;
    const link = document.querySelector(`[data-item-index] a[href="${restore.href}"]`);
    if (link == null) return;
    const delta = Math.round(link.getBoundingClientRect().top - restore.top);
    if (delta !== 0) window.scrollBy(0, delta);
  };

  const handleIndexSelect = (label: string, { focus }: { focus: boolean }) => {
    const groupIndex = groupIndexByLabel.get(label);
    if (groupIndex == null) return;

    ref.current?.scrollToIndex({ groupIndex, align: 'start' });
    // The jump owns the marker until its own landing confirms the flight
    jumpFlightRef.current = { label, at: performance.now() };
    notifyActiveLabel(label);

    // A keyboard jump brings focus along, so Tab continues inside the section;
    // if the target row is virtualized out of the DOM, hold it until virtuoso
    // mounts it in handleItemsRendered.
    if (focus) {
      const firstHref = items[groupStarts[groupIndex] ?? 0]?.href;
      pendingFocusHrefRef.current =
        firstHref && !focusLinkByHref(firstHref) ? firstHref : null;
    } else {
      pendingFocusHrefRef.current = null;
    }
  };

  return (
    // The bar floats beside the list (fixed to the viewport, not the flow);
    // one list around the rows and the sticky header virtuoso renders apart
    // from them.
    <>
      <VirtuosoIndexBar
        indexes={groupLabels}
        subscribe={subscribeActiveLabel}
        onIndexSelect={handleIndexSelect}
      />
      <ul ref={listRef}>
        <GroupedVirtuoso
          ref={ref}
          useWindowScroll
          context={virtuosoContext}
          groupCounts={groupCounts}
          initialItemCount={Math.min(items.length, totalCount)}
          increaseViewportBy={800}
          restoreStateFrom={restore?.state}
          itemsRendered={handleItemsRendered}
          computeItemKey={(index) => items[index]?.href ?? `placeholder-${index}`}
          components={virtuosoComponents}
          groupContent={(groupIndex) => (
            <ListSubheader role="heading" aria-level={2} className="my-0 py-4">
              {groups[groupIndex]?.label}
            </ListSubheader>
          )}
          itemContent={(index) => {
            const item = items[index];
            return <div className="surface">{item ? renderItem(item) : placeholder}</div>;
          }}
        />
      </ul>
    </>
  );
}

function getAppBarHeight() {
  return document.querySelector('header')?.getBoundingClientRect().height ?? 0;
}
