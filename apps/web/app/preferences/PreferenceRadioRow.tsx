'use client';

import { Radio, RadioIndicator } from '@ui-sdk/react/radio';

const radioClass =
  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/16';

/** One option of a preference radioset: the whole row is its label, the ring
 * at its leading edge and the option's name and note beside it. */
export default function PreferenceRadioRow({
  value,
  name,
  description,
}: {
  /** The value the radioset stores when this row is picked. */
  value: string;
  name: string;
  description?: string;
}) {
  return (
    <li className="border-b">
      <label className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-base transition-colors hover:bg-muted has-[[data-checked]]:bg-primary/10">
        <Radio value={value} className={radioClass}>
          <RadioIndicator className="size-2.5 rounded-full bg-(--primary-light)" />
        </Radio>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span className="min-w-0 text-foreground">{name}</span>
          {description !== undefined && (
            <span className="line-clamp-2 text-xs leading-[1.35] text-muted-foreground">
              {description}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}
