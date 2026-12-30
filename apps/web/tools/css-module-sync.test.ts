import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The CSS-module ↔ component contract, both directions:
// - every `styles.key` a component reads must exist in the module it imports
//   (an undefined class is a silently-unstyled element otherwise)
// - every class a module defines must be read somewhere (dead keys are dead
//   code the user asked to eliminate)
//
// Scans apps/web for *.module.css and the .ts/.tsx files co-located with
// them (the convention: only the component next to the module uses it),
// plus any other file importing that module path.

const webRoot = path.join(__dirname, '..');

/** The build output and the dependency tree hold no source of ours. */
const isSkipped = (entry: string) =>
  entry === 'node_modules' || entry === '.next' || entry === 'out';

/** Every `*.module.css` under `dir`. */
async function findModules(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (isSkipped(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findModules(full)));
    else if (entry.name.endsWith('.module.css')) found.push(full);
  }
  return found;
}

type SourceFile = { path: string; src: string };

/** Every source file under `dir` that mentions a CSS module at all. */
async function findSources(dir: string): Promise<SourceFile[]> {
  const found: SourceFile[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (isSkipped(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findSources(full)));
    else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      const src = await readFile(full, 'utf8');
      if (src.includes('.module.css')) found.push({ path: full, src });
    }
  }
  return found;
}

/**
 * The `styles.key` reads of the sources that import this module — resolved to
 * its actual file, so consumers are attributed to exactly the module they
 * import (most modules share the basename style.module.css — matching on the
 * name alone would cross-wire them).
 */
function usedKeysOf(modulePath: string, sources: SourceFile[]): Set<string> {
  const usedKeys = new Set<string>();
  for (const source of sources) {
    const srcWithoutImports = source.src.replaceAll(/^import[^\n]*$/gm, '');
    for (const m of source.src.matchAll(
      /import\s+(\w+)\s+from\s+['"]([^'"]+\.module\.css)['"]/g,
    )) {
      const alias = m[1]!;
      const specifier = m[2]!;
      const resolved = specifier.startsWith('#/')
        ? path.resolve(webRoot, specifier.slice(2))
        : path.resolve(path.dirname(source.path), specifier);
      if (resolved !== modulePath) continue;
      const keyPattern = new RegExp(`${alias}\\.([a-zA-Z][a-zA-Z0-9_]*)`, 'g');
      for (const read of srcWithoutImports.matchAll(keyPattern)) {
        usedKeys.add(read[1]!);
      }
    }
  }
  return usedKeys;
}

const sources = await findSources(webRoot);
const failures: string[] = [];

for (const modulePath of await findModules(webRoot)) {
  const css = await readFile(modulePath, 'utf8');
  const defined = new Set(
    [...css.matchAll(/^\.([a-zA-Z][a-zA-Z0-9_-]*)\s*[,{]/gm)].map((m) => m[1]!),
  );

  // The module's path relative to the web app, for failure messages.
  const relFromWeb = path.relative(webRoot, modulePath).replaceAll('\\', '/');

  const usedKeys = usedKeysOf(modulePath, sources);
  const missing = [...usedKeys].filter((key) => !defined.has(key));
  const dead = [...defined].filter((key) => !usedKeys.has(key));

  for (const key of missing) {
    failures.push(`${relFromWeb}: styles.${key} is read but not defined in the module`);
  }
  for (const key of dead) {
    failures.push(`${relFromWeb}: .${key} is defined but never read (dead CSS)`);
  }
}

describe('css module ↔ component sync', () => {
  it('has no undefined styles reads and no dead css keys', () => {
    expect(failures).toEqual([]);
  });
});

if (failures.length > 0) {
  throw new Error(`CSS module ↔ component drift:\n${failures.join('\n')}`);
}
