import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import type { OverlayOptions } from 'sharp';
import { match } from 'ts-pattern';
import type { Shape } from '#/modules/recipe/recipeBadgeShapes.ts';
import {
  RECIPE_CARD_SITE,
  RECIPE_CARD_WIDE_SHAPE,
  type RecipeCardContent,
  type RecipeCardShape,
} from '#/modules/seo/recipeCard.ts';

/**
 * Draws one recipe share card: a JPEG of the badges-row design —
 * the drink's name, source and first ingredient lines on the left, the
 * preparation / serve / glassware badges beside them (16:9) or under them as
 * a centred row (4:3, 1:1), over the app's night sky. Built for
 * tools/generate-recipe-cards.ts; nothing here runs in the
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

/**
 * Where a card's rows sit, in pixels from its top-left; baselines, not boxes.
 * Every shape draws the same type scale, columns and widths — a taller frame
 * gives the ingredient lines more pitch and puts the badge row under them as
 * a centred row of its own instead of beside them.
 */
type CardLayout = {
  readonly wordmark: {
    readonly x: number;
    readonly baseline: number;
    readonly size: number;
    readonly letterSpacing: number;
  };
  readonly name: {
    readonly x: number;
    readonly baseline: number;
    readonly maxWidth: number;
    readonly oneLineSizes: readonly number[];
    readonly twoLineSizes: readonly number[];
  };
  readonly source: {
    readonly x: number;
    readonly size: number;
    readonly gapAboveName: number;
  };
  readonly divider: {
    readonly x: number;
    readonly width: number;
    readonly gapAbove: number;
    /** The divider stops short of the badge row when the name above it wrapped. */
    readonly shortWidth: number;
  };
  readonly ingredients: {
    readonly dotX: number;
    readonly x: number;
    readonly gapAbove: number;
    /** The type ladder the lines are set in, and the pitch between them. */
    readonly sizes: readonly number[];
    readonly pitch: number;
    /** The ladder and pitch when a wrapped name has pushed the list down. */
    readonly wrappedSizes: readonly number[];
    readonly wrappedPitch: number;
    readonly maxWidth: number;
  };
  readonly badges: {
    readonly centers: readonly number[];
    readonly cy: number;
    readonly radius: number;
    readonly iconSize: number;
    readonly captionSize: number;
    readonly captionGap: number;
    readonly captionMaxWidth: number;
    /** Whether the row sits under the ingredient list rather than beside it. */
    readonly underList: boolean;
  };
  readonly url: {
    readonly right: number;
    readonly baseline: number;
    readonly size: number;
  };
};

/**
 * The ingredient list's type ladders: the full one, and the tightened one a
 * card falls to when a wrapped name has pushed the list towards the bottom.
 */
const INGREDIENT_SIZES = [27, 24, 21, 18, 16];
const WRAPPED_INGREDIENT_SIZES = [24, 21, 18, 16];

/** What an ingredient line hangs below its baseline: the room it needs under it. */
const DESCENDER = 12;

/** The 16:9 card: the share card's original drawing, the badges beside the list. */
const WIDE_LAYOUT: CardLayout = {
  wordmark: { x: 72, baseline: 104, size: 24, letterSpacing: 6 },
  name: {
    x: 72,
    baseline: 210,
    maxWidth: 1056,
    oneLineSizes: [86, 76, 66, 56],
    twoLineSizes: [66, 56, 50, 44],
  },
  source: { x: 72, size: 26, gapAboveName: 58 },
  divider: { x: 72, width: 1056, gapAbove: 32, shortWidth: 630 },
  ingredients: {
    dotX: 80,
    x: 94,
    gapAbove: 55,
    maxWidth: 604,
    sizes: INGREDIENT_SIZES,
    pitch: 36,
    wrappedSizes: WRAPPED_INGREDIENT_SIZES,
    wrappedPitch: 32,
  },
  badges: {
    centers: [780, 940, 1100],
    cy: 388,
    radius: 62,
    iconSize: 78,
    captionSize: 22,
    captionGap: 96,
    captionMaxWidth: 152,
    underList: false,
  },
  url: { right: 1128, baseline: 574, size: 24 },
};

/**
 * The badge row of a taller card: centred across the card under the
 * ingredient list, its three bubbles a little larger than the wide card's to
 * match the taller frame. `cy` is the bubbles' own centre; the captions hang
 * `captionGap` under it.
 */
