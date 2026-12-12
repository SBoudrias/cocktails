'use client';

import { cn } from 'cn';
import { useState } from 'react';
import { match } from 'ts-pattern';

export type IndexBarVariant = 'letters' | 'dots' | 'lines';
export type IndexBarPlacement = 'overlay' | 'inline';

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

// The index itself when it has content, else the next one with content,
// else the previous one
function findNearestAvailable(
  indexes: string[],
  availableIndexes: Set<string>,
  index: string,
) {
  const position = indexes.indexOf(index);
  if (position === -1) return undefined;

  const isAvailable = (candidate: string) => availableIndexes.has(candidate);
  return (
    indexes.slice(position).find(isAvailable) ??
    indexes.slice(0, position).findLast(isAvailable)
  );
}

/**
 * The floating index rail: a fixed strip of markers along the right edge of
 * the viewport (the native iOS A–Z bar's shape). One marker per index; the
 * drag maps the pointer's height onto the rail's rect, so the marker under
 * the finger is arithmetic — nothing cached can drift if the bar moves
 * mid-drag. Pointer events unify mouse, touch and pen: the rail captures
 * the pointer, so the drag keeps tracking outside the bar, and the browser
 * fires lostpointercapture however it ends (release, cancel, removal).
 *
 * The marker shapes are a prop: a list whose groups read as labels (letters,
 * chapter numbers) draws them; a list grouped another way (days, cities)
 * draws position markers instead — dots or lines — since the position under
 * the finger, felt through the live scroll, is what locates you, not a title.
 */
export default function IndexBar({
  indexes,
  activeIndex,
  availableIndexes,
  onIndexSelect,
  indexInfo,
  ariaLabel = 'Alphabet index',
  variant = 'letters',
  placement = 'overlay',
}: {
  /** The ordered index domain: one marker per entry. */
  indexes: string[];
  activeIndex?: string;
  /** Indexes that have content; empty ones are dimmed and skipped to. */
  availableIndexes: Set<string>;
  onIndexSelect: (index: string, options: { focus: boolean }) => void;
  /** A human label for one index (the group's header), for aria and the
   * drag announcement; defaults to the index itself. */
  indexInfo?: (index: string) => string | undefined;
  ariaLabel?: string;
  /** The marker shape: labels, or position markers for non-label domains. */
  variant?: IndexBarVariant;
  /** Overlay floats over the rows (the iOS shape); inline sits in a
   * reserved gutter beside the list, overlapping nothing. */
  placement?: IndexBarPlacement;
}) {
  const [drag, setDrag] = useState<{ index: string; y: number } | null>(null);

  // Markers share the rail's height evenly, so the index under the pointer is
  // arithmetic on a fresh rect. Clamped and ignoring X like the native iOS
  // index: past either end, or far left of the bar, the drag stays on the
  // nearest marker
  const scrubTo = (rail: HTMLElement, clientY: number) => {
    const { top, height } = rail.getBoundingClientRect();
    const position = Math.floor(((clientY - top) / height) * indexes.length);
    const index = indexes[clamp(position, indexes.length - 1)];
    if (!index) return;

    const target = findNearestAvailable(indexes, availableIndexes, index);
    const previousTarget =
      drag && findNearestAvailable(indexes, availableIndexes, drag.index);
    setDrag({ index, y: clientY });
    // Pointermove fires many times per marker: only scroll when the target
    // changes
    if (target && target !== previousTarget) onIndexSelect(target, { focus: false });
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
    const target = findNearestAvailable(indexes, availableIndexes, index);
    if (target) onIndexSelect(target, { focus: true });
  };

  // Roving focus: one tab stop for the whole bar, on the active index or the
  // first one with content
  const tabStop =
    activeIndex && availableIndexes.has(activeIndex)
      ? activeIndex
      : indexes.find((index) => availableIndexes.has(index));

  // Arrows move between markers with content. The handler rides each button
  // (the button is interactive; the nav is not) and finds its siblings
  // through the nav
  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const rail = e.currentTarget.closest('nav');
    if (rail == null) return;

    const markers = [...rail.querySelectorAll<HTMLElement>('[data-index]')].filter(
      (marker) => availableIndexes.has(marker.dataset.index ?? ''),
    );
    const position = markers.indexOf(e.currentTarget);
    const next = match(e.key)
      .with('ArrowDown', () => position + 1)
      .with('ArrowUp', () => position - 1)
      .with('Home', () => 0)
      .with('End', () => markers.length - 1)
      .otherwise(() => null);
    if (next == null) return;

    e.preventDefault();
    markers[clamp(next, markers.length - 1)]?.focus();
  };

  // Overlay: fixed on the content's right edge, the app bar's dark glass so
  // rows scrolling beneath it read as beneath glass. Inline: no glass and no
  // capture of the layout — it sits in the gutter the list reserved for it
  // (the wrapper is a flex row, the list gave up the rail's width).
  const railClass = cn(
    'flex touch-none flex-col select-none',
    placement === 'overlay'
      ? 'fixed right-0 z-1000 -translate-y-1/2'
      : 'sticky top-[calc(var(--app-bar-height)+25vh)] self-start',
  );
  const railStyle =
    placement === 'overlay'
      ? {
          top: 'calc(50% + var(--app-bar-height) / 2)',
        }
      : undefined;

  return (
    <>
      <div
        className={railClass}
        style={railStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onLostPointerCapture={() => setDrag(null)}
      >
        <nav
          aria-label={ariaLabel}
          className={cn(
            'flex max-h-[calc(100vh-var(--app-bar-height)*2)] flex-col items-center overflow-hidden',
            placement === 'overlay' &&
              'rounded-lg bg-header/60 px-0.5 py-1 backdrop-blur-md',
          )}
        >
          {indexes.map((index) => (
            <Marker
              key={index}
              index={index}
              active={activeIndex === index}
              hasContent={availableIndexes.has(index)}
              variant={variant}
              label={indexInfo?.(index) ?? (index === '#' ? 'numbers' : index)}
              onClick={handleClick}
              onKeyDown={handleKeyDown}
              tabIndex={index === tabStop ? 0 : -1}
            />
          ))}
        </nav>
      </div>

      {/* Always mounted, so the live region announces each step of a drag:
        the marker itself stays visual-only feedback while the list scrolls
        under the finger */}
      <div role="status" className="sr-only">
        {drag ? (indexInfo?.(drag.index) ?? drag.index) : ''}
      </div>
      {/* The drag bubble, letters mode only: the marker big beside the rail
        while the finger scrubs. Dots and lines have no label to show — the
        markers and the scrolling list are the feedback there */}
      {drag && variant === 'letters' && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-1001 flex size-14 -translate-y-1/2 items-center justify-center rounded-full bg-primary/90 text-xl font-bold text-white"
          style={{ top: drag.y, right: '44px' }}
        >
          {drag.index}
        </div>
      )}
    </>
  );
}

