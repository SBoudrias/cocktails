'use client';

import { RadioGroup } from '@ui-sdk/react/radio';
import { useId } from 'react';
import { List, ListSubheader } from '#/components/ui/list';
import usePreferredUnit from '#/hooks/usePreferredUnit';
import { preferredUnit } from '#/modules/preferences/preferredUnit';
import PreferenceRadioRow from './PreferenceRadioRow';

/**
 * The unit the reader's recipe ingredient lists measure in — the same
 * `preferred_unit` key the recipe toolbar's oz/ml switch writes, so the two
 * always agree.
 */
export default function UnitPreference() {
  const headingId = useId();
  const unit = usePreferredUnit();

  return (
    <>
      <ListSubheader id={headingId}>Units</ListSubheader>
      <p className="-mt-2 mb-2 px-4 text-xs leading-snug text-muted-foreground">
        Recipe ingredient lists measure in this unit.
      </p>
      <RadioGroup
        aria-labelledby={headingId}
        value={unit}
        onValueChange={(next) => {
          // One of the two units is always picked: a cleared set stores nothing.
          if (next !== null) preferredUnit.write(next);
        }}
      >
        <List className="surface">
          <PreferenceRadioRow value="oz" name="Ounces (oz)" />
          <PreferenceRadioRow value="ml" name="Millilitres (ml)" />
        </List>
      </RadioGroup>
    </>
  );
}
