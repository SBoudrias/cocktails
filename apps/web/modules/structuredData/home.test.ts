import { describe, expect, it } from 'vitest';
import { getOrganizationJsonLd, getWebsiteJsonLd } from '#/modules/structuredData/home';

describe('getWebsiteJsonLd', () => {
  it('describes the site with a search action on the recipe list page', () => {
    expect(getWebsiteJsonLd()).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@id": "https://indexoti.ca/#website",
        "@type": "WebSite",
        "name": "Indexotica",
        "potentialAction": {
          "@type": "SearchAction",
          "query-input": "required name=search_term_string",
          "target": {
            "@type": "EntryPoint",
            "urlTemplate": "https://indexoti.ca/list/recipes/?search={search_term_string}",
          },
        },
        "publisher": {
          "@id": "https://indexoti.ca/#organization",
          "@type": "Organization",
          "logo": {
            "@type": "ImageObject",
            "height": 512,
            "url": "https://indexoti.ca/icons/icon-512.png",
            "width": 512,
          },
          "name": "Indexotica",
          "url": "https://indexoti.ca/",
        },
        "url": "https://indexoti.ca/",
      }
    `);
  });
});

describe('getOrganizationJsonLd', () => {
  it('names the site organization with its logo', () => {
    expect(getOrganizationJsonLd()).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@id": "https://indexoti.ca/#organization",
        "@type": "Organization",
        "logo": {
          "@type": "ImageObject",
          "height": 512,
          "url": "https://indexoti.ca/icons/icon-512.png",
          "width": 512,
        },
        "name": "Indexotica",
        "url": "https://indexoti.ca/",
      }
    `);
  });
});
