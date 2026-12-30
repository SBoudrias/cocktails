#!/usr/bin/env -S node --no-warnings

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Command } from 'commander';
import { logger } from './cli-util.ts';
import {
  collectRecipeVideoReferences,
  getVideoIdsFromRecipeReferences,
} from './recipe-video-refs.ts';
import { hasLongFormEquivalent, isShortFormVideo } from './short-form.ts';
import {
  dedupeVideos,
  fetchChannelVideos,
  getTrackedChannels,
  type Video,
} from './youtube-channel-videos.ts';

const DEFAULT_MAX_AGE_DAYS = 7;
const ISSUE_LABELS = ['youtube', 'automation'];

// `gh` has no promise API: promisify its execFile, which also keeps our
// arguments off a shell.
const execFileAsync = promisify(execFile);

interface NewVideosForChannel {
  channelSlug: string;
  channelName: string;
  channelUrls: string[];
  videos: Video[];
}

// Parse CLI arguments with commander
const program = new Command();

program
  .name('youtube-sync')
  .description('Sync YouTube channels and create GitHub issues for new videos')
  .option('--dry-run', 'Test without creating GitHub issues')
  .option(
    '--days <number>',
    'Number of days to look back for videos',
    DEFAULT_MAX_AGE_DAYS.toString(),
  )
  .option('--channel <slug>', 'Only process a specific channel by slug')
  .parse();

const options = program.opts();
const dryRun = options.dryRun ?? false;
const maxAgeDays = Number.parseInt(options.days);
const specificChannel = options.channel ?? null;

/**
 * Filter videos to find new ones that don't have recipes yet
 * and were uploaded within the specified timeframe.
 * Also filters out short-form videos (Shorts/TikTok-style) when a long-form
 * video of the same drink is available on the channel.
 */
function findNewVideos(
  allVideos: Video[],
  existingIds: Set<string>,
  maxAgeDays: number,
): Video[] {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - maxAgeDays);

  return allVideos
    .filter((video) => {
      // Exclude videos that already have recipes
      if (existingIds.has(video.id)) return false;

      // Short-form videos are only interesting when no long-form
      // equivalent exists on the channel.
      if (isShortFormVideo(video) && hasLongFormEquivalent(video, allVideos)) {
        return false;
      }

      // Skip videos without upload date
      if (!video.upload_date) return false;

      // Parse upload_date (format: YYYYMMDD)
      const year = Number.parseInt(video.upload_date.slice(0, 4));
      const month = Number.parseInt(video.upload_date.slice(4, 6)) - 1;
      const day = Number.parseInt(video.upload_date.slice(6, 8));
      const uploadDate = new Date(year, month, day);

      // Only include videos uploaded after cutoff
      return uploadDate >= cutoffDate;
    })
    .toSorted((a, b) => b.upload_date.localeCompare(a.upload_date)); // Newest first
}

/**
 * Format the issue body as an actionable AI agent prompt
 */
