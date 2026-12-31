import { cn } from 'cn';
import type { ReactNode } from 'react';

// How the page reads: `reading` is the single column every list block and card
// shares. `wide` stays the reading column until lg, where it fills the shell
// so a SplitColumns pair can sit inside it.
const WIDTH_CLASS = {
  reading: 'max-w-(--reading-max-w)',
  wide: 'max-w-(--reading-max-w) lg:max-w-none',
} as const;

/**
 * The page's own content column: the one element that decides how wide the
 * page reads. The header, the lists and the cards all fill it, so nothing
 * below caps a width of its own and the chrome above and below never caps.
 */
export default function PageColumn({
  width = 'reading',
  children,
}: {
  width?: keyof typeof WIDTH_CLASS;
  children: ReactNode;
}) {
  return <div className={cn('mx-auto w-full', WIDTH_CLASS[width])}>{children}</div>;
}
