'use client';

import { useSyncExternalStore } from 'react';
import IndexBar from '#/components/IndexBar';
import type { ActiveLabelStore } from './activeLabelStore';
import { getServerActiveLabel } from './activeLabelStore';

/**
 * Isolated index-bar state as a sibling of GroupedVirtuoso so active-dot
 * changes during scrolling or drag scrubbing never re-render the virtualized
 * list.
 */
export default function VirtuosoIndexBar({
  indexes,
  activeLabelStore,
  onIndexSelect,
}: {
  indexes: string[];
  activeLabelStore: ActiveLabelStore;
  onIndexSelect: (label: string, options: { focus: boolean }) => void;
}) {
  const activeIndex = useSyncExternalStore(
    activeLabelStore.subscribe,
    activeLabelStore.get,
    getServerActiveLabel,
  );

  return (
    <IndexBar
      indexes={indexes}
      activeIndex={activeIndex}
      onIndexSelect={onIndexSelect}
      ariaLabel="Alphabet index"
    />
  );
}
