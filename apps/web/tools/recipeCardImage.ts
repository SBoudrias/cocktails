import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import type { OverlayOptions } from 'sharp';
import { match } from 'ts-pattern';
import type { Shape } from '#/modules/recipe/recipeBadgeShapes.ts';
import {
  RECIPE_CARD_HEIGHT as HEIGHT,
  RECIPE_CARD_SITE,
  RECIPE_CARD_WIDTH as WIDTH,
  type RecipeCardContent,
} from '#/modules/seo/recipeCard.ts';

/**
 * Draws one recipe share card: a 1200×630 JPEG of the badges-row design —
 * the drink's name, source and first ingredient lines on the left, the
 * preparation / serve / glassware badges on the right, over the app's night
 * sky. Built for tools/generate-recipe-cards.ts; nothing here runs in the
 * browser or in a request.
 *
 * Two renderers, on purpose:
 * - the scene (sky, stars, divider, badge bubbles and the app's own icon
 *   geometry) is one SVG rasterised by sharp;
 * - every line of text is sharp's own text input with the committed Space
 *   Grotesk file. librsvg text is not used: its font lookup goes through the
 *   machine's own fonts (CoreText on macOS, fontconfig on Linux), so the same
 *   card would render in a different face on a developer's laptop than on
 *   the runner that builds the deploy. The text input takes `fontfile`
 *   directly instead, and the fontconfig file written below lists that one
 *   directory and nothing else — the face is the one committed in the repo
 *   on every machine, and a character it lacks fails the build instead of
 *   silently rendering as a gap.
 */

/** The committed face: Space Grotesk (SIL Open Font License 1.1), the app's own. */
export const CARD_FONT_PATH = path.join(
  import.meta.dirname,
  'recipe-card-font',
  'SpaceGrotesk.ttf',
);

/** The app's night sky and its warm accents (app/globals.css). */
const COLOR = {
  sky: { top: '#0D1A2A', middle: '#0A1420', bottom: '#070E18' },
  foreground: '#e8f4f4',
  coral: '#FBAE8C',
  muted: '#93A6B8',
  ingredient: '#C6D3E0',
  gold: '#e8b84d',
  goldLight: '#ffd580',
  goldDark: '#c89a2f',
  jade: '#a8cfaa',
  ice: '#8dd4ed',
  copper: '#d4883d',
  paper: '#152535',
  /** The wordmark: the coral at 80% over the sky the card ends on. */
  url: '#CA8E75',
};

/** Layout, in pixels from the card's top-left; baselines, not boxes. */
const LAYOUT = {
  wordmark: { x: 72, baseline: 104, size: 24, letterSpacing: 6 },
  name: {
    x: 72,
    baseline: 210,
    maxWidth: 1056,
    oneLineSizes: [86, 76, 66, 56],
    twoLineSizes: [66, 56, 50, 44],
  },
  source: { x: 72, size: 26, gapAboveName: 58 },
  divider: { x: 72, width: 1056, gapAbove: 32 },
  /** The divider stops short of the badge row when the name above it wrapped. */
  dividerShortWidth: 630,
  ingredients: { dotX: 80, x: 94, size: 27, pitch: 36, gapAbove: 55, maxWidth: 604 },
  badges: {
    centers: [780, 940, 1100],
    cy: 388,
    radius: 62,
    iconSize: 78,
    captionSize: 22,
    captionGap: 96,
    captionMaxWidth: 152,
  },
  url: { right: 1128, baseline: 574, size: 24 },
} as const;

/** The card's stars, as [x, y, radius, opacity]. */
const STARS: readonly (readonly [number, number, number, number])[] = [
  [980, 78, 3, 0.55],
  [1130, 152, 2.2, 0.4],
  [700, 46, 2, 0.35],
  [1160, 520, 2.6, 0.3],
  [82, 566, 2, 0.25],
  [1090, 60, 1.6, 0.5],
];

/** Grapheme boundaries for the one case a line must be cut mid-word. */
const graphemesOf = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const esc = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// --- the face -------------------------------------------------------------

