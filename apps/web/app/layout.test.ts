import { describe, expect, it, vi } from 'vitest';

// The layout loads its face through next/font, which only the Next build
// resolves; the metadata under test reads none of it.
vi.mock(import('next/font/google'), () => ({
  Space_Grotesk: () => ({
    className: 'font-space-grotesk',
    style: { fontFamily: 'Space Grotesk' },
    variable: '--font-app',
  }),
}));

const { metadata } = await import('./layout');

/** The brand card: the 1200×630 art every share renders (public/share-card.png). */
const socialImage = {
  url: 'share-card.png',
  width: 1200,
  height: 630,
  alt: 'Indexotica: Tiki & Cocktails',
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

  it('gives the social cards the share card as their image', () => {
    expect(metadata.openGraph?.images).toEqual([socialImage]);
    // The wide card, matching the 1200×630 art.
    expect(metadata.twitter).toEqual({
      card: 'summary_large_image',
      images: [socialImage],
    });
  });
});
