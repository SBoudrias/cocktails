/**
 * The pull-to-update gesture the harness drives end to end: the real
 * component, through the real touch pipeline (raw touch events), with the
 * installed display mode emulated through matchMedia.
 */
import type { DevToolsPage } from './chrome-devtools.ts';
import { sleep } from './polling.ts';

/**
 * Standalone display-mode, emulated for the whole run: the pull-to-update
 * gesture (and its chip) exists only in the installed app, which headless
 * Chrome is not. The patch runs in every document before its scripts, so
 * every page — the chip included — sees the installed app's media state.
 */
export async function emulateInstalledApp(page: DevToolsPage): Promise<void> {
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      const realMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        if (query.includes('display-mode')) {
          return {
            matches: true,
            media: query,
            addEventListener() {},
            removeEventListener() {},
            addListener() {},
            removeListener() {},
            dispatchEvent() { return false; },
          };
        }
        return realMatchMedia(query);
      };
    `,
  });
}

/** One raw touch point, as CDP's touch dispatch wants it. */
const touch = (x: number, y: number) => ({ x, y, id: 1 });

/** The pull-to-update component's live state, read from its own DOM: the
 * chip's data-phase, and whether the release threshold is crossed
 * (data-armed) — '<phase>/<armed>|unarmed', or 'absent/unarmed' between
 * documents. This is the component's real observable surface; polling it
 * is what lets the harness gate and diagnose the gesture instead of
 * waiting out a timeout when a pull never armed. */
async function chipState(page: DevToolsPage): Promise<string> {
  return page.evaluateString(
    `(() => {
      const chip = document.querySelector('[data-slot="ptr-chip"]');
      if (!chip) return 'absent/unarmed';
      return (chip.dataset.phase ?? 'idle') + '/' + ('armed' in chip.dataset ? 'armed' : 'unarmed');
    })()`,
  );
}

/** Poll the chip state until it starts with one of the wanted prefixes, or
 * for timeoutMs. Returns the state that satisfied a prefix, or the last
 * one seen — the caller decides what a non-match means. */
async function chipStateUntil(
  page: DevToolsPage,
  wanted: string[],
  timeoutMs: number,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let state = 'unknown';
  while (Date.now() < deadline) {
    state = await chipState(page).catch(() => 'absent/unarmed');
    if (wanted.some((prefix) => state.startsWith(prefix))) return state;
    await sleep(50);
  }
  return state;
}

/** A pull-to-update gesture through the real touch pipeline: touchstart at
 * the top, drag down in small steps (every move lands under the browser's
 * move threshold), release. Hardened after this gesture timed out on CI
 * three times in one day (2026-11-21, three unrelated branches — always
 * "the chip never gave its verdict", i.e. the release never armed):
 *
 * - each move is paced one compositor frame (~16ms) after the previous
 *   one. Sequencing the dispatches alone (one round trip apart, the
 *   pre-hardening fix for the batch-jump) orders them but adds no time:
 *   under CI's input-pipeline pressure a tight burst can still reach the
 *   renderer coalesced, or with the compositor claiming the gesture —
 *   its moves arrive non-cancelable and the component stands down, by
 *   design. Measured on this harness: a paced drag keeps every move
 *   cancelable.
 * - every step is gated on the component's own DOM state (chipState):
 *   the drag continues only while the chip says data-phase 'pull', the
 *   release waits for data-armed, and the check's start is confirmed
 *   (data-phase 'checking') before pullDown returns. A gesture that
 *   stalls is named where it stalled, not discovered as a verdict
 *   timeout.
 * - a pull that never armed is retried a bounded three times, each miss
 *   logged with its diagnosis, before the check fails.
 *
 * Input.synthesizeScrollGesture (the gesture-level alternative) was
 * evaluated and rejected: with a touch source it drives the compositor's
 * scroll path — its moves arrive non-cancelable (measured: 27 of 28), so
 * the component's native-claim guard stands down and the pull path is
 * never exercised. Raw trusted dispatch is the only path that drives the
 * real pull gesture; the harness keeps it and hardens around it. */
export async function pullDown(page: DevToolsPage): Promise<void> {
  // Start from rest: a pull begun while the chip is busy (checking, or
  // showing a verdict) is one the component cancels — it would masquerade
  // as a gesture that never armed.
  const restPrefixes = ['idle/', 'settle/', 'absent/'];
  const atRest = await chipStateUntil(page, restPrefixes, 10_000);
  if (!restPrefixes.some((prefix) => atRest.startsWith(prefix))) {
    throw new Error(`the chip never came to rest before the pull (state ${atRest})`);
  }
  let attempt = 0;
  let diagnosis = '';
  while (attempt < 3) {
    attempt++;
    diagnosis = await pullDownOnce(page);
    if (diagnosis === 'armed') return;
    console.log(`    pull gesture attempt ${attempt} did not arm: ${diagnosis}`);
    await sleep(300);
    await chipStateUntil(page, restPrefixes, 10_000);
  }
  throw new Error(
    `the pull gesture never completed after ${attempt} attempts: ${diagnosis}`,
  );
}

/** One pull attempt: returns 'armed' when the release started the check,
 * or a one-word diagnosis of where the gesture stalled for the retry
 * log. Dispatches the same touchStart/move/end stream the component
 * listens for, paced and gated as pullDown documents. */
async function pullDownOnce(page: DevToolsPage): Promise<string> {
  await page.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [touch(300, 60)],
  });
  let y = 90;
  while (y <= 310) {
    await page.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [touch(300, y)],
    });
    await sleep(16);
    const dragging = await chipStateUntil(page, ['pull/'], 500);
    if (!dragging.startsWith('pull/')) {
      await page.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      return `drag stalled at y=${y} (chip ${dragging})`;
    }
    y += 20;
  }
  // The full drag ran; the release threshold must be crossed before the
  // finger lifts, or the chip settles without checking.
  const armed = await chipStateUntil(page, ['pull/armed'], 500);
  await page.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  if (!armed.startsWith('pull/armed')) {
    return `drag finished below the release threshold (chip ${armed})`;
  }
  const checking = await chipStateUntil(page, ['checking/'], 1_500);
  if (!checking.startsWith('checking/')) {
    return `armed release did not start a check (chip ${checking})`;
  }
  return 'armed';
}
