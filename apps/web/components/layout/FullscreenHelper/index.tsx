'use client';

import { useLayoutEffect } from 'react';

export default function FullscreenHelper() {
  useLayoutEffect(() => {
    // Mobile browsers only collapse the address bar once the page has
    // scrolled, so a 1px scroll down after render gives the page the screen
    // space the bar was taking.
    window.scrollTo(0, 1);
  });

  return null;
}
