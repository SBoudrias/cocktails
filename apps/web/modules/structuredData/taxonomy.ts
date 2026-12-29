import type { Taxonomy } from '@cocktails/data';
import { getAbsoluteUrl, SITE_NAME } from '#/modules/structuredData/shared';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

/** One category box of the rendered taxonomy tree, with the subcategories
 * hanging off its branch. The taxonomy page's own tree items satisfy it. */
type TaxonomyTreeBox = {
  category: { name: string; slug: string };
  children: readonly TaxonomyTreeBox[];
};

/**
 * Every category box the taxonomy page renders, in the order it renders them:
 * each section's tree walked depth-first, a box before the subcategories
 * hanging off its branch. A category reached twice — a node named by two
 * parents hangs under both — is listed once, at its first position, and a
 * hierarchy looping back on itself never nests a category inside itself.
 */
function listRenderedCategories(
  sections: readonly { items: readonly TaxonomyTreeBox[] }[],
): { name: string; slug: string }[] {
  const categories: { name: string; slug: string }[] = [];
  const listed = new Set<string>();

  const walk = (items: readonly TaxonomyTreeBox[], ancestors: ReadonlySet<string>) => {
    for (const item of items) {
      const { name, slug } = item.category;
      if (ancestors.has(slug)) continue;
      if (!listed.has(slug)) {
        listed.add(slug);
        categories.push({ name, slug });
      }
      walk(item.children, new Set(ancestors).add(slug));
    }
  };

  for (const section of sections) walk(section.items, new Set());

  return categories;
}

/**
 * The taxonomy as the guide the page renders: a CollectionPage whose
 * mainEntity is the list of the styles it classifies, in page order, each one
 * linking to its category page. The section headers (the covered categories,
 * e.g. Rum) group the explainer rather than being terms of the taxonomy, and
 * the page's description is the card the page shows above the tree.
 */
export function getTaxonomyJsonLd(
  taxonomy: Taxonomy,
  sections: readonly { items: readonly TaxonomyTreeBox[] }[],
) {
  const url = getAbsoluteUrl(getTaxonomyUrl(taxonomy));
  const categories = listRenderedCategories(sections);

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: taxonomy.name,
    url,
    ...(taxonomy.description ? { description: taxonomy.description } : {}),
    // The home page's WebSite node: the same @id, so a consumer merges the
    // copies; the name and url let a page read on its own.
    isPartOf: {
      '@type': 'WebSite',
      '@id': getAbsoluteUrl('/#website'),
      name: SITE_NAME,
      url: getAbsoluteUrl('/'),
    },
    ...(categories.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: categories.length,
            itemListElement: categories.map((category, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: category.name,
              url: getAbsoluteUrl(getCategoryUrl(category)),
            })),
          },
        }),
  };
}

/** The taxonomy's place in the site: home, then the taxonomy page. */
export function getTaxonomyBreadcrumbJsonLd(taxonomy: Taxonomy) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      {
        '@type': 'ListItem',
        position: 2,
        name: taxonomy.name,
        item: getAbsoluteUrl(getTaxonomyUrl(taxonomy)),
      },
    ],
  };
}
