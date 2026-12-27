import { cn } from 'cn';

/**
 * The hairline colour of a branch's rail and arms — the same hairline the
 * hierarchy boxes carry, so a connector reads as part of the tree it joins.
 */
const treeHairline = 'bg-primary/40';

/** The height of a branch's arm: the centre line of a row's first text line. */
const armOffset = 'top-[1.125rem]';

/**
 * A hierarchy node's box: a rounded hairline frame. An anchor node — the one
 * a branch hangs from, or the category the page is about — takes the tinted
 * frame; an ordinary node the quiet one.
 */
export function treeBoxClass(emphasis: 'anchor' | 'quiet'): string {
  return cn(
    'min-w-0 rounded-lg border px-3 py-2 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    emphasis === 'anchor'
      ? 'border-primary/40 bg-primary/8 hover:border-primary/65 hover:bg-primary/14'
      : 'border-border/70 hover:border-primary/40 hover:bg-muted',
  );
}

/**
 * A branch of hierarchy rows hanging under its parent node: a hairline rail
 * down the left, every row branching off it with a T arm, the branch's last
 * row closing the rail with an L elbow.
 */
export function TreeBranch({
  label,
  className,
  children,
}: {
  /** The branch's accessible name ("Direct subcategories"). */
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <ul aria-label={label} className={cn('flex flex-col', className)}>
      {children}
    </ul>
  );
}

/**
 * One row of a branch: the rail and its arm in the gutter, the row's content
 * inset past them. The last row's rail stops at the arm, bending the T into
 * an L.
 */
export function TreeBranchRow({
  last,
  className,
  children,
}: {
  /** Whether the row closes its branch: its rail ends at the arm (an L
   * elbow) instead of running on to the next row (a T). */
  last: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <li className={cn('relative pl-2.5', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0 left-0 w-px',
          treeHairline,
          // The rail runs the whole row (its own subtree included) to the
          // next sibling; the branch's last row stops at the arm's height.
          last ? 'h-[1.125rem]' : 'bottom-0',
        )}
      />
      <span
        aria-hidden="true"
        className={cn('absolute left-0 h-px w-2.5', treeHairline, armOffset)}
      />
      {children}
    </li>
  );
}
