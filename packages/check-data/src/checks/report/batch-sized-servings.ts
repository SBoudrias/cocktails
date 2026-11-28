import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';

/**
 * Reports recipes whose per-serving volume is batch-sized: the communal
 * bowls and slushi tanks recorded without the servings count their source
 * states. These are review notes, not failures — the servings count needs
 * evidence from the source (a stated yield or glass count), never a guess.
 */
export function reportBatchSizedServings(): void {
  logger.header('🍹 Checking for batch-sized servings...');
  for (const { message, file } of ctx.batchSizedServings) {
    logger.warn(`${message} (${file})`);
  }
  logger.footer('Done!');
}
