// The site's absolute origin, with the same expressions as app/layout.tsx's
// metadataBase: the deploy root moves with the base path ('' in production,
// where the app sits at the domain root, and /pr-preview/pr-N on PR previews),
// and previews set NEXT_PUBLIC_SITE_ORIGIN to the host they are served from.
// Structured data urls must follow it for the same reason canonical urls do.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://indexoti.ca';

/** The site's name, as every page's structured data spells it. */
export const SITE_NAME = 'Indexotica';

/**
 * A site path as the absolute url structured data must carry. The export
 * serves its pages with trailing slashes (next.config.ts `trailingSlash`) —
 * the form the page's own canonical carries — so a page path gets one here
 * too; the root, a file (an icon, the share card) and a `#fragment` keep
 * their shape.
 */
export function getAbsoluteUrl(path: string): string {
  const hashAt = path.indexOf('#');
  const beforeHash = hashAt === -1 ? path : path.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : path.slice(hashAt);
  const queryAt = beforeHash.indexOf('?');
  const pathname = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const query = queryAt === -1 ? '' : beforeHash.slice(queryAt);
  const pagePath =
    pathname.endsWith('/') || /\.[^/]+$/u.test(pathname) ? pathname : `${pathname}/`;

  return `${siteOrigin}${basePath}${pagePath}${query}${hash}`;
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
