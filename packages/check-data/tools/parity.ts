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
 * asserted as contracts instead, since the behaviour of the ref side may be
 * the bug: a contract that does not hold fails the run.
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
  type ContractFixture,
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

/** The scratch repo one run works in, and the ref it compares the working tree to. */
interface Parity {
  readonly scratch: Scratch;
  readonly ref: string;
  readonly semantic: boolean;
}

/** Every fixture captured: the compared ones on both sides, the contracts on the working tree. */
interface CapturedRuns {
  /** Each side's capture per fixture, keyed `${side}/${fixture}`. */
  readonly runs: ReadonlyMap<string, RunCapture>;
  readonly contractRuns: readonly ContractOutcome[];
}

/** What makes a run fail: fixtures that moved, lost their seed, or broke a contract. */
interface Failures {
  readonly differing: readonly ComparedOutcome[];
  readonly lostSeeds: readonly ComparedOutcome[];
  readonly failing: readonly ContractOutcome[];
}

/** The fixtures compared between the two sides, and the ones whose contract is asserted. */
const comparedFixtures = fixtures.filter((fixture) => !isContractFixture(fixture));
const contractedFixtures = fixtures.filter(isContractFixture);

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
  return runCheckData(scratch, fixture.args);
}

function printDiff(diff: string): void {
  for (const line of diff.split('\n')) console.log(`    ${line}`);
}

function heading(lines: string[]): void {
  console.log(`\n${lines.join('\n')}`);
}

/** Compares the two runs of a fixture in the requested mode. */
async function compare(
  parity: Parity,
  fixture: Fixture,
  runs: { ref: RunCapture; worktree: RunCapture },
): Promise<ComparedOutcome> {
  const exact = parity.semantic ? exactReport : runReport;
  // The expectations are substrings of the printed output, so they are matched
  // against the exact text in both modes: they guard the seed, not the diff.
  const missingExpectations = fixture.expects.filter(
    (text) => !runReport(runs.worktree).includes(text),
  );
  const diff = await diffReports(parity.scratch, fixture.name, parity.ref, {
    ref: exact(runs.ref),
    worktree: exact(runs.worktree),
  });

  const semanticDiff: string[] = [];
  if (parity.semantic) {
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

/** One asserted fixture, run on the working tree. */
async function contractOutcome(
  parity: Parity,
  fixture: ContractFixture,
): Promise<ContractOutcome> {
  const capture = await runFixture(parity.scratch, fixture.name);
  return {
    name: fixture.name,
    unmet: await fixture.contract({
      capture,
      readData: (relativePath) => readDataFile(parity.scratch.root, relativePath),
    }),
  };
}

/**
 * Seeds and captures every fixture: the compared ones on both sides, then the
 * contracts on the working tree alone — they assert what it owes.
 */
async function captureRuns(parity: Parity): Promise<CapturedRuns> {
  const runs = new Map<string, RunCapture>();
  const contractRuns: ContractOutcome[] = [];

  for (const side of ['ref', 'worktree'] as const) {
    await prepareSide(parity.scratch, side, parity.ref);
    for (const fixture of comparedFixtures) {
      runs.set(`${side}/${fixture.name}`, await runFixture(parity.scratch, fixture.name));
    }
    if (side === 'ref') continue;
    for (const fixture of contractedFixtures) {
      contractRuns.push(await contractOutcome(parity, fixture));
    }
  }

  return { runs, contractRuns };
}

/** Compares the two sides of every compared fixture. */
async function compareRuns(
  parity: Parity,
  runs: ReadonlyMap<string, RunCapture>,
): Promise<ComparedOutcome[]> {
  const outcomes: ComparedOutcome[] = [];
  for (const fixture of comparedFixtures) {
    const refRun = runs.get(`ref/${fixture.name}`);
    const worktreeRun = runs.get(`worktree/${fixture.name}`);
    if (!refRun || !worktreeRun) throw new Error(`No run captured for ${fixture.name}`);
    outcomes.push(await compare(parity, fixture, { ref: refRun, worktree: worktreeRun }));
  }
  return outcomes;
}

/** The outcomes that make a run fail. */
function failuresOf(
  outcomes: readonly ComparedOutcome[],
  contractRuns: readonly ContractOutcome[],
): Failures {
  return {
    differing: outcomes.filter((outcome) => comparedState(outcome) === 'DIFFERS'),
    lostSeeds: outcomes.filter((outcome) => outcome.missingExpectations.length > 0),
    failing: contractRuns.filter((contract) => contract.unmet.length > 0),
  };
}

/** One line per fixture of the run, in fixture order, with how it ended. */
function printOutcomes(
  outcomes: readonly ComparedOutcome[],
  contractRuns: readonly ContractOutcome[],
): void {
  for (const fixture of fixtures) {
    const outcome = outcomes.find((candidate) => candidate.name === fixture.name);
    if (outcome) {
      console.log(`${comparedState(outcome).padEnd(10)} ${fixture.name}`);
      continue;
    }
    const contract = contractRuns.find((candidate) => candidate.name === fixture.name);
    const state = contract && contract.unmet.length > 0 ? 'FAILING' : 'pass';
    console.log(`${state.padEnd(10)} ${fixture.name}`);
  }
}

/** The sections detailing what failed, under the outcome lines. */
function printFailures(failures: Failures, ref: string): void {
  if (failures.lostSeeds.length > 0) {
    heading(['seeds that no longer reach their check (the corpus moved under them):']);
    for (const outcome of failures.lostSeeds) {
      const fixture = fixtures.find((candidate) => candidate.name === outcome.name)!;
      console.log(`  ${outcome.name}: ${fixture.summary}`);
      for (const text of outcome.missingExpectations) {
        console.log(`    missing: ${text}`);
      }
    }
  }

  if (failures.differing.length > 0) {
    heading([
      `${failures.differing.length} fixture(s) moved between ${ref} and the working tree:`,
    ]);
    for (const outcome of failures.differing) {
      console.log(`\n  ${outcome.name}`);
      if (outcome.diff) printDiff(outcome.diff);
      for (const line of outcome.semanticDiff) console.log(`    ${line}`);
    }
  }

  if (failures.failing.length > 0) {
    heading([`${failures.failing.length} contract(s) do not hold:`]);
    for (const contract of failures.failing) {
      console.log(`  ${contract.name}`);
      for (const assertion of contract.unmet) console.log(`    - ${assertion}`);
    }
  }
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const ref = options.against ?? (await mergeBaseWithMain());

  const mode = options.semantic ? ' (semantic)' : '';
  console.log(`check-data parity${mode}: ${ref} vs the working tree`);
  const scratch = await createScratch();
  console.log(`scratch repo: ${scratch.root}\n`);

  const parity: Parity = { scratch, ref, semantic: options.semantic };
  try {
    const { runs, contractRuns } = await captureRuns(parity);
    const outcomes = await compareRuns(parity, runs);
    const failures = failuresOf(outcomes, contractRuns);

    printOutcomes(outcomes, contractRuns);
    printFailures(failures, ref);

    return failures.differing.length > 0 ||
      failures.lostSeeds.length > 0 ||
      failures.failing.length > 0
      ? 1
      : 0;
  } finally {
    await removeScratch(scratch);
  }
}

process.exit(await main());
