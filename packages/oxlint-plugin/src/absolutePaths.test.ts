/**
 * Tests for the absolute-local-path scan of test files.
 *
 * Every fixture path is assembled at runtime: written out, these cases would
 * themselves be the absolute local paths the scan exists to find — and this
 * file is a test file, so the repo's own `yarn lint` reads it.
 */
import { describe, expect, it } from 'vitest';
import { findAbsolutePaths, isTestFilePath } from './absolutePaths.ts';

/** A posix absolute path built from its parts — `['', 'Users']` reads `/Users`. */
const posixPath = (...parts: string[]) => ['', ...parts].join('/');

describe('findAbsolutePaths', () => {
  it('is silent on paths a test builds at runtime', () => {
    const content = `import os from 'node:os';
import path from 'node:path';

const dir = path.join(os.tmpdir(), 'cocktails', 'fixtures');
const snapshot = \`"\${path.join(import.meta.dirname, '../package.json')}"\`;
expect(render(snapshot)).toMatchInlineSnapshot(\`
  "<rootDir>/apps/web/package.json"
\`);
expect(load('../fixtures/recipe.json')).toEqual({ name: 'Mojito' });
expect(sheet).toHaveAttribute('href', '/list/recipes?search=mint');
expect(card).toHaveTextContent('https://example.com/users/admin');
`;

    expect(findAbsolutePaths(content)).toEqual([]);
  });

  it('reports a home directory path baked into a snapshot', () => {
    const path = posixPath('Users', 'simon', 'cocktails', 'apps', 'web', 'package.json');
    const content = ['exports[`card`] = `', `  "\\"!${path}\\""`, '`;'].join('\n');

    expect(findAbsolutePaths(content)).toEqual([
      { line: 2, text: posixPath('Users', 'simon') },
    ]);
  });

  it('reports a Linux CI runner home directory path', () => {
    const path = posixPath('home', 'runner', 'work', 'cocktails', 'data.json');

    expect(findAbsolutePaths(`const fixture = '${path}';`)).toEqual([
      { line: 1, text: posixPath('home', 'runner') },
    ]);
  });

  it('reports a macOS temp directory path, resolved by realpath or not', () => {
    const folders = posixPath('var', 'folders', 'ab', 'c1d2', 'T', 'vitest-42');
    const resolved = posixPath(
      'private',
      'var',
      'folders',
      'ab',
      'c1d2',
      'T',
      'vitest-42',
    );
    const content = [
      `expect(tmp).toBe('${resolved}');`,
      `expect(tmp).toBe('${folders}');`,
    ].join('\n');

    expect(findAbsolutePaths(content)).toEqual([
      { line: 1, text: posixPath('private', 'var', 'folders', 'ab') },
      { line: 2, text: posixPath('var', 'folders', 'ab') },
    ]);
  });

  it('reports a Windows home directory path in either slash direction', () => {
    const backslashes = ['C:', 'Users', 'simon', 'Temp', 'out.json'].join('\\');
    const slashes = ['C:', 'Users', 'simon', 'Temp', 'out.json'].join('/');
    const content = [`const a = '${backslashes}';`, `const b = '${slashes}';`].join('\n');

    expect(findAbsolutePaths(content)).toEqual([
      { line: 1, text: ['C:', 'Users', ''].join('\\') },
      { line: 2, text: ['C:', 'Users', ''].join('/') },
    ]);
  });

  it('reports the dotted relative form a temp directory produces', () => {
    const relative = `../../..${posixPath('Users', 'simon', 'cocktails', 'recipe.json')}`;

    expect(findAbsolutePaths(`const snapshot = '${relative}';`)).toEqual([
      { line: 1, text: posixPath('Users', 'simon') },
    ]);
  });

  it('reports one hit per line, not one per occurrence', () => {
    const path = posixPath('Users', 'simon', 'cocktails', 'recipe.json');

    expect(findAbsolutePaths(`const both = ['${path}', '${path}'];`)).toEqual([
      { line: 1, text: posixPath('Users', 'simon') },
    ]);
  });
});

describe('isTestFilePath', () => {
  it('selects the files a test can bake a path into', () => {
    const testFiles = [
      'apps/web/modules/recipe/quantities.test.ts',
      'apps/web/components/Card.render.test.tsx',
      'apps/web/app/__snapshots__/page.test.tsx.snap',
      'packages/data/src/modules/recipes.test.ts',
      'apps/web/testing/mockRecipe.ts',
      'apps/web/testing/__snapshots__/mockRecipe.snap',
    ];

    expect(testFiles.filter(isTestFilePath)).toEqual(testFiles);
  });

  it('leaves production sources and scripts alone', () => {
    const sourceFiles = [
      'apps/web/modules/recipe/quantities.ts',
      'packages/data/src/modules/recipes.ts',
      'packages/oxlint-plugin/src/scan-conflicts.ts',
      'package.json',
    ];

    expect(sourceFiles.filter(isTestFilePath)).toEqual([]);
  });
});