const stackedBadges = ({
  cy,
  radius,
  iconSize,
  captionSize,
  captionGap,
  captionMaxWidth,
  spacing,
}: {
  cy: number;
  radius: number;
  iconSize: number;
  captionSize: number;
  captionGap: number;
  captionMaxWidth: number;
  spacing: number;
}): CardLayout['badges'] => ({
  ...WIDE_LAYOUT.badges,
  centers: [600 - spacing, 600, 600 + spacing],
  cy,
  radius,
  iconSize,
  captionSize,
  captionGap,
  captionMaxWidth,
  underList: true,
});

/**
 * The 4:3 and 1:1 cards: the same rows, spaced for the taller frame, with the
 * badge row centred under the ingredient list and the wordmark's url still
 * 56px off the bottom edge. The badge row is pinned to the bottom of the
 * card, so the longest list (a wrapped name, six lines) still clears the
 * bubbles above it — `renderRecipeCard` checks that.
 */
const TALL_LAYOUTS = {
  '4x3': {
    ...WIDE_LAYOUT,
    // 900 tall: 8px more per line in the list; the badge row centred at 690.
    ingredients: { ...WIDE_LAYOUT.ingredients, pitch: 44, maxWidth: 1056 },
    divider: { ...WIDE_LAYOUT.divider, shortWidth: 1056 },
    badges: stackedBadges({
      cy: 690,
      radius: 70,
      iconSize: 88,
      captionSize: 24,
      captionGap: 108,
      captionMaxWidth: 172,
      spacing: 180,
    }),
    url: { ...WIDE_LAYOUT.url, baseline: 900 - 56 },
  },
  '1x1': {
    ...WIDE_LAYOUT,
    // 1200 tall: 20px more per line in the list; the badge row centred at 880.
    // A wrapped name costs the list no room here: it keeps its full ladder.
    ingredients: {
      ...WIDE_LAYOUT.ingredients,
      pitch: 56,
      maxWidth: 1056,
      wrappedSizes: INGREDIENT_SIZES,
      wrappedPitch: 56,
    },
    divider: { ...WIDE_LAYOUT.divider, shortWidth: 1056 },
    badges: stackedBadges({
      cy: 880,
      radius: 82,
      iconSize: 104,
      captionSize: 26,
      captionGap: 124,
      captionMaxWidth: 186,
      spacing: 210,
    }),
    url: { ...WIDE_LAYOUT.url, baseline: 1200 - 56 },
  },
} as const;

/** The layout one shape's card is drawn with. */
function cardLayout(shape: RecipeCardShape): CardLayout {
  return match(shape.ratio)
    .with('16x9', () => WIDE_LAYOUT)
    .with('4x3', () => TALL_LAYOUTS['4x3'])
    .with('1x1', () => TALL_LAYOUTS['1x1'])
    .exhaustive();
}

