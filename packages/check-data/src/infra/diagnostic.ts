/**
 * One finding a check reports, as data: which check found it, how bad it is,
 * and the message it prints. The reporter owns the output, a check only
 * describes what it found.
 */
export interface Diagnostic {
  /** The check module that emitted it: 'servings', 'taxonomy-parity', … */
  rule: string;
  /** 'error' fails the run; 'warn' and 'fix' only report. */
  severity: 'error' | 'warn' | 'fix';
  /** The data file the finding is about, when the check has its path at hand. */
  file?: string;
  /** The text the reporter prints; embedded newlines become continuation lines. */
  message: string;
}
