// The site's absolute origin, with the same expressions as app/layout.tsx's
// metadataBase: the deploy root moves with the base path ('' in production,
// where the app sits at the domain root, and /pr-preview/pr-N on PR previews),
// and previews set NEXT_PUBLIC_SITE_ORIGIN to the host they are served from.
// Structured data urls must follow it for the same reason canonical urls do.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://indexoti.ca';

/** The site's name, as every page's structured data spells it. */
export const SITE_NAME = 'Indexotica';

/** A site path as the absolute url structured data must carry. */
export function getAbsoluteUrl(path: string): string {
  return `${siteOrigin}${basePath}${path}`;
}

/**
 * The site organization, emitted as the home page's Organization node and
 * inlined as every recipe's publisher. One @id on every copy so a consumer
 * merges them into a single entity.
 */
export function getOrganizationNode() {
  return {
    '@type': 'Organization',
    '@id': getAbsoluteUrl('/#organization'),
    name: SITE_NAME,
    url: getAbsoluteUrl('/'),
    logo: {
      '@type': 'ImageObject',
      url: getAbsoluteUrl('/icons/icon-512.png'),
      width: 512,
      height: 512,
    },
  };
}
