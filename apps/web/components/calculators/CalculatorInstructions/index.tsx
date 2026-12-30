import type { ReactNode } from 'react';
import InstructionText from '#/components/InstructionText';
import { List, ListRow, ListSubheader } from '#/components/ui/list';
import { formatInstruction, type Instruction } from '#/modules/recipe/instructions';

/**
 * The numbered instructions the technique calculators render below their
 * card: a subheader above a surface block of divider rows, each row numbered
 * like a recipe's steps. Optional `controls` render directly above the steps
 * list (e.g. a technique toggle that only affects the instructions).
 */
export function CalculatorInstructions({
  steps,
  controls,
}: {
  steps: readonly Instruction[];
  controls?: ReactNode;
}) {
  return (
    <section aria-label="Instructions">
      <List>
        <li>
          <ListSubheader>Instructions</ListSubheader>
          {/* The page-edge gutter, not a fixed 16px: from md up the gutter
              goes to 0 so a full-width control spans the reading column
              exactly as the card above and the steps block below it do. */}
          {controls && (
            <div className="flex flex-col gap-4 px-(--page-inset) pb-3">{controls}</div>
          )}
          <ul className="surface">
            {steps.map((step, index) => (
              <ListRow key={formatInstruction(step)}>
                <span className="my-1 flex-1 text-left">
                  {index + 1}. <InstructionText step={step} />
                </span>
              </ListRow>
            ))}
          </ul>
        </li>
      </List>
    </section>
  );
}
