'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import IndexBar from '#/components/IndexBar';
import { LinkList } from '#/components/list/LinkList';
import type { ListConfig } from '#/modules/lists/type';

function getGroups(list: HTMLElement | null) {
  return [...(list?.querySelectorAll<HTMLElement>('[data-header]') ?? [])];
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
  const [activeIndex, setActiveIndex] = useState<string | undefined>(undefined);

  // The groups in the order LinkList renders them: unique headers, sorted
  // by the same comparator. The bar draws one dot per entry
  const headers = useMemo(() => {
    const unique = new Set(items.map(config.groupBy));
    return [...unique].toSorted(config.sortHeaderBy);
  }, [items, config]);

  // Track the topmost group crossing a band near the top of the viewport.
  // Observing whole groups (not their headers) keeps the active dot right
  // while scrolling up through a long group, when no header is in the band
  useEffect(() => {
    const groups = getGroups(listRef.current);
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

        // Groups are in document order: the first one crossing is the
        // topmost. The domain check keeps a group the config no longer
        // maps to from lingering as active mid-render
        const header = groups.find((group) => crossing.has(group))?.dataset.header;
        if (header && headers.includes(header)) setActiveIndex(header);
      },
      { rootMargin: '-10% 0px -80% 0px' },
    );

    for (const group of groups) {
      observer.observe(group);
    }

    return () => observer.disconnect();
    // The memoized headers change when the groups in the DOM change, which
    // is when the observer must re-run
  }, [headers]);

  const handleIndexSelect = (header: string, { focus }: { focus: boolean }) => {
    const group = getGroups(listRef.current).find(
      (element) => element.dataset.header === header,
    );
    if (!group) return;

    group.scrollIntoView({ behavior: 'instant', block: 'start' });
    // A keyboard jump brings focus along, so Tab continues inside the section
    if (focus) {
      group.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true });
    }
    setActiveIndex(header);
  };

  return (
    <div ref={listRef}>
      {/* More than one group to jump between. Before the list, so keyboard
        users reach it without tabbing through every row */}
      {headers.length > 1 && (
        <IndexBar
          indexes={headers}
          activeIndex={activeIndex}
          onIndexSelect={handleIndexSelect}
        />
      )}
      <LinkList items={items} renderItem={renderItem} config={config} />
    </div>
  );
}
