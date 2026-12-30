#!/usr/bin/env -S node --no-warnings

/**
 * Scan of the repository's own JSON/JSONC config files for a key repeated in
 * the same object. `JSON.parse` keeps the last of two identical keys without
 * a word, so a config that lists a rule twice — or a compiler option twice —
 * reads as the rule being set when the first entry is dead.
 *
 *   node packages/oxlint-plugin/src/scan-duplicate-keys.ts
 *
 * Runs as part of the root `yarn lint` script, so local runs and CI's lint
 * job both fail on it. Which files count as config, and why the walk is a
 * tokenizer rather than `JSON.parse`, is in `duplicateKeys.ts`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { findDuplicateKeys, isConfigFilePath } from './duplicateKeys.ts';
import { listGitFiles, ROOT } from './gitFiles.ts';

const configFiles = (await listGitFiles()).filter(isConfigFilePath);

let failures = 0;
for (const path of configFiles) {
  const content = await readFile(join(ROOT, path), 'utf8');
  for (const { line, key } of findDuplicateKeys(content)) {
    failures++;
    console.error(
      `::error::${path}:${line}: duplicate key ${JSON.stringify(key)} in a JSON object — only the last occurrence is read, so this one is dead`,
    );
  }
}

if (failures > 0) {
  console.error(
    `
DUPLICATE JSON KEYS (${failures}) — delete the repeated key, or merge its value into the surviving entry.`,
  );
  process.exit(1);
}
