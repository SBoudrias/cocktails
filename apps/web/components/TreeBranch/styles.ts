import { cn } from 'cn';

/** The three box emphases a hierarchy node can take. */
const emphasisClass = {
  /** The category a page is about: the brightest frame and fill. */
  current: 'border-primary/70 bg-primary/14',
  /** A node a branch hangs from: a tinted frame. */
  anchor: 'border-primary/40 bg-primary/8 hover:border-primary/65 hover:bg-primary/14',
  /** An ordinary node: a quiet frame. */
  quiet: 'border-border/70 hover:border-primary/40 hover:bg-muted',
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
 * A hierarchy node's bottle count: one pill in every view, so a count never
 * reads as part of the name beside it. A node holding no bottle steps back.
 */
export function treeCountClass(muted = false): string {
  return cn(
    'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs tabular-nums',
    muted
      ? 'border-border text-muted-foreground/50'
      : 'border-primary/35 bg-primary/14 font-medium text-(--primary-light)',
  );
}
