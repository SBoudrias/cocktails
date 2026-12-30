import path from 'node:path';
import { REPO_ROOT } from '../../infra/paths.ts';
import { defineRule } from '../../rules/rule.ts';
import { isApprovedOverlap, normalizeName } from './approved-overlaps.ts';
import {
  findInconsistentBarLocations,
  findSimilarBarNames,
  type InconsistentBarLocation,
} from './bar-locations.ts';
import { findInvalidLocationFormats } from './location-format.ts';

// Every credited location is checked against the convention: the last segment
// must be a two-letter state/province code or a country from the allowlists —
// "City, ST" or "City, Country", a bare country when nothing more is known,
// and a venue or neighborhood may lead the chain ("Disneyland, Anaheim, CA").
export const barLocations = defineRule({
  id: 'bar-locations',
  title: '📍 Checking bar locations...',
  check: (corpus) =>
    findInvalidLocationFormats(corpus.barLocationUsages).map((issue) => {
      const suggestion = issue.suggestedCode
        ? ` Use the 2-letter code instead, e.g. "${issue.location.replace(issue.region, issue.suggestedCode)}".`
        : ` Unknown region "${issue.region}" — use a 2-letter state/province code or a known country name.`;
      return {
        severity: 'error',
        file: issue.exampleFile,
        message: `Bar "${issue.name}" has a non-standard location "${issue.location}" in ${path.relative(REPO_ROOT, issue.exampleFile)}.${suggestion}`,
      };
    }),
});

// Bars credited under the same name with inconsistent locations — two
// different locations, or the same name with and without one. Usually a
// drifted "City, ST" on one attribution; the approved overlaps registry hides
// names reviewed as genuinely multi-venue bars.
export const inconsistentBarLocations = defineRule({
  id: 'inconsistent-bar-locations',
  title: '📍 Checking for inconsistent bar locations...',
  check: (corpus) => {
    const approvedBarNames = new Set(
      (corpus.approvedOverlaps.bar ?? []).map((name) => normalizeName(name)),
    );
    const inconsistent = findInconsistentBarLocations(corpus.barLocationUsages);
    return inconsistent
      .filter(({ name }) => !approvedBarNames.has(normalizeName(name)))
      .map(({ name, variants }) => ({
        severity: 'warn',
        message:
          `Bar "${name}" is credited with inconsistent locations:
${describeVariants(variants)}
Standardize the location across attributions and entity files. ` +
          `If these are genuinely different venues, register the name in the "bar" list of approved-overlaps.json.`,
      }));
  },
});

function describeVariants(
  variants: readonly InconsistentBarLocation['variants'][number][],
): string {
  return variants
    .map(
      (variant) =>
        `"${variant.location ?? 'no location'}" (${variant.count} use(s), e.g. ${path.relative(REPO_ROOT, variant.exampleFile)})`,
    )
    .join(', ');
}

// Bar names that look like one venue recorded at two precisions — one name
// contained inside the other plus one or two extra words. Renames and
// short-form credits ("Caribe Hilton" vs "Caribe Hilton Hotel") look like
// this; the approved overlaps registry hides reviewed pairs.
export const similarBarNames = defineRule({
  id: 'similar-bar-names',
  title: '📍 Checking for similar bar names...',
  check: (corpus) =>
    findSimilarBarNames(corpus.barLocationUsages)
      .filter(
        ({ shortName, longName }) =>
          !isApprovedOverlap(corpus.approvedOverlaps, 'bar', shortName, longName),
      )
      .map(({ shortName, longName, extras }) => ({
        severity: 'warn',
        message:
          `Similar bar names — possible duplicate:
"${shortName}" vs "${longName}" (adds: ${extras.join(', ')})
` +
          `Review whether these are the same venue recorded at two precisions. ` +
          `If genuinely different venues, register both names in the "bar" list of approved-overlaps.json.`,
      })),
});