let fontsConfigured: Promise<void> | undefined;

/**
 * Point fontconfig at the committed face and nothing else, before libvips
 * renders a glyph. sharp's bundled fontconfig has no default config file on
 * macOS (the text render fails outright), and on Linux the default one hands
 * the card whichever sans the runner ships; naming a config that lists the
 * one directory fixes both.
 *
 * Runs on the first card drawn, not at import: importing this module (for
 * CARD_FONT_PATH or the coverage check) must not write files or touch the
 * process environment. The directory is keyed by the font's own path, so two
 * checkouts on one machine do not share a config file.
 */
function configureFonts(): Promise<void> {
  fontsConfigured ??= writeFontConfig();

  return fontsConfigured;
}

async function writeFontConfig(): Promise<void> {
  const key = createHash('sha256').update(CARD_FONT_PATH).digest('hex').slice(0, 8);
  const dir = path.join(tmpdir(), `indexotica-recipe-card-fonts-${key}`);
  const cache = path.join(dir, 'cache');
  await mkdir(cache, { recursive: true });
  const config = path.join(dir, 'fonts.conf');
  await writeFile(
    config,
    `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${esc(path.dirname(CARD_FONT_PATH))}</dir>
  <cachedir>${esc(cache)}</cachedir>
</fontconfig>
`,
  );
  process.env.FONTCONFIG_FILE = config;
}

/** Codepoints the committed face has a glyph for, read from its cmap once. */
let coveredCodepoints: Promise<Set<number>> | undefined;

/**
 * The byte offset of the font's cmap table, read from its table directory: the
 * one table a renderer needs to know which characters the face draws.
 */
function cmapOffset(font: Buffer): number {
  const tables = font.readUInt16BE(4);
  let cmap = 0;
  for (let i = 0; i < tables; i += 1) {
    const record = 12 + i * 16;
    if (font.toString('ascii', record, record + 4) === 'cmap') {
      cmap = font.readUInt32BE(record + 8);
    }
  }
  if (cmap === 0) {
    throw new Error(
      `${CARD_FONT_PATH} has no cmap table — it is not a font this renderer can read`,
    );
  }
  return cmap;
}

/**
 * The codepoints a format 4 subtable maps: one segment per range of
 * characters, each mapping through its id-delta or, when it carries an
 * idRangeOffset, through the glyph index that offset points at. Either way
 * glyph 0 is the missing-glyph: a character without one is not covered.
 */
function format4Codepoints(font: Buffer, subtable: number): Set<number> {
  const codepoints = new Set<number>();
  const segments = font.readUInt16BE(subtable + 6) / 2;
  const ends = subtable + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const ranges = deltas + segments * 2;
  for (let s = 0; s < segments; s += 1) {
    const start = font.readUInt16BE(starts + s * 2);
    const end = font.readUInt16BE(ends + s * 2);
    const delta = font.readInt16BE(deltas + s * 2);
    const rangeOffset = font.readUInt16BE(ranges + s * 2);
    for (let cp = start; cp <= end && cp !== 0xffff; cp += 1) {
      const glyphIndex =
        rangeOffset === 0
          ? (cp + delta) & 0xffff
          : font.readUInt16BE(ranges + s * 2 + rangeOffset + (cp - start) * 2);
      if (glyphIndex !== 0) codepoints.add(cp);
    }
  }
  return codepoints;
}

/** The codepoints a format 12 subtable maps: one start/end group per range. */
function format12Codepoints(font: Buffer, subtable: number): Set<number> {
  const codepoints = new Set<number>();
  const groups = font.readUInt32BE(subtable + 12);
  for (let g = 0; g < groups; g += 1) {
    const group = subtable + 16 + g * 12;
    const start = font.readUInt32BE(group);
    const end = font.readUInt32BE(group + 4);
    for (let cp = start; cp <= end; cp += 1) codepoints.add(cp);
  }
  return codepoints;
}

