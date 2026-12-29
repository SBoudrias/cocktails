// Runs before the transliterate import below: it builds its replacement map
// with iterator helpers at module scope, which only exist on Safari 18.4+ —
// without this the client bundle dies at load on older iOS.
import 'core-js/modules/es.iterator.constructor.js';
import 'core-js/modules/es.iterator.to-array.js';
import transliterate from '@sindresorhus/transliterate';

/**
 * Strips the combining marks NFD splits off accented letters ("ö" → "o").
 * Only the Latin combining block is stripped: kana voicing marks live outside
 * it, so Japanese text keeps "か" and "が" apart. NFC puts the text back in
 * its composed form for the rest of the pipeline.
 */
function foldDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

/**
 * The one normalization every search path runs — the haystack text built from
 * names and the query typed against them alike — so an accented name and its
 * plain spelling meet on the same string.
 *
 * Diacritics fold to their base letter *before* transliteration: "Glögg" is
 * "glogg", not transliterate's German-style "gloegg", so "glogg" finds Glögg
 * and "glögg" finds Glogg. Lowercasing here too, since accents and case never
 * gate a match.
 *
 * Letters NFD cannot decompose still go through transliterate (Søren → soren,
 * Straße → strasse, Ærø → aero), as do non-Latin scripts (Москва → moskva).
 */
export function normalizeSearchText(text: string): string {
  return transliterate(foldDiacritics(text)).toLowerCase();
}
