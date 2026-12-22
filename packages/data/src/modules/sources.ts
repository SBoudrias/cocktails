import fs from 'node:fs/promises';
import path from 'node:path';
import { match } from 'ts-pattern';
import type cocktailCollege from '../../data/recipes/podcast/cocktail-college/_source.podcast';
import type { Book, Source, YoutubeChannel, Podcast } from '../types/Source.ts';
import { isChapterFolder } from './chapters';
import { BOOK_ROOT, RECIPE_ROOT, YOUTUBE_CHANNEL_ROOT, PODCAST_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';

/**
 * The podcast source file is a `.podcast` file, typed by the content mapper
 * from podcast.schema.json; every other source kind still uses `_source.json`.
 */
function getRecipeSourcePath(root: string, slug: string): string {
  const fileName = root === PODCAST_ROOT ? '_source.podcast' : '_source.json';
  return path.join(root, slug, fileName);
}

/**
 * Count of recipes listed on each youtube channel page.
 *
 * Mirrors the dynamic channel listing in `recipes.ts`: a recipe appears under a
 * channel when its file lives in that channel's folder or when one of its
 * youtube refs points to that channel. Counted per distinct recipe file, so a
 * folder recipe referencing its own channel is only counted once.
 */
const getYoutubeChannelRecipeAmounts = memo(async (): Promise<Map<string, number>> => {
  const filesPerChannel = new Map<string, Set<string>>();

  function addRecipeToChannel(channel: string, recipeFile: string): void {
    let files = filesPerChannel.get(channel);
    if (!files) {
      files = new Set<string>();
      filesPerChannel.set(channel, files);
    }
    files.add(recipeFile);
  }

  async function scanDirectory(dirPath: string): Promise<void> {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    await Promise.all(
      entries.map(async (entry) => {
        if (entry.name === '_source.json') return;

        const entryPath = path.join(dirPath, entry.name);

        if (entry.isDirectory()) {
          await scanDirectory(entryPath);
          return;
        }
        if (!entry.name.endsWith('.json')) return;

        const relPath = path.relative(RECIPE_ROOT, entryPath);
        const parts = relPath.split(path.sep);

        // The folder a recipe file lives in is its owning source.
        const ownerSlug = parts[0] === 'youtube-channel' ? parts[1] : undefined;
        if (ownerSlug) {
          addRecipeToChannel(ownerSlug, relPath);
        }

        const data = await readJSONFile<{ refs?: unknown[] }>(entryPath);
        if (!data) return;

        for (const ref of data.refs ?? []) {
          if (
            typeof ref === 'object' &&
            ref !== null &&
            'type' in ref &&
            ref.type === 'youtube' &&
            'channel' in ref &&
            typeof ref.channel === 'string'
          ) {
            addRecipeToChannel(ref.channel, relPath);
          }
        }
      }),
    );
  }

  await scanDirectory(RECIPE_ROOT);

  return new Map(
    [...filesPerChannel].map(([channel, files]) => [channel, files.size] as const),
  );
});

async function getRecipeAmount(root: string, slug: string): Promise<number> {
  const folderPath = path.join(root, slug);
  const entries = await fs.readdir(folderPath, { withFileTypes: true });

  const counts = await Promise.all(
    entries.map(async (entry) => {
      if (entry.isDirectory() && isChapterFolder(entry.name)) {
        const chapterFiles = await fs.readdir(path.join(folderPath, entry.name));
        return chapterFiles.filter((f) => f.endsWith('.json')).length;
      }
      if (
        entry.isFile() &&
        entry.name.endsWith('.json') &&
        entry.name !== '_source.json'
      ) {
        return 1;
      }
      return 0;
    }),
  );

  return counts.reduce((sum, count) => sum + count, 0);
}

export const getBook = memo(async (book: string): Promise<Book> => {
  const filepath = getRecipeSourcePath(BOOK_ROOT, book);
  const data = await readJSONFile<Omit<Book, 'slug' | 'type'>>(filepath);

  if (!data) throw new Error(`Book not found: ${filepath}`);

  return {
    ...data,
    type: 'book',
    slug: book,
    recipeAmount: await getRecipeAmount(BOOK_ROOT, book),
  };
});

export const getYoutubeChannel = memo(async (slug: string): Promise<YoutubeChannel> => {
  const filepath = getRecipeSourcePath(YOUTUBE_CHANNEL_ROOT, slug);
  const data = await readJSONFile<Omit<YoutubeChannel, 'slug' | 'type'>>(filepath);

  if (!data) throw new Error(`Youtube channel not found: ${filepath}`);

  const recipeAmounts = await getYoutubeChannelRecipeAmounts();

  return {
    ...data,
    type: 'youtube-channel',
    slug,
    recipeAmount: recipeAmounts.get(slug) ?? 0,
  };
});

// The type of every podcast source file comes from the schema: the mapper
// renders it from `podcast.schema.json`, read off the one file imported here.
type PodcastSourceFile = typeof cocktailCollege;

export const getPodcast = memo(async (slug: string): Promise<Podcast> => {
  const filepath = getRecipeSourcePath(PODCAST_ROOT, slug);
  const data = await readJSONFile<PodcastSourceFile>(filepath);

  if (!data) throw new Error(`Podcast not found: ${filepath}`);

  return {
    ...data,
    type: 'podcast',
    slug,
    recipeAmount: await getRecipeAmount(PODCAST_ROOT, slug),
  };
});

export const getSource = async (type: Source['type'], slug: string): Promise<Source> => {
  return match(type)
    .with('book', () => getBook(slug))
    .with('youtube-channel', () => getYoutubeChannel(slug))
    .with('podcast', () => getPodcast(slug))
    .exhaustive();
};

export const getAllSources = memo(async () => {
  const sourceTypes = await fs.readdir(RECIPE_ROOT);
  const sourceEntries = await Promise.all(
    sourceTypes.map(async (sourceType) => {
      const sourceSlugs = await fs.readdir(path.join(RECIPE_ROOT, sourceType));
      return sourceSlugs.map((sourceSlug) => ({
        sourceType: sourceType as Source['type'],
        sourceSlug,
      }));
    }),
  );

  const sources = await Promise.all(
    sourceEntries
      .flat()
      .map(({ sourceType, sourceSlug }) => getSource(sourceType, sourceSlug)),
  );
  sources.sort((a, b) => a.name.localeCompare(b.name));

  return sources;
});