/** The codepoints one cmap subtable maps, by the format it declares. */
function subtableCodepoints(font: Buffer, subtable: number): Set<number> {
  return match(font.readUInt16BE(subtable))
    .with(4, () => format4Codepoints(font, subtable))
    .with(12, () => format12Codepoints(font, subtable))
    .otherwise(() => new Set<number>());
}

function fontCodepoints(): Promise<Set<number>> {
  coveredCodepoints ??= readCodepoints();

  return coveredCodepoints;
}

async function readCodepoints(): Promise<Set<number>> {
  const font = await readFile(CARD_FONT_PATH);
  const cmap = cmapOffset(font);
  const codepoints = new Set<number>();
  const subtables = font.readUInt16BE(cmap + 2);
  for (let i = 0; i < subtables; i += 1) {
    const subtable = cmap + font.readUInt32BE(cmap + 4 + i * 8 + 4);
    for (const cp of subtableCodepoints(font, subtable)) codepoints.add(cp);
  }

  return codepoints;
}

/** The characters of `text` the committed face has no glyph for. */
export async function cardFontMissingGlyphs(text: string): Promise<string[]> {
  const covered = await fontCodepoints();
  // Code points, not graphemes: the face has per-glyph coverage, so a
  // composed character is only drawable when its every part is.
  return [...new Set(text)].filter((char) => !covered.has(char.codePointAt(0) ?? 0));
}

/**
 * A character the card would draw as a gap: fail rather than print it. The
 * data is validated against the recipe schema, but nothing there knows the
 * face's coverage, so a recipe whose name carries a glyph Space Grotesk does
 * not have is caught here, by name.
 */
async function assertFontCovers(text: string): Promise<void> {
  const missing = await cardFontMissingGlyphs(text);
  if (missing.length > 0) {
    throw new Error(
      `the card face has no glyph for ${missing.map((char) => JSON.stringify(char)).join(', ')} in ${JSON.stringify(text)} — the card would print a gap`,
    );
  }
}

// --- text layers ----------------------------------------------------------

/**
 * An invisible anchor glyph in front of every line. libvips sizes a text
 * image to its ink, so a line with no tall glyph ("up") would otherwise sit
 * higher than its neighbours and its baseline would be unknowable; the paren
 * gives every line the same fixed top above the baseline, so each one can be
 * placed exactly on it. `alpha` is Pango markup, and 1% coverage is
 * invisible on the card.
 */
const ANCHOR = '<span alpha="1%">(</span>';

type TextStyle = { size: number; bold?: boolean; color: string; letterSpacing?: number };

type RenderedLine = {
  data: Buffer;
  width: number;
  height: number;
  /** Ink bounds of the visible glyphs; the invisible anchor is excluded. */
  inkLeft: number;
  inkRight: number;
  /** The baseline's row within the image. */
  baselineRow: number;
};

async function textImage(
  markup: string,
  size: number,
  bold: boolean,
): Promise<{ data: Buffer; width: number; height: number }> {
  // Before the first glyph libvips draws, so the fontconfig config is the
  // one that names the committed face.
  await configureFonts();

  const image = await sharp({
    text: {
      text: markup,
      font: `Space Grotesk${bold ? ' Bold' : ''} ${size}`,
      fontfile: CARD_FONT_PATH,
      rgba: true,
    },
  })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: image.data, width: image.info.width, height: image.info.height };
}

const baselineRows = new Map<string, number>();

/** Rows from the anchored image's top down to the baseline, probed with an `H`. */
async function baselineRow(size: number, bold: boolean): Promise<number> {
  const key = `${size}|${bold}`;
  const cached = baselineRows.get(key);
  if (cached !== undefined) return cached;

  const probe = await textImage(`${ANCHOR}H`, size, bold);
  let row = probe.height;
  for (let y = probe.height - 1; y >= 0 && row === probe.height; y -= 1) {
    for (let x = 0; x < probe.width; x += 1) {
      if (probe.data[(y * probe.width + x) * 4 + 3]! > 128) {
        row = y + 1; // the `H` sits on the baseline: the row after its ink
        break;
      }
    }
  }
  baselineRows.set(key, row);
  return row;
}

