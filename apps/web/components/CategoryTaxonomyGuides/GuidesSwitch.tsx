'use client';

import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group';

/** `Classified two ways`: how many classifications the cover holds. */
function waysLabel(count: number): string {
  return `Classified ${count === 2 ? 'two' : count} ways`;
}

/**
 * A cover's taxonomy guides, shown one at a time. A cover with a single guide
 * (Gin, Whiskey, Tequila) draws it straight away, no control; one covered
 * twice (Rum's Smuggler's Cove and Minimalist Tiki) adds the switch above.
 *
 * Every guide's panel stays in the page: the inactive ones are `hidden`,
 * which takes them out of the accessibility tree and the tab order while
 * leaving the whole taxonomy in the exported HTML for crawlers.
 */
export default function GuidesSwitch({
  guides,
}: {
  guides: { slug: string; name: string; content: ReactNode }[];
}) {
  const [active, setActive] = useState(() => guides.at(0)?.slug);
  const labelId = useId();

  return (
    <>
      {guides.length > 1 && (
        <div className="mx-4 mt-2 flex flex-col gap-1.5">
          <span
            id={labelId}
            className="text-xs font-medium tracking-wider text-muted-foreground uppercase"
          >
            {waysLabel(guides.length)}
          </span>
          <ToggleGroup value={active} onChange={setActive} aria-labelledby={labelId}>
            {guides.map((guide) => (
              <ToggleGroupItem key={guide.slug} value={guide.slug}>
                {guide.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
      {guides.map((guide) => (
        <div key={guide.slug} hidden={guide.slug !== active}>
          {guide.content}
        </div>
      ))}
    </>
  );
}
