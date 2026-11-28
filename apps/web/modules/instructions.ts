import { P, match } from 'ts-pattern';

/** An emphasized span of a step: a measurement or an ingredient name,
 * bolded so frequent readers spot the amounts at a glance — they know the
 * technique, the numbers are what change per recipe. */
type InstructionPart = { text: string; strong: true };

/** A step: plain prose, or spans with emphasized measurements mixed in. */
export type Instruction = string | readonly (string | InstructionPart)[];

/** Marks a measurement or ingredient name as emphasized. */
export function strong(text: string): InstructionPart {
  return { text, strong: true };
}

/** Flattens a step back to plain text (list keys, test assertions). */
export function formatInstruction(step: Instruction): string {
  return match(step)
    .with(P.string, (text) => text)
    .otherwise((parts) =>
      parts
        .map((part) =>
          match(part)
            .with(P.string, (text) => text)
            .otherwise(({ text }) => text),
        )
        .join(''),
    );
}
