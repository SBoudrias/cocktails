#!/usr/bin/env -S node --no-warnings

/**
 * Differential parity harness for check-data.
 *
 *   yarn workspace @cocktails/check-data parity [--against <ref>] [--semantic]
 *
 * The migration of check-data to a read-only rule engine must not move a
 * single message or a single byte it writes. This runs the CLI twice over the
 * same seeded scratch copy of packages/data — once with the check-data source
 * as of <ref> (default: the merge-base with origin/main), once with the
 * working tree — and reports every fixture whose output, git status or git
 * diff moved between the two. Comparing two runs instead of a recorded golden
 * keeps the corpus' own noise out of the result: a data PR that changes what
 * check-data warns about changes both sides equally, and the glob order a
 * filesystem returns is the same for both. The two reproduced bugs are
 * asserted as contracts instead, since today's behaviour of each is the bug;
 * they are reported as known failing until the fix engine lands.
 *
 * `--semantic` judges the run the way a regrouping PR is allowed to change it:
 * the exit code and the files written stay byte-exact, while stdout and stderr
 * are compared as a multiset of diagnostic items — section banners, glyphs,
 * emoji and `Done!` footers drop out, and only a message that appears on one
 * side alone is reported. Exact is the default: the message changes a PR
 * intends are its own to list.
 *
 * Nothing outside the scratch repo under the OS temp directory is touched.
 */
import {
  fixtures,
  isContractFixture,
  readDataFile,
  type Fixture,
} from './parity-fixtures.ts';
import {
  createScratch,
  diagnosticItems,
  diffReports,
  exactReport,
  itemDifference,
  mergeBaseWithMain,
  prepareSide,
  removeScratch,
  resetScratch,
  runCheckData,
  runReport,
  seedScratch,
  type RunCapture,
  type Scratch,
} from './parity-scratch.ts';

const USAGE =
  'yarn workspace @cocktails/check-data parity [--against <ref>] [--semantic]';

interface Options {
  against?: string;
  semantic: boolean;
}

function parseArgs(argv: readonly string[]): Options {
  const options: Options = { semantic: argv.includes('--semantic') };
  const index = argv.indexOf('--against');
  if (index === -1) return options;
  const value = argv[index + 1];
  if (!value || value.startsWith('-')) {
    throw new Error(`--against needs a git ref\n\n${USAGE}`);
  }
  return { ...options, against: value };
}

/** One compared fixture: the runs of both sides, and how they ended. */
interface ComparedOutcome {
  name: string;
  /** Expectations the working-tree run did not meet: the seeds no longer fire. */
  missingExpectations: string[];
  /** The two sides' diff of the always-exact part, when it moved. */
  diff?: string;
  /** The diagnostics only one side printed, semantic mode only. */
  semanticDiff: string[];
}

/** One asserted fixture: the assertions of its contract that do not hold yet. */
interface ContractOutcome {
  name: string;
  /** Empty means the bug the fixture reproduces is fixed. */
  unmet: string[];
}

/** How one compared fixture ended, as the report's left column. */
function comparedState(outcome: ComparedOutcome): string {
  if (outcome.missingExpectations.length > 0) return 'SEED LOST';
  if (outcome.diff || outcome.semanticDiff.length > 0) return 'DIFFERS';
  return 'identical';
}

/** Seeds one fixture and captures the run. */
async function runFixture(scratch: Scratch, name: string): Promise<RunCapture> {
  const fixture = fixtures.find((candidate) => candidate.name === name);
  if (!fixture) throw new Error(`Unknown fixture: ${name}`);
  await resetScratch(scratch);
  await seedScratch(scratch, fixture.seed, `seed: ${fixture.name}`);
  return runCheckData(scratch);
}

function printDiff(diff: string): void {
  for (const line of diff.split('\n')) console.log(`    ${line}`);
}

function heading(lines: string[]): void {
  console.log(`\n${lines.join('\n')}`);
}

