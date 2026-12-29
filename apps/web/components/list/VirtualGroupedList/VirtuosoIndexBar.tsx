'use client';

import { useEffect, useState } from 'react';
import IndexBar from '#/components/IndexBar';

/**
 * Isolated index-bar state as a sibling of GroupedVirtuoso so active-dot
 * changes during scrolling or drag scrubbing never re-render the virtualized
 * list.
 */
export default function VirtuosoIndexBar({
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
