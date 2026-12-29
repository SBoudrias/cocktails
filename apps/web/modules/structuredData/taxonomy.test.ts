import type { Taxonomy } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  getTaxonomyBreadcrumbJsonLd,
  getTaxonomyJsonLd,
} from '#/modules/structuredData/taxonomy';

/** One box of the tree the taxonomy page renders: its category, and the
 * subcategories hanging off its branch. */
type Box = {
  category: { name: string; slug: string };
  children: Box[];
};

function box(name: string, children: Box[] = []): Box {
  return {
    category: { name, slug: name.toLowerCase().replaceAll(' ', '-') },
    children,
  };
}

const guide: Taxonomy = {
  name: 'Test rum guide',
  slug: 'test-rum-guide',
  description: 'Test rum guide description',
  refs: [],
  nodes: [],
};

const siteNode = {
  '@type': 'WebSite',
  '@id': 'https://indexoti.ca/#website',
  name: 'Indexotica',
  url: 'https://indexoti.ca/',
};

/** The ItemList the page's mainEntity carries — the builder omits it when the
 * guide lists nothing, and every case below lists something. */
function itemListOf(page: ReturnType<typeof getTaxonomyJsonLd>) {
  const { mainEntity } = page;
  if (mainEntity === undefined) throw new Error('the guide carries no ItemList');

  return mainEntity;
}

describe('getTaxonomyJsonLd', () => {
  it('lists the styles the tree draws, a box before the subcategories under it', () => {
    const sections = [
      {
        items: [
          box('Test molasses rums', [box('Test aged rum'), box('Test column still')]),
          box('Test fresh cane rums'),
        ],
      },
    ];

    expect(getTaxonomyJsonLd(guide, sections)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test rum guide',
      url: 'https://indexoti.ca/taxonomy/test-rum-guide',
      description: 'Test rum guide description',
      isPartOf: siteNode,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: 4,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Test molasses rums',
            url: 'https://indexoti.ca/category/test-molasses-rums',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test aged rum',
            url: 'https://indexoti.ca/category/test-aged-rum',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Test column still',
            url: 'https://indexoti.ca/category/test-column-still',
          },
          {
            '@type': 'ListItem',
            position: 4,
            name: 'Test fresh cane rums',
            url: 'https://indexoti.ca/category/test-fresh-cane-rums',
          },
        ],
      },
    });
  });

  it('leaves the description and the item list out when the guide has neither', () => {
    const bare: Taxonomy = {
      name: 'Test bare guide',
      slug: 'test-bare-guide',
      refs: [],
      nodes: [],
    };

    expect(getTaxonomyJsonLd(bare, [])).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test bare guide',
      url: 'https://indexoti.ca/taxonomy/test-bare-guide',
      isPartOf: siteNode,
    });
  });

  it('lists a style once when the tree draws it under two parents', () => {
    // The whiskey shape: one node named by two parents hangs under both
    // branches, so the page draws its box twice.
    const shared = box('Test shared style');
    const sections = [
      { items: [box('Test parent one', [shared]), box('Test parent two', [shared])] },
    ];

    const items = itemListOf(getTaxonomyJsonLd(guide, sections));

    expect(items.numberOfItems).toBe(3);
    expect(items.itemListElement.map((item) => item.name)).toEqual([
      'Test parent one',
      'Test shared style',
      'Test parent two',
    ]);
  });

  it('never nests a category inside itself', () => {
    const loop = box('Test loop');
    loop.children.push(loop);

    expect(itemListOf(getTaxonomyJsonLd(guide, [{ items: [loop] }])).numberOfItems).toBe(
      1,
    );
  });
});

describe('getTaxonomyBreadcrumbJsonLd', () => {
  it('trails the home page and then the taxonomy itself', () => {
    expect(getTaxonomyBreadcrumbJsonLd(guide)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Indexotica',
          item: 'https://indexoti.ca/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Test rum guide',
          item: 'https://indexoti.ca/taxonomy/test-rum-guide',
        },
      ],
    });
  });
});
