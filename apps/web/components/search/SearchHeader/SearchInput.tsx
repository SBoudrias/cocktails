'use client';

import { cn } from 'cn';
import { Search } from 'lucide-react';
import { useRef } from 'react';

// The searchbox: a relative rounded field with the glassy white/15 fill
// (white/25 hovered), the magnifier absolutely parked on the left
// (pointer-events off), and the input padded 8px with its 48px left pad
// spanning the icon, its 23px line box (taller than the text, so the field
// and the button beside it share the row's height). The Clear button is a
// text button: uppercase 14px 500, 6px/8px padding in a 64px-min row,
// primary colored with a primary/8 hover fill, stretched to the row's
// height.
export default function SearchInput({
  value,
  onChangeAction,
  placeholder = 'Search…',
  autoFocus = false,
  onFocusAction,
}: {
  value: string;
  onChangeAction: (value: string | null) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onFocusAction?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    // Below md: the field's own glass box and a Clear button outside it, to
    // its right. From md up: the row itself is the pill — one rounded glass
    // that spans the whole reading column, with Clear inside its right end —
    // so the search box lines up edge to edge with the lists beneath it.
    <div className="flex grow items-stretch md:rounded-lg md:bg-foreground/15 md:pr-1 md:focus-within:ring-3 md:focus-within:ring-ring/50 md:hover:bg-foreground/25">
      {/* The field box carries the keyboard focus ring (focus-within): the
          input itself is outline-none, so the ring is the visible focus. From
          md up the pill around it owns the glass and the ring. */}
      <div className="relative w-full rounded-lg bg-foreground/15 focus-within:ring-3 focus-within:ring-ring/50 hover:bg-foreground/25 md:bg-transparent md:focus-within:ring-0 md:hover:bg-transparent">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center justify-center px-4">
          <Search aria-hidden="true" className="size-6" />
        </div>
        <input
          ref={inputRef}
          type="search"
          aria-label="search"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          autoFocus={autoFocus}
          onFocus={onFocusAction}
          onChange={(e) => onChangeAction(e.currentTarget.value)}
          onKeyUp={(e) => {
            if (e.code === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          className="w-full py-2 pr-2 pl-[calc(1em+2rem)] font-sans text-base leading-[1.4375em] outline-none placeholder:text-foreground/50 [&::-webkit-search-decoration]:appearance-none"
        />
      </div>
      <button
        type="reset"
        onClick={() => {
          onChangeAction(null);
          inputRef.current?.focus();
        }}
        className={cn(
          'min-w-16 shrink-0 rounded-lg px-2 py-1.5 text-sm leading-[1.75] font-medium text-primary uppercase outline-none hover:bg-primary/8 focus-visible:bg-primary/12',
          'md:my-1.5 md:min-w-0 md:px-3 md:py-0 md:text-xs',
          // Inside the wide pill an empty field needs no clear affordance.
          value.length > 0 ? undefined : 'md:hidden',
        )}
      >
        Clear
      </button>
    </div>
  );
}
