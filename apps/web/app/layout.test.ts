import { describe, expect, it, vi } from 'vitest';

// The layout loads its face through next/font, which only the Next build
// resolves; the metadata under test reads none of it.
vi.mock('next/font/google', () => ({
  Space_Grotesk: () => ({ variable: '--font-app' }),
}));

const { metadata } = await import('./layout');

/** The icon the social cards point at: no 1200×630 card image exists yet. */
const socialImage = {
  url: '/icons/icon-512.png',
  width: 512,
  height: 512,
  alt: 'Indexotica',
};

describe('root layout metadata', () => {
  it('appends the brand to page titles through the template', () => {
    expect(metadata.title).toEqual({
      default: 'Indexotica: Tiki & Cocktails',
      template: '%s | Indexotica',
    });
  });

  it('gives every page its own URL as og:url', () => {
    // The relative URL resolves against the route pathname, the same value
    // the canonical link carries.
    expect(metadata.alternates).toEqual({ canonical: './' });
    expect(metadata.openGraph).toMatchObject({ url: './', type: 'website' });
  });

  it('gives the social cards the square icon as their image', () => {
    expect(metadata.openGraph?.images).toEqual([socialImage]);
    // The square `summary` card: `summary_large_image` would crop the icon.
    expect(metadata.twitter).toEqual({
      card: 'summary',
      images: [socialImage],
    });
  });
});
