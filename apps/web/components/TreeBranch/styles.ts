import { cn } from 'cn';

// The wash overlays an opaque glass fill so the beach scene cannot wash out
// labels. Only the category a page is about, and the rows of the taxonomy the
// reader reads that spirit in, get a persistent highlight.
const emphasisClass = {
  /** The category a page is about: the brightest frame and the deepest wash. */
  current: 'border-primary/70 from-primary/16 to-primary/16',
  /** A row of the reader's preferred taxonomy: a gold frame and wash, one
   * step quieter than the current category's. */
  preferred:
    'border-secondary/40 from-secondary/8 to-secondary/8 hover:border-secondary/65 hover:from-secondary/14 hover:to-secondary/14',
  /** An ordinary node: a quiet frame over the glass fill. */
  quiet:
    'border-border/70 from-transparent to-transparent hover:border-primary/40 hover:from-primary/8 hover:to-primary/8',
} as const;

/**
 * A hierarchy node's box: a rounded hairline frame over the glass fill,
 * carrying its emphasis — the current category, a row of the reader's
 * preferred taxonomy, or an ordinary node.
 */
export function treeBoxClass(emphasis: keyof typeof emphasisClass): string {
  return cn(
    'min-w-0 rounded-lg border bg-card bg-linear-to-b px-3 py-2 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    emphasisClass[emphasis],
  );
}

/**
 * A hierarchy node's bottle count: plain tabular text in every view, held on
 * its own edge so a long wrapped name never runs into it. A node holding no
 * bottle steps back.
 */
export function treeCountClass(muted = false): string {
  return cn(
    'shrink-0 text-right tabular-nums',
    muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
  );
}
