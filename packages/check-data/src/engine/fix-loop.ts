import type { Corpus } from '../corpus/corpus.ts';
import type { Diagnostic } from '../infra/diagnostic.ts';
import { checkCorpus, type Rule } from '../rules/rule.ts';
import { applyFixes } from './apply-fixes.ts';
import type { DataStore } from './data-store.ts';
import type { Fix } from './fix.ts';
import type { JsonWriter } from './writer.ts';

/** The passes the loop runs before it gives up on the fixes settling. */
const MAX_PASSES = 5;

/** How the fix loop ended. */
export interface FixLoopOutcome {
  /** The corpus the first pass read, before any fix. */
  first: Corpus;
  /** The corpus the last pass read. */
  last: Corpus;
  /** The diagnostics whose fix landed, pass after pass, in rule order. */
  applied: readonly Diagnostic[];
  /** What the last pass found that no fix resolves. */
  remaining: readonly Diagnostic[];
  /** What the engine itself reports: refused fixes, unformattable files, no fixpoint. */
  problems: readonly Diagnostic[];
  /** Whether a pass found nothing left to fix; the store is only worth writing then. */
  converged: boolean;
}

type FixableDiagnostic = Extract<Diagnostic, { severity: 'error' }> & { fix: Fix };

function isFixable(diagnostic: Diagnostic): diagnostic is FixableDiagnostic {
  return diagnostic.severity === 'error' && diagnostic.fix !== undefined;
}

/**
 * Runs the rules over the store until they find nothing left to fix: each
 * pass reads a fresh corpus from the store, collects the fixes the rules
 * propose and applies them in memory. A pass that still proposes fixes on
 * the last allowed pass means the fixes do not settle — the run fails with
 * the rules still fixing, and the store must not be written.
 */
export async function runFixLoop(
  store: DataStore,
  options: {
    rules: readonly Rule[];
    readCorpus: () => Corpus;
    write: JsonWriter;
  },
): Promise<FixLoopOutcome> {
  const applied: Diagnostic[] = [];
  const problems = new Map<string, Diagnostic>();
  let first: Corpus | undefined;

  for (let pass = 1; ; pass++) {
    const corpus = options.readCorpus();
    first ??= corpus;
    const diagnostics = checkCorpus(options.rules, corpus);
    const fixable = diagnostics.filter(isFixable);
    const remaining = diagnostics.filter((diagnostic) => !isFixable(diagnostic));
    const outcome = { first, last: corpus, applied, remaining };

    if (fixable.length === 0) {
      return { ...outcome, problems: [...problems.values()], converged: true };
    }
    if (pass === MAX_PASSES) {
      const unsettled = notSettling(fixable);
      return {
        ...outcome,
        problems: [...problems.values(), unsettled],
        converged: false,
      };
    }

    const { landed, problems: refused } = await applyFixes(
      store,
      corpus.files,
      fixable.map((diagnostic) => diagnostic.fix),
      options.write,
    );
    applied.push(...fixable.filter((diagnostic) => landed.has(diagnostic.fix)));
    for (const problem of refused) {
      problems.set(`${problem.file}: ${problem.message}`, problem);
    }
  }
}

/** The failure of a loop whose fixes keep coming: the rules still fixing, and their files. */
function notSettling(fixable: readonly FixableDiagnostic[]): Diagnostic {
  const rules = [...new Set(fixable.map((diagnostic) => diagnostic.rule))];
  const files = [...new Set(fixable.flatMap((diagnostic) => diagnostic.file ?? []))];
  return {
    rule: 'fix-loop',
    severity: 'error',
    message:
      `The fixes did not settle after ${MAX_PASSES} passes: ${rules.join(', ')} still ` +
      `fix ${files.join(', ')}. Nothing was written.`,
  };
}
