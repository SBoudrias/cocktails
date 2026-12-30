import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { star4 } from './star.ts';

/**
 * Generate the site's share card — the 1200x630 `og:image` / `twitter:image`
 * every page points at (app/layout.tsx).
 *
 * It is the brand card every link preview falls back to: the app's own tiki
 * mug icon (public/icons/icon-512.png, the Molten Magma identity — see
 * tools/generate-icons.ts) on the app shell's night sky (#0A1420), beside the
 * wordmark and the one line that says what the site is. Pages do not carry
 * art of their own: the export is static, so there is no image endpoint to
 * draw 2,700 recipe cards per build.
 *
 * Text renders through the machine's own sans stack (librsvg has no font of
 * its own and the app's next/font face only exists inside a build), so run
 * this where a sans is installed and commit the PNG — the file is the
 * artifact, this script is how it is redrawn.
 *
 * This script FAILS LOUDLY: a wrong-size or transparent result exits non-zero
 * with a message naming the problem. A share card of the wrong dimensions is
 * cropped by every card renderer, silently.
 *
 * Run from the repo root: node apps/web/tools/generate-share-card.ts
 * Writes apps/web/public/share-card.png. Commit the result.
 */

const WIDTH = 1200;
const HEIGHT = 630;

// The app's night sky (app/layout.tsx viewport.themeColor) and the identity's
// warm accents, lifted from the icon set: the coral aura, the cream flame,
// the gold stars.
const SKY = '#0A1420';
const AURA = '#FBAE8C';
const CREAM = '#FFF9E2';
const CORAL = '#FBAE8C';
const MUTED = '#A9B8CA';

const FONT = 'Helvetica Neue, Helvetica, Arial, sans-serif';

/** The card's own art: night sky, the aura behind the icon, stars, wordmark. */
function cardScene(): string {
  const stars = [
    { cx: 92, cy: 92, r: 9, fill: '#FFEEB0', opacity: 0.9 },
    { cx: 214, cy: 54, r: 7, fill: '#FFF9E2', opacity: 0.85 },
    { cx: 452, cy: 96, r: 6, fill: '#FFE4A2', opacity: 0.7 },
    { cx: 1122, cy: 118, r: 8, fill: '#FFD894', opacity: 0.75 },
    { cx: 1052, cy: 520, r: 7, fill: '#FFECB8', opacity: 0.7 },
    { cx: 164, cy: 528, r: 6, fill: '#FFD4B4', opacity: 0.6 },
  ]
    .map(star4)
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0D1A2A"/>
      <stop offset="55%" stop-color="${SKY}"/>
      <stop offset="100%" stop-color="#070E18"/>
    </linearGradient>
    <radialGradient id="aura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${AURA}" stop-opacity="0.42"/>
      <stop offset="55%" stop-color="#D9617E" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${SKY}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>
  <circle cx="250" cy="315" r="330" fill="url(#aura)"/>
  ${stars}

  <text x="486" y="228" font-family="${FONT}" font-size="96" font-weight="700" letter-spacing="-1" fill="${CREAM}">Indexotica</text>
  <text x="490" y="304" font-family="${FONT}" font-size="40" font-weight="500" letter-spacing="6" fill="${CORAL}">TIKI &amp; COCKTAILS</text>
  <rect x="490" y="352" width="120" height="3" rx="1.5" fill="${AURA}" opacity="0.55"/>
  <text x="490" y="412" font-family="${FONT}" font-size="30" fill="${MUTED}">Cocktail recipes, bottles, bars and calculators</text>
  <text x="490" y="500" font-family="${FONT}" font-size="25" font-weight="500" letter-spacing="1" fill="${AURA}" opacity="0.85">indexoti.ca</text>
</svg>`;
}

/**
 * The rounded icon tile: the committed 512px app icon, resized and cut to a
 * rounded square so it reads as a tile on the card rather than a pasted
 * square. Reuses the generated icon instead of redrawing the mug here.
 */
async function iconTile(): Promise<Buffer> {
  const source = await readFile(
    path.join(import.meta.dirname, '..', 'public', 'icons', 'icon-512.png'),
  );
  const size = 340;
  const radius = 76;

  return sharp(source)
    .resize(size, size, { kernel: sharp.kernel.lanczos3 })
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#000"/></svg>`,
        ),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
}

const target = path.join(import.meta.dirname, '..', 'public', 'share-card.png');

try {
  const tile = await iconTile();
  // Opaque output: the sky rect already covers every pixel, so the alpha
  // channel the SVG render leaves behind carries no transparency — dropping
  // it keeps the card from rendering on a feed's own backdrop at the edges.
  const card = await sharp(Buffer.from(cardScene()))
    .composite([{ input: tile, left: 80, top: 145 }])
    .flatten({ background: SKY })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();

  await writeFile(target, card);
} catch (error) {
  throw new Error(
    `failed to generate ${target}: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}

// Verify what landed on disk: the exact 1200x630 opaque PNG every card
// renderer expects. Anything else is cropped or letterboxed in the feed.
const meta = await sharp(target).metadata();
if (
  meta.format !== 'png' ||
  meta.width !== WIDTH ||
  meta.height !== HEIGHT ||
  meta.hasAlpha
) {
  throw new Error(
    `verification failed for ${target}: expected opaque ${WIDTH}x${HEIGHT} PNG, got ${meta.width}x${meta.height} ${meta.format ?? 'unknown'} (hasAlpha=${String(meta.hasAlpha)})`,
  );
}
