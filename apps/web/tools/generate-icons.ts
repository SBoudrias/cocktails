import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Generate the PWA icon set and favicon from the app's Molten Magma tiki mug
 * identity: a charred smoked-ebony Ku warrior mug with molten-lava carved
 * inlays, a floating spent lime shell holding a leaping overproof rum flame,
 * flamed orange wheel, and jade pineapple fronds over a Hibiscus Dusk tropical
 * sunset sky (#3C1C50 plum → #923868 hibiscus → #7A2B55 berry with a warm
 * #FBAE8C coral backlight halo for crisp launcher contrast on dark and light
 * wallpapers).
 *
 * All shapes are deterministic SVG geometry composed around the canvas center
 * so the maskable variant keeps every critical pixel inside the 80% safe-zone
 * circle (r <= 204 around (256, 256)). Outputs:
 *   - apps/web/public/icons/maskable-512.png (512x512 opaque PNG, 80% safe zone)
 *   - apps/web/public/icons/icon-512.png (512x512 opaque PNG)
 *   - apps/web/public/icons/icon-192.png (192x192 opaque PNG)
 *   - apps/web/public/icons/apple-touch-icon.png (180x180 opaque PNG)
 *   - apps/web/app/favicon.ico (multi-size ICO containing 16, 32, and 48px PNGs)
 *
 * This script FAILS LOUDLY: if any icon cannot be written, or what lands on
 * disk is not the exact size and format expected, it exits non-zero with a
 * message naming the file and the problem.
 *
 * Run from the repo root: node apps/web/tools/generate-icons.ts
 * Writes into apps/web/public/icons/ and apps/web/app/favicon.ico. Commit the result.
 */

const FLATTEN_BG = '#6A254E';
const MUG_BODY =
  'M 136 206 L 376 206 L 354 320 L 344 434 Q 342 456 320 456 L 192 456 Q 170 456 168 434 L 158 320 Z';

function star4(cx: number, cy: number, r: number, fill: string, opacity: number): string {
  const ir = r * 0.24;
  return `<path d="M ${cx} ${cy - r} Q ${cx} ${cy - ir} ${cx + r} ${cy} Q ${cx} ${cy + ir} ${cx} ${cy + r} Q ${cx} ${cy + ir} ${cx - r} ${cy} Q ${cx} ${cy - ir} ${cx} ${cy - r} Z" fill="${fill}" opacity="${opacity}"/>`;
}

function renderStars(maskable: boolean): string {
  // On maskable icons, pull the 6 decorative stars inside the 80% safe-zone
  // circle (r <= 204 around (256, 256)) so circular launcher crops never slice
  // corner stars in half.
  const specs: [number, number, number, string, number][] = maskable
    ? [
        [118, 146, 10, '#FFEEB0', 0.92],
        [394, 152, 9.5, '#FFD894', 0.88],
        [192, 106, 8, '#FFF9E2', 0.94],
        [352, 102, 8.5, '#FFE4A2', 0.9],
        [118, 360, 8, '#FFD4B4', 0.76],
        [396, 362, 9.5, '#FFECB8', 0.82],
      ]
    : [
        [88, 114, 12, '#FFEEB0', 0.92],
        [424, 122, 11, '#FFD894', 0.88],
        [186, 86, 9, '#FFF9E2', 0.94],
        [368, 78, 10, '#FFE4A2', 0.9],
        [84, 386, 9, '#FFD4B4', 0.76],
        [432, 388, 11, '#FFECB8', 0.82],
      ];
  return specs
    .map(([cx, cy, r, fill, opacity]) => star4(cx, cy, r, fill, opacity))
    .join('\n  ');
}

/**
 * Render the Molten Magma Ku mug scene on a 512x512 canvas. `scale` and `ty`
 * frame the foreground mark cleanly for either the full-bleed standard icon or
 * the 80% safe-zone maskable icon while the Hibiscus Dusk sky bleeds edge-to-edge.
 */
