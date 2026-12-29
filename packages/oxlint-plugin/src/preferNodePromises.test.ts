/**
 * Rule tests for `repo/prefer-node-promises`, run through oxlint's own
 * `RuleTester` (from the `oxlint/plugins-dev` export) so the rule is exercised
 * against the real parser, not a stub context.
 */
import { RuleTester } from 'oxlint/plugins-dev';
import { preferNodePromises } from './preferNodePromises.ts';

const tester = new RuleTester({ languageOptions: { sourceType: 'module' } });

tester.run('prefer-node-promises', preferNodePromises, {
  valid: [
    // The promise module is the whole point.
    `import { readFile } from 'node:fs/promises';
readFile('recipes.json');`,
    `import fs from 'node:fs/promises';
fs.readdir('recipes');`,
    // `fs.promises.x` is the promise API reached through the callback module.
    `import fs from 'node:fs';
fs.promises.readFile('recipes.json');`,
    // `promises` is not a callback API, so this binding is never tracked.
    `import { promises as fsp } from 'node:fs';
fsp.readFile('recipes.json');`,
    // Sync APIs are a different question: they take no callback.
    `import { readFileSync, readdirSync } from 'node:fs';
readFileSync('recipes.json', 'utf8');
readdirSync('recipes');`,
    // Non-callback members of a tracked module.
    `import fs from 'node:fs';
fs.existsSync('recipes.json');`,
    // A promisified child_process reference is the promise form of execFile.
    `import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
execFileAsync('git', ['status']);`,
    // A different module with the same API names is not Node's fs.
    `import { readFile } from './fs.js';
readFile('recipes.json', () => {});`,
    // Method chain onto something that is not a tracked namespace.
    `import fs from 'node:fs';
const helper = { readFile: (path) => path };
helper.readFile('recipes.json');`,
    // A namespace util: `util.promisify(execFile)` is the promise form of a
    // child_process callback API.
    `import util from 'node:util';
import { execFile } from 'node:child_process';
const execFileAsync = util.promisify(execFile);
execFileAsync('git', ['status']);`,
    // A type-only import binds no runtime value, so a local of the same name
    // is the author's own — bindings are tracked by name, without scope.
    {
      name: 'an import type binding does not shadow a local of the same name',
      filename: 'local.ts',
      code: `import type { stat } from 'node:fs';
const stat = (path) => path;
stat('recipes.json');`,
    },
    // A computed member access names no API of the module. The identifier is
    // `promisify`, so only the computed guard keeps this case quiet.
    `import util from 'node:util';
import { readFile } from 'node:fs';
const promisify = 'promisify';
util[promisify](readFile);`,
  ],
  invalid: [
    {
      name: 'a named fs callback import, called',
      code: `import { readFile } from 'node:fs';
readFile('recipes.json', (error, content) => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'fs.readFile', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'an aliased named fs callback import',
      code: `import { readFile as read } from 'node:fs';
read('recipes.json', () => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'fs.readFile', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'a namespace fs callback call',
      code: `import fs from 'node:fs';
fs.watch('data', { recursive: true }, () => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'fs.watch', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'a namespace import (import * as fs)',
      code: `import * as fsp from 'node:fs';
fsp.readdir('data', () => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'fs.readdir', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'a dns callback call',
      code: `import dns from 'node:dns';
dns.lookup('cocktails.test', () => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'dns.lookup', promiseModule: 'node:dns/promises' },
        },
      ],
    },
    {
      name: 'a child_process callback call — promisify is the promise form',
      code: `import { execFile } from 'node:child_process';
execFile('git', ['status'], (_error, stdout) => {});`,
      errors: [{ messageId: 'preferPromisify', data: { api: 'child_process.execFile' } }],
    },
    {
      name: 'promisifying an fs callback API that has a promise module',
      code: `import { readFile } from 'node:fs';
import { promisify } from 'node:util';
const readFileAsync = promisify(readFile);`,
      errors: [
        {
          messageId: 'promisifyPromiseModule',
          data: { api: 'fs.readFile', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'a bare fs specifier (without the node: protocol) is tracked too',
      code: `import fs from 'fs';
fs.mkdir('out', () => {});`,
      errors: [
        {
          messageId: 'preferPromiseApi',
          data: { api: 'fs.mkdir', promiseModule: 'node:fs/promises' },
        },
      ],
    },
    {
      name: 'util.promisify of a namespace fs callback API',
      code: `import util from 'node:util';
import fs from 'node:fs';
const readFileAsync = util.promisify(fs.readFile);`,
      errors: [
        {
          messageId: 'promisifyPromiseModule',
          data: { api: 'fs.readFile', promiseModule: 'node:fs/promises' },
        },
      ],
    },
  ],
} satisfies RuleTester.TestCases);
