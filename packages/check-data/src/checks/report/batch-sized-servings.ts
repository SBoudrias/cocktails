import path from 'node:path';
import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';

const report = reporterFor('batch-sized-servings');

/**
 * Reports recipes whose per-serving volume is batch-sized: the communal
 * bowls and slushi tanks recorded without the servings count their source
 * states. These are review notes, not failures — the servings count needs
 * evidence from the source (a stated yield or glass count), never a guess.
 */
export function reportBatchSizedServings(): void {
  logger.header('🍹 Checking for batch-sized servings...');
  for (const { message, file } of ctx.batchSizedServings) {
    report.warn(`${message} (${path.basename(file)})`, file);
  }
  logger.footer('Done!');
}
