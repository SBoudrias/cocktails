'use client';

import { RadioGroup } from '@ui-sdk/react/radio';
import { useId } from 'react';
import { List, ListSubheader } from '#/components/ui/list';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { preferredTaxonomy } from '#/modules/preferences/preferredTaxonomy';
import PreferenceRadioRow from './PreferenceRadioRow';

/** The radio value that names no taxonomy: the catalog's default ordering. A
 * taxonomy slug never matches it, so the no-preference row owns it alone. */
const NO_PREFERENCE = 'no-preference';

/** The taxonomies classifying one spirit, where more than one does. */
export type TaxonomyFamily = {
  /** The spirit they cover ("Rum"). */
  name: string;
  taxonomies: { slug: string; name: string; description?: string }[];
};

/**
 * The reader's taxonomy picker: one choice per family — every taxonomy
 * classifying a spirit that several taxonomies classify (rum: Smuggler's Cove
 * or Minimalist Tiki) — because a taxonomy only changes anything where another
 * one competes for the same spirit. One radioset across the families: a
 * reader reads the catalog in one taxonomy. A choice is read back once the
 * page is mounted (a static export carries no per-reader HTML), so the first
 * render shows the default row checked.
 */
export default function TaxonomyPreference({ families }: { families: TaxonomyFamily[] }) {
  const headingId = useId();
  const preferred = usePreferredTaxonomy();
  // A stored slug whose family the catalog no longer offers (a renamed
  // taxonomy) reads as no preference: the default row is the one shown
  // checked, the same way the pages that name it fall back to the default
  // ordering.
  const selected = families
    .flatMap((family) => family.taxonomies)
    .some(({ slug }) => slug === preferred)
    ? preferred
    : null;

  return (
    <>
      <ListSubheader id={headingId}>Preferred taxonomy</ListSubheader>
      <p className="-mt-2 mb-2 px-4 text-xs leading-snug text-muted-foreground">
        Picking one leads with it: a bottle’s category chips, the equivalents card on a
        category page, the substitution options and its rows in the tree.
      </p>
      {families.length === 0 ? (
        <p className="px-4 text-sm text-muted-foreground">
          No spirit is classified by more than one taxonomy yet.
        </p>
      ) : (
        <RadioGroup
          aria-labelledby={headingId}
          value={selected ?? NO_PREFERENCE}
          onValueChange={(next) => {
            preferredTaxonomy.write(next === NO_PREFERENCE ? null : next);
          }}
        >
          <List>
            <li>
              <ul className="surface">
                <PreferenceRadioRow
                  value={NO_PREFERENCE}
                  name="No preference"
                  description="Use the catalog's default ordering."
                />
              </ul>
            </li>
            {families.map((family) => (
              <li key={family.name}>
                <ListSubheader>{family.name}</ListSubheader>
                <ul className="surface">
                  {family.taxonomies.map((taxonomy) => (
                    <PreferenceRadioRow
                      key={taxonomy.slug}
                      value={taxonomy.slug}
                      name={taxonomy.name}
                      description={taxonomy.description}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </List>
        </RadioGroup>
      )}
    </>
  );
}
