import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The sheet-sizing contract with ui-sdk's scroll-snap driver, guarded
// here because it is invisible to every DOM-level test: happy-dom lays
// nothing out, so only this file says the rules are still in the CSS.
const css = await readFile(path.join(__dirname, 'drawer.css'), 'utf8');

describe('ListDrawer sheet sizing', () => {
  it('sizes the sheet within its own scroll viewport under the scroll-snap driver', () => {
    // The pin and the size must read the same box: wherever 100dvh
    // disagrees with the driver's fixed viewport, the sheet outgrows its
    // scroll container and the list's last rows land behind the browser
    // chrome, unreachable (the bug this guards).
    expect(css).toMatch(
      /\[data-slot='drawer-content'\]\[data-driver='scroll-snap'\]\s*{\s*height: calc\(100% - 120px - var\(--app-bar-height\)\);/,
    );
  });

  it('lifts the 85dvh cap for the near-full snap point', () => {
    // A rebase that drops the un-clamp makes the larger snap point land
    // short of the app bar with no error anywhere else.
    expect(css).toMatch(/\[data-slot='drawer-content'\]\s*{\s*height: calc\(100dvh/);
    expect(css).toMatch(/max-height: none;/);
  });
});

describe('ListDrawer list framing', () => {
  it('drops the framed-block border, radius and clipping on lists inside the sheet', () => {
    // globals.css frames `ul.surface` from md up; inside the sheet that
    // frame draws borders flush against the sheet's own walls. The sheet's
    // scoped override is unlayered like it and one attribute selector more
    // specific (`(0,2,1)` against `(0,1,1)`), so it wins whatever the
    // stylesheet order, and it neutralises all three.
    expect(css).toMatch(
      /\[data-slot='drawer-content'\] ul\.surface\s*{\s*border: 0;\s*border-radius: 0;\s*overflow: visible;\s*}/,
    );
  });
});
