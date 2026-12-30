'use client';

import { rubberBand } from '@ui-sdk/core/gesture';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * The pull-to-update gesture machine: where a finger lands, how far it
 * drags the chip out, and what the release does. The component keeps the
 * chip's markup and paints the phase this reports; the chip's --pull
 * variable, its data-armed flag and the arrow's rotate are written here,
 * where the finger is, so the stylesheet's transition owns the ride home
 * (a raw inline translate would race the React commit that flips
 * data-phase).
 */

/** Chip travel that arms the release, and its ceiling, in px. */
const THRESHOLD = 56;
const MAX_SHOWN = 112;
/** Finger travel before the chip appears, in px. */
const SLOP = 8;
/** How long a verdict stays up, in ms: the chip then rides home to idle. */
const VERDICT_MS = 1_600;

/** What a pull's probe concluded: up to date, reloading, or no network. */
export type Verdict = 'fresh' | 'refresh' | 'offline';

type Phase = 'idle' | 'pull' | 'settle' | 'checking' | Verdict;

/** The installed app's display modes, as a store for useSyncExternalStore. */
const INSTALLED_QUERY = '(display-mode: standalone), (display-mode: fullscreen)';

function subscribeInstalled(onChange: () => void) {
  const query = window.matchMedia(INSTALLED_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const isInstalledApp = () => window.matchMedia(INSTALLED_QUERY).matches;

/**
 * Whether the finger landed at the very top of the page: the window holds
 * nothing above, and neither does any scrollable box between the finger
 * and it.
 */
function atTop(target: Element): boolean {
  if (window.scrollY > 1) return false;
  // Any scrollable box between the finger and the window holding
  // content above (the drawer's sheet body, an inner scroller) has
  // first claim on the pull.
  for (
    let el: Element | null = target;
    el !== null && el !== document.documentElement;
    el = el.parentElement
  ) {
    if (el.scrollTop > 0) return false;
  }
  return true;
}

/**
 * Whether a touch sequence is the app's pull at all: one finger, a chip
 * with nothing of its own to finish, an element under the finger, and a
 * page at its top. A sequence this refuses is cancelled: no move or end
 * of it counts.
 */
function watchesPull(event: TouchEvent, busy: boolean): boolean {
  if (event.touches.length > 1 || busy) return false;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  // The drawer is its own surface: a pull inside the sheet belongs
  // to the sheet, never to the app behind it.
  if (target.closest('[data-slot="drawer-content"], [data-slot="drawer-backdrop"]')) {
    return false;
  }
  return atTop(target);
}

/** What the finger's first decisive move says about the stroke. */
type Stroke = 'pull' | 'page' | 'waiting';

/**
 * A decisive stroke up or sideways is the page's own (scrolling, the video
 * carousel) — stop watching; an undecided diagonal just waits, since
 * claiming it would freeze the page under a scroll. Only a clear downward
 * drag past the slop claims the pull.
 */
function pullStroke(dx: number, dy: number): Stroke {
  if (dy < -SLOP || (Math.abs(dx) > SLOP && Math.abs(dx) > dy)) return 'page';
  return dy >= SLOP && Math.abs(dx) < dy ? 'pull' : 'waiting';
}

/**
 * A chip mid-check or holding a verdict owes the finger nothing: the next
 * pull starts only from idle, from a settle on its way home, or mid-pull.
 */
const chipBusy = (phase: Phase) =>
  phase !== 'idle' && phase !== 'settle' && phase !== 'pull';

/**
 * The gesture, as hooks: the phase the chip paints, the two refs it hangs
 * off, and whether the app is installed at all (browser tabs keep none of
 * the chip in the DOM). `refreshApp` is the probe a release past the
 * threshold runs; it is the module's own function, so its identity never
 * changes and the listeners subscribe once per install change.
 */
export function usePullToUpdate(refreshApp: () => Promise<Verdict>) {
  const [phase, setPhase] = useState<Phase>('idle');
  // The chip mounts only in the installed app: browser tabs keep none of
  // it in the DOM, and the server snapshot starts false, so the static
  // export ships nothing (and hydration flips to the client's truth).
  const installed = useSyncExternalStore(subscribeInstalled, isInstalledApp, () => false);
  const chipRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<SVGSVGElement>(null);
  // The touch handlers live in one effect; this is how they read the
  // phase without resubscribing on every change.
  const phaseRef = useRef<Phase>('idle');
  useEffect(() => {
    phaseRef.current = phase;
  });

  useEffect(() => {
    // Where the gesture matters: an installed app has no browser
    // pull-to-refresh of its own, and only there is a service worker
    // guaranteed to be registered (next dev never registers one).
    if (!installed || !('serviceWorker' in navigator)) return;

    // The one finger's whole sequence, shared by all four handlers: where
    // it landed, whether it claimed the pull (engaged), whether it may not
    // (cancelled — the sequence was never a pull: the page scrolls, or the
    // drawer owns it), and whether the chip is out past the threshold
    // (armed — releasing checks).
    const finger = {
      startX: 0,
      startY: 0,
      engaged: false,
      cancelled: false,
      armed: false,
    };
    let timer = 0;

    const clearTimer = () => {
      if (timer !== 0) {
        clearTimeout(timer);
        timer = 0;
      }
    };

    // The chip follows the finger through the --pull variable: the
    // stylesheet maps it to translate, so its transition owns the ride
    // home (a raw inline translate would race the React commit that
    // flips data-phase).
    const paint = (shown: number, progress: number) => {
      const chip = chipRef.current;
      if (chip) {
        chip.style.setProperty('--pull', `${shown}px`);
        if (finger.armed) chip.dataset.armed = '';
        else delete chip.dataset.armed;
      }
      if (arrowRef.current) {
        // Down at rest, up when armed — release to check.
        arrowRef.current.style.rotate = `${-180 * progress}deg`;
      }
    };

    const drop = () => {
      const chip = chipRef.current;
      if (chip) {
        chip.style.removeProperty('--pull');
        delete chip.dataset.armed;
      }
      if (arrowRef.current) arrowRef.current.style.rotate = '';
    };

    // Back behind the bar, animated by the stylesheet's transition.
    const settle = () => {
      drop();
      setPhase('settle');
      clearTimer();
      timer = window.setTimeout(() => setPhase('idle'), 350);
    };

    const runCheck = async () => {
      drop();
      setPhase('checking');
      const verdict = await refreshApp();
      setPhase(verdict);
      clearTimer();
      timer = window.setTimeout(() => setPhase('idle'), VERDICT_MS);
    };

    const onTouchStart = (event: TouchEvent) => {
      finger.engaged = false;
      finger.cancelled = false;
      finger.armed = false;
      if (!watchesPull(event, chipBusy(phaseRef.current))) {
        finger.cancelled = true;
        return;
      }
      const first = event.touches[0];
      if (first == null) return;
      finger.startX = first.clientX;
      finger.startY = first.clientY;
    };

    // The sequence is no longer the pull's: a chip already out rides home
    // and the rest of the finger's moves are ignored.
    const standDown = () => {
      if (finger.engaged) settle();
      finger.cancelled = true;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (finger.cancelled) return;
      // Native took the gesture (iOS marks the moves it owns
      // uncancelable), or a second finger joined: stand down entirely.
      if (!event.cancelable || event.touches.length > 1) {
        standDown();
        return;
      }
      const first = event.touches[0];
      if (first == null) return;
      const dx = first.clientX - finger.startX;
      const dy = first.clientY - finger.startY;

      if (!finger.engaged) {
        const stroke = pullStroke(dx, dy);
        if (stroke === 'page') {
          finger.cancelled = true;
          return;
        }
        if (stroke !== 'pull') return;
        // The first preventDefault is what keeps iOS from handing the
        // rubber-band to the scroll system, after which it stops honoring
        // any.
        finger.engaged = true;
        setPhase('pull');
      }
      event.preventDefault();

      const shown = Math.min(rubberBand(Math.max(0, dy), window.innerHeight), MAX_SHOWN);
      finger.armed = shown >= THRESHOLD;
      paint(shown, Math.min(1, shown / THRESHOLD));
    };

    const onTouchEnd = () => {
      if (!finger.engaged) {
        finger.cancelled = true;
        return;
      }
      finger.engaged = false;
      finger.cancelled = true;
      if (finger.armed) void runCheck();
      else settle();
    };

    const onTouchCancel = () => {
      if (!finger.engaged) {
        finger.cancelled = true;
        return;
      }
      finger.engaged = false;
      finger.cancelled = true;
      settle();
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchCancel);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
      clearTimer();
    };
  }, [installed, refreshApp]);

  return { installed, phase, chipRef, arrowRef };
}
