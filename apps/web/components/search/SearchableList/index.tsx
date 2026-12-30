'use client';

import type { Route } from 'next';
import { useQueryState } from 'nuqs';
import type { ReactNode } from 'react';
import { useCallback, useMemo } from 'react';
import { P, match } from 'ts-pattern';
import IndexedList from '#/components/IndexedList';
import { LinkListItem, LinkList, LinkRow } from '#/components/list/LinkList';
import VirtualGroupedList from '#/components/list/VirtualGroupedList';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupItems } from '#/modules/lists/groupItems';
import type { ListConfig } from '#/modules/lists/type';
import { fuzzySearch } from './fuzzySearch';

/**
 * Where a list row links: the entity pages the catalog lists lead to, as the
 * union of their route shapes, so every URL factory's typed return fits.
 */
type SearchableRowHref = Route<
  `/category/${string}` | `/ingredient/${string}/${string}` | `/list/authors/${string}`
>;

/**
 * One row of a list, as plain data: a page hands over the name, the link and
 * the search text, and the client builds the row. Prebuilt row nodes were most
 * of these pages' weight — the same markup again in the RSC payload — so the
 * rows travel as fields instead.
 */
export type SearchableRow = {
  name: string;
  href: SearchableRowHref;
  searchText: string;
  /** Muted trailing count — an author's recipe count. */
  count?: number;
};

// How many rows of a grouped list the static HTML carries: whole groups, up to
// at least this many, the rest mounting on the client as you scroll. `Infinity`
// keeps every row's anchor in the markup — these hub pages are where most
// detail pages get their only inbound link. A number trades those anchors for
// a smaller HTML payload (300 rows of /list/ingredients is ~330 of its 1,015
// links at 570 KB instead of 1,414 KB); the rows are plain data either way, so
// no payload rides along with them.
const PRERENDERED_ROWS = Infinity;

/**
 * A searchable list: with a term, the items that fuzzy-match (flat); without
 * one, the grouped list — virtualized, so only the rows near the viewport are
 * in the DOM.
 *
 * Server pages pass `rows` — the fields of each item, from which this list
 * builds, groups and searches the rows itself — and omit `searchTerm`, so the
 * list reads the ?search URL parameter itself. Client islands pass `items`
 * with their `getSearchText`/`renderItem` and their own term.
 */
export default function SearchableList<const T>(
  props:
    | {
        rows: SearchableRow[];
        /** Omitted: the list reads the ?search URL parameter itself. */
        searchTerm?: string | null;
        /** Title-case the names: ingredient data ships them lowercase. */
        capitalizeNames?: boolean;
        emptyState: ReactNode;
      }
    | {
        items: T[];
        getSearchText: (item: T) => string;
        renderItem: (item: T) => ReactNode;
        /** Omitted: the list reads the ?search URL parameter itself. */
        searchTerm?: string | null;
        config?: ListConfig<T>;
        emptyState: ReactNode;
      },
) {
  const [urlSearchTerm] = useQueryState('search');
  const searchTerm = props.searchTerm !== undefined ? props.searchTerm : urlSearchTerm;

  return match(props)
    .with({ rows: P.array(P.any) }, (rowProps) => (
      <RowsList {...rowProps} searchTerm={searchTerm} />
    ))
    .otherwise(({ items, getSearchText, renderItem, config, emptyState }) => (
      <ItemsList
        items={items}
        getSearchText={getSearchText}
        renderItem={renderItem}
        searchTerm={searchTerm}
        config={config}
        emptyState={emptyState}
      />
    ));
}

/** A row's name: title-cased where the page asks for it (ingredient names
 * ship lowercase in the data, and the list title-cases them with CSS, like
 * the recipe ingredient list does). */
function renderRowName(row: SearchableRow, capitalizeNames: boolean) {
  return capitalizeNames ? <span className="capitalize">{row.name}</span> : row.name;
}

/** The rows mode: plain row data, grouped by the name's first letter (skipping
 * articles, numbers under #), the grouped list virtualized. */
function RowsList({
  rows,
  searchTerm,
  capitalizeNames = false,
  emptyState,
}: {
  rows: SearchableRow[];
  searchTerm: string | null;
  capitalizeNames?: boolean;
  emptyState: ReactNode;
}) {
  const haystack = useMemo(() => rows.map((row) => row.searchText), [rows]);

  const searchMatches = useMemo(
    () => fuzzySearch(rows, haystack, searchTerm),
    [haystack, rows, searchTerm],
  );

  const { groups, items, prerenderRows } = useMemo(() => {
    const grouped = groupItems(rows, byNameListConfig);
    const counts = grouped.map((group) => group.items.length);

    // Whole groups, up to at least PRERENDERED_ROWS rows: a letter heading never
    // sits in the static HTML with a sliver of its rows under it.
    let prerendered = 0;
    for (const count of counts) {
      if (prerendered >= PRERENDERED_ROWS) break;
      prerendered += count;
    }

    return {
      groups: grouped.map((group, index) => ({
        label: group.label,
        count: counts[index] ?? 0,
      })),
      items: grouped.flatMap((group) => group.items),
      prerenderRows: prerendered,
    };
  }, [rows]);

  const renderListItem = useCallback(
    (row: SearchableRow) => (
      <LinkListItem
        key={row.href}
        href={row.href}
        primary={renderRowName(row, capitalizeNames)}
        count={row.count}
      />
    ),
    [capitalizeNames],
  );

  // The virtualized list's rows: the same row content without the <li>, which
  // its own listitem block carries (see VirtualGroupedList).
  const renderRow = useCallback(
    (row: SearchableRow) => (
      <LinkRow
        href={row.href}
        primary={renderRowName(row, capitalizeNames)}
        count={row.count}
      />
    ),
    [capitalizeNames],
  );

  if (searchMatches.length > 0) {
    // When searching, show flat list (no grouping), in the same reading
    // column the grouped list's rows keep
    return (
      <LinkList
        items={searchMatches}
        renderItem={renderListItem}
        className="mx-auto w-full max-w-(--reading-max-w)"
      />
    );
  }

  if (!searchTerm || searchTerm.trim().length === 0) {
    // When not searching, show the grouped list, virtualized, with the index bar
    return (
      <VirtualGroupedList
        groups={groups}
        items={items}
        renderItem={renderRow}
        prerenderRows={prerenderRows}
      />
    );
  }

  return <div className="mx-auto w-full max-w-(--reading-max-w)">{emptyState}</div>;
}

/** The items mode: a client island renders and searches its own items. */
function ItemsList<const T>({
  items,
  getSearchText,
  renderItem,
  searchTerm,
  config,
  emptyState,
}: {
  items: T[];
  getSearchText: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  searchTerm: string | null;
  config?: ListConfig<T>;
  emptyState: ReactNode;
}) {
  const haystack = useMemo(() => items.map(getSearchText), [items, getSearchText]);

  const searchMatches = useMemo(
    () => fuzzySearch(items, haystack, searchTerm),
    [haystack, items, searchTerm],
  );

  if (searchMatches.length > 0) {
    // When searching, show flat list (no grouping), in the reading column
    return (
      <LinkList
        items={searchMatches}
        renderItem={renderItem}
        className="mx-auto w-full max-w-(--reading-max-w)"
      />
    );
  }

  if (!searchTerm || searchTerm.trim().length === 0) {
    // When not searching, show grouped list with the index bar
    if (config) {
      return <IndexedList items={items} config={config} renderItem={renderItem} />;
    }
    return <LinkList items={items} renderItem={renderItem} />;
  }

  return <div className="mx-auto w-full max-w-(--reading-max-w)">{emptyState}</div>;
}
