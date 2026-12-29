import type { StateSnapshot } from 'react-virtuoso';

/**
 * Where each list was when the user left it, for a soft navigation back:
 * react-virtuoso's snapshot (measured sizes and scroll), and the topmost
 * visible row with its viewport position, which corrects what the snapshot
 * misses down to the pixel. Module state, so it outlives the unmount.
 */
export const positions = new Map<
  string,
  { state: StateSnapshot; href: string; top: number; scrolledPast: boolean }
>();
