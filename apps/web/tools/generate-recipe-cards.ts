import { createHash } from 'node:crypto';
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {
  glasswareShapes,
  preparationShapes,
  servedOnShapes,
} from '#/modules/recipe/recipeBadgeShapes.ts';
import {
  CARD_FONT_SHA256,
  CARD_RENDERER,
  RECIPE_CARD_DIR,
  RECIPE_CARD_SHAPES,
  recipeCardContent,
  recipeCardFileName,
  type RecipeCardContent,
  type RecipeCardIngredient,
  type RecipeCardRecipe,
  type RecipeCardShape,
} from '#/modules/seo/recipeCard.ts';
import { CARD_FONT_PATH, renderRecipeCard } from './recipeCardImage.ts';

/**
 * Draw the per-recipe share cards of every recipe into the export, before
 * `next build` copies public/ into out/ — one card per recipe per shape, the
 * same drawing at 16:9 (1200×630, the page's `og:image`), 4:3 (1200×900) and
 * 1:1 (1200×1200), which is the set Google's Recipe results ask for.
 *
 * Each card is named by a hash of what it draws (modules/seo/recipeCard.ts), so
 * a page's `og:image` points at exactly the card its recipe produced, and a
 * card URL never changes meaning. Rendering all 2,684 costs the build about
 * half a minute here and a couple of minutes on a CI runner; a cache carries
 * the JPEGs between builds so an unchanged recipe is a file copy:
 *
 * - `.cache/recipe-cards/<hash>.jpg` locally, and in CI through
 *   actions/cache (`.github/workflows/deploy.yml`, `preview.yml`);
 * - a recipe that changed, or a card whose drawing did, has a hash the cache
 *   does not have: it is drawn, and its neighbours are copied.
 *
 * A cache miss costs time and nothing else — the generator always draws what
 * it cannot find, and it clears public/recipe-cards first, so the export
 * carries exactly the cards of the recipes in this build.
 *
 * This script FAILS LOUDLY. Nothing it writes can be wrong quietly: a recipe
 * file it cannot read, a value no badge shape covers, a character the face
 * has no glyph for, two different cards hashing to one name, or a drawn card
 * that is not the JPEG of the shape it was asked for — each exits non-zero
 * with the recipe named, before a build can publish a page whose `og:image`
 * or structured data is a card it does not have.
 *
 * Run from the repo root: node apps/web/tools/generate-recipe-cards.ts
 */

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const recipesRoot = path.join(repoRoot, 'packages', 'data', 'data', 'recipes');
const outDir = path.join(repoRoot, 'apps', 'web', 'public', RECIPE_CARD_DIR);
const cacheDir = path.join(repoRoot, '.cache', RECIPE_CARD_DIR);

/** How many cards sharp draws at a time: the prototype's measured sweet spot. */
const WORKERS = Math.max(1, Math.min(4, availableParallelism()));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function knownKey<T extends object>(
  table: T,
  value: unknown,
): value is Extract<keyof T, string> {
  return typeof value === 'string' && Object.hasOwn(table, value);
}

type CardQuantity = NonNullable<RecipeCardIngredient['quantity']>;

/**
 * Every unit a card can print. A Record keyed by the data model's own unit
 * union, so adding a unit to the data model is a compile error here rather
 * than a card that prints an unvetted word.
 */
const knownUnits: Record<CardQuantity['unit'], true> = {
  bottle: true,
  cup: true,
  dash: true,
  drop: true,
  gram: true,
  ml: true,
  oz: true,
  part: true,
  pinch: true,
  spray: true,
  tbsp: true,
  tsp: true,
  unit: true,
};

function isKnownUnit(value: unknown): value is CardQuantity['unit'] {
  return typeof value === 'string' && Object.hasOwn(knownUnits, value);
}

/** A pour: a finite amount and a unit the card knows how to write. */
function parseQuantity(value: unknown, where: string): CardQuantity {
  if (!isRecord(value)) throw new Error(`${where}: quantity is not an object`);
  const { amount, unit } = value;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new Error(
      `${where}: quantity amount ${JSON.stringify(amount)} is not a number`,
    );
  }
  if (!isKnownUnit(unit)) {
    throw new Error(
      `${where}: quantity unit ${JSON.stringify(unit)} is not a unit the card can print`,
    );
  }
  return { amount, unit };
}

