import { cn } from 'cn';
import type { ReactNode } from 'react';

/**
 * A list and its index rail: the rail hangs in the margin beside the reading
 * column instead of building a second column. The grid reaches out by the
 * rail's width plus its gap on each side of the column, so the middle track is
 * the column itself — the list keeps the page's edges — and the rail takes the
 * right margin, its mirror on the left keeping the column centered.
 *
 * Below md the grid never engages: the rail is the fixed strip
 * (components/IndexBar) and the list is the column alone.
 */
export default function RailLayout({
  rail,
  children,
}: {
  /** The docked rail; omitted for a list with a single group. */
  rail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        rail != null &&
          'md:-mx-[calc(var(--rail-w)+var(--rail-gap))] md:grid md:grid-cols-[var(--rail-w)_minmax(0,1fr)_var(--rail-w)] md:gap-(--rail-gap)',
      )}
    >
      {rail != null && (
        // The rail's place: sticky beside the rows, starting one group header
        // down (mt-14) so its first marker lines up with the first card. It
        // comes first in the DOM so a keyboard user reaches the jump rail
        // before tabbing through every row.
        <div className="md:sticky md:top-[calc(var(--app-bar-height)+1rem)] md:col-start-3 md:row-start-1 md:mt-14 md:self-start md:justify-self-center">
          {rail}
        </div>
      )}
      <div className="md:col-start-2 md:row-start-1">{children}</div>
    </div>
  );
}
