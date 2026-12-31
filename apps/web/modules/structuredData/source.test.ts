import type { Source } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  getSourceBreadcrumbJsonLd,
  getSourceJsonLd,
} from '#/modules/structuredData/source';

const bookSource: Source = {
  type: 'book',
  name: 'Test Book',
  slug: 'test-book',
  link: 'https://example.com/book',
  description: 'Test book description',
  recipeAmount: 1,
};

const youtubeSource: Source = {
  type: 'youtube-channel',
  name: 'Test Channel',
  slug: 'test-channel',
  links: ['https://example.com/channel', 'https://example.com/elsewhere'],
  description: 'Test channel description',
  recipeAmount: 1,
};

const podcastSource: Source = {
  type: 'podcast',
  name: 'Test Podcast',
  slug: 'test-podcast',
  link: 'https://example.com/podcast',
  description: 'Test podcast description',
  recipeAmount: 1,
};

describe('getSourceJsonLd', () => {
  it('emits a book as a Book, its catalog page as the url and the book link as sameAs', () => {
    expect(getSourceJsonLd(bookSource)).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "Book",
        "description": "Test book description",
        "name": "Test Book",
        "sameAs": [
          "https://example.com/book",
        ],
        "url": "https://indexoti.ca/source/book/test-book/",
      }
    `);
  });

  it('emits a channel as an Organization carrying every channel link', () => {
    expect(getSourceJsonLd(youtubeSource)).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "description": "Test channel description",
        "name": "Test Channel",
        "sameAs": [
          "https://example.com/channel",
          "https://example.com/elsewhere",
        ],
        "url": "https://indexoti.ca/source/youtube-channel/test-channel/",
      }
    `);
  });

  it('emits a podcast as a PodcastSeries', () => {
    expect(getSourceJsonLd(podcastSource)).toMatchInlineSnapshot(`
      {
        "@context": "https://schema.org",
        "@type": "PodcastSeries",
        "description": "Test podcast description",
        "name": "Test Podcast",
        "sameAs": [
          "https://example.com/podcast",
        ],
        "url": "https://indexoti.ca/source/podcast/test-podcast/",
      }
    `);
  });
});

describe('getSourceBreadcrumbJsonLd', () => {
  it('places the source under the home page', () => {
    expect(getSourceBreadcrumbJsonLd(bookSource)).toMatchInlineSnapshot(`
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
            "item": "https://indexoti.ca/source/book/test-book/",
            "name": "Test Book",
            "position": 2,
          },
        ],
      }
    `);
  });
});
