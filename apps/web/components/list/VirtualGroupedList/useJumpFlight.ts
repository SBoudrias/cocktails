'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { MarkerEvent, MarkerState } from './markerMachine';
import { initialMarkerState, step } from './markerMachine';
import { onAnyUserInput } from './onAnyUserInput';

/**
 * The marker's rules live in markerMachine: this hook is the shell that feeds
 * them. The state sits in one ref, the machine's next check in one timer set
 * from `wakeAt`, and the only clock it reads is the scroller's own — a scroll
 * during a flight is travel, not rest, so the last scroll's time is a plain
 * ref write that costs nothing per frame.
 */
export function useJumpFlight({
  notifyActiveLabel,
  groupLabelsRef,
}: {
  notifyActiveLabel: (label: string | undefined) => void;
  groupLabelsRef: { current: string[] };
}) {
  const stateRef = useRef<MarkerState>(initialMarkerState);
  const timerRef = useRef<number | null>(null);
  const lastScrollAtRef = useRef(0);
  // The sticky slot's current-group reader, registered by StickyTopItemList:
  // at the end of a flight it says where the list really stopped.
  const topGroupReaderRef = useRef<(() => number | undefined) | null>(null);

  // Every event runs through here: the machine answers, its paint reaches the
  // index bar, and the wake it asks for replaces the one pending timer.
  const dispatch = useCallback(
    function dispatchEvent(event: MarkerEvent) {
      const { state, paint, wakeAt } = step(stateRef.current, event);
      stateRef.current = state;
      if (paint != null) notifyActiveLabel(groupLabelsRef.current[paint]);
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (wakeAt == null) return;
      timerRef.current = window.setTimeout(
        () => {
          dispatchEvent({
            kind: 'tick',
            now: performance.now(),
            lastScrollAt: lastScrollAtRef.current,
            slotGroup: topGroupReaderRef.current?.(),
          });
        },
        Math.max(wakeAt - performance.now(), 0),
      );
    },
    [groupLabelsRef, notifyActiveLabel],
  );

  useEffect(() => {
    const onScroll = () => {
      lastScrollAtRef.current = performance.now();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The user's hand on the list ends any flight at once and quietly.
  useEffect(() => onAnyUserInput(() => dispatch({ kind: 'userInput' })), [dispatch]);

  useEffect(
    () => () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const registerTopGroupReader = useCallback((read: () => number | undefined) => {
    topGroupReaderRef.current = read;
  }, []);

  const openFlight = useCallback(
    (groupIndex: number) =>
      dispatch({ kind: 'jump', groupIndex, now: performance.now() }),
    [dispatch],
  );

  const onActiveGroupChange = useCallback(
    (groupIndex: number) =>
      dispatch({ kind: 'report', groupIndex, now: performance.now() }),
    [dispatch],
  );

  return { openFlight, registerTopGroupReader, onActiveGroupChange };
}
