#!/usr/bin/env node
/**
 * oxlint's type-aware mode runs the `tsrs-lint` binary it discovers (the
 * `tsrs-lint` on PATH, or the path in OXLINT_TSGOLINT_PATH). A tsconfig that
 * carries `contentMappers` — packages/data does, for the `.podcast` data
 * files — makes tsrs-lint refuse to lint until `--runExternalCode` is passed,
 * and oxlint 1.98 has no flag to pass it. The root `yarn lint` script points
 * OXLINT_TSGOLINT_PATH at this wrapper, which adds the flag and hands the
 * process (stdio and all) to tsrs-lint.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const tsrsRoot = path.dirname(require.resolve('tsrs/package.json'));
const tsrsLint = path.join(tsrsRoot, 'bin', 'tsrs-lint');

const child = spawn(
  process.execPath,
  [tsrsLint, ...process.argv.slice(2), '--runExternalCode'],
  { stdio: 'inherit' },
);

child.on('error', (error) => {
  process.stderr.write(`tsrs-lint with mappers: ${error.message}\n`);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 1);
  }
});
