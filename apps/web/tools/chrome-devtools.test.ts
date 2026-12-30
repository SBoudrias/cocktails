import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { findChrome } from './chrome-devtools.ts';

// The harness launches Chrome by path, so the candidate walk has to be honest
// about what is on disk: a missing or non-executable candidate is skipped, and
// only a binary that really is there gets driven. An always-true predicate
// would hand back the first path and fail later as a confusing launch error.

/** A throwaway folder on disk for one test, removed when the test ends. */
async function workDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'find-chrome-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function writeBinary(dir: string, name: string, mode: number): Promise<string> {
  const binary = path.join(dir, name);
  await writeFile(binary, '#!/bin/sh\n');
  await chmod(binary, mode);
  return binary;
}

describe('findChrome', () => {
  it('skips candidates that are not on disk and returns the first real binary', async () => {
    const dir = await workDir();
    const missing = path.join(dir, 'no-chrome-here');
    const chrome = await writeBinary(dir, 'chrome', 0o755);

    await expect(findChrome([missing, chrome])).resolves.toBe(chrome);
  });

  it('skips a candidate that exists but is not executable', async () => {
    const dir = await workDir();
    const notExecutable = await writeBinary(dir, 'not-a-binary', 0o644);
    const chrome = await writeBinary(dir, 'chrome', 0o755);

    await expect(findChrome([notExecutable, chrome])).resolves.toBe(chrome);
  });

  it('throws listing every candidate it tried when none is usable', async () => {
    const dir = await workDir();
    const missing = path.join(dir, 'no-chrome-here');
    const notExecutable = await writeBinary(dir, 'not-a-binary', 0o644);

    await expect(findChrome([missing, notExecutable])).rejects.toThrow(
      `no Chrome/Chromium binary found (tried ${missing}, ${notExecutable}) — set $CHROME_BIN`,
    );
  });
});
