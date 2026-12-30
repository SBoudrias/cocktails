import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CARD_FONT_SHA256, CARD_RENDERER } from '#/modules/seo/recipeCard.ts';
import { CARD_FONT_PATH, cardFontMissingGlyphs } from './recipeCardImage.ts';

describe('the card name pins its own inputs', () => {
  // The hash covers the face and the rasteriser, so a card drawn by another
  // one gets a new name instead of silently repainting the old URL. These
  // fail the moment either moves, which is the reminder to look at a card
  // again and bump TEMPLATE_VERSION (modules/seo/recipeCard.ts).
  it('hashes the committed font file', async () => {
    const digest = createHash('sha256')
      .update(await readFile(CARD_FONT_PATH))
      .digest('hex');

    expect(digest).toBe(CARD_FONT_SHA256);
  });

  it('hashes the sharp that rasterises the card', () => {
    expect(CARD_RENDERER).toBe(`sharp@${sharp.versions.sharp}`);
  });

  it('covers every character the catalog prints', async () => {
    // The corpus's own non-ASCII characters: the accented names and the
    // typographic quotes (the generator fails a card rather than print a gap
    // for one the face lacks).
    expect(
      await cardFontMissingGlyphs('Champs-Élysées · Crème Brûlée · ʻōkole ’ā'),
    ).toEqual([]);
  });

  it('names the characters it has no glyph for', async () => {
    expect(await cardFontMissingGlyphs('Sake 日本')).toEqual(['日', '本']);
  });
});
