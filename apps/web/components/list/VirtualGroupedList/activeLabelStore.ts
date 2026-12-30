/**
 * The index bar's active label, held outside React: the marker paints many
 * times per scroll, and each paint must re-render the bar alone — never the
 * list beside it. One store per list, so a mount starts with no marker.
 */
export function createActiveLabelStore() {
  let label: string | undefined;
  const listeners = new Set<() => void>();

  return {
    get: () => label,
    set: (next: string | undefined) => {
      if (next === label) return;
      label = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type ActiveLabelStore = ReturnType<typeof createActiveLabelStore>;

/** The static HTML carries no marker: the list reports its group on mount. */
export function getServerActiveLabel(): string | undefined {
  return undefined;
}
