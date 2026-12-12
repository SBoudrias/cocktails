export type ListConfig<T> = {
  groupBy: (item: T) => string;
  sortItemBy: (itemA: T, itemB: T) => number;
  sortHeaderBy: (headerA: string, headerB: string) => number;
  /**
   * Ordered index domain shown in the floating index bar. Defaults to `#` +
   * A-Z. Chapter grouping uses chapter numbers (`01`..`N`).
   */
  indexes?: string[];
  /**
   * Maps a group header to the index it appears under in the bar.
   * Defaults to the header itself (alphabetical grouping).
   */
  groupByIndex?: (header: string) => string;
  /**
   * The marker the index bar draws for one index: its label (letters,
   * chapter numbers), or a position marker (dots, lines) when the domain
   * doesn't read as labels. Defaults to 'letters'.
   */
  indexVariant?: 'letters' | 'dots' | 'lines';
  /** The index bar nav's accessible name; defaults by variant (e.g.
   * 'Alphabet index', 'Chapter index', 'Group index'). */
  indexAriaLabel?: string;
};