function Marker({
  index,
  active,
  hasContent,
  variant,
  label,
  onClick,
  onKeyDown,
  tabIndex,
}: {
  index: string;
  active: boolean;
  hasContent: boolean;
  variant: IndexBarVariant;
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>, index: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  tabIndex: number;
}) {
  const buttonClass = cn(
    'flex min-h-0 shrink items-center justify-center overflow-hidden rounded-sm',
    'focus-visible:outline-2 focus-visible:outline-(--ring)',
    hasContent ? 'cursor-pointer' : 'cursor-default',
  );

  return (
    <button
      type="button"
      data-index={index}
      aria-label={`Jump to ${label}`}
      aria-current={active ? 'true' : undefined}
      tabIndex={tabIndex}
      onClick={(e) => onClick(e, index)}
      onKeyDown={onKeyDown}
      className={cn(
        buttonClass,
        match(variant)
          .with('letters', () =>
            cn('px-1 text-[0.6rem] leading-[1.3]', active && 'font-bold'),
          )
          .with('dots', () => 'p-0.5')
          .with('lines', () => 'p-0.5')
          .exhaustive(),
      )}
    >
      {match(variant)
        .with('letters', () => (
          <span
            className={cn(
              'min-w-[20px] text-foreground',
              hasContent
                ? active
                  ? 'text-(--primary-light)'
                  : undefined
                : 'text-foreground/35',
            )}
          >
            {index}
          </span>
        ))
        .with('dots', () => (
          <span
            aria-hidden
            className={cn(
              'block rounded-full',
              active ? 'size-2 bg-(--primary-light)' : 'size-1.5 bg-foreground/45',
            )}
          />
        ))
        .with('lines', () => (
          <span
            aria-hidden
            className={cn(
              'block rounded-full',
              active ? 'h-0.5 w-4 bg-(--primary-light)' : 'h-px w-3 bg-foreground/45',
            )}
          />
        ))
        .exhaustive()}
    </button>
  );
}
