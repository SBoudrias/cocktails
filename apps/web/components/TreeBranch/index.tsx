import { cn } from 'cn';

/**
 * The hairline color of a branch's rail and arms — the same hairline the
 * hierarchy boxes carry, so a connector reads as part of the tree it joins.
 */
const treeHairline = 'bg-primary/40';

/**
 * Where the arm meets a row: the 6px gap above the box plus the center line
 * of the box's first text line.
 */
const armOffset = 'top-6';

/**
 * A branch of hierarchy rows hanging under its parent node: a hairline rail
 * down the left, every row branching off it with a T arm, the branch's last
 * row closing the rail with an L elbow. The branch starts flush against the
 * parent box, so the rail leaves the box's bottom edge.
 */
export function TreeBranch({
  label,
  className,
  children,
}: {
  /** The branch's accessible name ("Subcategories of Apple brandy"). */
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
    <li className={cn('relative pt-1.5 pl-2.5', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0 left-0 w-px',
          treeHairline,
          // The rail runs the whole row (its own subtree included) down to
          // the next sibling; the branch's last row stops at the arm.
          last ? 'h-6' : 'bottom-0',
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
