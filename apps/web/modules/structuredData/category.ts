import type { Category, RootIngredient } from '@cocktails/data';
import { getAbsoluteUrl, SITE_NAME } from '#/modules/structuredData/shared';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';

/** One category box of the rendered taxonomy tree, with the subcategories
 * hanging off its branch. A cover page's tree items satisfy it. */
type TaxonomyTreeBox = {
  category: { name: string; slug: string };
  children: readonly TaxonomyTreeBox[];
};

/**
 * Every category box the tree renders, in the order it renders them: each
 * section's tree walked depth-first, a box before the subcategories hanging
 * off its branch. A category reached twice — a node named by two parents
 * hangs under both — is listed once, at its first position, and a hierarchy
 * looping back on itself never nests a category inside itself.
 */
function listRenderedStyles(
  sections: readonly { items: readonly TaxonomyTreeBox[] }[],
): { name: string; slug: string }[] {
  const styles: { name: string; slug: string }[] = [];
  const listed = new Set<string>();

  const walk = (items: readonly TaxonomyTreeBox[], ancestors: ReadonlySet<string>) => {
    for (const item of items) {
      const { name, slug } = item.category;
      if (ancestors.has(slug)) continue;
      if (!listed.has(slug)) {
        listed.add(slug);
        styles.push({ name, slug });
      }
      walk(item.children, new Set(ancestors).add(slug));
    }
  };

  for (const section of sections) walk(section.items, new Set());

  return styles;
}

/**
 * A category page as the collection it is: the category's own node, and an
 * ordered ItemList in the order the page lists them.
 *
 * A category no taxonomy covers lists the bottles it holds — the most-used
 * first, each pointing at the bottle's own page. A cover category (Rum,
 * Tequila, Gin…) draws the taxonomies covering it instead, so its one list is
 * the styles those trees classify, in the order the page draws them: the page
 * carries one CollectionPage, never a second one for the taxonomy. The
 * per-bottle recipe counts, ratings and prices stay out: the catalog holds no
 * ratings or prices, and the count is a link badge rather than a rating.
 */
export function getCategoryJsonLd(
  category: Category,
  members: readonly RootIngredient[],
  treeSections: readonly { items: readonly TaxonomyTreeBox[] }[] = [],
) {
  const styles = listRenderedStyles(treeSections);
  const items =
    styles.length > 0
      ? styles.map((style) => ({
          name: style.name,
          url: getAbsoluteUrl(getCategoryUrl(style)),
        }))
      : members.map((member) => ({
          name: member.name,
          url: getAbsoluteUrl(getIngredientUrl(member)),
        }));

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
    ...(items.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: items.length,
            itemListElement: items.map((item, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: item.name,
              url: item.url,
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
