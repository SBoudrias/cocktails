import {
  getAbsoluteUrl,
  getOrganizationNode,
  SITE_NAME,
} from '#/modules/structuredData/shared';

/** The site itself, with the search action pointing at the list page that
 * renders `?search=` results. */
export function getWebsiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': getAbsoluteUrl('/#website'),
    name: SITE_NAME,
    url: getAbsoluteUrl('/'),
    publisher: getOrganizationNode(),
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${getAbsoluteUrl('/list/recipes')}?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function getOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    ...getOrganizationNode(),
  };
}
