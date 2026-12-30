import { logger } from '../cli-util.ts';
import type { Diagnostic } from './diagnostic.ts';

/** The logger line each severity prints as. */
const PRINT: Record<Diagnostic['severity'], (message: string) => void> = {
  error: (message) => logger.error(message),
  warn: (message) => logger.warn(message),
  fix: (message) => logger.change(message),
};

/**
 * The diagnostics of a run, in the order the checks emitted them: the exit
 * code and the output both come from this list, not from the checks that
 * filled it.
 */
export class Report {
  readonly #diagnostics: Diagnostic[] = [];

  add(diagnostic: Diagnostic): void {
    this.#diagnostics.push(diagnostic);
  }

  /** Every diagnostic the run emitted, in emission order. */
  diagnostics(): readonly Diagnostic[] {
    return this.#diagnostics;
  }

  /** 1 as soon as one diagnostic is an error, 0 otherwise. */
  getExitCode(): number {
    return this.#diagnostics.some((diagnostic) => diagnostic.severity === 'error')
      ? 1
      : 0;
  }
}

/**
 * The report of the run: the check adapters emit into it, and the CLI asks it
 * for the exit code.
 */
export const report = new Report();

/** Records one diagnostic in the run's report and prints it the way its severity prints. */
export function emit(diagnostic: Diagnostic): void {
  report.add(diagnostic);
  PRINT[diagnostic.severity](diagnostic.message);
}

/**
 * A check module's handle on the report: it stamps the module's rule id on
 * every diagnostic and prints it where it always printed.
 */
export function reporterFor(rule: string) {
  return {
    fail(message: string, file?: string): void {
      emit({ rule, severity: 'error', message, file });
    },
    warn(message: string, file?: string): void {
      emit({ rule, severity: 'warn', message, file });
    },
    fix(message: string, file?: string): void {
      emit({ rule, severity: 'fix', message, file });
    },
  };
}
