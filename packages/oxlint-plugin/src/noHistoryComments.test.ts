/**
 * Rule tests for `repo/no-history-comments`, run through oxlint's own
 * `RuleTester` (from the `oxlint/plugins-dev` export) so the rule is exercised
 * against the real parser, not a stub context.
 *
 * Every fixture carries `filename: 'sample.ts'` so TypeScript files parse the
 * way the repo's own sources do.
 */
import { RuleTester } from 'oxlint/plugins-dev';
import { noHistoryComments } from './noHistoryComments.ts';

const tester = new RuleTester({ languageOptions: { sourceType: 'module' } });

tester.run('no-history-comments', noHistoryComments, {
  valid: [
    {
      name: 'a comment about the code carries no number at all',
      filename: 'sample.ts',
      code: `// A scaled-down amount can fall below the unit's smallest step.
const amount = 0.1;`,
    },
    {
      name: 'a hex colour of six digits with hex letters is a colour',
      filename: 'sample.ts',
      code: `// The app shell's night sky (#0a1420).
const sky = '#0a1420';`,
    },
    {
      name: 'short hex colours are colours too',
      filename: 'sample.ts',
      code: `// #fff on the paper, #fff8 for the faded edge.
const ink = '#fff';`,
    },
    {
      name: 'a colour spelled in decimal digits alone is a colour, not a number',
      filename: 'sample.ts',
      code: `// The sunset runs #3C1C50 → #923868 → #7A2B55.
const stops = ['#3C1C50', '#923868', '#7A2B55'];`,
    },
    {
      name: 'a single digit names a drink, it is not an issue number',
      filename: 'sample.ts',
      code: `// A common variation, next to the Corpse Reviver #2.
const name = 'Corpse Reviver';`,
    },
    {
      name: 'a markdown-ish heading in a JSDoc block is not a reference',
      filename: 'sample.ts',
      code: `/**
 * # Scaffolding
 * ## 1. Overview
 */
export const scaffold = true;`,
    },
    {
      name: 'a # anchor in a link is a fragment, not a number',
      filename: 'sample.ts',
      code: `// See the [table](#2-per-serving) below.
export const table = true;`,
    },
    {
      name: 'an HTML entity is not a reference',
      filename: 'sample.ts',
      code: `// Split on the em dash entity &#8212; when present.
export const split = true;`,
    },
    {
      name: 'a URL fragment is not a reference',
      filename: 'sample.ts',
      code: `// Documented at https://example.com/guide#1234.
export const guide = true;`,
    },
    {
      name: 'a numeric anchor slug is a link target, not a reference',
      filename: 'sample.ts',
      code: `// The table lives at [#123-how-to](#123-how-to).
export const anchor = true;`,
    },
    {
      name: 'a three-digit colour is written in full with its letters',
      filename: 'sample.ts',
      code: `// The ink is #000000 on #ffffff.
export const ink = '#000000';`,
    },
    {
      name: 'a number inside a string literal is not a comment',
      filename: 'sample.ts',
      code: `const message = 'PR #830 @ abc1234';`,
    },
    {
      name: 'a JSX comment in a block carries a hex colour',
      filename: 'sample.tsx',
      code: `export const Swatch = () => (
  <div>
    {/* the night sky: #0a1420 */}
    sky
  </div>
);`,
    },
  ],
  invalid: [
    {
      name: 'a parenthesised reference at the end of a sentence',
      filename: 'sample.ts',
      code: `// A falernum-and-tamarind cooler is not amaro-forward (#665).
export const amaroForward = true;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#665' },
          line: 1,
          column: 56,
          endColumn: 60,
        },
      ],
    },
    {
      name: 'a reference mid-sentence',
      filename: 'sample.ts',
      code: `// The beach scene is the lcp-discovery-insight failure the leaves lost in #823.
export const preload = true;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#823' },
          line: 1,
          column: 75,
          endColumn: 79,
        },
      ],
    },
    {
      name: 'a possessive reference keeps its apostrophe out of the match',
      filename: 'sample.ts',
      code: `// Ported from #712's inline guards.
export const guards = 1;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#712' },
          line: 1,
          column: 15,
          endColumn: 19,
        },
      ],
    },
    {
      name: 'two references in one sentence are two findings',
      filename: 'sample.ts',
      code: `// Floors calibrated between #830 and #838.
export const floors = 85;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#830' },
          line: 1,
          column: 29,
          endColumn: 33,
        },
        {
          messageId: 'historyReference',
          data: { reference: '#838' },
          line: 1,
          column: 38,
          endColumn: 42,
        },
      ],
    },
    {
      name: 'a reference inside a JSDoc block on its own line',
      filename: 'sample.ts',
      code: `/**
 * Strips the angle markers.
 * The #632 shape, told once more.
 */
export const base = true;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#632' },
          line: 3,
          column: 7,
          endColumn: 11,
        },
      ],
    },
    {
      name: 'a JSX comment is a comment',
      filename: 'sample.tsx',
      code: `export const Swatch = () => (
  <div>
    {/* the #823 failure */}
    sky
  </div>
);`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#823' },
          line: 3,
          column: 12,
          endColumn: 16,
        },
      ],
    },
    {
      name: 'an issue word before the number does not hide it',
      filename: 'sample.ts',
      code: `// Worked around in issue #665.
export const workaround = true;`,
      errors: [
        {
          messageId: 'historyReference',
          data: { reference: '#665' },
          line: 1,
          column: 26,
          endColumn: 30,
        },
      ],
    },
  ],
} satisfies RuleTester.TestCases);
