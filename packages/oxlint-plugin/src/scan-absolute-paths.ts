#!/usr/bin/env -S node --no-warnings

/**
 * Whole-tree scan for absolute local paths baked into test files — the step
 * of the lint pipeline that keeps a test from passing only on the machine
 * that wrote it. A literal `/Users/<name>/…` in a fixture, snapshot or
 * expectation fails every run elsewhere, so the failure lands on CI instead
 * of on the author.
 *
 *   node packages/oxlint-plugin/src/scan-absolute-paths.ts
 *
 * Runs as part of the root `yarn lint` script, so local runs and CI's lint
 * job both fail on it. Paths a test builds at runtime (`os.tmpdir()`,
 * `path.join`, `import.meta.dirname`) carry no path text and stay silent —
 * see `absolutePaths.ts` for the patterns and why `/tmp/` is not one.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { findAbsolutePaths, isTestFilePath } from './absolutePaths.ts';
import { listGitFiles, ROOT } from './gitFiles.ts';

const testFiles = (await listGitFiles()).filter(isTestFilePath);

let failures = 0;
for (const path of testFiles) {
  let content: string;
  try {
    content = await readFile(join(ROOT, path), 'utf8');
  } catch {
    // Unreadable right now (deleted-but-listed, permissions): git or the run
    // that needs the file fails on it already.
    continue;
  }
  for (const { line, text } of findAbsolutePaths(content)) {
    failures++;
    console.error(
      `::error::${path}:${line}: absolute local path in a test file, which only exists on the machine that wrote it — build the path at runtime instead: ${text}`,
    );
  }
}

if (failures > 0) {
  console.error(
    `
ABSOLUTE LOCAL PATHS IN TESTS (${failures}) — replace the literal with a path built at runtime (os.tmpdir(), path.join, import.meta.dirname) and regenerate the snapshot.`,
  );
  process.exit(1);
}
