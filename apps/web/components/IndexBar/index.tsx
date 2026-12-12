'use client';

import { cn } from 'cn';
import { useState } from 'react';
import { match } from 'ts-pattern';

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

/**
 * The floating index rail: a fixed strip of dots along the right edge of the
 * viewport, one per group — the native iOS A–Z bar's shape, with position
 * markers instead of letters (small enough never to crowd the row carets;
 * the letters were too big and overlapped them).
 *
 * The drag maps the pointer's height onto the rail's rect, so the dot under
 * the finger is arithmetic — nothing cached can drift if the bar moves
 * mid-drag. The list scrolling live under the finger is the feedback; the
 * dot only marks where you are. Pointer events unify mouse, touch and pen:
 * the rail captures the pointer, so the drag keeps tracking outside the
 * bar, and the browser fires lostpointercapture however it ends (release,
 * cancel, removal).
 *
 * Each dot stays a button for keyboard and assistive tech, labelled by its
 * group's header ("Jump to A", "Jump to Chicago, IL") — the visual is
 * dots, the semantics are the groups they stand for.
 */
export default function IndexBar({
  indexes,
  activeIndex,
  onIndexSelect,
  ariaLabel = 'Group index',
}: {
  /** The group headers in list order: one dot per group, every one real. */
  indexes: string[];
  activeIndex?: string;
  onIndexSelect: (index: string, options: { focus: boolean }) => void;
  ariaLabel?: string;
}) {
  const [drag, setDrag] = useState<string | null>(null);

  // Dots share the rail's height evenly, so the group under the pointer is
  // arithmetic on a fresh rect. Clamped and ignoring X like the native iOS
  // index: past either end, or far left of the bar, the drag stays on the
  // nearest dot. Pointermove fires many times per dot: only scroll when the
  // group changes
  const scrubTo = (rail: HTMLElement, clientY: number) => {
    const { top, height } = rail.getBoundingClientRect();
    const position = Math.floor(((clientY - top) / height) * indexes.length);
    const index = indexes[clamp(position, indexes.length - 1)];
    if (!index || index === drag) return;

    setDrag(index);
    onIndexSelect(index, { focus: false });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Right and middle clicks never start a drag
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubTo(e.currentTarget, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (drag) scrubTo(e.currentTarget, e.clientY);
  };

  // A pointer tap already activated on pointerdown. A click with no pointer
  // behind it (detail 0) is a keyboard or assistive-tech activation
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>, index: string) => {
    if (e.detail !== 0) return;
    onIndexSelect(index, { focus: true });
  };

  // Roving focus: one tab stop for the whole bar, on the active group or
  // the first dot
  const tabStop = activeIndex ?? indexes[0];

  // Arrows move between dots. The handler rides each button (the button is
  // interactive; the nav is not) and finds its siblings through the nav
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const rail = e.currentTarget.closest('nav');
    if (rail == null) return;

    const dots = [...rail.querySelectorAll<HTMLElement>('[data-index]')];
    const position = dots.indexOf(e.currentTarget);
    const next = match(e.key)
      .with('ArrowDown', () => position + 1)
      .with('ArrowUp', () => position - 1)
      .with('Home', () => 0)
      .with('End', () => dots.length - 1)
      .otherwise(() => null);
    if (next == null) return;

    e.preventDefault();
    dots[clamp(next, dots.length - 1)]?.focus();
  };

  return (
    <>
      {/* Fixed on the content's right edge, the app bar's dark glass so rows
        scrolling beneath it read as beneath glass */}
      <div
        className="fixed right-0 z-1000 flex -translate-y-1/2 touch-none flex-col select-none"
        style={{ top: 'calc(50% + var(--app-bar-height) / 2)' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onLostPointerCapture={() => setDrag(null)}
      >
        <nav
          aria-label={ariaLabel}
          className="flex max-h-[calc(100vh-var(--app-bar-height)*2)] flex-col items-center overflow-hidden rounded-lg bg-header/60 px-0.5 py-1 backdrop-blur-md"
        >
          {indexes.map((index) => {
            const active = activeIndex === index;

            return (
              <button
                key={index}
                type="button"
                data-index={index}
                aria-label={`Jump to ${index}`}
                aria-current={active ? 'true' : undefined}
                tabIndex={index === tabStop ? 0 : -1}
                onClick={(e) => handleClick(e, index)}
                onKeyDown={handleKeyDown}
                className="flex min-h-0 shrink cursor-pointer items-center justify-center overflow-hidden rounded-sm p-0.5 focus-visible:outline-2 focus-visible:outline-(--ring)"
              >
                {/* The dot: jade and bigger on the active group */}
                <span
                  aria-hidden
                  className={cn(
                    'block rounded-full',
                    active ? 'size-2 bg-(--primary-light)' : 'size-1.5 bg-foreground/50',
                  )}
                />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Always mounted, so the live region announces each step of a drag:
        the dots stay visual-only; this says where the finger is */}
      <div role="status" className="sr-only">
        {drag ?? ''}
      </div>
    </>
  );
}
