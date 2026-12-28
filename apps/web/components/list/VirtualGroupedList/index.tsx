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
  /** Registers the sticky slot's current-group reader, so the list's settle
   * timer can paint wherever the list really stopped. */
  registerTopGroupReader: (read: () => number | undefined) => void;
};

/**
 * A rail jump's "flight": while the list travels, the jump owns the marker.
 * On a list this long, virtuoso scrolls a far jump on size estimates first
 * and then re-scrolls through its retry loop (150ms-debounced hops, up to
 * 1200ms) until the measured position lands — mid-flight, the sticky slot
 * faithfully reports those landings, and an overshoot can pin the list's
 * very bottom (Z) or top (#) for a moment before the correction arrives.
 *
 * A clock cannot tell travel from rest (a slow phone's travel outlasts any
 * fixed window), so the flight ends on the scroller's stillness instead:
 * while the flight is live, reports of anything but the jump's target are
 * dropped; the target's own report paints immediately but the flight stays
 * armed. A grace window opens it (the quiet inside one hop of the retry
 * loop is not rest; the stillness window itself sits above the loop's
 * 150ms re-measure debounce plus the work of a slow frame), and while the
 * scroller scrolls, real travel outranks every clock — the stillness
 * window keeps re-arming until the list truly stops. At rest the sticky
 * slot must hold the jump's target (a far jump lands at its group's
 * start); rest off-target is ambiguous — a gap before the retry loop's
 * next hop, or a landing that clamped short — so it waits for the decision
 * deadline, which then paints wherever the list really stopped. Two
 * backstops close a flight early and quietly: the user's hand (a new
 * touch, wheel, or key means the list is theirs) and, between checks,
 * nothing — the marker freezes on the jump's label, which the observer's
 * next genuine report replaces.
 */
const FLIGHT_GRACE_MS = 500;
const FLIGHT_STILL_MS = 400;
const FLIGHT_MAX_MS = 2000;

/**
 * How long a distant group report must persist in the sticky slot before
 * it paints during ordinary scrolling (see the signature rule below).
 */
const DISTANT_REPORT_MS = 200;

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

/**
 * Capturing, passive listeners for the user's first input of each kind —
 * the handler is a pure backstop (it only reads that the input happened,
 * never preventing or handling the event itself), so capture sees the
 * finger before any inner handler and passive never blocks the scroller.
 * Returns the cleanup.
 */
function onAnyUserInput(handle: () => void): () => void {
  const listener = () => handle();
  window.addEventListener('touchstart', listener, { capture: true, passive: true });
  window.addEventListener('wheel', listener, { capture: true, passive: true });
  window.addEventListener('keydown', listener, { capture: true, passive: true });
  return () => {
    window.removeEventListener('touchstart', listener, { capture: true });
    window.removeEventListener('wheel', listener, { capture: true });
    window.removeEventListener('keydown', listener, { capture: true });
  };
}

/**
 * A rail jump's "flight", from the jump's start to the scroller's rest:
 * while it is live, the jump owns the index bar's marker (see the flight
 * constants above for why it ends on stillness, not a clock). The hook
 * exposes the observer-side gate (`onActiveGroupChange`), the sticky
 * slot's reader registration, and `openFlight` for the rail's jumps.
 */
