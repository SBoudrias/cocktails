import { describe, expect, it } from 'vitest';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';

const entries = Array.from({ length: 60 }, (_, index) => ({
  name: `Entry ${index + 1}`,
  href: `/recipes/book/test-book/entry-${index + 1}`,
}));

describe('getCollectionPageJsonLd', () => {
  it('emits the page as a CollectionPage whose mainEntity lists its items', () => {
    expect(
      getCollectionPageJsonLd({
        name: 'All Recipes',
        description: 'Every cocktail recipe on Indexotica.',
        path: '/list/recipes',
        items: entries.slice(0, 3),
      }),
    ).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "description": "Every cocktail recipe on Indexotica.",
        "isPartOf": {
          "@id": "https://indexoti.ca/#website",
          "@type": "WebSite",
          "name": "Indexotica",
          "url": "https://indexoti.ca/",
        },
        "mainEntity": {
          "@type": "ItemList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "name": "Entry 1",
              "position": 1,
              "url": "https://indexoti.ca/recipes/book/test-book/entry-1/",
            },
            {
              "@type": "ListItem",
              "name": "Entry 2",
              "position": 2,
              "url": "https://indexoti.ca/recipes/book/test-book/entry-2/",
            },
            {
              "@type": "ListItem",
              "name": "Entry 3",
              "position": 3,
              "url": "https://indexoti.ca/recipes/book/test-book/entry-3/",
            },
          ],
          "numberOfItems": 3,
        },
        "name": "All Recipes",
        "url": "https://indexoti.ca/list/recipes/",
      }
    `);
  });

  it('names the first 50 items of a longer list, and counts only what it names', () => {
    const { mainEntity } = getCollectionPageJsonLd({
      name: 'All Recipes',
      description: 'Every cocktail recipe on Indexotica.',
      path: '/list/recipes',
      items: entries,
    });

    // The cap: the list runs to 60 entries, the ItemList names its first 50.
    expect(mainEntity?.itemListElement).toHaveLength(50);
    expect(mainEntity?.numberOfItems).toBe(mainEntity?.itemListElement.length);
    expect(mainEntity?.itemListElement.at(-1)).toMatchObject({
      position: 50,
      name: 'Entry 50',
    });
  });

  it('leaves out mainEntity for a list with no rows to name', () => {
    const page = getCollectionPageJsonLd({
      name: 'Recently Added',
      description: 'The newest cocktail recipes added to Indexotica.',
      path: '/list/recently-added',
      items: [],
    });

    expect(page).not.toHaveProperty('mainEntity');
  });
});

describe('getListBreadcrumbJsonLd', () => {
  it('walks from the home page to the list page', () => {
    expect(getListBreadcrumbJsonLd({ name: 'All Recipes', path: '/list/recipes' }))
      .toMatchInlineSnapshot(`
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "item": "https://indexoti.ca/",
              "name": "Indexotica",
              "position": 1,
            },
            {
              "@type": "ListItem",
              "item": "https://indexoti.ca/list/recipes/",
              "name": "All Recipes",
              "position": 2,
            },
          ],
        }
      `);
  });

  it('walks through the list pages above the page before reaching it', () => {
    const breadcrumb = getListBreadcrumbJsonLd(
      { name: 'Tiki Recipes', path: '/list/style/tiki' },
      [{ name: 'Cocktails by Style', path: '/list/style' }],
    );

    expect(breadcrumb.itemListElement.map((item) => item.position)).toEqual([1, 2, 3]);
    expect(breadcrumb.itemListElement.map((item) => item.name)).toEqual([
      'Indexotica',
      'Cocktails by Style',
      'Tiki Recipes',
    ]);
    expect(breadcrumb.itemListElement.map((item) => item.item)).toEqual([
      'https://indexoti.ca/',
      'https://indexoti.ca/list/style/',
      'https://indexoti.ca/list/style/tiki/',
    ]);
  });
});
