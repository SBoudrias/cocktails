import fs from 'node:fs/promises';
import path from 'node:path';
import type { Source } from '../types/Source.ts';
import { isChapterFolder } from './chapters';
import { RECIPE_ROOT } from './constants';

/** A recipe file found under `data/recipes/[type]/[source]/[chapter]/[slug].json`. */
export type RecipeFile = {
  sourceType: Source['type'];
  sourceSlug: string;
  recipeSlug: string;
  /** The chapter folder the file lives in, when the source nests recipes by chapter. */
  chapter: string | undefined;
};

/**
 * Every recipe file of the data tree: each source folder (skipping its
 * `_source.json`), with the chapter folders beneath it descended through
 * `isChapterFolder`. Yields the recipe's source, slug and chapter, which every
 * listing of the tree — recipe loading, static page params, source recipe
 * amounts — derives from.
 */
export async function walkRecipeFiles(): Promise<RecipeFile[]> {
  const entries = await fs.readdir(RECIPE_ROOT, { withFileTypes: true, recursive: true });

  return entries
    .filter(
      (entry) =>
        entry.isFile() && entry.name.endsWith('.json') && entry.name !== '_source.json',
    )
    .flatMap((entry) => {
      const [sourceType, sourceSlug, chapterFolder, extra] = path
        .relative(RECIPE_ROOT, entry.parentPath)
        .split(path.sep);
      if (!sourceType || !sourceSlug || extra) return [];
      if (chapterFolder && !isChapterFolder(chapterFolder)) return [];

      return [
        {
          sourceType: sourceType as Source['type'],
          sourceSlug,
          recipeSlug: path.basename(entry.name, '.json'),
          chapter: chapterFolder,
        },
      ];
    });
}
