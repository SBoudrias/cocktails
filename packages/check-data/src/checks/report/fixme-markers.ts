import path from 'node:path';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { defineRule, type Finding } from '../../rules/rule.ts';

/** The word FIXME, alone in any casing: a placeholder left in the data. */
const FIXME = /\bFIXME\b/i;

/** One placeholder the data still holds, and where it sits. */
interface Marker {
  /** The field the marker was found in: `instructions[2]`, `name`, … */
  where: string;
  /** The text holding the marker. */
  text: string;
}

/** Walks a recipe's data, collecting every string carrying a FIXME marker. */
function markersIn(value: unknown, where: string): Marker[] {
  if (typeof value === 'string') return FIXME.test(value) ? [{ where, text: value }] : [];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => markersIn(item, `${where}[${index}]`));
  }
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) =>
    markersIn(child, where ? `${where}.${key}` : key),
  );
}

/** The excerpt of a finding's text the message prints: its first line, shortened. */
function excerpt(text: string): string {
  const line = text.split('\n')[0] ?? '';
  return line.length > 100 ? `${line.slice(0, 100)}…` : line;
}

/** The path a message names: the file relative to the data package, when it sits in it. */
function namedPath(filepath: string): string {
  const relative = path.relative(PACKAGE_ROOT, filepath);
  return relative.startsWith('..') || path.isAbsolute(relative) ? filepath : relative;
}

/**
 * Fails the run on every FIXME marker left in a recipe file: a placeholder
 * where the source's value never got written, whether the recipe's method is
 * a lone `FIXME` or a note slid mid-sentence into an instruction.
 */
export const fixmeMarkers = defineRule({
  id: 'fixme-markers',
  title: '🚧 Checking for FIXME markers...',
  check: (corpus) =>
    corpus.recipes.flatMap(({ filepath, data }): Finding[] =>
      markersIn(data, '').map(({ where, text }) => ({
        severity: 'error',
        file: filepath,
        message:
          `${namedPath(filepath)}: FIXME marker in ${where}, ` +
          `a placeholder the source must fill: "${excerpt(text)}". ` +
          `Write the recipe's real value, or resolve the uncertainty out of the data.`,
      })),
    ),
});
