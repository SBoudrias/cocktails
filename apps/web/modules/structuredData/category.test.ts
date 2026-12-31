import { describe, expect, it } from 'vitest';
import {
  getCategoryBreadcrumbJsonLd,
  getCategoryJsonLd,
} from '#/modules/structuredData/category';
import { bottle, category } from '#/testing/mockIngredient';

/** One box of the tree a cover page renders: its category, and the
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

const siteNode = {
  '@type': 'WebSite',
  '@id': 'https://indexoti.ca/#website',
  name: 'Indexotica',
  url: 'https://indexoti.ca/',
};

/** The ItemList the page's mainEntity carries — the builder omits it when the
 * page lists nothing, and every case below lists something. */
function itemListOf(page: ReturnType<typeof getCategoryJsonLd>) {
  const { mainEntity } = page;
  if (mainEntity === undefined) throw new Error('the page carries no ItemList');

  return mainEntity;
}

describe('getCategoryJsonLd', () => {
  it('describes the category page as a collection of its member bottles, one ListItem each', () => {
    const gin = category('Test gin', { description: 'Test gin description' });
    const members = [
      bottle('Test member gin', { categories: [gin] }),
      bottle('Test member vodka', { categories: [gin], type: 'spirit' }),
    ];

    expect(getCategoryJsonLd(gin, members)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test gin',
      url: 'https://indexoti.ca/category/test-gin/',
      description: 'Test gin description',
      isPartOf: {
        '@type': 'WebSite',
        '@id': 'https://indexoti.ca/#website',
        name: 'Indexotica',
        url: 'https://indexoti.ca/',
      },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: 2,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Test member gin',
            url: 'https://indexoti.ca/ingredient/spirit/test-member-gin/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test member vodka',
            url: 'https://indexoti.ca/ingredient/spirit/test-member-vodka/',
          },
        ],
      },
    });
  });

  it('leaves the description and the item list out when the category has neither', () => {
    const bare = category('Test bare gin');
    const barePage = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test bare gin',
      url: 'https://indexoti.ca/category/test-bare-gin/',
      isPartOf: {
        '@type': 'WebSite',
        '@id': 'https://indexoti.ca/#website',
        name: 'Indexotica',
        url: 'https://indexoti.ca/',
      },
    };

    expect(getCategoryJsonLd(bare, [])).toEqual(barePage);
    // A blank description says nothing either, so it emits no property.
    expect(getCategoryJsonLd({ ...bare, description: '' }, [])).toEqual(barePage);
  });

  it('never emits ratings, reviews or prices: the catalog holds none', () => {
    const gin = category('Test gin');
    const jsonLd = getCategoryJsonLd(gin, [
      bottle('Test member gin', { categories: [gin] }),
    ]);
    const serialized = JSON.stringify(jsonLd);

    for (const term of ['aggregateRating', 'review', 'offers', 'price']) {
      expect(serialized).not.toContain(term);
    }
  });
});

describe('getCategoryJsonLd on a taxonomy cover', () => {
  const cover = category('Test rum', { description: 'Test rum description' });
  const members = [bottle('Test member rum', { categories: [cover] })];

  it('lists the styles the tree draws, a box before the subcategories under it', () => {
    const sections = [
      {
        items: [
          box('Test molasses rums', [box('Test aged rum'), box('Test column still')]),
          box('Test fresh cane rums'),
        ],
      },
    ];

    expect(getCategoryJsonLd(cover, members, sections)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Test rum',
      url: 'https://indexoti.ca/category/test-rum/',
      description: 'Test rum description',
      isPartOf: siteNode,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: 4,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Test molasses rums',
            url: 'https://indexoti.ca/category/test-molasses-rums/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test aged rum',
            url: 'https://indexoti.ca/category/test-aged-rum/',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Test column still',
            url: 'https://indexoti.ca/category/test-column-still/',
          },
          {
            '@type': 'ListItem',
            position: 4,
            name: 'Test fresh cane rums',
            url: 'https://indexoti.ca/category/test-fresh-cane-rums/',
          },
        ],
      },
    });
  });

  it('lists a style once when the tree draws it under two parents', () => {
    // The whiskey shape: one node named by two parents hangs under both
    // branches, so the page draws its box twice.
    const shared = box('Test shared style');
    const sections = [
      { items: [box('Test parent one', [shared]), box('Test parent two', [shared])] },
    ];

    const items = itemListOf(getCategoryJsonLd(cover, members, sections));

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

    expect(
      itemListOf(getCategoryJsonLd(cover, members, [{ items: [loop] }])).numberOfItems,
    ).toBe(1);
  });

  it('lists the member bottles when the cover draws no tree at all', () => {
    expect(itemListOf(getCategoryJsonLd(cover, members, []))).toEqual({
      '@type': 'ItemList',
      numberOfItems: 1,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Test member rum',
          url: 'https://indexoti.ca/ingredient/spirit/test-member-rum/',
        },
      ],
    });
  });
});

describe('getCategoryBreadcrumbJsonLd', () => {
  it('walks home and the category', () => {
    const gin = category('Test gin');

    expect(getCategoryBreadcrumbJsonLd(gin)).toEqual({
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
          name: 'Test gin',
          item: 'https://indexoti.ca/category/test-gin/',
        },
      ],
    });
  });
});
