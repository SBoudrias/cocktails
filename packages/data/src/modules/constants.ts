import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Turbopack bundles this module for Next.js and provides `import.meta.url` but
// leaves `import.meta.dirname` undefined at runtime (checked on next 16.5.3:
// both `next dev` and `next build`), so the rule's preferred form breaks the
// app. Node itself has `import.meta.dirname`, but this value is read in the
// bundle too.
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