async function renderLine(text: string, style: TextStyle): Promise<RenderedLine> {
  await assertFontCovers(text);

  const escaped = esc(text);
  const inside =
    style.letterSpacing === undefined
      ? escaped
      : `<span letter_spacing="${style.letterSpacing * 1024}">${escaped}</span>`;
  const markup = `${ANCHOR}<span foreground="${style.color}">${inside}</span>`;
  const { data, width, height } = await textImage(
    markup,
    style.size,
    style.bold ?? false,
  );

  let inkLeft = width;
  let inkRight = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // 1% of a pixel: the anchor, whose column is never part of the text.
      if (data[(y * width + x) * 4 + 3]! > 16) {
        if (x < inkLeft) inkLeft = x;
        if (x > inkRight) inkRight = x;
      }
    }
  }
  if (inkRight < 0) {
    inkLeft = 0;
    inkRight = Math.max(width - 1, 0);
  }

  return {
    data,
    width,
    height,
    inkLeft,
    inkRight,
    baselineRow: await baselineRow(style.size, style.bold ?? false),
  };
}

/** The line's visible width. */
const inkWidth = (line: RenderedLine) => line.inkRight - line.inkLeft + 1;

type Placement = { baseline: number; align: 'left' | 'center' | 'right'; at: number };

/** Where a line's image goes so its ink lands on the requested baseline and x. */
function place(line: RenderedLine, { baseline, align, at }: Placement): OverlayOptions {
  const left = match(align)
    .with('left', () => at - line.inkLeft)
    .with('center', () => Math.round(at - (line.inkLeft + line.inkRight + 1) / 2))
    .with('right', () => at - (line.inkRight + 1))
    .exhaustive();

  return {
    input: line.data,
    raw: { width: line.width, height: line.height, channels: 4 },
    left,
    top: Math.round(baseline - line.baselineRow),
  };
}

/**
 * The name, fitted: the largest size at which it reads on one line; when no
 * size manages that, the largest at which it splits into two balanced lines,
 * which never grows past the one-line sizes (a two-line name at 86px would
 * swallow the badges). Real widths decide, not a character-count guess.
 */
async function fitName(name: string): Promise<{ size: number; lines: RenderedLine[] }> {
  const style = (size: number): TextStyle => ({
    size,
    bold: true,
    color: COLOR.foreground,
    letterSpacing: -1,
  });

  for (const size of LAYOUT.name.oneLineSizes) {
    const single = await renderLine(name, style(size));
    if (inkWidth(single) <= LAYOUT.name.maxWidth) return { size, lines: [single] };
  }

  const words = name.split(' ');
  for (const size of LAYOUT.name.twoLineSizes) {
    if (words.length < 2) break;
    // Two lines: the split whose widest line is narrowest.
    let best: { lines: RenderedLine[]; width: number } | undefined;
    for (let cut = 1; cut < words.length; cut += 1) {
      const lines = [
        await renderLine(words.slice(0, cut).join(' '), style(size)),
        await renderLine(words.slice(cut).join(' '), style(size)),
      ];
      const width = Math.max(inkWidth(lines[0]!), inkWidth(lines[1]!));
      if (width <= LAYOUT.name.maxWidth && (best === undefined || width < best.width)) {
        best = { lines, width };
      }
    }
    if (best) return { size, lines: best.lines };
  }

  // Nothing fitted: the smallest size, checked by the caller. Report which
  // recipe cannot be drawn rather than print a name over the badge row.
  throw new Error(
    `the name ${JSON.stringify(name)} does not fit the card's ${LAYOUT.name.maxWidth}px in one line at ${LAYOUT.name.oneLineSizes.at(-1)}px or two lines at ${LAYOUT.name.twoLineSizes.at(-1)}px`,
  );
}

// --- the scene ------------------------------------------------------------

/** One of the icon's shape layers, painted by its caller, when the shape has it. */
function iconPath(d: string | undefined, paint: string): string {
  return d ? `<path d="${d}" ${paint}/>` : '';
}

