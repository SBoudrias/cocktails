import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dataPackage from '../../package.json' with { type: 'json' };

// Turbopack bundles this module for Next.js server builds and provides
// `import.meta.url` but leaves `import.meta.dirname` undefined at runtime.
// oxlint-disable-next-line unicorn/prefer-import-meta-properties
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PACKAGE_ROOT = path.resolve(__dirname, '../..');

export const DATA_ROOT = path.join(PACKAGE_ROOT, 'data');
export const INGREDIENT_ROOT = path.join(DATA_ROOT, 'ingredients');
export const CATEGORY_ROOT = path.join(DATA_ROOT, 'categories');
export const TAXONOMY_ROOT = path.join(DATA_ROOT, 'taxonomies');
export const AUTHOR_ROOT = path.join(DATA_ROOT, 'authors');
export const BAR_ROOT = path.join(DATA_ROOT, 'bars');
export const RECIPE_ROOT = path.join(DATA_ROOT, 'recipes');
export const BOOK_ROOT = path.join(RECIPE_ROOT, 'book');
export const YOUTUBE_CHANNEL_ROOT = path.join(RECIPE_ROOT, 'youtube-channel');
export const PODCAST_ROOT = path.join(RECIPE_ROOT, 'podcast');

/**
 * Extensions a data file can carry: `.json` for every schema, plus the content
 * mapper's one-extension-per-schema set declared on this package's
 * `typescript.contentMapper` entry (`.podcast` for podcast.schema.json). The
 * only place the list is derived; every glob and check reads it from here.
 */
export const DATA_FILE_EXTENSIONS: readonly string[] = [
  '.json',
  ...dataPackage.typescript.contentMapper.extensions,
];

/** Brace alternation of the extensions, as `fs.glob` patterns spell them. */
const EXTENSIONS_GLOB = `{${DATA_FILE_EXTENSIONS.join(',')}}`;

/**
 * Widens a `.json` glob to every data extension: `data/recipes/**\/*.json`
 * becomes `data/recipes/**\/*{.json,.podcast}`.
 */
export const dataFilesGlob = (pattern: string): string =>
  pattern.replace(/\.json$/, EXTENSIONS_GLOB);

/** Whether this is a data file the loaders read, whatever its schema. */
export const isDataFileName = (fileName: string): boolean =>
  DATA_FILE_EXTENSIONS.includes(path.extname(fileName));

/** `_source.json`, `_source.podcast`: the file describing its source folder. */
export const isSourceFileName = (fileName: string): boolean =>
  isDataFileName(fileName) &&
  path.basename(fileName, path.extname(fileName)) === '_source';
