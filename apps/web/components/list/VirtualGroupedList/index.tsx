'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GroupedVirtuosoHandle } from 'react-virtuoso';
import { GroupedVirtuoso } from 'react-virtuoso';
import { ListSubheader } from '#/components/ui/list';
import { createActiveLabelStore } from './activeLabelStore';
import { groupOutline } from './groupOutline';
import type { VirtuosoContext } from './StickyTopItemList';
import { StickyTopItemList } from './StickyTopItemList';
import { useJumpFlight } from './useJumpFlight';
import { useScrollRestore } from './useScrollRestore';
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
  const listRef = useRef<HTMLDivElement>(null);
  const pendingFocusHrefRef = useRef<string | null>(null);
  const { restoreStateFrom, keepAnchor } = useScrollRestore({
    pathname,
    listRef,
    virtuosoRef: ref,
  });

  const {
    groupCounts,
    groupStarts,
    groupLabels,
    groupIndexByLabel,
    totalCount,
    groupPositions,
    itemPositions,
    setSize,
  } = useMemo(() => groupOutline(groups), [groups]);

  // The marker's label, written by the flight's paints and read by the index
  // bar alone: an active-dot change re-renders neither this component nor
  // GroupedVirtuoso.
  const [activeLabelStore] = useState(createActiveLabelStore);
  const groupLabelsRef = useRef(groupLabels);
  useEffect(() => {
    groupLabelsRef.current = groupLabels;
  }, [groupLabels]);

  // The rail-jump flight (see useJumpFlight): while a jump travels, it owns
  // the marker; the scroller's stillness, not a clock, hands it back.
  const { openFlight, registerTopGroupReader, onActiveGroupChange } = useJumpFlight({
    notifyActiveLabel: activeLabelStore.set,
    groupLabelsRef,
  });

  const virtuosoContext = useMemo<VirtuosoContext>(
    () => ({
      registerTopGroupReader,
      onActiveGroupChange,
    }),
    [registerTopGroupReader, onActiveGroupChange],
  );

  const focusLinkByHref = (href: string) => {
    const link = listRef.current?.querySelector<HTMLElement>(
      `[data-item-index] a[href="${CSS.escape(href)}"]`,
    );
    if (link == null) return false;
    link.focus({ preventScroll: true });
    return true;
  };

  // The restore's anchor correction as the list settles, and a deferred
  // keyboard-jump focus fulfilled once virtuoso mounts the target row.
  const handleItemsRendered = () => {
    const pendingHref = pendingFocusHrefRef.current;
    if (pendingHref != null && focusLinkByHref(pendingHref)) {
      pendingFocusHrefRef.current = null;
    }
    keepAnchor();
  };

  const handleIndexSelect = (label: string, { focus }: { focus: boolean }) => {
    const groupIndex = groupIndexByLabel.get(label);
    if (groupIndex == null) return;

    ref.current?.scrollToIndex({ groupIndex, align: 'start' });
    // The jump owns the marker until the scroller stills (see openFlight),
    // which also paints the target at once
    openFlight(groupIndex);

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
      {/* On md and up the rail is docked beside the list instead of floating
          over the viewport edge: a symmetric grid holds the list's reading
          column (--reading-max-w, the width of the cards and the page's
          headers) in the middle track, with a 2.25rem track on each side —
          the rail docked in the right one, the left one its mirror so the
          list stays dead-centered on the page. Below md the rail is fixed
          and the grid never engages, so the mobile layout is the list
          alone. */}
      <div
        className={cn(
          // A one-group list draws no rail (IndexBar renders nothing), so it
          // takes no second column either: the list stays centered alone.
          groupLabels.length > 1 &&
            'md:grid md:grid-cols-[2.25rem_minmax(0,var(--reading-max-w))_2.25rem] md:justify-center md:gap-3',
        )}
      >
        <VirtuosoIndexBar
          indexes={groupLabels}
          activeLabelStore={activeLabelStore}
          onIndexSelect={handleIndexSelect}
        />
        <div role="list" ref={listRef} className="md:col-start-2 md:row-start-1">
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
            restoreStateFrom={restoreStateFrom}
            itemsRendered={handleItemsRendered}
            computeItemKey={(index) => items[index]?.href ?? `placeholder-${index}`}
            components={virtuosoComponents}
            groupContent={(groupIndex) => (
              <div
                role="listitem"
                aria-setsize={setSize}
                aria-posinset={groupPositions[groupIndex]}
              >
                <ListSubheader
                  role="heading"
                  aria-level={2}
                  className="my-0 py-4 md:my-0"
                >
                  {groups[groupIndex]?.label}
                </ListSubheader>
              </div>
            )}
            itemContent={(index, groupIndex) => {
              const item = items[index];
              // Each row is its own surface block (virtuoso puts positioning
              // wrappers between them, so a group cannot be one <ul>): on md+
              // the first row of a group closes the frame at the top and the
              // last one at the bottom, the way a ul.surface group is
              // rounded and hairlined on all four sides.
              const groupStart = groupStarts[groupIndex] ?? 0;
              const isFirst = index === groupStart;
              const isLast = index === groupStart + (groupCounts[groupIndex] ?? 0) - 1;

              return (
                <div
                  className={cn(
                    'surface md:border-x md:border-border',
                    isFirst && 'md:overflow-hidden md:rounded-t-[0.5rem] md:border-t',
                    isLast &&
                      'md:overflow-hidden md:rounded-b-[0.5rem] md:border-b md:[&>*]:border-b-0',
                  )}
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
      </div>
    </>
  );
}
