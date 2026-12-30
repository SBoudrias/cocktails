import type { ErrorObject } from 'ajv';
import type { Fix } from '../engine/fix.ts';

/** What every diagnostic carries: the rule that found it, the file, the message. */
interface DiagnosticBase {
  /** The rule that emitted it: 'servings', 'taxonomy-parity', … */
  rule: string;
  /** The data file the finding is about, when the rule has its path at hand. */
  file?: string;
  /** The text the reporter prints; embedded newlines become continuation lines. */
  message: string;
}

/**
 * One finding a rule reports, as data: which rule found it, how bad it is,
 * the message it prints, and the fix that resolves it. The reporter owns the
 * output, a rule only describes what it found.
 *
 * A warning only reports. An error fails the run, unless it carries a fix:
 * the fix loop applies it, and it prints as the change it made — still
 * failing the run when the change needs a review (a created stub, a removed
 * credit).
 */
export type Diagnostic =
  | (DiagnosticBase & { severity: 'warn' })
  | (DiagnosticBase & {
      severity: 'error';
      fix?: Fix;
      /** The fix lands, and the run still fails: its diff needs a reviewer. */
      review?: true;
      /** What the schema rejected, printed bare under the message. */
      schemaErrors?: readonly ErrorObject[];
    });