function formatIssueBody(newVideos: NewVideosForChannel[]): string {
  const lines = [
    'Process the new YouTube videos listed below. For each video:',
    '',
    '1. Use the `youtube` skill to fetch the video metadata.',
    '2. Skip non-recipe content (vlogs, Q&As, gear reviews, rankings, etc.)',
    '3. Check if a recipe with that name already exists in the codebase.',
    '   - If the existing recipe uses very similar proportions and ingredients, add the video to its `refs` array with `"channel": "CHANNEL_SLUG"` (the slug of this channel).',
    '   - If the recipe differs significantly (different proportions or ingredients), create a new recipe with a unique slug.',
    '4. For new cocktail recipes, use the `create-recipes` skill to create the recipe file.',
    "5. Short-form videos (3 minutes or less, or titled #shorts) are usually recuts of long-form episodes. If the matching recipe already references a long-form video from this channel, do NOT add the short as an additional ref — report it as skipped. Title-based filtering cannot always pair a short with its long-form source, so check the recipe's existing refs directly.",
    '',
  ];

  for (const channel of newVideos) {
    const channelLinks = channel.channelUrls.map((url) => `[link](${url})`).join(', ');
    lines.push(`## ${channel.channelName} (${channelLinks})`, '');

    for (const video of channel.videos) {
      lines.push(`- [${video.title}](${video.url})`);
    }

    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Get the Monday of the current week for the issue title
 */
function getWeekStartDate(): string {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + daysToMonday);

  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, '0');
  const day = String(monday.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * Create a GitHub issue with the new videos list
 */
async function createGitHubIssue(newVideos: NewVideosForChannel[]): Promise<void> {
  const weekStart = getWeekStartDate();
  const title = `New YouTube Videos (Week of ${weekStart})`;
  const body = formatIssueBody(newVideos);

  // Ensure labels exist (--force creates if missing or updates if exists)
  for (const label of ISSUE_LABELS) {
    try {
      await execFileAsync('gh', ['label', 'create', label, '--force'], {
        encoding: 'utf8',
      });
    } catch {
      // Ignore errors - we'll try to use the label anyway
    }
  }

  try {
    // Arguments go to gh as-is, never through a shell: the body's backticks and
    // quotes need no escaping.
    await execFileAsync(
      'gh',
      [
        'issue',
        'create',
        '--title',
        title,
        '--body',
        body,
        ...ISSUE_LABELS.flatMap((label) => ['--label', label]),
      ],
      { encoding: 'utf8' },
    );
    logger.success('GitHub issue created successfully');
  } catch (error) {
    throw new Error(`Failed to create GitHub issue: ${(error as Error).message}`, {
      cause: error,
    });
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Main execution
 */
async function main(): Promise<void> {
  logger.header('📺 YouTube Video Sync');
  logger.item(`Max age: ${maxAgeDays} days`);
  logger.item(`Dry run: ${dryRun ? 'yes' : 'no'}`);
  if (specificChannel) {
    logger.item(`Channel filter: ${specificChannel}`);
  }
  logger.footer();

  // Get tracked channels
  logger.header('📋 Loading tracked channels...');
  let channels = await getTrackedChannels();

  // Filter to specific channel if requested
  if (specificChannel) {
    channels = channels.filter((ch) => ch.slug === specificChannel);
    if (channels.length === 0) {
      console.error(`❌ Channel "${specificChannel}" not found`);
      process.exit(1);
    }
  }

  logger.item(`Found ${channels.length} channel(s)`);
  logger.footer();

  // Build global set of existing video IDs across all recipe sources
  logger.header('📚 Scanning existing recipes for video IDs...');
  const existingIds = getVideoIdsFromRecipeReferences(
    await collectRecipeVideoReferences(),
  );
  logger.item(`Found ${existingIds.size} existing video references`);
  logger.footer();

  // Process each channel
  const allNewVideos: NewVideosForChannel[] = [];

  for (const channel of channels) {
    logger.header(`🔍 Processing: ${channel.name}`);

    try {
      // Fetch recent videos from all channel links and merge
      const allVideos: Video[] = [];
      for (const link of channel.links) {
        logger.item(`Fetching recent videos from ${link}...`);
        const videos = await fetchChannelVideos(link, {
          onStatus: (message) => logger.item(message),
        });
        allVideos.push(...videos);
      }

      const uniqueVideos = dedupeVideos(allVideos);

      logger.item(`Found ${uniqueVideos.length} recent videos`);

      // Find new videos from the specified timeframe
      const newVideos = findNewVideos(uniqueVideos, existingIds, maxAgeDays);
      logger.item(`Found ${newVideos.length} new video(s) from last ${maxAgeDays} days`);

      if (newVideos.length > 0) {
        allNewVideos.push({
          channelSlug: channel.slug,
          channelName: channel.name,
          channelUrls: channel.links,
          videos: newVideos,
        });
      }

      logger.footer('Done');
    } catch (error) {
      logger.error(`Error: ${getErrorMessage(error)}`);
      logger.footer('Skipping channel');
      continue;
    }
  }

  // Create issue or print results
  logger.header('📊 Summary');
  const totalNewVideos = allNewVideos.reduce((sum, ch) => sum + ch.videos.length, 0);
  logger.item(`Channels with new videos: ${allNewVideos.length}`);
  logger.item(`Total new videos: ${totalNewVideos}`);
  logger.footer();

  if (totalNewVideos === 0) {
    logger.success('No new videos found - nothing to do!');
    return;
  }

  if (dryRun) {
    logger.header('📝 Dry run - Issue preview:');
    logger.item('─────────────────────────────');
    console.log(formatIssueBody(allNewVideos));
    logger.footer('─────────────────────────────');
  } else {
    logger.header('📤 Creating GitHub issue...');
    await createGitHubIssue(allNewVideos);
    logger.footer();
  }

  logger.success('YouTube sync completed successfully!');
}

try {
  await main();
} catch (error) {
  console.error('\n❌ Fatal error:', error);
  process.exit(1);
}