/** Compares the two runs of a fixture in the requested mode. */
async function compare(
  scratch: Scratch,
  fixture: Fixture,
  ref: string,
  options: { semantic: boolean },
  runs: { ref: RunCapture; worktree: RunCapture },
): Promise<ComparedOutcome> {
  const exact = options.semantic ? exactReport : runReport;
  // The expectations are substrings of the printed output, so they are matched
  // against the exact text in both modes: they guard the seed, not the diff.
  const missingExpectations = fixture.expects.filter(
    (text) => !runReport(runs.worktree).includes(text),
  );
  const diff = await diffReports(scratch, fixture.name, ref, {
    ref: exact(runs.ref),
    worktree: exact(runs.worktree),
  });

  const semanticDiff: string[] = [];
  if (options.semantic) {
    const { onlyInRef, onlyInWorktree } = itemDifference(
      diagnosticItems(runs.ref),
      diagnosticItems(runs.worktree),
    );
    semanticDiff.push(
      ...onlyInRef.map((item) => `- only in ref: ${item}`),
      ...onlyInWorktree.map((item) => `+ only in worktree: ${item}`),
    );
  }

  return { name: fixture.name, missingExpectations, diff, semanticDiff };
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const ref = options.against ?? (await mergeBaseWithMain());
  const compared = fixtures.filter((fixture) => !isContractFixture(fixture));
  const contracted = fixtures.filter(isContractFixture);

  const mode = options.semantic ? ' (semantic)' : '';
  console.log(`check-data parity${mode}: ${ref} vs the working tree`);
  const scratch = await createScratch();
  console.log(`scratch repo: ${scratch.root}\n`);

  try {
    /** Each side's capture per fixture, keyed `${side}/${fixture}`. */
    const runs = new Map<string, RunCapture>();
    const contractRuns: ContractOutcome[] = [];

    for (const side of ['ref', 'worktree'] as const) {
      await prepareSide(scratch, side, ref);
      for (const fixture of compared) {
        runs.set(`${side}/${fixture.name}`, await runFixture(scratch, fixture.name));
      }
      if (side === 'ref') continue;

      // The contracts assert what the working tree owes, so the ref side has
      // nothing to add for them.
      for (const fixture of contracted) {
        const capture = await runFixture(scratch, fixture.name);
        contractRuns.push({
          name: fixture.name,
          unmet: await fixture.contract({
            capture,
            readData: (relativePath) => readDataFile(scratch.root, relativePath),
          }),
        });
      }
    }

    const outcomes: ComparedOutcome[] = [];
    for (const fixture of compared) {
      const refRun = runs.get(`ref/${fixture.name}`);
      const worktreeRun = runs.get(`worktree/${fixture.name}`);
      if (!refRun || !worktreeRun) throw new Error(`No run captured for ${fixture.name}`);
      outcomes.push(
        await compare(scratch, fixture, ref, options, {
          ref: refRun,
          worktree: worktreeRun,
        }),
      );
    }

    const differing = outcomes.filter((outcome) => comparedState(outcome) === 'DIFFERS');
    const lostSeeds = outcomes.filter(
      (outcome) => outcome.missingExpectations.length > 0,
    );
    const fixed = contractRuns.filter((contract) => contract.unmet.length === 0);
    const knownFailing = contractRuns.filter((contract) => contract.unmet.length > 0);

    for (const fixture of fixtures) {
      const outcome = outcomes.find((candidate) => candidate.name === fixture.name);
      if (outcome) {
        console.log(`${comparedState(outcome).padEnd(10)} ${fixture.name}`);
        continue;
      }
      const contract = contractRuns.find((candidate) => candidate.name === fixture.name);
      const state = contract && contract.unmet.length > 0 ? 'known failing' : 'FIXED';
      console.log(`${state.padEnd(10)} ${fixture.name}`);
    }

    if (lostSeeds.length > 0) {
      heading(['seeds that no longer reach their check (the corpus moved under them):']);
      for (const outcome of lostSeeds) {
        const fixture = fixtures.find((candidate) => candidate.name === outcome.name)!;
        console.log(`  ${outcome.name}: ${fixture.summary}`);
        for (const text of outcome.missingExpectations) {
          console.log(`    missing: ${text}`);
        }
      }
    }

    if (differing.length > 0) {
      heading([
        `${differing.length} fixture(s) moved between ${ref} and the working tree:`,
      ]);
      for (const outcome of differing) {
        console.log(`\n  ${outcome.name}`);
        if (outcome.diff) printDiff(outcome.diff);
        for (const line of outcome.semanticDiff) console.log(`    ${line}`);
      }
    }

    heading([
      `known failing: ${knownFailing.length}`,
      '  (the bugs the migration fixes; asserted, not compared)',
    ]);
    for (const contract of knownFailing) {
      console.log(`  ${contract.name}`);
      for (const assertion of contract.unmet) console.log(`    - ${assertion}`);
    }

    if (fixed.length > 0) {
      heading([
        `${fixed.length} contract(s) now hold — turn them into compared fixtures:`,
      ]);
      for (const contract of fixed) console.log(`  ${contract.name}`);
    }

    return differing.length > 0 || lostSeeds.length > 0 || fixed.length > 0 ? 1 : 0;
  } finally {
    await removeScratch(scratch);
  }
}

process.exit(await main());
