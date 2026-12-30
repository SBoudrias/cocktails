import { afterEach, describe, expect, it, vi } from 'vitest';
import { corpusOf } from '../corpus/corpus.ts';
import { defineRule } from '../rules/rule.ts';
import { printReport } from './report.ts';

/** Captures the three streams the reporter prints on, in one ordered list. */
function captureStreams(): string[] {
  const lines: string[] = [];
  const capture = (stream: string) => (value: unknown) => {
    lines.push(`${stream}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  };
  vi.spyOn(console, 'error').mockImplementation(capture('stderr'));
  vi.spyOn(console, 'warn').mockImplementation(capture('stderr'));
  vi.spyOn(console, 'log').mockImplementation(capture('stdout'));
  return lines;
}

const canonical = defineRule({
  id: 'canonical-names',
  title: '🔍 Validating data files...',
  check: () => [],
});
const stubs = defineRule({
  id: 'metadata-stubs',
  title: '🔍 Validating data files...',
  check: () => [],
});
const parity = defineRule({
  id: 'taxonomy-parity',
  title: '⚖️ Checking taxonomy parity on bottles...',
  skipWhen: () => 'Skipped (exemptions registry could not be loaded)',
  check: () => [],
});

describe('printReport', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints the applied fixes, then what is left, under one banner per title', () => {
    const lines = captureStreams();

    const exitCode = printReport({
      rules: [canonical, stubs, parity],
      corpus: corpusOf(),
      applied: [
        {
          rule: 'canonical-names',
          severity: 'error',
          message: 'Fixing "lime juice" → "Lime juice" in pendulum.json',
          fix: { op: 'move', file: '/data/a.json', to: '/data/b.json' },
        },
        {
          rule: 'canonical-names',
          severity: 'error',
          message: 'Sorting the ingredients of pendulum.json',
          fix: { op: 'update', file: '/data/a.json', apply: (file) => file, quiet: true },
        },
      ],
      remaining: [
        {
          rule: 'metadata-stubs',
          severity: 'warn',
          message: 'Ingredient "Orgeat" looks thin\nadd a description',
        },
      ],
      problems: [],
      mode: 'fix',
      pending: [],
    });

    expect(exitCode).toBe(0);
    expect(lines).toMatchInlineSnapshot(`
      [
        "stdout: ╭ 🔍 Validating data files...",
        "stdout: ├ 🔄 Fixing "lime juice" → "Lime juice" in pendulum.json",
        "stderr: ├ ⚠️  Ingredient "Orgeat" looks thin
      │ add a description",
        "stdout: ╰ Done!
      ",
        "stdout: ╭ ⚖️ Checking taxonomy parity on bottles...",
        "stdout: ╰ Skipped (exemptions registry could not be loaded)
      ",
      ]
    `);
  });

  it('fails on a fix that needs a review, printed as the failure it is', () => {
    const lines = captureStreams();

    const exitCode = printReport({
      rules: [stubs],
      corpus: corpusOf(),
      applied: [
        {
          rule: 'metadata-stubs',
          severity: 'error',
          message: 'Created data/categories/ghost.json - review and set categoryType',
          review: true,
          fix: { op: 'create', path: '/data/categories/ghost.json', data: {} },
        },
      ],
      remaining: [],
      problems: [],
      mode: 'fix',
      pending: [],
    });

    expect(exitCode).toBe(1);
    expect(lines).toContain(
      'stderr: ├ ❌ Created data/categories/ghost.json - review and set categoryType',
    );
  });

  it('prints the schema errors bare under the failure, and fails on an engine problem', () => {
    const lines = captureStreams();
    const schemaRule = defineRule({ id: 'schema', title: 'Schemas', check: () => [] });

    const exitCode = printReport({
      rules: [schemaRule],
      corpus: corpusOf(),
      applied: [],
      remaining: [
        {
          rule: 'schema',
          severity: 'error',
          message: 'Validation failed for /data/recipes/pendulum.json',
          schemaErrors: [
            {
              instancePath: '/served_on',
              schemaPath: '#/properties/served_on/enum',
              keyword: 'enum',
              params: {},
            },
          ],
        },
      ],
      problems: [
        {
          rule: 'fix-loop',
          severity: 'error',
          message: 'The fixes did not settle after 5 passes',
        },
      ],
      mode: 'fix',
      pending: [],
    });

    expect(exitCode).toBe(1);
    expect(lines).toMatchInlineSnapshot(`
      [
        "stdout: ╭ Schemas",
        "stderr: ├ ❌ Validation failed for /data/recipes/pendulum.json",
        "stderr: [{"instancePath":"/served_on","schemaPath":"#/properties/served_on/enum","keyword":"enum","params":{}}]",
        "stdout: ╰ Done!
      ",
        "stderr: ├ ❌ The fixes did not settle after 5 passes",
      ]
    `);
  });

  it('prints the fixes a --check run would have written as failures, then the files', () => {
    const lines = captureStreams();

    const exitCode = printReport({
      rules: [canonical],
      corpus: corpusOf(),
      applied: [
        {
          rule: 'canonical-names',
          severity: 'error',
          message: 'Fixing "lime juice" → "Lime juice" in pendulum.json',
          fix: { op: 'move', file: '/data/a.json', to: '/data/b.json' },
        },
        {
          rule: 'canonical-names',
          severity: 'error',
          message: 'Sorting the ingredients of pendulum.json',
          fix: { op: 'update', file: '/data/a.json', apply: (file) => file, quiet: true },
        },
      ],
      remaining: [],
      problems: [],
      mode: 'check',
      pending: [
        {
          rule: 'check-mode',
          severity: 'error',
          file: '/data/a.json',
          message: 'data/a.json would be changed',
        },
      ],
    });

    expect(exitCode).toBe(1);
    expect(lines).toMatchInlineSnapshot(`
      [
        "stdout: ╭ 🔍 Validating data files...",
        "stderr: ├ ❌ Fixing "lime juice" → "Lime juice" in pendulum.json",
        "stdout: ╰ Done!
      ",
        "stdout: ╭ 🔎 Files check-data would change",
        "stderr: ├ ❌ data/a.json would be changed",
        "stdout: ╰ Run yarn check-data to write them.
      ",
      ]
    `);
  });

  it('names no file when a --check run found nothing to write', () => {
    const lines = captureStreams();

    const exitCode = printReport({
      rules: [canonical],
      corpus: corpusOf(),
      applied: [],
      remaining: [],
      problems: [],
      mode: 'check',
      pending: [],
    });

    expect(exitCode).toBe(0);
    expect(lines).toMatchInlineSnapshot(`
      [
        "stdout: ╭ 🔍 Validating data files...",
        "stdout: ╰ Done!
      ",
      ]
    `);
  });
});
