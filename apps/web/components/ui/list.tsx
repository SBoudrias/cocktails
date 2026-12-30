// The app's grouped lists: a muted header above a card-colored block of
// rows split by dividers (the rows sit in plain <ul>s at the call sites).
import { cn } from 'cn';

// The ul the app's grouped lists render: vertical margin around the
// surface block of rows so adjacent blocks (cards, lists, subheaders)
// collapse their vertical rhythm instead of stacking paddings. Extra
// classes (mt-4, mt-2 mb-4) and aria attributes pass through.
export function List({ className, ...props }: React.ComponentProps<'ul'>) {
  return <ul className={cn('my-2', className)} {...props} />;
}

// A list section header: horizontal padding and vertical margin so it
// collapses with the enclosing list and any preceding card or section.
// Sticky headers override this to vertical padding so their pinned glass
// backdrop pads the label cleanly. A caption trails the label on the same
// line as a quiet helper, outside the element a group's aria-labelledby
// points at so the group's name stays the label alone.
export function ListSubheader({
  className,
  caption,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  /** A short helper after the label, on the same line. */
  caption?: string;
}) {
  return (
    <div
      className={cn(
        'my-4 px-4 text-sm leading-[1.4rem] font-medium text-muted-foreground md:mt-6 md:mb-2',
        className,
      )}
      {...props}
    >
      {children}
      {caption && (
        <span className="font-normal text-muted-foreground/75"> · {caption}</span>
      )}
    </div>
  );
}

// A plain row (no link, no chevron): 8px vertical padding, 16px sides, the
// bottom divider — the rows the instruction and technique lists draw. The
// 4px inner margin belongs to the caller's content span.
export function ListRow({ className, ...props }: React.ComponentProps<'li'>) {
  return (
    <li
      className={cn('flex w-full items-center border-b px-4 py-2 text-base', className)}
      {...props}
    />
  );
}
