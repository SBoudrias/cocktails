import { cn } from 'cn';
import * as React from 'react';
import styles from './card.module.css';

// The card's margin step in the page flow, in 8px units.
export type CardMargin = 1 | 2;

const MARGIN_CLASS = { 1: 'm-2', 2: 'm-4' } as const satisfies Record<CardMargin, string>;

// A card: the 4px radius on top of the shared `surface` utility (the glass
// fill, its overlay gradient and elevation shadow).
function Card({
  className,
  m,
  ...props
}: React.ComponentProps<'div'> & { m?: CardMargin }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'text-base text-card-foreground',
        styles.frame,
        m === undefined ? undefined : MARGIN_CLASS[m],
        className,
      )}
      {...props}
    />
  );
}

// The card header: 16px padding, the title and subheader stacked, vertically
// centered.
function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex flex-col justify-center p-4', className)}
      {...props}
    />
  );
}

// The title's typography: 24px/400 on a 32px line-height. A classless leading
// svg (an icon without its own size classes) is the title-glyph recipe —
// 24px, inline-block, 6px to its label — so titles don't repeat it at every
// icon; an svg that carries size-* classes opts out. globals.css parks every
// svg on text-top, which puts a 24px glyph box on the font's ascent line; its
// ink centres on the box, so it lands 3.5px above the title's cap-height
// centre (measured at 24px/32 Space Grotesk). The -3.5px vertical-align
// drops the box so the icon's ink centres on the capitals instead.
const titleClassName =
  "text-2xl leading-8 font-normal [&>svg:not([class*='size-'])]:mr-1.5 [&>svg:not([class*='size-'])]:inline-block [&>svg:not([class*='size-'])]:size-6 [&>svg:not([class*='size-'])]:align-[-3.5px]";

// The card's section title: an <h2>, so a card's title lands in the document
// outline and screen readers and tests reach it by its heading role. The
// page's own heading uses the heading twin below.
function CardTitle({ className, children, ...props }: React.ComponentProps<'h2'>) {
  return (
    <h2 data-slot="card-title" className={cn(titleClassName, className)} {...props}>
      {children}
    </h2>
  );
}

// The card title as the page's one <h1>: for a page whose heading is the name
// of the entity it is about (an author, a bar) — it reads as the title does
// and carries the outline for screen readers and crawlers.
function CardHeading({ className, children, ...props }: React.ComponentProps<'h1'>) {
  return (
    <h1 data-slot="card-title" className={cn(titleClassName, className)} {...props}>
      {children}
    </h1>
  );
}

// The header subheader: body metrics, muted teal.
function CardSubheader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-subheader"
      className={cn('text-base leading-6 text-muted-foreground', className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        // A content block that follows the header or another content block
        // loses its top padding, so stacked blocks read as one section.
        'p-4 text-sm [[data-slot=card-content]+&]:pt-0 [[data-slot=card-header]+&]:pt-0',
        className,
      )}
      {...props}
    />
  );
}

// The actions row: 8px padding, children spaced 8px apart, pushed to the
// row's end. It loses its top padding when it follows a content block. The
// buttons never shrink (whitespace-nowrap) and must not spill out of the
// plate, so a row whose labels run wider than the card wraps to a second
// line instead of overflowing — inert while the row fits.
function CardActions({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-actions"
      className={cn(
        'flex flex-wrap items-center justify-end gap-2 p-2 [[data-slot=card-content]+&]:pt-0',
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardTitle,
  CardHeading,
  CardSubheader,
  CardContent,
  CardActions,
};