/** The card's stars, as [x, y, radius, opacity] on the 630-tall card. */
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
async function fitName(
  name: string,
  layout: CardLayout,
): Promise<{ size: number; lines: RenderedLine[] }> {
  const style = (size: number): TextStyle => ({
    size,
    bold: true,
    color: COLOR.foreground,
    letterSpacing: -1,
  });

  for (const size of layout.name.oneLineSizes) {
    const single = await renderLine(name, style(size));
    if (inkWidth(single) <= layout.name.maxWidth) return { size, lines: [single] };
  }

  const words = name.split(' ');
  for (const size of layout.name.twoLineSizes) {
    if (words.length < 2) break;
    // Two lines: the split whose widest line is narrowest.
    let best: { lines: RenderedLine[]; width: number } | undefined;
    for (let cut = 1; cut < words.length; cut += 1) {
      const lines = [
        await renderLine(words.slice(0, cut).join(' '), style(size)),
        await renderLine(words.slice(cut).join(' '), style(size)),
      ];
      const width = Math.max(inkWidth(lines[0]!), inkWidth(lines[1]!));
      if (width <= layout.name.maxWidth && (best === undefined || width < best.width)) {
        best = { lines, width };
      }
    }
    if (best) return { size, lines: best.lines };
  }

  // Nothing fitted: the smallest size, checked by the caller. Report which
  // recipe cannot be drawn rather than print a name over the badge row.
  throw new Error(
    `the name ${JSON.stringify(name)} does not fit the card's ${layout.name.maxWidth}px in one line at ${layout.name.oneLineSizes.at(-1)}px or two lines at ${layout.name.twoLineSizes.at(-1)}px`,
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

/** Where the rows under the divider landed: what the scene paints around them. */
type SceneRows = {
  divider: { y: number; width: number };
  ingredientTop: number;
  ingredientPitch: number;
};

/** The night sky, stars, divider, ingredient bullets and the badges' bubbles. */
function sceneSvg(
  content: RecipeCardContent,
  layout: CardLayout,
  shape: RecipeCardShape,
  { divider, ingredientTop, ingredientPitch }: SceneRows,
): string {
  const { centers, cy, radius, iconSize } = layout.badges;

  // The star field is drawn on the wide card's 630px and stretched over the
  // taller shapes' sky, so the stars stay clear of the rows of either.
  const stars = STARS.map(
    ([x, y, r, opacity]) =>
      `<circle cx="${x}" cy="${Math.round((y * shape.height) / RECIPE_CARD_WIDE_SHAPE.height)}" r="${r}" fill="${COLOR.goldLight}" opacity="${opacity}"/>`,
  ).join('');

  const dots = content.ingredientLines
    .map(
      (_, index) =>
        `<circle cx="${layout.ingredients.dotX}" cy="${ingredientTop + index * ingredientPitch - 9}" r="2.6" fill="${COLOR.goldLight}" opacity="0.9"/>`,
    )
    .join('');

  const badges = content.badges
    .map((badge, index) => {
      const center = { x: centers[index]!, y: cy };
      return `<circle cx="${center.x}" cy="${center.y}" r="${radius}" fill="${COLOR.paper}" fill-opacity="0.75" stroke="${COLOR.ice}" stroke-opacity="0.35"/>
  ${iconSvg(badge.shape, { id: `badge-${index}`, size: iconSize, center })}`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${shape.width}" height="${shape.height}" viewBox="0 0 ${shape.width} ${shape.height}">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${COLOR.sky.top}"/>
      <stop offset="55%" stop-color="${COLOR.sky.middle}"/>
      <stop offset="100%" stop-color="${COLOR.sky.bottom}"/>
    </linearGradient>
  </defs>
  <rect width="${shape.width}" height="${shape.height}" fill="url(#sky)"/>
  ${stars}
  <rect x="${layout.divider.x}" y="${divider.y}" width="${divider.width}" height="1" fill="${COLOR.foreground}" fill-opacity="0.12"/>
  ${dots}
  ${badges}
</svg>`;
}

// --- the card -------------------------------------------------------------

/**
 * The ingredient lines, sized to the room they have: the largest of the
 * shape's ladder at which every line fits. A name that wrapped to two lines
 * pushes the block down, so the card sets it in the wrapped ladder and pitch
 * instead — the wide card has to tighten both to keep a sixth line off its
 * bottom edge, the taller frames only the pitch, and the square none of it.
 *
 * The ladder runs down to 16px because the runner's rasteriser sets the same
 * face a few percent wider than a Mac's: the widest line in the catalog
 * (a 64-character bottle name) measures ~600px here and ~633px there, and
 * 16px holds both in the 604px beside the wide card's badges. A line that
 * still does not fit is cut with an ellipsis — visibly shortened, never
 * replaced by another ingredient, and never left to overflow the badges.
 */
async function fitIngredientLines(
  lines: string[],
  wrapped: boolean,
  layout: CardLayout,
): Promise<{ size: number; pitch: number; rendered: RenderedLine[] }> {
  const sizes = wrapped ? layout.ingredients.wrappedSizes : layout.ingredients.sizes;
  const pitch = wrapped ? layout.ingredients.wrappedPitch : layout.ingredients.pitch;
  for (const size of sizes) {
    const rendered = await Promise.all(
      lines.map((text) => renderLine(text, { size, color: COLOR.ingredient })),
    );
    if (rendered.every((line) => inkWidth(line) <= layout.ingredients.maxWidth)) {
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
        inkWidth(line) <= layout.ingredients.maxWidth
          ? line
          : truncateIngredientLine(lines[index]!, line, size, layout),
      ),
    ),
  };
}

/** The line cut at a word with an ellipsis: the longest prefix that fits. */
async function truncateIngredientLine(
  text: string,
  whole: RenderedLine,
  size: number,
  layout: CardLayout,
): Promise<RenderedLine> {
  const maxWidth = layout.ingredients.maxWidth;
  if (inkWidth(whole) <= maxWidth) return whole;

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
 * Renders one card in one shape: the JPEG bytes, exactly the shape's size and
 * opaque (the sky covers every pixel), drawn only from `content`.
 */
export async function renderRecipeCard(
  content: RecipeCardContent,
  shape: RecipeCardShape,
): Promise<Buffer> {
  const layout = cardLayout(shape);
  const layers: OverlayOptions[] = [];

  const wordmark = await renderLine('INDEXOTICA', {
    size: layout.wordmark.size,
    color: COLOR.coral,
    letterSpacing: layout.wordmark.letterSpacing,
  });
  layers.push(
    place(wordmark, {
      baseline: layout.wordmark.baseline,
      align: 'left',
      at: layout.wordmark.x,
    }),
  );

  const name = await fitName(content.name, layout);
  const namePitch = Math.round(name.size * 1.12);
  name.lines.forEach((line, index) => {
    layers.push(
      place(line, {
        baseline: layout.name.baseline + index * namePitch,
        align: 'left',
        at: layout.name.x,
      }),
    );
  });

  const lastBaseline = layout.name.baseline + (name.lines.length - 1) * namePitch;
  const sourceBaseline = lastBaseline + layout.source.gapAboveName;
  const source = await renderLine(content.source, {
    size: layout.source.size,
    color: COLOR.muted,
  });
  if (inkWidth(source) > layout.name.maxWidth) {
    throw new Error(
      `the source ${JSON.stringify(content.source)} is ${inkWidth(source)}px wide at ${layout.source.size}px, wider than the card's ${layout.name.maxWidth}px`,
    );
  }
  layers.push(
    place(source, { baseline: sourceBaseline, align: 'left', at: layout.source.x }),
  );

  const dividerY = sourceBaseline + layout.divider.gapAbove;
  const ingredientTop = dividerY + 1 + layout.ingredients.gapAbove;

  const ingredients = await fitIngredientLines(
    content.ingredientLines,
    name.lines.length > 1,
    layout,
  );
  ingredients.rendered.forEach((line, index) => {
    layers.push(
      place(line, {
        baseline: ingredientTop + index * ingredients.pitch,
        align: 'left',
        at: layout.ingredients.x,
      }),
    );
  });

  const { centers, cy, radius, captionSize, captionGap, captionMaxWidth } = layout.badges;

  // A card whose badge row sits under the ingredient list has to keep the two
  // apart: a recipe whose list reaches the bubbles prints an ingredient over
  // an icon. The list's bottom is its last baseline plus the descenders under
  // it. The wide card's badges sit beside the list, so only the stacked
  // shapes can collide.
  const listBottom =
    ingredientTop + (ingredients.rendered.length - 1) * ingredients.pitch + DESCENDER;
  if (layout.badges.underList && listBottom > cy - radius) {
    throw new Error(
      `the ingredient list reaches ${listBottom}px, into the badge row that starts at ${cy - radius}px on the ${shape.ratio} card`,
    );
  }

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
    size: layout.url.size,
    color: COLOR.url,
    letterSpacing: 1,
  });
  layers.push(
    place(url, { baseline: layout.url.baseline, align: 'right', at: layout.url.right }),
  );

  const divider = {
    y: dividerY,
    width: name.lines.length > 1 ? layout.divider.shortWidth : layout.divider.width,
  };
  const card = await sharp(
    Buffer.from(
      sceneSvg(content, layout, shape, {
        divider,
        ingredientTop,
        ingredientPitch: ingredients.pitch,
      }),
    ),
  )
    .composite(layers)
    .removeAlpha()
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();

  // Verify what would be written: a card of the wrong size is cropped or
  // letterboxed by every link preview, silently.
  const meta = await sharp(card).metadata();
  if (
    meta.format !== 'jpeg' ||
    meta.width !== shape.width ||
    meta.height !== shape.height
  ) {
    throw new Error(
      `card verification failed: expected a ${shape.width}x${shape.height} JPEG, got ${meta.width}x${meta.height} ${meta.format ?? 'unknown'}`,
    );
  }
  return card;
}
