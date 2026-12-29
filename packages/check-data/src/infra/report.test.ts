import { describe, expect, it } from 'vitest';
import { Report } from './report.ts';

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
