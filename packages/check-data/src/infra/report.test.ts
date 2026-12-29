import { afterEach, describe, expect, it, vi } from 'vitest';
import { Report, report, reporterFor } from './report.ts';

describe('Report', () => {
  it('starts empty with exit code 0', () => {
    const report = new Report();
    expect(report.diagnostics()).toEqual([]);
    expect(report.getExitCode()).toBe(0);
  });

  it('keeps every diagnostic in emission order', () => {
    const report = new Report();
    report.add({
      rule: 'servings',
      severity: 'error',
      message: 'under the one-drop floor',
    });
    report.add({
      rule: 'canonicalization',
      severity: 'fix',
      message: 'Fixing "lime juice"',
    });
    expect(report.diagnostics()).toEqual([
      { rule: 'servings', severity: 'error', message: 'under the one-drop floor' },
      { rule: 'canonicalization', severity: 'fix', message: 'Fixing "lime juice"' },
    ]);
  });

  it('marks the run failed on an error', () => {
    const report = new Report();
    report.add({
      rule: 'file-integrity',
      severity: 'error',
      file: 'data/recipes/parity.json',
      message: 'Validation failed for data/recipes/parity.json',
    });
    expect(report.getExitCode()).toBe(1);
  });

  it('stays successful on warns and fixes', () => {
    const report = new Report();
    report.add({
      rule: 'similar-names',
      severity: 'warn',
      message: 'possible misspelling',
    });
    report.add({ rule: 'key-order', severity: 'fix', message: 'Fixing key order' });
    expect(report.getExitCode()).toBe(0);
  });
});

/** Silences the three streams the reporter prints on and returns their spies. */
function spyOnStreams() {
  return {
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    log: vi.spyOn(console, 'log').mockImplementation(() => {}),
  };
}

describe('reporterFor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints a failure on stderr and records it under the module rule', () => {
    const streams = spyOnStreams();

    reporterFor('servings').fail(
      `under the one-drop floor
in pendulum.json`,
      '/data/recipes/pendulum.json',
    );

    expect(streams.error.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "├ ❌ under the one-drop floor
      │ in pendulum.json",
        ],
      ]
    `);
    expect(streams.warn).not.toHaveBeenCalled();
    expect(streams.log).not.toHaveBeenCalled();
    expect(report.diagnostics().at(-1)).toMatchInlineSnapshot(`
      {
        "file": "/data/recipes/pendulum.json",
        "message": "under the one-drop floor
      in pendulum.json",
        "rule": "servings",
        "severity": "error",
      }
    `);
  });

  it('prints a warning on stderr', () => {
    const streams = spyOnStreams();

    reporterFor('bar-locations').warn(
      `Bar Francine is credited with inconsistent locations:
Paris, France (2 use(s))`,
      '/data/bars/francine.json',
    );

    expect(streams.warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "├ ⚠️  Bar Francine is credited with inconsistent locations:
      │ Paris, France (2 use(s))",
        ],
      ]
    `);
    expect(streams.error).not.toHaveBeenCalled();
    expect(streams.log).not.toHaveBeenCalled();
    expect(report.diagnostics().at(-1)).toMatchInlineSnapshot(`
      {
        "file": "/data/bars/francine.json",
        "message": "Bar Francine is credited with inconsistent locations:
      Paris, France (2 use(s))",
        "rule": "bar-locations",
        "severity": "warn",
      }
    `);
  });

  it('prints a fix on stdout, the way an autofix log line reads', () => {
    const streams = spyOnStreams();

    reporterFor('taxonomies').fix(
      'Dropped data/categories/genever.json: gin.json defines the category',
      '/data/categories/genever.json',
    );

    expect(streams.log.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "├ 🔄 Dropped data/categories/genever.json: gin.json defines the category",
        ],
      ]
    `);
    expect(streams.error).not.toHaveBeenCalled();
    expect(streams.warn).not.toHaveBeenCalled();
    expect(report.diagnostics().at(-1)).toMatchInlineSnapshot(`
      {
        "file": "/data/categories/genever.json",
        "message": "Dropped data/categories/genever.json: gin.json defines the category",
        "rule": "taxonomies",
        "severity": "fix",
      }
    `);
  });

  it('records a diagnostic without a file when the check has none in hand', () => {
    spyOnStreams();

    reporterFor('taxonomies').fail('Taxonomy "gin" has a node named like its parent');

    expect(report.diagnostics().at(-1)).toMatchInlineSnapshot(`
      {
        "file": undefined,
        "message": "Taxonomy "gin" has a node named like its parent",
        "rule": "taxonomies",
        "severity": "error",
      }
    `);
  });
});
