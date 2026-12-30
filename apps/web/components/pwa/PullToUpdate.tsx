'use client';

import { Check, ChevronDown, LoaderCircle, WifiOff } from 'lucide-react';
import { match } from 'ts-pattern';
import { type Verdict, usePullToUpdate } from './use-pull-to-update';
import './pull-to-update.css';

/**
 * Pull-to-update: in the installed app, a downward pull at the very top
 * slides a glass chip out from behind the app bar; releasing past its
 * threshold refreshes the app — but only if the deploy moved under it.
 * Every exported page carries a deploy stamp in its head (the build's
 * content hash, baked by generate-sw-precache.ts), so the pull fetches
 * its own page past every cache and compares stamps: a page built by the
 * deploy the origin still serves is up to date — no reload, the chip
 * says so — while any difference (the page predates stamps, the probe
 * failed, the deploy changed anything the page loads) reloads onto the
 * origin's current bytes. The worker's own update check runs first,
 * keeping the precache warm whatever the verdict.
 *
 * Browser tabs keep the browser's own pull-to-refresh: the gesture is
 * display-mode standalone/fullscreen only (installed apps have no native
 * one to fight), and the pull is touch-only, so desktop scroll is
 * untouched. The page itself never moves — the chip carries the pull, so
 * the fixed bar and the sticky headers hold exactly still.
 *
 * The gesture behind it — the touch listeners, the arm threshold, the
 * chip's ride — is use-pull-to-update.ts; this is the chip's markup and
 * the probe a release runs.
 */

/** Shortest spin the checking state shows, in ms. */
const CHECK_MS = 450;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The deploy stamp a page's HTML carries in its head, or none. */
const stampOf = (html: string) =>
  html.match(/<meta name="deploy-version" content="([^"]*)"/)?.[1];

/**
 * The worker's own update check: sw.js is fetched past the HTTP cache
 * (updateViaCache: 'none' at registration), so a pull minutes after a deploy
 * sees the new worker, not Pages' max-age=600 window on it. Whatever the
 * page's verdict, this keeps the precaches warm for the next offline visit.
 * The registration comes back for the worker it may still be holding waiting.
 */
async function updateWorker(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  const registration = await navigator.serviceWorker.ready;
  await registration.update();
  return registration;
}

/**
 * Whether the deploy the origin still serves differs from the one this page
 * was built by: fetch the page past every cache — the worker serves it
 * network-first with cache: 'no-cache' — and compare deploy stamps. A stamp
 * missing on either side (a page from before stamps shipped, a non-page
 * response) reads as changed.
 */
async function deployChanged(): Promise<boolean> {
  const response = await fetch(window.location.href, { cache: 'no-cache' });
  if (!response.ok) return true;
  const served = stampOf(await response.text());
  const current = document.querySelector<HTMLMetaElement>(
    'meta[name="deploy-version"]',
  )?.content;
  return served == null || served !== current;
}

/** One pull's outcome: nothing new, a reload on its way, or no network. */
async function refreshApp(): Promise<Verdict> {
  const started = Date.now();
  // The spin never blinks past: whatever the network does, the checking
  // state holds at least CHECK_MS.
  const hold = () => sleep(Math.max(0, CHECK_MS - (Date.now() - started)));
  // Nothing can arrive without a connection; don't make the worker try.
  if (!navigator.onLine) {
    await hold();
    return 'offline';
  }
  // Unknown until the origin's own page proves otherwise: the default is
  // to refresh, exactly what a pull asks for.
  let changed = true;
  let registration: ServiceWorkerRegistration | undefined;
  try {
    registration = await updateWorker();
    changed = await deployChanged();
  } catch {
    // Safari rejects the fetches while offline; only call it that when
    // the browser agrees — otherwise fall through to the refresh.
    if (!navigator.onLine) {
      await hold();
      return 'offline';
    }
  }
  await hold();
  if (!changed) return 'fresh';
  const waiting = registration?.waiting;
  if (waiting && navigator.serviceWorker.controller) {
    // A worker still waiting takes over now, so the reload lands on the
    // new deploy's worker (its own install already skipWaiting'd anyway).
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  window.location.reload();
  return 'refresh';
}

export default function PullToUpdate() {
  const { installed, phase, chipRef, arrowRef } = usePullToUpdate(refreshApp);

  if (!installed) return null;

  return (
    // The wrapper centers the chip over the app column and never takes a
    // pointer; the chip rests behind the fixed app bar (one z-layer
    // under it, slide rule in pull-to-update.css) and slides out below
    // its edge.
    <div
      data-slot="ptr-wrap"
      className="pointer-events-none fixed inset-x-0 top-(--app-bar-height) z-2 flex justify-center"
    >
      <div
        ref={chipRef}
        role="status"
        data-slot="ptr-chip"
        data-phase={phase}
        className="flex items-center gap-1.5 rounded-full border border-border bg-header px-3 py-1 text-sm text-foreground shadow-(--app-bar-shadow) backdrop-blur-sm select-none"
      >
        {match(phase)
          .with('checking', () => (
            <LoaderCircle
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden
            />
          ))
          .with('fresh', () => <Check className="size-4 text-ring" aria-hidden />)
          .with('refresh', () => <Check className="size-4 text-ring" aria-hidden />)
          .with('offline', () => <WifiOff className="size-4 text-ring" aria-hidden />)
          .otherwise(() => (
            <ChevronDown
              ref={arrowRef}
              data-slot="ptr-arrow"
              className="size-4 text-foreground/70"
              aria-hidden
            />
          ))}
        {match(phase)
          .with('checking', () => <span>Checking for updates…</span>)
          .with('fresh', () => <span>Up to date</span>)
          .with('refresh', () => <span>Refreshing…</span>)
          .with('offline', () => <span>You’re offline</span>)
          .otherwise(() => null)}
      </div>
    </div>
  );
}
