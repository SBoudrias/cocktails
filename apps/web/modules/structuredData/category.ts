import type { Category, RootIngredient } from '@cocktails/data';
import { getAbsoluteUrl, SITE_NAME } from '#/modules/structuredData/shared';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/**
 * A category page as the collection of bottles it is: the category's own
 * node, and the member bottles as an ordered ItemList — one ListItem per
 * bottle the page lists, in the order the page lists them (the most-used
 * first), each pointing at the bottle's own page. The per-bottle recipe
 * counts, ratings and prices stay out: the catalog holds no ratings or
 * prices, and the count is a link badge rather than a rating.
 */
export function getCategoryJsonLd(
  category: Category,
  members: readonly RootIngredient[],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    url: getAbsoluteUrl(getCategoryUrl(category)),
    ...(category.description ? { description: category.description } : {}),
    isPartOf: {
      '@type': 'WebSite',
      '@id': getAbsoluteUrl('/#website'),
      name: SITE_NAME,
      url: getAbsoluteUrl('/'),
    },
    ...(members.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: members.length,
            itemListElement: members.map((member, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: member.name,
              url: getAbsoluteUrl(getIngredientUrl(member)),
            })),
          },
        }),
  };
}

/**
 * The category page's place in the site: the home page and the category
 * itself. The hierarchy card above the member list draws ancestors as a tree
 * rather than a path — a category may name several parents — so no ancestor
 * is a step of a single trail.
 */
export function getCategoryBreadcrumbJsonLd(category: Category) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      {
        '@type': 'ListItem',
        position: 2,
        name: category.name,
        item: getAbsoluteUrl(getCategoryUrl(category)),
      },
    ],
  };
}
