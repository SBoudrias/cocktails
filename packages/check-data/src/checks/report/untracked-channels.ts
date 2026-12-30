import type { Corpus } from '../../corpus/corpus.ts';
import { defineRule } from '../../rules/rule.ts';

/**
 * Ref channel slugs no tracked channel source matches, counted. Their slugs
 * are kept in the data (the video stays linked) but they get no channel page
 * or listing.
 */
function untrackedRefChannels(corpus: Corpus): Map<string, number> {
  const counts = new Map<string, number>();

  for (const file of corpus.files) {
    if (
      file.kind !== 'recipe' &&
      file.kind !== 'category' &&
      file.kind !== 'ingredient'
    ) {
      continue;
    }
    for (const ref of file.data.refs ?? []) {
      if (ref.type !== 'youtube' || !ref.channel) continue;
      if (corpus.youtubeChannels.has(ref.channel)) continue;
      counts.set(ref.channel, (counts.get(ref.channel) ?? 0) + 1);
    }
  }

  return counts;
}

/** Warns about refs pointing to channels that are not tracked sources. */
export const untrackedChannels = defineRule({
  id: 'untracked-channels',
  title: '📺 Checking youtube ref channels...',
  check: (corpus) =>
    Array.from(untrackedRefChannels(corpus), ([channel, count]) => ({
      severity: 'warn',
      message:
        `Youtube ref channel "${channel}" (${count} ref(s)) is not a tracked youtube-channel source. ` +
        `The videos stay linked, but the channel gets no page or recipe listing. ` +
        `If this is a typo of a tracked channel, fix the slug.`,
    })),
});
