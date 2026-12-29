import type { Source } from '@cocktails/data';
import { match } from 'ts-pattern';
import { getAbsoluteUrl, SITE_NAME } from '#/modules/structuredData/shared';
import { getSourceUrl } from '#/modules/url';

function getSourcePageUrl(source: Source): string {
  return getAbsoluteUrl(getSourceUrl(source));
}

/**
 * The source itself — the book, the channel or the podcast the page indexes
 * recipes from. `url` is the source's page in the catalog and `sameAs` the
 * source file's own link(s): the same thing identified elsewhere on the web.
 * Only the facts the source file carries are emitted — a book's author,
 * publisher or ISBN and a podcast's feed are not in it, so they are absent
 * rather than guessed.
 */
function getSourceEntityNode(source: Source) {
  return match(source)
    .with({ type: 'book' }, (book) => ({
      '@type': 'Book',
      name: book.name,
      description: book.description,
      url: getSourcePageUrl(book),
      sameAs: [book.link],
    }))
    .with({ type: 'youtube-channel' }, (channel) => ({
      '@type': 'Organization',
      name: channel.name,
      description: channel.description,
      url: getSourcePageUrl(channel),
      sameAs: channel.links,
    }))
    .with({ type: 'podcast' }, (podcast) => ({
      '@type': 'PodcastSeries',
      name: podcast.name,
      description: podcast.description,
      url: getSourcePageUrl(podcast),
      sameAs: [podcast.link],
    }))
    .exhaustive();
}

export function getSourceJsonLd(source: Source) {
  return {
    '@context': 'https://schema.org',
    ...getSourceEntityNode(source),
  };
}

/**
 * The page's place in the site: home, then the source — the catalog has no
 * index page of sources in between.
 */
export function getSourceBreadcrumbJsonLd(source: Source) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: getAbsoluteUrl('/') },
      {
        '@type': 'ListItem',
        position: 2,
        name: source.name,
        item: getSourcePageUrl(source),
      },
    ],
  };
}
