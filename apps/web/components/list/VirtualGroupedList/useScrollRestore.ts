'use client';

import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GroupedVirtuosoHandle, StateSnapshot } from 'react-virtuoso';
import { onAnyUserInput } from './onAnyUserInput';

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
 * While the restored list settles (measurements, rows swapping in), the anchor
 * correction keeps running for at most this long after mount.
 */
const RESTORE_SETTLE_MS = 1500;

/**
 * A grouped list's scroll position across a soft navigation: the saved
 * snapshot goes back to virtuoso, the anchor row is held at its old viewport
 * position while the list settles, and a click on a row saves where the list
 * was before the link navigates away.
 */
export function useScrollRestore({
  pathname,
  listRef,
  virtuosoRef,
}: {
  pathname: string;
  listRef: RefObject<HTMLDivElement | null>;
  virtuosoRef: RefObject<GroupedVirtuosoHandle | null>;
}) {
  const [restore] = useState(() => positions.get(pathname));
  const mountedAtRef = useRef(0);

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
      virtuosoRef.current?.getState((state) => {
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
  }, [pathname, listRef, virtuosoRef]);

  // Only until the user scrolls: their first touch, wheel, or key wins, the
  // position is theirs, and the restore never fights the finger again. The
  // flag lives on the saved entry, so a remount stays stood down; only a
  // fresh row click, saving a new position, re-arms it.
  useEffect(() => {
    if (restore == null) return;
    return onAnyUserInput(() => {
      restore.scrolledPast = true;
    });
  }, [restore]);

  /** Keeps the anchor row at its saved viewport position as the list settles. */
  const keepAnchor = useCallback(() => {
    if (restore == null) return;
    if (restore.scrolledPast) return;
    if (mountedAtRef.current === 0) mountedAtRef.current = performance.now();
    if (performance.now() - mountedAtRef.current > RESTORE_SETTLE_MS) return;
    const link = document.querySelector(`[data-item-index] a[href="${restore.href}"]`);
    if (link == null) return;
    const delta = Math.round(link.getBoundingClientRect().top - restore.top);
    if (delta !== 0) window.scrollBy(0, delta);
  }, [restore]);

  return { restoreStateFrom: restore?.state, keepAnchor };
}

function getAppBarHeight() {
  return document.querySelector('header')?.getBoundingClientRect().height ?? 0;
}
