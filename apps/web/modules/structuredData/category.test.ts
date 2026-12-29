import { describe, expect, it } from 'vitest';
import {
  getCategoryBreadcrumbJsonLd,
  getCategoryJsonLd,
} from '#/modules/structuredData/category';
import { bottle, category } from '#/testing/mockIngredient';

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
      url: 'https://indexoti.ca/category/test-gin',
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
            url: 'https://indexoti.ca/ingredient/spirit/test-member-gin',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Test member vodka',
            url: 'https://indexoti.ca/ingredient/spirit/test-member-vodka',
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
      url: 'https://indexoti.ca/category/test-bare-gin',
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
          item: 'https://indexoti.ca/category/test-gin',
        },
      ],
    });
  });
});
