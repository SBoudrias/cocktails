'use client';

import { cn } from 'cn';
import { useState } from 'react';

/**
 * A taxonomy's description, clamped to a few lines with an inline More
 * toggle once it runs long: a book's own classification description runs to
 * ten lines on a phone and would push the taxonomy's hierarchy off the first
 * screen.
 */
export default function TaxonomyDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const clampable = text.length > CLAMPED_CHARACTER_LIMIT;

  return (
    <p className="leading-snug text-foreground/80">
      <span className={cn(clampable && !expanded && 'line-clamp-2')}>{text}</span>
      {clampable && (
        <>
          {' '}
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className={cn(
              // The clamp puts the button on its own line: give it a breath
              // above, and the lighter jade that passes AA on the glass card.
              'inline-block font-medium text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
              !expanded && 'mt-1',
            )}
          >
            {expanded ? 'Less' : 'More'}
          </button>
        </>
      )}
    </p>
  );
}

/**
 * Past this many characters a description runs past a compact intro card on a
 * phone (~4 lines, e.g. Smuggler's Cove's 616-char chart prose), while shorter
 * intros (like Minimalist Tiki's 282-char summary) stay whole with no More
 * toggle.
 */
const CLAMPED_CHARACTER_LIMIT = 290;
