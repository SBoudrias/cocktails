import { cn } from 'cn';

/**
 * The three box emphases a hierarchy node can take. Every box sits on the
 * moonlit glass the cards and list blocks wear (`--card`), so its label reads
 * wherever it lands — including the last box of a taxonomy list, which sits
 * where the beach scene starts and whose bright moon and palms showed through
 * the bare 5% white lift the boxes used to carry.
 *
 * The emphasis is a wash of the primary laid over that glass as the box's
 * background image, so the fill underneath stays whole (a `bg-primary/…`
 * would replace the fill rather than tint it): none for a quiet node, a light
 * wash for an anchor, the deepest for the current category.
 */
const emphasisClass = {
  /** The category a page is about: the brightest frame and the deepest wash. */
  current: 'border-primary/70 from-primary/16 to-primary/16',
  /** A node a branch hangs from: a tinted frame. */
  anchor:
    'border-primary/40 from-primary/8 to-primary/8 hover:border-primary/65 hover:from-primary/14 hover:to-primary/14',
  /** An ordinary node: a quiet frame over the glass fill. */
  quiet:
    'border-border/70 from-transparent to-transparent hover:border-primary/40 hover:from-primary/8 hover:to-primary/8',
} as const;

/**
 * A hierarchy node's box: a rounded hairline frame over the glass fill,
 * carrying its emphasis — the current category, a node a branch hangs from,
 * or an ordinary node.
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