function useJumpFlight({
  notifyActiveLabel,
  groupLabelsRef,
}: {
  notifyActiveLabel: (label: string | undefined) => void;
  groupLabelsRef: { current: string[] };
}) {
  const jumpFlightRef = useRef<{ label: string; at: number } | null>(null);
  const flightTimerRef = useRef<number | null>(null);
  const lastScrollAtRef = useRef(0);
  // The sticky slot's current-group reader, registered by StickyTopItemList:
  // at the end of a flight it says where the list really stopped.
  const topGroupReaderRef = useRef<(() => number | undefined) | null>(null);
  // The signature gate's bookkeeping (see onActiveGroupChange): the last
  // group the marker painted, and a distant report held pending
  // persistence.
  const lastPaintedGroupRef = useRef<number | null>(null);
  const distantReportRef = useRef<{ groupIndex: number; at: number } | null>(null);
  const distantTimerRef = useRef<number | null>(null);

  // Any scroll during a flight is travel, not rest — a plain ref write on
  // every scroll event, so the flight's supervision costs nothing per frame.
  useEffect(() => {
    const onScroll = () => {
      lastScrollAtRef.current = performance.now();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Every marker paint flows through here — the hook's single writer
  // discipline: it remembers the painted group and clears any pending
  // distant decision (this paint superseded it).
  const paintReport = useCallback(
    (groupIndex: number) => {
      lastPaintedGroupRef.current = groupIndex;
      if (distantTimerRef.current != null) {
        window.clearTimeout(distantTimerRef.current);
        distantTimerRef.current = null;
      }
      distantReportRef.current = null;
      notifyActiveLabel(groupLabelsRef.current[groupIndex]);
    },
    [groupLabelsRef, notifyActiveLabel],
  );

  // The flight ends here: the marker takes the sticky slot's actual truth,
  // wherever the list really stopped (usually the jump's own target).
  // `quiet`: end without painting — for the user's hand grabbing the list,
  // the sticky slot may hold a transient group, and the observer's next
  // report (their scroll finds a boundary at once) paints truth instead.
  const endFlight = useCallback(
    (quiet: boolean) => {
      if (jumpFlightRef.current == null) return;
      jumpFlightRef.current = null;
      if (flightTimerRef.current != null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      if (quiet) return;
      const groupIndex = topGroupReaderRef.current?.();
      if (groupIndex != null) paintReport(groupIndex);
    },
    [paintReport],
  );

  const openFlight = useCallback(
    (label: string, groupIndex: number) => {
      const at = performance.now();
      jumpFlightRef.current = { label, at };
      // The jump paints its own target at once (the finger's zone), through
      // the same single writer as every other paint
      paintReport(groupIndex);

      // Checks start after the grace window (the quiet inside one hop of
      // the retry loop is not rest). At rest, a far jump sits at its
      // group's start, so the sticky slot holds the jump's target — rest
      // off-target is ambiguous (a gap before the retry loop's next hop,
      // or a landing that clamped short), so it waits for the decision
      // deadline instead of painting. While the scroller is scrolling,
      // real travel outranks every clock: the flight stays armed and the
      // stillness window keeps re-arming until the list truly stops.
      const check = () => {
        flightTimerRef.current = null;
        if (jumpFlightRef.current?.at !== at) return;
        const now = performance.now();
        const stillFor = now - lastScrollAtRef.current;
        if (stillFor < FLIGHT_STILL_MS) {
          // Traveling: the next check lands at the stillness window
          flightTimerRef.current = window.setTimeout(
            check,
            Math.max(FLIGHT_STILL_MS - stillFor, 0),
          );
          return;
        }
        const settledGroupIndex = topGroupReaderRef.current?.();
        const atTarget =
          settledGroupIndex != null &&
          groupLabelsRef.current[settledGroupIndex] === label;
        if (atTarget || now - at >= FLIGHT_MAX_MS) {
          // On target, or off-target past the deadline (the landing
          // clamped short): either way the sticky slot now holds where
          // the list really stopped, and that truth may paint
          endFlight(false);
          return;
        }
        // Still, off-target, inside the deadline: wait for the decision
        flightTimerRef.current = window.setTimeout(check, at + FLIGHT_MAX_MS - now);
      };
      if (flightTimerRef.current != null) window.clearTimeout(flightTimerRef.current);
      flightTimerRef.current = window.setTimeout(check, FLIGHT_GRACE_MS);
    },
    [endFlight, groupLabelsRef, paintReport],
  );

  // The user's hand on the list ends any flight at once and quietly: the
  // scroll is theirs, and the observer answers it at the next boundary.
  useEffect(() => onAnyUserInput(() => endFlight(true)), [endFlight]);

  useEffect(
    () => () => {
      if (flightTimerRef.current != null) window.clearTimeout(flightTimerRef.current);
    },
    [],
  );

  const registerTopGroupReader = useCallback((read: () => number | undefined) => {
    topGroupReaderRef.current = read;
  }, []);

  // The sticky-slot observer's report: while a jump's flight is live, only
  // its own target paints — mid-flight landings (estimate overshoots,
  // retry hops that land elsewhere) flicker nothing. A target report does
  // NOT end the flight: the list can still be correcting when it arrives;
  // only the scroller's stillness (endFlight) hands the marker back.
  //
  // With no flight live — the free-scroll signature gate. Ordinary finger
  // scrolling crosses one group boundary at a time, so a report adjacent
  // to the last painted group is genuine; a report that LEAPS groups is
  // the signature of a mis-mapped render — momentum scrolling into
  // unmeasured territory renders on stale size estimates, and the
  // mis-mapped range pins the list's FIRST or LAST group in the sticky
  // slot for the few frames the measured correction takes (the user's
  // mid-list #/Z flicker). A leap paints only after it has persisted in
  // the slot for DISTANT_REPORT_MS: a mis-map reverts inside the window
  // (the correction replaces it), so it never satisfies persistence; a
  // genuine leap (a fling that truly crossed many groups, or truly
  // reaching the end) persists and paints, late by at most the window —
  // imperceptible while the list glides.
  const onActiveGroupChange = useCallback(
    (groupIndex: number) => {
      const label = groupLabelsRef.current[groupIndex];
      const flight = jumpFlightRef.current;
      if (flight != null && label !== flight.label) return;
      if (flight != null) {
        paintReport(groupIndex);
        return;
      }

      // Ordinary scrolling: adjacent reports paint at once; a distant
      // report is held until it persists
      const last = lastPaintedGroupRef.current;
      if (last == null || Math.abs(groupIndex - last) <= 1) {
        paintReport(groupIndex);
        return;
      }
      const pending = distantReportRef.current;
      if (pending?.groupIndex === groupIndex) return; // already held
      if (distantTimerRef.current != null) window.clearTimeout(distantTimerRef.current);
      distantReportRef.current = { groupIndex, at: performance.now() };
      distantTimerRef.current = window.setTimeout(() => {
        // Paint only if the slot still holds this group: a mis-mapped
        // leap is reverted by the measured correction inside the window
        const slot = topGroupReaderRef.current?.();
        if (slot === groupIndex) paintReport(groupIndex);
        else {
          distantReportRef.current = null;
          distantTimerRef.current = null;
        }
      }, DISTANT_REPORT_MS);
    },
    [groupLabelsRef, paintReport],
  );

  return { openFlight, registerTopGroupReader, onActiveGroupChange };
}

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
  <div className="flex w-full items-center border-b px-4 py-3 text-base">
    <span className="flex flex-1 flex-col gap-1">
      <span className="leading-[1.5]">…</span>
      <span className="text-xs leading-[1.35] text-muted-foreground">…</span>
    </span>
  </div>
);

/**
 * A long list grouped under sticky headers, rendered with react-virtuoso
 * against the window scroll: only the rows near the viewport are in the DOM.
 *
 * `groups` gives the shape of the whole list up front, so its full height
 * exists from the first render and rows loading later never move the page.
 * `items` holds the rows in list order; it may be shorter than the list (rows
 * still loading render as placeholders), and the first `items` are rendered
 * in the static HTML. `renderItem` draws a row's content without a wrapper:
 * each row sits in the surface block that is the list's listitem.
 *
 * `prerenderRows` caps how many rows the static HTML carries when every row's
 * data is already here: the first screen paints from the markup, the rest
 * mount on the client. Rows out of the DOM still count: every heading and
 * row carries `aria-setsize` and `aria-posinset`, so a reader hears the real
 * list length and position instead of only what virtuoso has mounted.
 */
export default function VirtualGroupedList<const T extends { href: string }>({
  groups,
  items,
  renderItem,
  prerenderRows,
}: {
  groups: { label: string; count: number }[];
  items: T[];
  renderItem: (item: T) => ReactNode;
  /** Rows the static HTML carries, at most. Omitted: every item in `items`. */
  prerenderRows?: number;
}) {
  const pathname = usePathname();
  const ref = useRef<GroupedVirtuosoHandle>(null);
  const [restore] = useState(() => positions.get(pathname));
  const mountedAt = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocusHrefRef = useRef<string | null>(null);

  const {
    groupCounts,
    groupStarts,
    groupLabels,
    groupIndexByLabel,
    totalCount,
    groupPositions,
    itemPositions,
    setSize,
  } = useMemo(() => {
    const counts: number[] = [];
    const starts: number[] = [];
    const labels: string[] = [];
    const indexByLabel = new Map<string, number>();
    // The list's flat outline as assistive tech counts it: a heading and its
    // rows each take one position, so a row knows where it sits even when the
    // rows between are not in the DOM.
    const headingPositions: number[] = [];
    const rowPositions: number[] = [];
    let offset = 0;

    for (const [index, group] of groups.entries()) {
      counts.push(group.count);
      starts.push(offset);
      labels.push(group.label);
      indexByLabel.set(group.label, index);
      headingPositions.push(offset + index + 1);
      for (let row = 0; row < group.count; row += 1) {
        rowPositions.push(offset + index + row + 2);
      }
      offset += group.count;
    }

    return {
      groupCounts: counts,
      groupStarts: starts,
      groupLabels: labels,
      groupIndexByLabel: indexByLabel,
      totalCount: offset,
      groupPositions: headingPositions,
      itemPositions: rowPositions,
      setSize: offset + groups.length,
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

  const notifyActiveLabel = useCallback((label: string | undefined) => {
    lastActiveLabelRef.current = label;
    activeListenerRef.current?.(label);
  }, []);

  // The rail-jump flight (see useJumpFlight): while a jump travels, it owns
  // the marker; the scroller's stillness, not a clock, hands it back.
  const { openFlight, registerTopGroupReader, onActiveGroupChange } = useJumpFlight({
    notifyActiveLabel,
    groupLabelsRef,
  });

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
      registerTopGroupReader,
      onActiveGroupChange,
    }),
    [registerTopGroupReader, onActiveGroupChange],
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
    // the flag lives on the saved entry, so a remount stays stood down;
    // only a fresh row click, saving a new position, re-arms it
    return onAnyUserInput(() => {
      restore.scrolledPast = true;
    });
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
    // The jump owns the marker until the scroller stills (see openFlight),
    // which also paints the target at once
    openFlight(label, groupIndex);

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
    //
    // The list is a `role="list"` div, not a `<ul>`: virtuoso puts its
    // positioning wrappers between the container and every row, which no
    // `<ul>` may hold (it failed the list / listitem audits). Its items say
    // so themselves with `role="listitem"` — each row's surface block and
    // each letter heading — so a reader still hears one list whose items
    // are the letters and the recipes under them. The tags cannot come
    // back: a plain `<li>` there fails the listitem audit (its parent is a
    // wrapper, not a list) and `<li role="listitem">` is the redundant-role
    // lint error.
    <>
      <VirtuosoIndexBar
        indexes={groupLabels}
        subscribe={subscribeActiveLabel}
        onIndexSelect={handleIndexSelect}
      />
      <div role="list" ref={listRef}>
        <GroupedVirtuoso
          ref={ref}
          useWindowScroll
          context={virtuosoContext}
          groupCounts={groupCounts}
          initialItemCount={Math.min(
            items.length,
            totalCount,
            prerenderRows ?? totalCount,
          )}
          increaseViewportBy={800}
          restoreStateFrom={restore?.state}
          itemsRendered={handleItemsRendered}
          computeItemKey={(index) => items[index]?.href ?? `placeholder-${index}`}
          components={virtuosoComponents}
          groupContent={(groupIndex) => (
            <div
              role="listitem"
              aria-setsize={setSize}
              aria-posinset={groupPositions[groupIndex]}
            >
              <ListSubheader role="heading" aria-level={2} className="my-0 py-4">
                {groups[groupIndex]?.label}
              </ListSubheader>
            </div>
          )}
          itemContent={(index) => {
            const item = items[index];
            return (
              <div
                className="surface"
                role="listitem"
                aria-setsize={setSize}
                aria-posinset={itemPositions[index]}
              >
                {item ? renderItem(item) : placeholder}
              </div>
            );
          }}
        />
      </div>
    </>
  );
}

function getAppBarHeight() {
  return document.querySelector('header')?.getBoundingClientRect().height ?? 0;
}