function parseIngredient(
  value: unknown,
  file: string,
  index: number,
): RecipeCardIngredient {
  const where = `${path.relative(repoRoot, file)}: ingredient ${index}`;
  if (!isRecord(value) || typeof value.name !== 'string') {
    throw new Error(`${where} has no name`);
  }
  const { quantity, optional } = value;
  const at = `${where} (${value.name})`;

  return {
    name: value.name,
    optional: optional === true,
    quantity: quantity === undefined ? undefined : parseQuantity(quantity, at),
  };
}

/**
 * A recipe file reduced to what the card draws, checked field by field: the
 * card looks its badges up by the recipe's own values, so a value no shape
 * covers is a failure here rather than a silently missing badge.
 */
function parseRecipe(value: unknown, file: string): RecipeCardRecipe {
  const where = path.relative(repoRoot, file);
  if (!isRecord(value)) throw new Error(`${where}: not a JSON object`);

  const { name, preparation, served_on, glassware, ingredients } = value;
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error(`${where}: no name`);
  }
  if (!knownKey(preparationShapes, preparation)) {
    throw new Error(
      `${where}: preparation ${JSON.stringify(preparation)} has no badge shape`,
    );
  }
  if (!knownKey(servedOnShapes, served_on)) {
    throw new Error(
      `${where}: served_on ${JSON.stringify(served_on)} has no badge shape`,
    );
  }
  if (!knownKey(glasswareShapes, glassware)) {
    throw new Error(
      `${where}: glassware ${JSON.stringify(glassware)} has no badge shape`,
    );
  }
  if (!Array.isArray(ingredients)) throw new Error(`${where}: no ingredients array`);

  return {
    name,
    preparation,
    served_on,
    glassware,
    // Filled in by the caller from the source folder's _source.json.
    source: { name: '' },
    ingredients: ingredients.map((ingredient, index) =>
      parseIngredient(ingredient, file, index),
    ),
  };
}

/** Every recipe file under a source type/source folder, chapter folders included. */
async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      if (entry.name.endsWith('.json') && entry.name !== '_source.json') return [full];
      return [];
    }),
  );
  return found.flat();
}

const sourceNames = new Map<string, string>();

/** The source's own name, from the `_source.json` beside its recipes. */
async function loadSourceName(sourceDir: string): Promise<string> {
  const raw: unknown = JSON.parse(
    await readFile(path.join(sourceDir, '_source.json'), 'utf8'),
  );
  if (!isRecord(raw) || typeof raw.name !== 'string') {
    throw new Error(`${path.relative(repoRoot, sourceDir)}/_source.json has no name`);
  }
  sourceNames.set(sourceDir, raw.name);
  return raw.name;
}

/** The name a source's `_source.json` gave it in the pass that read them all. */
function sourceName(sourceDir: string): string {
  const name = sourceNames.get(sourceDir);
  if (name === undefined) {
    throw new Error(`${path.relative(repoRoot, sourceDir)}: no source name was read`);
  }
  return name;
}

type Card = {
  fileName: string;
  content: RecipeCardContent;
  shape: RecipeCardShape;
  source: string;
};

async function collectCards(): Promise<Card[]> {
  // Every recipe file and every source's `_source.json` in one parallel
  // pass; what follows is pure work over what they returned.
  const recipes = await Promise.all(
    (await walk(recipesRoot)).map(async (file) => {
      const raw: unknown = JSON.parse(await readFile(file, 'utf8'));
      // <root>/<type>/<source>/[<chapter>/]<slug>.json — the folder a recipe
      // file lives in is its owning source.
      const relative = path.relative(recipesRoot, file).split(path.sep);
      return { file, raw, sourceDir: path.join(recipesRoot, relative[0]!, relative[1]!) };
    }),
  );
  await Promise.all(
    [...new Set(recipes.map((recipe) => recipe.sourceDir))].map((sourceDir) =>
      loadSourceName(sourceDir),
    ),
  );

  const cards: Card[] = [];
  const seen = new Map<string, string>();
  for (const { file, raw, sourceDir } of recipes) {
    const recipe = parseRecipe(raw, file);
    const source = sourceName(sourceDir);
    const content = recipeCardContent({ ...recipe, source: { name: source } });
    for (const shape of RECIPE_CARD_SHAPES) {
      const fileName = recipeCardFileName(content, shape);
      const drawn = JSON.stringify({ content, shape });
      const previous = seen.get(fileName);
      if (previous !== undefined && previous !== drawn) {
        throw new Error(
          `${path.relative(repoRoot, file)} and its twin hash to the same card name ${fileName} but draw different cards — bump TEMPLATE_VERSION or widen the hash`,
        );
      }
      seen.set(fileName, drawn);
      cards.push({ fileName, content, shape, source });
    }
  }
  return cards;
}

