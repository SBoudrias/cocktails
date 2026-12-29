#!/usr/bin/env -S node --no-warnings

/**
 * Differential parity harness for check-data.
 *
 *   yarn workspace @cocktails/check-data parity [--against <ref>]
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
 * Nothing outside the scratch repo under the OS temp directory is touched.
 */
import { fixtures, readDataFile } from './parity-fixtures.ts';
import {
  createScratch,
  diffReports,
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

const USAGE = 'yarn workspace @cocktails/check-data parity [--against <ref>]';

function parseArgs(argv: readonly string[]): { against?: string } {
  const index = argv.indexOf('--against');
  if (index === -1) return {};
  const value = argv[index + 1];
  if (!value || value.startsWith('-')) {
    throw new Error(`--against needs a git ref\n\n${USAGE}`);
  }
  return { against: value };
}

/** Which of the migration's obligations a fixture checks. */
interface ComparedOutcome {
  name: string;
  /** Expectations the working-tree run did not meet: the seeds no longer fire. */
  missingExpectations: string[];
  /** The two sides' diff, when they moved. */
  diff?: string;
}

interface ContractOutcome {
  name: string;
  /** The assertions that do not hold yet; empty means the bug is fixed. */
  unmet: string[];
}

/** How one compared fixture ended, as the report's left column. */
function comparedState(outcome: ComparedOutcome): string {
  if (outcome.missingExpectations.length > 0) return 'SEED LOST';
  if (outcome.diff) return 'DIFFERS';
  return 'identical';
}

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

async function main(): Promise<number> {
  const { against } = parseArgs(process.argv.slice(2));
  const ref = against ?? (await mergeBaseWithMain());
  const compared = fixtures.filter((fixture) => fixture.contract === undefined);
  const contracted = fixtures.filter((fixture) => fixture.contract !== undefined);

  console.log(`check-data parity: ${ref} vs the working tree`);
  const scratch = await createScratch();
  console.log(`scratch repo: ${scratch.root}\n`);

  try {
    /** Each side's report per fixture, keyed `${side}/${fixture}`. */
    const reports = new Map<string, string>();
    const contractRuns: ContractOutcome[] = [];

    for (const side of ['ref', 'worktree'] as const) {
      await prepareSide(scratch, side, ref);
      for (const fixture of compared) {
        const capture = await runFixture(scratch, fixture.name);
        reports.set(`${side}/${fixture.name}`, runReport(capture));
      }
      if (side === 'ref') continue;

      // The contracts assert what the working tree owes, so the ref side has
      // nothing to add for them.
      for (const fixture of contracted) {
        const capture = await runFixture(scratch, fixture.name);
        if (!fixture.contract) continue;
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
      const worktreeReport = reports.get(`worktree/${fixture.name}`) ?? '';
      outcomes.push({
        name: fixture.name,
        missingExpectations: fixture.expects.filter(
          (text) => !worktreeReport.includes(text),
        ),
        diff: await diffReports(scratch, fixture.name, ref, {
          ref: reports.get(`ref/${fixture.name}`) ?? '',
          worktree: worktreeReport,
        }),
      });
    }

    const differing = outcomes.filter((outcome) => outcome.diff !== undefined);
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
      console.log(`
seeds that no longer reach their check (the corpus moved under them):`);
      for (const outcome of lostSeeds) {
        const summary = fixtures.find(
          (fixture) => fixture.name === outcome.name,
        )!.summary;
        console.log(`  ${outcome.name}: ${summary}`);
        for (const text of outcome.missingExpectations) {
          console.log(`    missing: ${text}`);
        }
      }
    }

    if (differing.length > 0) {
      console.log(`
${differing.length} fixture(s) moved between ${ref} and the working tree:`);
      for (const outcome of differing) {
        console.log(`\n  ${outcome.name}`);
        printDiff(outcome.diff!);
      }
    }

    console.log(`
known failing: ${knownFailing.length} (the bugs the migration fixes; asserted, not compared)`);
    for (const contract of knownFailing) {
      console.log(`  ${contract.name}`);
      for (const assertion of contract.unmet) console.log(`    - ${assertion}`);
    }

    if (fixed.length > 0) {
      console.log(`
${fixed.length} contract(s) now hold — turn them into compared fixtures:`);
      for (const contract of fixed) console.log(`  ${contract.name}`);
    }

    return differing.length > 0 || lostSeeds.length > 0 || fixed.length > 0 ? 1 : 0;
  } finally {
    await removeScratch(scratch);
  }
}

process.exit(await main());
