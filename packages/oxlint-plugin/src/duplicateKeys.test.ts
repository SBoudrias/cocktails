/**
 * Tests for the duplicate-key scan of the repo's JSON/JSONC config files.
 * The fixtures are JSON text, not config files, so they never trip the
 * `yarn lint` step that runs the scan over the real tree.
 */
import { describe, expect, it } from 'vitest';
import { findDuplicateKeys, isConfigFilePath } from './duplicateKeys.ts';

describe('findDuplicateKeys', () => {
  it('is silent on a config that lists each key once', () => {
    const content = `{
  // A comment, as .oxlintrc.json and knip.json carry them.
  "rules": {
    "complexity": ["error", 12],
    "no-console": ["error", { "allow": ["error"] }]
  },
  "overrides": [
    /* A block comment between entries. */
    { "files": ["a.ts"], "rules": { "no-undef": "off" } },
    { "files": ["b.ts"], "rules": { "no-undef": "off" } }
  ]
}
`;

    expect(findDuplicateKeys(content)).toEqual([]);
  });

  it('reports a rule listed twice in the same object', () => {
    const content = `{
  "rules": {
    "unicorn/error-message": "error",
    "complexity": ["error", 12],
    "unicorn/error-message": ["error", { "allow": [] }]
  }
}
`;

    expect(findDuplicateKeys(content)).toEqual([
      { line: 5, key: 'unicorn/error-message' },
    ]);
  });

  it('reports a compiler option repeated in a nested object', () => {
    const content = `{
  "compilerOptions": {
    "strict": true,
    "paths": { "a": ["./a.ts"] },
    "noEmit": true,
    "strict": false
  }
}
`;

    expect(findDuplicateKeys(content)).toEqual([{ line: 6, key: 'strict' }]);
  });

  it('keeps sibling objects apart, and strings out of the key namespace', () => {
    const content = `{
  "a": { "name": "x" },
  "b": { "name": "y" },
  "c": ["name", "name"],
  "name": "z"
}
`;

    expect(findDuplicateKeys(content)).toEqual([]);
  });

  it('ignores comment text and escaped quotes inside strings', () => {
    const content = `{
  // "strict": true twice in a comment is not a key
  "note": "a \\"quoted\\" value",
  "strict": true
}
`;

    expect(findDuplicateKeys(content)).toEqual([]);
  });

  it('terminates on characters that can start no token, and keeps reading past them', () => {
    const content = `{
  'stray quote': "x",
  "strict": true,
  ; @ #
  "strict": false
}
`;

    expect(findDuplicateKeys(content)).toEqual([{ line: 5, key: 'strict' }]);
  });
});

describe('isConfigFilePath', () => {
  it('selects the configs the repo sets itself up with', () => {
    const configFiles = [
      '.oxlintrc.json',
      '.oxfmtrc.json',
      'knip.json',
      'package.json',
      'tsconfig.json',
      'turbo.json',
      'apps/web/package.json',
      'apps/web/tsconfig.json',
      'packages/data/package.json',
    ];

    expect(configFiles.filter(isConfigFilePath)).toEqual(configFiles);
  });

  it('leaves the data corpus and other JSON alone', () => {
    const otherFiles = [
      'packages/data/data/recipes/book/mojito.json',
      'packages/data/schemas/recipe.schema.json',
      'skills-lock.json',
      'apps/web/public/site.webmanifest',
    ];

    expect(otherFiles.filter(isConfigFilePath)).toEqual([]);
  });
});
