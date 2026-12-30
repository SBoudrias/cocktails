'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import TikiMark from '#/components/TikiMark';
import { iconButton } from './icon-button';

// The fixed app bar shared by both headers: the glass fill, 8px blur,
// white overlay and elevation-4 shadow around a toolbar row — the mark at
// the left edge, the header's own content (a centered title, or the
// searchbox) filling the rest of the row. The glass spans the whole
// viewport; the toolbar row inside it is centered on the shell's width.
// From md up the row turns into three columns — the mark in the first, the
// header's content in a 640px middle track that matches the page's reading
// column exactly, and an empty track balancing the mark — so the title and
// the searchbox sit dead-center on the page below them.
// The spacer div below reserves the toolbar's height so page content starts under the bar, never behind
// it. On the home page the mark's slot holds a disabled placeholder instead
// of a link: nothing to go back to, and the title stays centered.

export default function AppBar({
  children,
  trailing,
}: {
  children: ReactNode;
  /** The toolbar's right end (the search button): below md the row's last
   * flex child, from md up the third grid track, balancing the mark. */
  trailing?: ReactNode;
}) {
  const pathname = usePathname();
  const isHome = pathname === '/';

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-(--z-app-bar) bg-header [background-image:var(--app-bar-overlay)] text-foreground shadow-(--app-bar-shadow) backdrop-blur-sm">
        <div className="mx-auto flex min-h-(--app-bar-height) w-full max-w-(--shell-max-w) items-center px-4 min-[600px]:px-6 md:grid md:grid-cols-[minmax(2.75rem,1fr)_minmax(0,var(--reading-max-w))_minmax(2.75rem,1fr)] md:gap-2 md:px-4 lg:gap-3 lg:px-6">
          {isHome ? (
            <button
              type="button"
              aria-disabled="true"
              aria-label="Indexotica"
              tabIndex={-1}
              className={`${iconButton} pointer-events-none -ml-3 size-14 md:col-start-1 md:row-start-1`}
            >
              <TikiMark size={44} />
            </button>
          ) : (
            <Link
              href="/"
              aria-label="Go to home"
              className={`${iconButton} -ml-3 size-14 md:col-start-1 md:row-start-1`}
            >
              <TikiMark size={44} />
            </Link>
          )}
          <div className="flex min-w-0 grow items-center md:col-start-2 md:row-start-1 md:grow-0">
            {children}
          </div>
          {trailing && (
            <div className="md:col-start-3 md:row-start-1 md:justify-self-end">
              {trailing}
            </div>
          )}
        </div>
      </header>
      {/* the toolbar's height, so content starts below the fixed bar */}
      <div className="min-h-(--app-bar-height)" />
    </>
  );
}
