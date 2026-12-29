/**
 * The substitution labels — the group headers, their helper captions and the
 * secondary line a mixed page preview marks its padded rows with — in one
 * place so the inline list, the drawer and the page preview say the same
 * thing.
 *
 * The lists run from the closest swap to the loosest one: the drop-in
 * bottles (same style), then the cross-taxonomy equivalents (same spirit
 * under another guide), then the nearby styles (the related categories that
 * change the drink slightly).
 */
export const DROP_IN_SUBSTITUTES = {
  header: 'Drop-in substitutes',
  caption: 'Same style — closest swap for this bottle',
} as const;

/** "{Taxonomy} equivalents" captions each cross-taxonomy group with this. */
export const EQUIVALENTS_CAPTION = 'Same spirit under another guide';

export const NEARBY_STYLES = {
  header: 'Nearby styles',
  caption: 'Related categories — changes the drink slightly',
} as const;

/** A mixed page preview's padded category rows are not drop-in bottles. */
export const NEARBY_STYLE_ROW_CAPTION = 'Nearby style · shifts the drink';
