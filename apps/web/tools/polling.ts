/**
 * The harness's polling vocabulary: wait for the page to settle instead of
 * sleeping a fixed time, so a slow CI runner does not become a flaky failure
 * (and a fast one does not burn seconds).
 */
import type { DevToolsPage } from './chrome-devtools.ts';

/** How long one render — a navigation, a list to hydrate, a fetch to land —
 * gets before a check counts it as failed. */
export const NAV_TIMEOUT_MS = 30_000;

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Poll a numeric page expression until it satisfies the predicate. */
export async function untilCount(
  page: DevToolsPage,
  label: string,
  expression: string,
  predicate: (count: number) => boolean,
  timeoutMs = NAV_TIMEOUT_MS,
): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  let last = 0;
  while (Date.now() < deadline) {
    last = await page.evaluateNumber(expression).catch(() => 0);
    if (predicate(last)) return last;
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${label} (last: ${last})`);
}

/** Poll a boolean page expression until true. */
export async function untilTrue(
  page: DevToolsPage,
  label: string,
  expression: string,
  timeoutMs = NAV_TIMEOUT_MS,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await page.evaluateValue(expression).catch(() => false)) === true) return;
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${label}`);
}
