'use client';

import { useCallback, useEffect, useRef } from 'react';
import { onAnyUserInput } from './onAnyUserInput';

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
 * A rail jump's "flight", from the jump's start to the scroller's rest:
 * while it is live, the jump owns the index bar's marker (see the flight
 * constants above for why it ends on stillness, not a clock). The hook
 * exposes the observer-side gate (`onActiveGroupChange`), the sticky
 * slot's reader registration, and `openFlight` for the rail's jumps.
 */
export function useJumpFlight({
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
