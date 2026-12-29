import { getAbsoluteUrl, SITE_NAME } from '#/modules/structuredData/shared';

/**
 * How many of a list page's items its ItemList names. The hubs list the whole
 * catalog — 2,684 recipes, 1,013 ingredients — while a search engine reads an
 * ItemList as a sample of the collection it describes: past a page of rows
 * the markup is bytes the page's own anchors already carry. So the graph
 * names the rows the page leads with, and the ItemList says so: its
 * `numberOfItems` counts the items it names, not the catalog behind them.
 */
const ITEM_LIST_ITEMS = 50;

/** A row of a list page: the name it renders and the page it links to. */
type ListEntry = { name: string; href: string };

/** A step of the list page's breadcrumb: the name it renders and its path. */
type ListCrumb = { name: string; path: string };

/**
 * A list page as a schema.org CollectionPage: the page itself, and the items
 * it lists as its `mainEntity` ItemList (name, absolute url and position, in
 * the order the page renders them — the caller passes the rows as the list
 * lays them out). A list with no rows carries no ItemList rather than an
 * empty one.
 */
export function getCollectionPageJsonLd({
  name,
  description,
  path,
  items,
}: {
  name: string;
  description: string;
  path: string;
  items: readonly ListEntry[];
}) {
  const listed = items.slice(0, ITEM_LIST_ITEMS);

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url: getAbsoluteUrl(path),
    // The home page's WebSite node: the same @id, so a consumer merges the
    // copies; the name and url let a page read on its own.
    isPartOf: {
      '@type': 'WebSite',
      '@id': getAbsoluteUrl('/#website'),
      name: SITE_NAME,
      url: getAbsoluteUrl('/'),
    },
    ...(listed.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: listed.length,
            itemListElement: listed.map((item, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: item.name,
              url: getAbsoluteUrl(item.href),
            })),
          },
        }),
  };
}

/**
 * The list page's place in the site: the home page, the list pages above it
 * (a style's page sits under the style index; a hub page has none), then the
 * page itself.
 */
export function getListBreadcrumbJsonLd(
  page: ListCrumb,
  parents: readonly ListCrumb[] = [],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      ...[...parents, page].map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 2,
        name: crumb.name,
        item: getAbsoluteUrl(crumb.path),
      })),
    ],
  };
}
