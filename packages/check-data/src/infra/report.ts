import { logger, type RunMode } from '../cli-util.ts';
import type { Corpus } from '../corpus/corpus.ts';
import type { Rule } from '../rules/rule.ts';
import type { Diagnostic } from './diagnostic.ts';

/** The banner the files a `--check` run would change print under. */
const PENDING_TITLE = '🔎 Files check-data would change';

/** What the report prints: what the fixes changed and what the run still finds. */
interface ReportInput {
  rules: readonly Rule[];
  /** The corpus the last pass read: the rules that skip, skip on it. */
  corpus: Corpus;
  /** The diagnostics whose fix landed. */
  applied: readonly Diagnostic[];
  /** What the last pass found that no fix resolves. */
  remaining: readonly Diagnostic[];
  /** What the engine reports about the fixes themselves. */
  problems: readonly Diagnostic[];
  /** `check`: the run wrote nothing, so the fixes it found are drift. */
  mode: RunMode;
  /** The files a `check` run would change; empty in a fixing run. */
  pending: readonly Diagnostic[];
}

/**
 * Prints the run, rule by rule — the rules sharing a title under one banner —
 * and returns its exit code: 1 on any error left, any fix that needs a
 * review, any problem applying the fixes, or any file a `--check` run would
 * have changed.
 */
export function printReport(input: ReportInput): number {
  for (const section of Map.groupBy(input.rules, (rule) => rule.title)) {
    printSection(section, input);
  }
  for (const problem of input.problems) printLine(problem);
  printPending(input.pending);

  // In `--check`, the files the run would change carry the failure: a fix
  // that left the bytes on disk as they were is no drift.
  const failed =
    input.remaining.some((diagnostic) => diagnostic.severity === 'error') ||
    input.applied.some(
      (diagnostic) => diagnostic.severity === 'error' && diagnostic.review === true,
    ) ||
    input.problems.length > 0 ||
    input.pending.some((diagnostic) => diagnostic.severity === 'error');
  return failed ? 1 : 0;
}

function printSection(
  [title, rules]: [string, readonly Rule[]],
  input: ReportInput,
): void {
  logger.header(title);
  let footer = 'Done!';

  for (const rule of rules) {
    for (const diagnostic of input.applied) {
      if (diagnostic.rule === rule.id) printApplied(diagnostic, input.mode);
    }
    const skipped = rule.skipWhen?.(input.corpus);
    if (skipped !== undefined) {
      footer = skipped;
      continue;
    }
    for (const diagnostic of input.remaining) {
      if (diagnostic.rule === rule.id) printLine(diagnostic);
    }
  }

  logger.footer(footer);
}

/**
 * An applied fix prints the change it made; one that needs a review prints as
 * a failure — as does any applied fix in `--check`, where it was not written.
 */
function printApplied(diagnostic: Diagnostic, mode: RunMode): void {
  if (diagnostic.severity !== 'error') return;
  if (diagnostic.review) {
    logger.error(diagnostic.message);
    return;
  }
  if (diagnostic.fix?.op === 'update' && diagnostic.fix.quiet) return;
  if (mode === 'check') {
    logger.error(diagnostic.message);
    return;
  }
  logger.change(diagnostic.message);
}

/** The files a `--check` run would change, in their own section; quiet fixes only show here. */
function printPending(pending: readonly Diagnostic[]): void {
  if (pending.length === 0) return;
  logger.header(PENDING_TITLE);
  for (const diagnostic of pending) printLine(diagnostic);
  logger.footer('Run yarn check-data to write them.');
}

/** A finding the run is left with, and the schema errors under it. */
function printLine(diagnostic: Diagnostic): void {
  if (diagnostic.severity === 'warn') {
    logger.warn(diagnostic.message);
    return;
  }
  logger.error(diagnostic.message);
  if (diagnostic.schemaErrors) console.error(diagnostic.schemaErrors);
}
