import { type ReactNode, useId } from 'react';
import InstructionText from '#/components/InstructionText';
import { LinkListItem } from '#/components/list/LinkList';
import { ListSubheader } from '#/components/ui/list';
import { formatInstruction, type Instruction } from '#/modules/instructions';

// The instructions block the recipe and ingredient pages share: a subheader
// (with an optional trailing action like a calculator link) above a surface
// block of numbered rows. Steps are strings or structured spans whose
// measurements render bolded (see `strong`).
export default function InstructionList({
  instructions,
  title = 'Instructions',
  action,
}: {
  instructions: readonly Instruction[];
  title?: string;
  action?: ReactNode;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="my-2">
      <ListSubheader>
        <div className="flex items-center justify-between gap-2">
          <span id={headingId}>{title}</span>
          {action}
        </div>
      </ListSubheader>
      <ul aria-labelledby={headingId} className="surface">
        {instructions.map((instruction, index) => (
          <LinkListItem
            key={formatInstruction(instruction)}
            primary={
              <>
                {index + 1}. <InstructionText step={instruction} />
              </>
            }
          />
        ))}
      </ul>
    </section>
  );
}
