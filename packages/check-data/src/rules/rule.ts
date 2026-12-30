import { logger } from '../cli-util.ts';
import type { Corpus } from '../corpus/corpus.ts';
import type { Diagnostic } from '../infra/diagnostic.ts';
import { emit } from '../infra/report.ts';

/** One finding a rule reports: the run stamps the rule's id on it. */
export type Finding = Omit<Diagnostic, 'rule'>;

/**
 * One check of the corpus. A rule reads the model and returns what it found:
 * it never writes, never logs, and holds no state of its own.
 */
export interface Rule {
  /** The check module the diagnostics carry as their rule id. */
  readonly id: string;
  /** The banner the run prints while the rule checks, for a rule that prints one. */
  readonly title?: string;
  /** Why the rule cannot check this corpus; the run prints it in place of the check. */
  readonly skipWhen?: (corpus: Corpus) => string | undefined;
  readonly check: (corpus: Corpus) => Diagnostic[];
}

interface RuleDefinition {
  readonly id: string;
  readonly title?: string;
  readonly skipWhen?: (corpus: Corpus) => string | undefined;
  readonly check: (corpus: Corpus) => Finding[];
}

/** Defines a rule: every finding its check returns carries the rule's id. */
export function defineRule(definition: RuleDefinition): Rule {
  const { id, check, ...rest } = definition;
  return {
    id,
    ...rest,
    check: (corpus) => check(corpus).map((finding) => ({ rule: id, ...finding })),
  };
}

/** Runs rules over one corpus snapshot, printing each rule's banner around its findings. */
export function runRules(rules: readonly Rule[], corpus: Corpus): void {
  for (const rule of rules) {
    if (rule.title !== undefined) logger.header(rule.title);

    const skipped = rule.skipWhen?.(corpus);
    if (skipped !== undefined) {
      logger.footer(skipped);
      continue;
    }

    for (const diagnostic of rule.check(corpus)) emit(diagnostic);
    if (rule.title !== undefined) logger.footer('Done!');
  }
}