/**
 * The drink the glass holds: the clip path that pins it to the vessel's
 * outline and the gradient rect under the surface line — none when the shape
 * is drawn empty.
 */
function drinkSvg(shape: Shape, id: string, strokeWidth: (value: number) => string) {
  const level = shape.level;
  const liquid = shape.liquid ?? shape.body;
  if (level === undefined || liquid === undefined) return undefined;
  return {
    clip: `<clipPath id="${id}-clip"><path d="${liquid}"/></clipPath>`,
    body: `<g clip-path="url(#${id}-clip)"><rect y="${level}" width="24" height="${24 - level}" fill="url(#${id}-drink)" opacity="0.94"/><path d="M0 ${level} H24" fill="none" stroke="${COLOR.goldLight}" stroke-width="${strokeWidth(0.7)}"/></g>`,
  };
}

/**
 * The app's moonlit-glass icon: outline, drink gradient, ice, in the card's
 * palette. It is drawn at `size` px around the centre of its bubble, whose
 * centre and `id` (for the gradient and clip) the caller owns.
 */
function iconSvg(
  shape: Shape,
  { id, size, center }: { id: string; size: number; center: { x: number; y: number } },
): string {
  const x = center.x - size / 2;
  const y = center.y - size / 2;
  const scale = size / 24;
  const strokeWidth = (value: number) => (value / scale).toFixed(3);
  const materialFill = match(shape.material)
    .with('silver', () => `fill="${COLOR.jade}" fill-opacity="0.30"`)
    .with('copper', () => `fill="${COLOR.copper}" fill-opacity="0.85"`)
    .with('ceramic', () => `fill="${COLOR.goldDark}" fill-opacity="0.45"`)
    .with(undefined, () => `fill="${COLOR.foreground}" fill-opacity="0.07"`)
    .exhaustive();
  const drink = drinkSvg(shape, id, strokeWidth);
  const facetStroke = shape.material === 'ceramic' ? COLOR.sky.middle : COLOR.foreground;

  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <defs>
      <linearGradient id="${id}-drink" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${COLOR.goldLight}"/>
        <stop offset="1" stop-color="${COLOR.goldDark}"/>
      </linearGradient>
      ${drink?.clip ?? ''}
    </defs>
    ${iconPath(shape.body, materialFill)}
    ${drink?.body ?? ''}
    ${iconPath(shape.ice, `fill="${COLOR.ice}" fill-opacity="0.28" stroke="${COLOR.ice}" stroke-width="${strokeWidth(1.1)}"`)}
    ${iconPath(shape.body, `fill="none" stroke="${COLOR.foreground}" stroke-width="${strokeWidth(1.3)}"`)}
    ${iconPath(shape.parts, `fill="none" stroke="${COLOR.foreground}" stroke-width="${strokeWidth(1.3)}"`)}
    ${iconPath(shape.facets, `fill="none" stroke="${facetStroke}" stroke-width="${strokeWidth(0.9)}" stroke-opacity="0.85"`)}
    ${iconPath(shape.motion, `fill="none" stroke="${COLOR.ice}" stroke-width="${strokeWidth(1.1)}"`)}
    ${iconPath(shape.solid, `fill="${COLOR.gold}"`)}
  </g>`;
}

/** The night sky, stars, divider, ingredient bullets and the badges' bubbles. */
function sceneSvg(
  content: RecipeCardContent,
  divider: { y: number; width: number },
  ingredientTop: number,
  ingredientPitch: number,
): string {
  const { centers, cy, radius, iconSize } = LAYOUT.badges;

  const stars = STARS.map(
    ([x, y, r, opacity]) =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLOR.goldLight}" opacity="${opacity}"/>`,
  ).join('');

  const dots = content.ingredientLines
    .map(
      (_, index) =>
        `<circle cx="${LAYOUT.ingredients.dotX}" cy="${ingredientTop + index * ingredientPitch - 9}" r="2.6" fill="${COLOR.goldLight}" opacity="0.9"/>`,
    )
    .join('');

  const badges = content.badges
    .map((badge, index) => {
      const center = { x: centers[index]!, y: cy };
      return `<circle cx="${center.x}" cy="${center.y}" r="${radius}" fill="${COLOR.paper}" fill-opacity="0.75" stroke="${COLOR.ice}" stroke-opacity="0.35"/>
  ${iconSvg(badge.shape, { id: `badge-${index}`, size: iconSize, center })}`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${COLOR.sky.top}"/>
      <stop offset="55%" stop-color="${COLOR.sky.middle}"/>
      <stop offset="100%" stop-color="${COLOR.sky.bottom}"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>
  ${stars}
  <rect x="${LAYOUT.divider.x}" y="${divider.y}" width="${divider.width}" height="1" fill="${COLOR.foreground}" fill-opacity="0.12"/>
  ${dots}
  ${badges}
</svg>`;
}

// --- the card -------------------------------------------------------------

/**
 * The ingredient lines, sized to the room they have beside the badges: the
 * largest of the block's sizes at which every line fits. A name that wrapped
 * to two lines pushes the block down, so it gets the compact set instead (a
 * sixth line has to stay off the card's bottom edge).
 *
 * The ladder runs down to 16px because the runner's rasteriser sets the same
 * face a few percent wider than a Mac's: the widest line in the catalog
 * (a 64-character bottle name) measures ~600px here and ~633px there, and
 * 16px holds both in the 604px beside the badges. A line that still does not
 * fit is cut with an ellipsis — visibly shortened, never replaced by another
 * ingredient, and never left to overflow the badges.
 */
async function fitIngredientLines(
  lines: string[],
  compact: boolean,
): Promise<{ size: number; pitch: number; rendered: RenderedLine[] }> {
  const sizes = compact ? [24, 21, 18, 16] : [LAYOUT.ingredients.size, 24, 21, 18, 16];
  const pitch = compact ? 32 : LAYOUT.ingredients.pitch;
  for (const size of sizes) {
    const rendered = await Promise.all(
      lines.map((text) => renderLine(text, { size, color: COLOR.ingredient })),
    );
    if (rendered.every((line) => inkWidth(line) <= LAYOUT.ingredients.maxWidth)) {
      return { size, pitch, rendered };
    }
  }

  const size = sizes.at(-1)!;
  const rendered = await Promise.all(
    lines.map((text) => renderLine(text, { size, color: COLOR.ingredient })),
  );

  // Only the lines that overflow are cut; the ones that fit stay whole.
  return {
    size,
    pitch,
    rendered: await Promise.all(
      rendered.map((line, index) =>
        inkWidth(line) <= LAYOUT.ingredients.maxWidth
          ? line
          : truncateIngredientLine(lines[index]!, line, size),
      ),
    ),
  };
}

/** The line cut at a word with an ellipsis: the longest prefix that fits. */
async function truncateIngredientLine(
  text: string,
  whole: RenderedLine,
  size: number,
): Promise<RenderedLine> {
  if (inkWidth(whole) <= LAYOUT.ingredients.maxWidth) return whole;

  const maxWidth = LAYOUT.ingredients.maxWidth;
  const style: TextStyle = { size, color: COLOR.ingredient };
  const words = text.split(' ');
  for (let keep = words.length - 1; keep > 0; keep -= 1) {
    const line = await renderLine(`${words.slice(0, keep).join(' ')}…`, style);
    if (inkWidth(line) <= maxWidth) return line;
  }

  // A single word longer than the card: shorten it a grapheme at a time.
  const graphemes = Array.from(
    graphemesOf.segment(words[0] ?? ''),
    (part) => part.segment,
  );
  for (let keep = graphemes.length - 1; keep > 0; keep -= 1) {
    const line = await renderLine(`${graphemes.slice(0, keep).join('')}…`, style);
    if (inkWidth(line) <= maxWidth) return line;
  }
  return renderLine('…', style);
}

/**
 * Renders one card: the JPEG bytes, exactly 1200×630 and opaque (the sky
 * covers every pixel), drawn only from `content`.
 */
export async function renderRecipeCard(content: RecipeCardContent): Promise<Buffer> {
  const layers: OverlayOptions[] = [];

  const wordmark = await renderLine('INDEXOTICA', {
    size: LAYOUT.wordmark.size,
    color: COLOR.coral,
    letterSpacing: LAYOUT.wordmark.letterSpacing,
  });
  layers.push(
    place(wordmark, {
      baseline: LAYOUT.wordmark.baseline,
      align: 'left',
      at: LAYOUT.wordmark.x,
    }),
  );

  const name = await fitName(content.name);
  const namePitch = Math.round(name.size * 1.12);
  name.lines.forEach((line, index) => {
    layers.push(
      place(line, {
        baseline: LAYOUT.name.baseline + index * namePitch,
        align: 'left',
        at: LAYOUT.name.x,
      }),
    );
  });

  const lastBaseline = LAYOUT.name.baseline + (name.lines.length - 1) * namePitch;
  const sourceBaseline = lastBaseline + LAYOUT.source.gapAboveName;
  const source = await renderLine(content.source, {
    size: LAYOUT.source.size,
    color: COLOR.muted,
  });
  if (inkWidth(source) > LAYOUT.name.maxWidth) {
    throw new Error(
      `the source ${JSON.stringify(content.source)} is ${inkWidth(source)}px wide at ${LAYOUT.source.size}px, wider than the card's ${LAYOUT.name.maxWidth}px`,
    );
  }
  layers.push(
    place(source, { baseline: sourceBaseline, align: 'left', at: LAYOUT.source.x }),
  );

  const dividerY = sourceBaseline + LAYOUT.divider.gapAbove;
  const ingredientTop = dividerY + 1 + LAYOUT.ingredients.gapAbove;

  const ingredients = await fitIngredientLines(
    content.ingredientLines,
    name.lines.length > 1,
  );
  ingredients.rendered.forEach((line, index) => {
    layers.push(
      place(line, {
        baseline: ingredientTop + index * ingredients.pitch,
        align: 'left',
        at: LAYOUT.ingredients.x,
      }),
    );
  });

  const { centers, cy, captionSize, captionGap, captionMaxWidth } = LAYOUT.badges;
  for (const [index, badge] of content.badges.entries()) {
    const caption = await renderLine(badge.caption, {
      size: captionSize,
      color: COLOR.muted,
    });
    if (inkWidth(caption) > captionMaxWidth) {
      throw new Error(
        `the badge caption ${JSON.stringify(badge.caption)} is ${inkWidth(caption)}px wide, wider than the ${captionMaxWidth}px under its bubble`,
      );
    }
    layers.push(
      place(caption, {
        baseline: cy + captionGap,
        align: 'center',
        at: centers[index]!,
      }),
    );
  }

  const url = await renderLine(RECIPE_CARD_SITE, {
    size: LAYOUT.url.size,
    color: COLOR.url,
    letterSpacing: 1,
  });
  layers.push(
    place(url, { baseline: LAYOUT.url.baseline, align: 'right', at: LAYOUT.url.right }),
  );

  const divider = {
    y: dividerY,
    width: name.lines.length > 1 ? LAYOUT.dividerShortWidth : LAYOUT.divider.width,
  };
  const card = await sharp(
    Buffer.from(sceneSvg(content, divider, ingredientTop, ingredients.pitch)),
  )
    .composite(layers)
    .removeAlpha()
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();

  // Verify what would be written: a card of the wrong size is cropped or
  // letterboxed by every link preview, silently.
  const meta = await sharp(card).metadata();
  if (meta.format !== 'jpeg' || meta.width !== WIDTH || meta.height !== HEIGHT) {
    throw new Error(
      `card verification failed: expected a ${WIDTH}x${HEIGHT} JPEG, got ${meta.width}x${meta.height} ${meta.format ?? 'unknown'}`,
    );
  }
  return card;
}
