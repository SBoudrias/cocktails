'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import TikiMark from '#/components/TikiMark';
import { iconButton } from './icon-button';

// The fixed app bar shared by both headers: the glass fill, 8px blur,
// white overlay and elevation-4 shadow around a toolbar row — the mark at
// the left edge, the header's own content (a centered title, or the
// searchbox) filling the rest of the row. Like the app shell column in
// app/layout.tsx, the bar is capped at 600px: on wide screens the glass
// stops at the column's edges instead of spanning the whole viewport.
// The spacer div below reserves the toolbar's height so page content starts under the bar, never behind
// it. On the home page the mark's slot holds a disabled placeholder instead
// of a link: nothing to go back to, and the title stays centered.

export default function AppBar({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/';

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-(--z-app-bar) bg-header [background-image:var(--app-bar-overlay)] text-foreground shadow-(--app-bar-shadow) backdrop-blur-sm">
        <div className="mx-auto flex min-h-(--app-bar-height) w-full max-w-(--shell-max-w) items-center px-4 min-[600px]:px-6">
          {isHome ? (
            <button
              type="button"
              aria-disabled="true"
              aria-label="Indexotica"
              tabIndex={-1}
              className={`${iconButton} pointer-events-none -ml-3 size-14`}
            >
              <TikiMark size={44} />
            </button>
          ) : (
            <Link
              href="/"
              aria-label="Go to home"
              className={`${iconButton} -ml-3 size-14`}
            >
              <TikiMark size={44} />
            </Link>
          )}
          {children}
        </div>
      </header>
      {/* the toolbar's height, so content starts below the fixed bar */}
      <div className="min-h-(--app-bar-height)" />
    </>
  );
}