function scene(scale: number, ty: number, maskable = false): string {
  const auraCy = maskable ? 290 : 306;
  const auraR = maskable ? 218 : 252;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="ve2-bg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#3C1C50"/>
      <stop offset="46%" stop-color="#923868"/>
      <stop offset="100%" stop-color="#7A2B55"/>
    </linearGradient>
    <radialGradient id="ve2-aura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FBAE8C" stop-opacity="0.86"/>
      <stop offset="52%" stop-color="#D9617E" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#7A2B55" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ve2-ebony" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#121116"/>
      <stop offset="18%" stop-color="#292630"/>
      <stop offset="35%" stop-color="#4A4554"/>
      <stop offset="54%" stop-color="#2E2A36"/>
      <stop offset="82%" stop-color="#1B1821"/>
      <stop offset="100%" stop-color="#0A090E"/>
    </linearGradient>
    <linearGradient id="ve2-vert" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FF9B42" stop-opacity="0.30"/>
      <stop offset="30%" stop-color="#FF9B42" stop-opacity="0"/>
      <stop offset="76%" stop-color="#050408" stop-opacity="0"/>
      <stop offset="100%" stop-color="#020204" stop-opacity="0.65"/>
    </linearGradient>
    <linearGradient id="ve2-rim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#241E28"/>
      <stop offset="36%" stop-color="#8A766E"/>
      <stop offset="68%" stop-color="#4A3E48"/>
      <stop offset="100%" stop-color="#141118"/>
    </linearGradient>
    <radialGradient id="ve2-rum" cx="50%" cy="46%" r="60%">
      <stop offset="0%" stop-color="#FF6A1A"/>
      <stop offset="52%" stop-color="#9E1C0C"/>
      <stop offset="100%" stop-color="#360804"/>
    </radialGradient>
    <linearGradient id="ve2-flame" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#E62B14"/>
      <stop offset="38%" stop-color="#FF7B1C"/>
      <stop offset="74%" stop-color="#FFD452"/>
      <stop offset="100%" stop-color="#FFFCE3"/>
    </linearGradient>
    <linearGradient id="ve2-lava" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFF08A"/>
      <stop offset="50%" stop-color="#FF7B1C"/>
      <stop offset="100%" stop-color="#B81D0F"/>
    </linearGradient>
    <filter id="ve2-shadow" x="-18%" y="-18%" width="136%" height="140%">
      <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#020408" flood-opacity="0.80"/>
    </filter>
    <filter id="ve2-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="8" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <clipPath id="ve2-clip">
      <path d="${MUG_BODY}"/>
    </clipPath>
  </defs>

  <rect width="512" height="512" fill="url(#ve2-bg)"/>
  <circle cx="256" cy="${auraCy}" r="${auraR}" fill="url(#ve2-aura)"/>

  ${renderStars(maskable)}

  <g transform="translate(256 ${256 + ty}) scale(${scale}) translate(-256 -256)">
    <ellipse cx="256" cy="462" rx="104" ry="15" fill="#020306" opacity="0.84"/>

    <g filter="url(#ve2-shadow)">
      <g transform="translate(184 184) rotate(-22)">
        <circle cx="0" cy="0" r="42" fill="#C94A10"/>
        <circle cx="0" cy="0" r="36" fill="#FFE8A8"/>
        <circle cx="0" cy="0" r="30" fill="#FF8C24"/>
        <g stroke="#FFE8A8" stroke-width="2.8" stroke-linecap="round">
          <line x1="0" y1="-29" x2="0" y2="29"/>
          <line x1="-29" y1="0" x2="29" y2="0"/>
          <line x1="-20" y1="-20" x2="20" y2="20"/>
          <line x1="-20" y1="20" x2="20" y2="-20"/>
        </g>
      </g>
      <path d="M 314 196 C 354 166 382 126 392 90 C 356 108 326 144 306 192 Z" fill="#18593E"/>
      <path d="M 304 196 C 328 150 340 108 336 74 C 308 106 296 148 294 192 Z" fill="#46B87E"/>
    </g>

    <g filter="url(#ve2-shadow)">
      <path d="${MUG_BODY}" fill="url(#ve2-ebony)"/>
      <g clip-path="url(#ve2-clip)">
        <rect x="128" y="198" width="256" height="268" fill="url(#ve2-vert)"/>
        <path d="M 164 226 L 178 440 M 204 226 L 210 440 M 308 226 L 302 440 M 346 226 L 334 440" stroke="#08070B" stroke-width="2.5" opacity="0.48"/>
        <path d="M 152 316 L 178 334 L 160 356" stroke="url(#ve2-lava)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M 360 316 L 334 334 L 352 356" stroke="url(#ve2-lava)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M 136 226 L 170 238 L 204 224 L 256 244 L 308 224 L 342 238 L 376 226" stroke="url(#ve2-lava)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <rect x="150" y="428" width="212" height="32" fill="#07060A" opacity="0.62"/>
        <path d="M 166 428 Q 256 438 346 428" stroke="#FF6B1A" stroke-width="4" fill="none" opacity="0.82"/>
      </g>
    </g>

    <ellipse cx="256" cy="206" rx="120" ry="23" fill="url(#ve2-rim)"/>
    <ellipse cx="256" cy="205" rx="102" ry="15" fill="#2E0703"/>
    <ellipse cx="256" cy="206" rx="99" ry="13.5" fill="url(#ve2-rum)"/>
    <path d="M 142 206 Q 256 232 370 206" stroke="#FFAE52" stroke-width="2.8" fill="none" opacity="0.68"/>

    <g filter="url(#ve2-glow)">
      <path d="M 226 184 C 204 156 206 124 226 102 C 236 128 244 152 246 184 Z" fill="#FF591A" opacity="0.90"/>
      <path d="M 286 184 C 308 156 306 124 286 102 C 276 128 268 152 266 184 Z" fill="#FF591A" opacity="0.90"/>
      <path d="M 256 64 C 284 106 300 140 292 172 C 286 190 274 196 256 196 C 238 196 226 190 220 172 C 212 140 228 106 256 64 Z" fill="url(#ve2-flame)"/>
      <path d="M 256 106 C 270 134 278 154 272 174 C 268 186 263 190 256 190 C 249 190 244 186 240 174 C 234 154 242 134 256 106 Z" fill="#FFFBE0" opacity="0.95"/>
      <circle cx="234" cy="84" r="4" fill="#FFE680"/>
      <circle cx="282" cy="78" r="3.5" fill="#FFAE42"/>
      <circle cx="256" cy="50" r="3.5" fill="#FFF8D6"/>
    </g>

    <path d="M 206 184 A 50 28 0 0 0 306 184 Z" fill="#2A7A3A"/>
    <path d="M 212 184 A 44 23 0 0 0 300 184 Z" fill="#63B854"/>
    <ellipse cx="256" cy="184" rx="48" ry="8" fill="#E8FAD0"/>
    <ellipse cx="256" cy="184" rx="41" ry="5.5" fill="#9AE05E"/>

    <path d="M 164 254 L 256 278 L 348 254" stroke="#9C8478" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.62"/>
    <path d="M 164 262 L 256 286 L 348 262" stroke="#060508" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>

    <polygon points="172,294 204,276 234,298 202,314" fill="#060508"/>
    <polygon points="184,295 204,284 222,297 202,306" fill="url(#ve2-lava)"/>
    <circle cx="203" cy="295" r="4.5" fill="#FFFCE0"/>

    <polygon points="340,294 308,276 278,298 310,314" fill="#060508"/>
    <polygon points="328,295 308,284 290,297 310,306" fill="url(#ve2-lava)"/>
    <circle cx="309" cy="295" r="4.5" fill="#FFFCE0"/>

    <path d="M 256 280 L 236 330 L 256 338 Z" fill="#69606E"/>
    <path d="M 256 280 L 276 330 L 256 338 Z" fill="#1C1821"/>
    <path d="M 235 331 Q 256 342 277 331" stroke="#060508" stroke-width="5.5" stroke-linecap="round" fill="none"/>

    <path d="M 184 396 C 180 356 218 344 256 356 C 294 344 332 356 328 396 C 324 416 292 418 256 404 C 220 418 188 416 184 396 Z" fill="#060508" stroke="#FF7B1C" stroke-width="4"/>
    <path d="M 194 394 C 192 364 222 356 256 365 C 290 356 320 364 318 394 C 314 407 288 408 256 396 C 224 408 198 407 194 394 Z" fill="url(#ve2-lava)" opacity="0.94"/>
    <polygon points="204,364 222,361 213,386" fill="#FFF8DC"/>
    <polygon points="308,364 290,361 299,386" fill="#FFF8DC"/>
    <polygon points="204,403 222,404 213,384" fill="#FFD16B"/>
    <polygon points="308,403 290,404 299,384" fill="#FFD16B"/>
    <rect x="234" y="365" width="18" height="28" rx="4" fill="#FFF8DC"/>
    <rect x="260" y="365" width="18" height="28" rx="4" fill="#FFDC7D"/>
    <line x1="232" y1="380" x2="280" y2="380" stroke="#060508" stroke-width="4"/>
  </g>
</svg>`;
}

async function renderPng(
  size: number,
  scale: number,
  ty: number,
  { rgba = false, maskable = false } = {},
): Promise<Buffer> {
  const svg = Buffer.from(scene(scale, ty, maskable));
  const pipeline = sharp(svg, { density: size >= 192 ? 144 : 288 })
    .resize(size, size, { kernel: sharp.kernel.lanczos3 })
    .flatten({ background: FLATTEN_BG });
  return (rgba ? pipeline.ensureAlpha() : pipeline)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Pack PNG frames into a standard multi-resolution ICO binary (PNG-in-ICO,
 * supported by all modern browsers and OS shells). Pure deterministic bytes.
 */
function buildIco(frames: { size: number; png: Buffer }[]): Buffer {
  const headerSize = 6;
  const entrySize = 16;
  const header = Buffer.alloc(headerSize + entrySize * frames.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(frames.length, 4);

  let offset = header.length;
  for (const [index, { size, png }] of frames.entries()) {
    const pos = headerSize + index * entrySize;
    header.writeUInt8(size === 256 ? 0 : size, pos);
    header.writeUInt8(size === 256 ? 0 : size, pos + 1);
    header.writeUInt8(0, pos + 2); // color palette count
    header.writeUInt8(0, pos + 3); // reserved
    header.writeUInt16LE(1, pos + 4); // color planes
    header.writeUInt16LE(32, pos + 6); // bits per pixel
    header.writeUInt32LE(png.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...frames.map(({ png }) => png)]);
}

const iconsDir = path.join(import.meta.dirname, '..', 'public', 'icons');
const faviconPath = path.join(import.meta.dirname, '..', 'app', 'favicon.ico');

const targets: {
  file: string;
  size: number;
  scale: number;
  ty: number;
  maskable?: boolean;
}[] = [
  // Maskable: scale 0.74 keeps the leaping flame sparks and mug base comfortably
  // inside the 80% safe-zone circle (r <= 204 around canvas center).
  { file: 'maskable-512.png', size: 512, scale: 0.74, ty: 8, maskable: true },
  { file: 'icon-512.png', size: 512, scale: 0.95, ty: 6 },
  { file: 'icon-192.png', size: 192, scale: 0.95, ty: 6 },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.95, ty: 6 },
];

await mkdir(iconsDir, { recursive: true });
for (const { file, size, scale, ty, maskable } of targets) {
  const target = path.join(iconsDir, file);
  try {
    await writeFile(target, await renderPng(size, scale, ty, { maskable }));
  } catch (error) {
    throw new Error(
      `failed to generate ${target}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }

  // Verify what landed on disk: exact size, opaque PNG format. A wrong-size or
  // wrong-format icon breaks installability silently otherwise.
  const meta = await sharp(target).metadata();
  if (
    meta.format !== 'png' ||
    meta.width !== size ||
    meta.height !== size ||
    meta.hasAlpha
  ) {
    throw new Error(
      `verification failed for ${target}: expected opaque ${size}x${size} PNG, got ${meta.width}x${meta.height} ${meta.format ?? 'unknown'} (hasAlpha=${String(meta.hasAlpha)})`,
    );
  }
}

// Generate multi-size app/favicon.ico (16, 32, 48px opaque RGBA PNG frames —
// Next.js Turbopack's Rust image decoder strictly requires RGBA PNGs in 32bpp ICOs).
const faviconSizes = [16, 32, 48] as const;
try {
  const frames = await Promise.all(
    faviconSizes.map(async (size) => ({
      size,
      png: await renderPng(size, 0.95, 6, { rgba: true }),
    })),
  );
  await writeFile(faviconPath, buildIco(frames));
} catch (error) {
  throw new Error(
    `failed to generate ${faviconPath}: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  );
}

// Verify ICO header & frame count on disk.
const icoBytes = await readFile(faviconPath);
if (
  icoBytes.length < 6 + 16 * faviconSizes.length ||
  icoBytes.readUInt16LE(0) !== 0 ||
  icoBytes.readUInt16LE(2) !== 1 ||
  icoBytes.readUInt16LE(4) !== faviconSizes.length
) {
  throw new Error(
    `verification failed for ${faviconPath}: invalid ICO header or frame count`,
  );
}
