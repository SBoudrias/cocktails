import { cn } from 'cn';
import type { LinkProps } from 'next/link';
import Link from 'next/link';

// The chip: the tinted pill the app labels a thing with — a recipe's style,
// a bottle's category, the fat a wash names, a cross-taxonomy equivalent.
// One shape everywhere, so a chip reads as the same kind of thing on every
// page. It wraps anywhere: a long category name breaks inside the pill
// rather than pushing the row wide.
const chipClass =
  'inline-flex max-w-full min-w-0 items-center gap-1.5 wrap-anywhere rounded-full border border-border bg-primary/14 px-2.5 py-0.5 text-xs text-foreground';

// What makes a chip a tap target: the border and fill brighten on hover, and
// the focus ring shows for keyboard travel.
const chipLinkClass =
  'transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * A chip: a label pill naming one thing, a link to that thing's page when
 * given an href and a plain tag otherwise.
 */
export function Chip<RouteType>({
  href,
  className,
  children,
}: {
  href?: LinkProps<RouteType>['href'];
  /** Extra classes: the chip's own spacing in its row. */
  className?: string;
  children: React.ReactNode;
}) {
  if (href == null) {
    return <span className={cn(chipClass, className)}>{children}</span>;
  }

  return (
    <Link href={href} className={cn(chipClass, chipLinkClass, className)}>
      {children}
    </Link>
  );
}
