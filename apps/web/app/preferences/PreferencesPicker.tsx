'use client';

import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import { useId } from 'react';
import { List, ListSubheader } from '#/components/ui/list';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { setPreferredTaxonomy } from '#/modules/preferences/preferredTaxonomy';

/** The radio value that names no taxonomy: the catalog's default ordering. A
 * taxonomy slug never matches it, so the no-preference row owns it alone. */
const NO_PREFERENCE = 'no-preference';

const radioClass =
  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/16';

export type PreferenceRow = {
  /** The taxonomy slug the preference stores. */
  slug: string;
  name: string;
  /** The spirits it covers, when they say more than its name ("Tequila,
   * Mezcal" beside Agave). */
  cover?: string;
  description?: string;
};

/**
 * The reader's taxonomy picker: one radiogroup of taxonomies, the row picked
 * stored in the browser the moment it is chosen — there is no save button,
 * and nothing leaves the device. A choice is read back once the page is
 * mounted (a static export carries no per-reader HTML), so the first render
 * shows the default row checked.
 */
export default function PreferencesPicker({
  taxonomies,
}: {
  /** The taxonomies to pick from, in page order. */
  taxonomies: PreferenceRow[];
}) {
  const headingId = useId();
  const preferred = usePreferredTaxonomy();
  const rows = [
    {
      slug: NO_PREFERENCE,
      name: 'No preference',
      description: "Use the catalog's default ordering.",
    },
    ...taxonomies,
  ];
  // A stored slug the catalog no longer lists (a renamed taxonomy) reads as
  // no preference, the same way the pages that name it fall back to the
  // default ordering: the default row is the one shown checked.
  const selected =
    preferred !== null && taxonomies.some(({ slug }) => slug === preferred)
      ? preferred
      : NO_PREFERENCE;

  return (
    <>
      <ListSubheader id={headingId}>Preferred taxonomy</ListSubheader>
      <RadioGroup
        aria-labelledby={headingId}
        value={selected}
        onValueChange={(next) => {
          setPreferredTaxonomy(next === NO_PREFERENCE ? null : next);
        }}
      >
        <List className="surface">
          {rows.map((row) => (
            <li key={row.slug} className="border-b">
              <label className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-base transition-colors hover:bg-muted has-[[data-checked]]:bg-primary/10">
                <Radio value={row.slug} className={radioClass}>
                  <RadioIndicator className="size-2.5 rounded-full bg-(--primary-light)" />
                </Radio>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
                    <span className="min-w-0 text-foreground">{row.name}</span>
                    {row.cover !== undefined && (
                      <span className="text-xs font-normal text-muted-foreground">
                        · {row.cover}
                      </span>
                    )}
                  </span>
                  {row.description !== undefined && (
                    <span className="line-clamp-2 text-xs leading-[1.35] text-muted-foreground">
                      {row.description}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </List>
      </RadioGroup>
    </>
  );
}
