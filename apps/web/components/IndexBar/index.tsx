'use client';

import { cn } from 'cn';
import { useRef, useState } from 'react';
import { match } from 'ts-pattern';

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

/** Pointer travel below which a press-and-release on the rail is a tap. */
const TAP_SLOP_PX = 8;

/**
 * The pointer currently on the rail: which touch it is, where it went down
 * (to tell a tap from a drag on release) and the group the scrub last jumped
 * to — null while it still sits on the dot it landed on.
 */
type Drag = {
  pointerId: number;
  start: { x: number; y: number };
  index: string | null;
};

/**
 * Dots share the rail's height evenly, so the group under the pointer is
 * arithmetic on a fresh rect. Clamped and ignoring X like the native iOS
 * index: past either end, or far left of the bar, the drag stays on the
 * nearest dot. Undefined when the rail has no height to map onto.
 */
function indexAt(rail: HTMLElement, clientY: number, indexes: string[]) {
  const { top, height } = rail.getBoundingClientRect();
  if (height === 0) return undefined;

  const position = Math.floor(((clientY - top) / height) * indexes.length);
  return indexes[clamp(position, indexes.length - 1)];
}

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
  // Synchronous drag tracking in a ref so high-frequency pointermove bursts
  // before React commits cannot fire duplicate scrolls, and a second touch
  // cannot hijack an active scrub. State only feeds the live-region status.
  const dragRef = useRef<Drag | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  if (indexes.length <= 1) return null;

  // Pending select of a group: the live region says where the finger is
  const announce = (index: string) => {
    setAnnouncement(index);
    onIndexSelect(index, { focus: false });
  };

  // A press-and-release that never left its dot (past the slop) is a tap:
  // the jump the rail is labelled for. Nothing jumps at touchdown — a
  // touch merely landing on the rail must not teleport the list.
  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Right and middle clicks never start a drag
    if (e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      index: null,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;
    // A drag that already jumped has scrubbed, not tapped
    if (drag.index != null) return;
    const moved = Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y);
    if (moved >= TAP_SLOP_PX) return;

    const index = indexAt(e.currentTarget, e.clientY, indexes);
    if (!index) return;
    announce(index);
  };

  // Pointermove fires many times per dot: only jump when the group changes
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;

    const index = indexAt(e.currentTarget, e.clientY, indexes);
    if (!index || index === drag.index) return;
    drag.index = index;
    announce(index);
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setAnnouncement(null);
  };

  // A pointer tap already activated on pointerdown. A click with no pointer
  // behind it (detail 0) is a keyboard or assistive-tech activation
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>, index: string) => {
    if (e.detail !== 0) return;
    onIndexSelect(index, { focus: true });
  };

  // Short labels — the #/A–Z group index — read as letters when the rail has
  // room for them (md and up); long ones (a city, a day) stay dots, whose
  // title names the group on hover. Below md the rail is a thumb-sized strip
  // at the screen edge and always draws dots.
  const usesLetters = indexes.every((label) => label.length <= 2);

  // Roving focus: one tab stop for the whole bar, on the active group when
  // it belongs to the current domain, or the first dot otherwise
  const tabStop =
    activeIndex != null && indexes.includes(activeIndex) ? activeIndex : indexes[0];

  // Arrows move between dots. The handler rides each button (the button is
  // interactive; the nav is not) and finds its siblings through the nav
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const rail = e.currentTarget.closest('nav');
    if (rail == null) return;

    const dots = [...rail.querySelectorAll<HTMLButtonElement>('button')];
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
      {/* Fixed on the content's right edge below md, below the app bar
        (z-1000 < --z-app-bar), using the app bar's dark glass so rows
        scrolling beneath read as beneath glass. The max-height keeps a
        clamped rail inside a band that starts below the pinned group header
        (app bar + a header's own height) — the centered placement never lets
        it climb over the stuck header.
        From md up the bar is no longer fixed to the viewport: it sits in the
        list's own grid (components/list/VirtualGroupedList, IndexedList) as a
        sticky rail docked beside the rows, so it travels with the list's top
        edge and stops floating over its middle. There it wears the lists'
        moonlit glass — a bordered pill whose height is capped so a long run
        of city dots can never reach the bottom of the screen — and starts one
        group header down (mt-14) so its first marker lines up with the first
        card rather than floating in the leaves above it. */}
      <nav
        aria-label={ariaLabel}
        className="fixed top-[calc(50%+var(--app-bar-height)/2)] right-0 z-1000 flex max-h-[calc(100vh-var(--app-bar-height)-8rem)] -translate-y-1/2 touch-none flex-col items-center overflow-hidden rounded-lg bg-header/60 px-0.5 py-1 backdrop-blur-md select-none md:sticky md:top-[calc(var(--app-bar-height)+1rem)] md:col-start-3 md:row-start-1 md:mt-14 md:max-h-[min(36rem,calc(100vh-var(--app-bar-height)-3rem))] md:translate-y-0 md:self-start md:justify-self-center md:rounded-full md:border md:border-border md:bg-card md:px-1 md:py-2 md:shadow-(--surface-shadow)"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onLostPointerCapture={handleLostPointerCapture}
      >
        {indexes.map((index) => {
          const active = activeIndex === index;

          return (
            <button
              key={index}
              type="button"
              aria-label={`Jump to ${index}`}
              title={usesLetters ? undefined : index}
              aria-current={active ? 'true' : undefined}
              tabIndex={index === tabStop ? 0 : -1}
              onClick={(e) => handleClick(e, index)}
              onKeyDown={handleKeyDown}
              className={cn(
                'group flex min-h-0 shrink cursor-pointer items-center justify-center overflow-hidden rounded-sm p-0.5 focus-visible:outline-2 focus-visible:outline-(--ring)',
                'md:size-5 md:rounded-full md:p-0 md:hover:bg-muted',
                active && 'md:bg-primary/20',
              )}
            >
              {/* The dot marks the group on the thumb rail, and stands in for
                  a long label's letters everywhere; the letter itself is the
                  wide rail's marker. Either is decoration: the button's
                  aria-label names the group. */}
              <span
                aria-hidden
                className={cn(
                  'block rounded-full',
                  usesLetters && 'md:hidden',
                  active ? 'size-2 bg-(--primary-light)' : 'size-1.5 bg-foreground/50',
                )}
              />
              {usesLetters && (
                <span
                  aria-hidden
                  className={cn(
                    'hidden text-[11px] leading-none font-medium md:block',
                    active
                      ? 'text-(--primary-light)'
                      : 'text-foreground/60 group-hover:text-foreground',
                  )}
                >
                  {index}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Always mounted, so the live region announces each step of a drag:
        the dots stay visual-only; this says where the finger is */}
      <div role="status" className="sr-only">
        {announcement ?? ''}
      </div>
    </>
  );
}
