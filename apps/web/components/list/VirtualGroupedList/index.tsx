'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GroupedVirtuosoHandle } from 'react-virtuoso';
import { GroupedVirtuoso } from 'react-virtuoso';
import { ListSubheader } from '#/components/ui/list';
import { onAnyUserInput } from './onAnyUserInput';
import { positions } from './positions';
import type { VirtuosoContext } from './StickyTopItemList';
import { StickyTopItemList } from './StickyTopItemList';
import { useJumpFlight } from './useJumpFlight';
import VirtuosoIndexBar from './VirtuosoIndexBar';

// Virtuoso's `components` prop: the list's sticky top slot.
const virtuosoComponents = { TopItemList: StickyTopItemList };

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
