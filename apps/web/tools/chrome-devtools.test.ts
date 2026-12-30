import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findChrome } from './chrome-devtools.ts';

// The harness launches Chrome by path, so the candidate walk has to be honest
// about what is on disk: a missing or non-executable candidate is skipped, and
// only a binary that really is there gets driven. An always-true predicate
// would hand back the first path and fail later as a confusing launch error.

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(path.join(tmpdir(), 'find-chrome-'));
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

async function writeBinary(name: string, mode: number): Promise<string> {
  const binary = path.join(workDir, name);
  await writeFile(binary, '#!/bin/sh\n');
  await chmod(binary, mode);
  return binary;
}

describe('findChrome', () => {
  it('skips candidates that are not on disk and returns the first real binary', async () => {
    const missing = path.join(workDir, 'no-chrome-here');
    const chrome = await writeBinary('chrome', 0o755);

    await expect(findChrome([missing, chrome])).resolves.toBe(chrome);
  });

  it('skips a candidate that exists but is not executable', async () => {
    const notExecutable = await writeBinary('not-a-binary', 0o644);
    const chrome = await writeBinary('chrome', 0o755);

    await expect(findChrome([notExecutable, chrome])).resolves.toBe(chrome);
  });

  it('throws listing every candidate it tried when none is usable', async () => {
    const missing = path.join(workDir, 'no-chrome-here');
    const notExecutable = await writeBinary('not-a-binary', 0o644);

    await expect(findChrome([missing, notExecutable])).rejects.toThrow(
      `no Chrome/Chromium binary found (tried ${missing}, ${notExecutable}) — set $CHROME_BIN`,
    );
  });
});
