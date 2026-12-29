import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';

const report = reporterFor('untracked-channels');

/**
 * Reports refs pointing to channels that are not tracked sources. Their slugs
 * are kept in the data (the video stays linked) but they get no channel page
 * or listing.
 */
export function reportUntrackedChannels(): void {
  logger.header('📺 Checking youtube ref channels...');
  for (const [channel, count] of ctx.untrackedRefChannels) {
    report.warn(
      `Youtube ref channel "${channel}" (${count} ref(s)) is not a tracked youtube-channel source. ` +
        `The videos stay linked, but the channel gets no page or recipe listing. ` +
        `If this is a typo of a tracked channel, fix the slug.`,
    );
  }
  logger.footer('Done!');
}
