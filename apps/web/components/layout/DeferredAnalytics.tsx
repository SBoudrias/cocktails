'use client';

import { GoogleAnalytics } from '@next/third-parties/google';
import { useEffect, useState } from 'react';

/**
 * GA4 mounted once the page has loaded and the main thread is idle.
 *
 * gtag.js is ~185 KB of third-party script and ~230 ms of main-thread work
 * on a phone (Lighthouse third-parties-insight / bootup-time), loaded
 * `afterInteractive` by @next/third-parties — while the hero image and the
 * hydration are still competing for the same bandwidth and CPU. Mounting it
 * on `load` + an idle slice keeps the `page_view` for every visit that stays
 * on the page (the script fires within a second or two of load) without
 * paying for it during the load. Its own `afterInteractive` Scripts are then
 * injected in the same order they were before.
 */
export default function DeferredAnalytics({ gaId }: { gaId: string }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let idleHandle: number | undefined;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const mount = () => {
      if (cancelled) return;
      // requestIdleCallback is Chrome/Edge/Firefox; Safari falls back to a
      // short timer after load, which is just as late for our purpose.
      if (typeof requestIdleCallback === 'function') {
        idleHandle = requestIdleCallback(() => setReady(true), { timeout: 3000 });
      } else {
        timeoutHandle = setTimeout(() => setReady(true), 1500);
      }
    };

    if (document.readyState === 'complete') {
      mount();
    } else {
      window.addEventListener('load', mount, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', mount);
      if (idleHandle != null) cancelIdleCallback(idleHandle);
      if (timeoutHandle != null) clearTimeout(timeoutHandle);
    };
  }, []);

  return ready ? <GoogleAnalytics gaId={gaId} /> : null;
}