/** The cached card's bytes if the cache has one, else undefined. */
async function cachedCard(fileName: string): Promise<Buffer | undefined> {
  try {
    return await readFile(path.join(cacheDir, fileName));
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const started = performance.now();

  // The font is part of every card's hash: re-hash the file the renderer
  // will load, so a swapped face cannot ship under the old cards' names.
  const fontHash = createHash('sha256')
    .update(await readFile(CARD_FONT_PATH))
    .digest('hex');
  if (fontHash !== CARD_FONT_SHA256) {
    throw new Error(
      `the card font at ${path.relative(repoRoot, CARD_FONT_PATH)} hashes to ${fontHash}, not the ${CARD_FONT_SHA256} the card names are computed with — update CARD_FONT_SHA256 in apps/web/modules/seo/recipeCard.ts and bump TEMPLATE_VERSION`,
    );
  }

  // The same for the rasteriser: a card drawn by another sharp can move
  // pixels under the old name. (The unit suite pins this too, so a build
  // that never runs the tests still refuses.)
  const installed = `sharp@${sharp.versions.sharp}`;
  if (installed !== CARD_RENDERER) {
    throw new Error(
      `${installed} would draw the cards, which are named for ${CARD_RENDERER} — update CARD_RENDERER in apps/web/modules/seo/recipeCard.ts, look at a card again and bump TEMPLATE_VERSION`,
    );
  }

  const cards = await collectCards();
  if (cards.length === 0) {
    throw new Error(
      `no recipe files found under ${path.relative(repoRoot, recipesRoot)}`,
    );
  }

  // The export carries the cards of this build and nothing else: a recipe
  // that changed drops its old card here.
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });

  let rendered = 0;
  let copied = 0;
  let bytes = 0;
  const failures: string[] = [];

  let next = 0;
  const workers = Array.from({ length: WORKERS }, async () => {
    while (next < cards.length) {
      const card = cards[next]!;
      next += 1;
      try {
        const cached = await cachedCard(card.fileName);
        if (cached && cached.byteLength > 0) {
          await writeFile(path.join(outDir, card.fileName), cached);
          copied += 1;
          bytes += cached.byteLength;
          continue;
        }
        const image = await renderRecipeCard(card.content, card.shape);
        await writeFile(path.join(cacheDir, card.fileName), image);
        await writeFile(path.join(outDir, card.fileName), image);
        rendered += 1;
        bytes += image.byteLength;
      } catch (error) {
        failures.push(
          `${card.content.name} (${card.source}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  });
  await Promise.all(workers);

  if (failures.length > 0) {
    throw new Error(
      `${failures.length} card(s) could not be drawn:\n  ${failures.join('\n  ')}`,
    );
  }

  // The cache keeps this build's cards and nothing else: a recipe edit, a
  // template bump or a sharp bump orphans the old names, and deploy.yml
  // re-saves this directory whole — orphans would grow the CI cache forever.
  const keep = new Set(cards.map((card) => card.fileName));
  await Promise.all(
    (await readdir(cacheDir))
      .filter((name) => !keep.has(name))
      .map((name) => rm(path.join(cacheDir, name), { force: true })),
  );

  // Every card this build names must exist in the export: a page pointing at
  // a missing card publishes a broken og:image.
  const missing = await Promise.all(
    cards.map(async ({ fileName }) => {
      try {
        await access(path.join(outDir, fileName));
        return undefined;
      } catch {
        return fileName;
      }
    }),
  );
  const absent = missing.filter((fileName) => fileName !== undefined);
  if (absent.length > 0) {
    throw new Error(`cards missing from the export after the run: ${absent.join(', ')}`);
  }

  const seconds = (performance.now() - started) / 1000;
  const ratios = RECIPE_CARD_SHAPES.map((shape) => shape.ratio).join(', ');
  console.log(
    `recipe cards: ${cards.length} cards (${cards.length / RECIPE_CARD_SHAPES.length} recipes in ${ratios}; ${rendered} drawn, ${copied} from cache), ${(bytes / 1024 / 1024).toFixed(1)} MB in ${seconds.toFixed(1)} s`,
  );
  console.log(`  written to ${path.relative(repoRoot, outDir)}`);
  console.log(`  cache ${path.relative(repoRoot, cacheDir)} — renderer ${CARD_RENDERER}`);
}

try {
  await main();
} catch (error) {
  console.error(
    `generate-recipe-cards failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}
