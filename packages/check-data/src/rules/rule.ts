import type { Corpus } from '../corpus/corpus.ts';
import type { Diagnostic } from '../infra/diagnostic.ts';

/** One finding a rule reports: the run stamps the rule's id on it. */
export type Finding = Diagnostic extends infer D
  ? D extends Diagnostic
    ? Omit<D, 'rule'>
    : never
  : never;

/**
 * One check of the corpus. A rule reads the model and returns what it found,
 * with the fix that resolves it when it has one: it never writes, never
 * logs, and holds no state of its own.
 */
export interface Rule {
  /** The rule id every diagnostic it emits carries. */
  readonly id: string;
  /** The banner the report prints the rule's lines under; rules sharing one print together. */
  readonly title: string;
  /** Why the rule cannot check this corpus; the report prints it in place of the check. */
  readonly skipWhen?: (corpus: Corpus) => string | undefined;
  readonly check: (corpus: Corpus) => Diagnostic[];
}

interface RuleDefinition {
  readonly id: string;
  readonly title: string;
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

/** What the rules find in one corpus: a skipped rule finds nothing. */
export function checkCorpus(rules: readonly Rule[], corpus: Corpus): Diagnostic[] {
  return rules.flatMap((rule) =>
    rule.skipWhen?.(corpus) === undefined ? rule.check(corpus) : [],
  );
}
