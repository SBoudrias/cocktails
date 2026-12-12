import { compareByName } from './by-name';
import type { ListConfig } from './type';

const UNKNOWN_CITY = 'Unknown';

/**
 * The group label for a bar in city mode: its full location string
 * ('Brooklyn, NY', 'Paris, France'), state or country included. Bars
 * without a location group under 'Unknown'.
 */
export function getBarLocationLabel(bar: { location?: string }): string {
  return bar.location?.trim() || UNKNOWN_CITY;
}

/**
 * List config grouping bars by location. Locations are ordered alphabetically,
 * 'Unknown' last. Bars within a location keep the alphabetical order of the
 * A-Z list. City names don't read as index labels, so the index bar draws
 * position markers (dots) instead — one per location, the scroll under the
 * finger locating you, not a title.
 */
export const byLocationListConfig = {
  groupBy: getBarLocationLabel,
  sortItemBy: compareByName,
  sortHeaderBy: (locationA: string, locationB: string): number => {
    if (locationA === UNKNOWN_CITY) return 1;
    if (locationB === UNKNOWN_CITY) return -1;
    return locationA.localeCompare(locationB);
  },
  indexVariant: 'dots',
} satisfies ListConfig<{ name: string; location?: string }>;
