import { cn } from 'cn';

/** The three box emphases a hierarchy node can take. */
const emphasisClass = {
  /** The category a page is about: the brightest frame and fill. */
  current: 'border-primary/70 bg-primary/14',
  /** A node a branch hangs from: a tinted frame. */
  anchor: 'border-primary/40 bg-primary/8 hover:border-primary/65 hover:bg-primary/14',
  /** An ordinary node: a quiet frame over the glass lift every surface block
   * carries, so a box reads off the page without a panel behind it. */
  quiet: 'border-border/70 bg-white/5 hover:border-primary/40 hover:bg-muted',
} as const;

/**
 * A hierarchy node's box: a rounded hairline frame carrying its emphasis — the
 * current category, a node a branch hangs from, or an ordinary node.
 */
export function treeBoxClass(emphasis: keyof typeof emphasisClass): string {
  return cn(
    'min-w-0 rounded-lg border px-3 py-2 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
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
