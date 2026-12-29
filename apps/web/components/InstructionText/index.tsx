import { P, match } from 'ts-pattern';
import type { Instruction } from '#/modules/recipe/instructions';

/** Renders one instruction step, bolding the emphasized measurement and
 * ingredient spans (see `strong`) so they pop at a glance. */
export default function InstructionText({ step }: { step: Instruction }) {
  return match(step)
    .with(P.string, (text) => text)
    .otherwise((parts) =>
      parts.map((part) =>
        match(part)
          .with(P.string, (text) => text)
          .with({ strong: true }, ({ text }) => <strong key={text}>{text}</strong>)
          .exhaustive(),
      ),
    );
}
