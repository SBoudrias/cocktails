'use client';

import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import IndexBar from '#/components/IndexBar';
import type { IndexBarPlacement, IndexBarVariant } from '#/components/IndexBar';
import { LinkList } from '#/components/list/LinkList';
import { ALPHABET } from '#/modules/lists/alphabet';
import type { ListConfig } from '#/modules/lists/type';

const identity = (header: string) => header;

function getGroups(list: HTMLElement | null) {
  return [...(list?.querySelectorAll<HTMLElement>('[data-header]') ?? [])];
}

/**
 * A grouped list with the floating index bar beside it: LinkList's groups,
 * plus the rail that jumps between them and tracks the topmost one while
 * scrolling.
 *
 * The bar's index domain comes from the config: its `indexes` (chapter
 * numbers) or the alphabet; the markers are letters for label domains,
 * dots or lines otherwise (`indexVariant`).
 */
export default function IndexedList<const T>({
  items,
  renderItem,
  config,
  placement = 'overlay',
}: {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  config: ListConfig<T>;
  /** How the bar sits: floating over the rows, or in a reserved gutter. */
  placement?: IndexBarPlacement;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<string | undefined>(undefined);

  const variant: IndexBarVariant = config.indexVariant ?? 'letters';

  // Index -> first group header under it. Its keys are the indexes with
  // content; chapter mode also uses it to label numbers with chapter names.
  // Memoized: the effect below re-observes the groups when it changes
  const headerByIndex = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const header = config.groupBy(item);
      const index = (config.groupByIndex ?? identity)(header);
      if (!map.has(index)) map.set(index, header);
    }
    return map;
  }, [items, config]);

  // No groups to jump between: the plain list, no bar (checked after the
  // hooks above; the effect observes nothing on an empty list)
  const hasGroups = headerByIndex.size > 0;

  // The bar's domain: the config's `indexes` (letters, chapter numbers), or
  // — for a marker variant with no label domain (days, cities) — one marker
  // per group, in the same order the list sorts its headers
  const indexes =
    config.indexes ??
    (variant === 'letters'
      ? ALPHABET
      : [...headerByIndex.keys()].toSorted(config.sortHeaderBy));

  const ariaLabel =
    config.indexAriaLabel ??
    (config.groupByIndex
      ? 'Chapter index'
      : variant === 'letters'
        ? 'Alphabet index'
        : 'Group index');

  // Track the topmost group crossing a band near the top of the viewport.
  // Observing whole groups (not their headers) keeps the active index right
  // while scrolling up through a long group, when no header is in the band
  useEffect(() => {
    const groups = getGroups(listRef.current);
    const crossing = new Set<Element>();

    // The header -> index flip of the map above: a group's data-header
    // resolves to the index it sits under
    const indexByHeader = new Map(
      [...headerByIndex].map(([index, header]) => [header, index]),
    );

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
        const index = header ? indexByHeader.get(header) : undefined;
        if (index) setActiveIndex(index);
      },
      { rootMargin: '-10% 0px -80% 0px' },
    );

    for (const group of groups) {
      observer.observe(group);
    }

    return () => observer.disconnect();
    // The memoized map changes when the items do, which is when the groups
    // in the DOM change and the observer must re-run
  }, [headerByIndex]);

  const handleIndexSelect = (index: string, { focus }: { focus: boolean }) => {
    const header = headerByIndex.get(index);
    const group = getGroups(listRef.current).find(
      (element) => element.dataset.header === header,
    );
    if (!group) return;

    group.scrollIntoView({ behavior: 'instant', block: 'start' });
    // A keyboard jump brings focus along, so Tab continues inside the section
    if (focus) {
      group.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
    }
    setActiveIndex(index);
  };

  return (
    // Inline placement reserves a gutter for the bar (the list gives up its
    // rail width); overlay floats above the rows
    <div
      ref={listRef}
      className={cn(placement === 'inline' && hasGroups && 'flex gap-2')}
    >
      {/* Before the list, so keyboard users reach it without tabbing
        through every row */}
      {hasGroups && (
        <IndexBar
          indexes={indexes}
          activeIndex={activeIndex}
          availableIndexes={new Set(headerByIndex.keys())}
          onIndexSelect={handleIndexSelect}
          indexInfo={
            config.groupByIndex ? (index) => headerByIndex.get(index) : undefined
          }
          ariaLabel={ariaLabel}
          variant={variant}
          placement={placement}
        />
      )}
      <div className="min-w-0 flex-1">
        <LinkList items={items} renderItem={renderItem} config={config} />
      </div>
    </div>
  );
}
