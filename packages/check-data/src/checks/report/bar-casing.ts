import type { Corpus } from '../../corpus/corpus.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';

/**
 * Fails when one bar is credited under the same name with inconsistent
 * casing across recipe files — one lowercase name keyed to several exact
 * spellings.
 */
export const barCasing = defineRule({
  id: 'bar-casing',
  title: '🍸 Checking bar name consistency...',
  check: barCasingFindings,
});

function barCasingFindings(corpus: Corpus): Finding[] {
  const findings: Finding[] = [];

  for (const casings of corpus.barNameCasings.values()) {
    if (casings.size <= 1) continue;
    const variants = Array.from(casings.entries())
      .map(([casing, files]) => `"${casing}" in ${files.length} file(s)`)
      .join(', ');
    findings.push({
      severity: 'error',
      file: Array.from(casings.values())[0]?.[0],
      message: `Bar name has inconsistent casing: ${variants}`,
    });
  }

  return findings;
}
