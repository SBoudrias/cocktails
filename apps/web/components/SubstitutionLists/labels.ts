/**
 * The substitution labels — the group headers and the short helper that
 * follows each on the same line — in one place so the inline list, the
 * drawer and the page preview say the same thing.
 *
 * The lists run from the closest swap to the loosest one: the drop-in bottles
 * (same style), then the cross-taxonomy equivalents (the same spirit under
 * another guide), then the nearby styles (the related categories that shift
 * the drink).
 */
export const DROP_IN_SUBSTITUTES = {
  header: 'Drop-in substitutes',
  caption: 'same style',
} as const;

/** "{Taxonomy} equivalents" is followed by this helper. */
export const EQUIVALENTS_CAPTION = 'same spirit';

export const NEARBY_STYLES = {
  header: 'Nearby styles',
  caption: 'shifts the drink',
} as const;
