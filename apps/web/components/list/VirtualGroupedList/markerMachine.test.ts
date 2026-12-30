import { describe, expect, it } from 'vitest';
import type { MarkerState } from './markerMachine';
import { initialMarkerState, step } from './markerMachine';

// Plain numbers throughout, no fake timers and no DOM: the machine reads the
// clock and the scroller only through the events it is handed.
const idleOn3: MarkerState = { kind: 'idle', lastPainted: 3 };
const idleOn4: MarkerState = { kind: 'idle', lastPainted: 4 };
/** A jump to group 3 at t=1000: the first check falls at 1500. */
const flyingTo3: MarkerState = { kind: 'flight', target: 3, at: 1000, wakeAt: 1500 };
/** Group 0 leapt to from group 4 at t=100, its window closing at 300. */
const holding0: MarkerState = { kind: 'holding', groupIndex: 0, at: 100, lastPainted: 4 };

describe('markerMachine', () => {
  it('paints the jump’s target at once and checks after the grace window', () => {
    expect(step(initialMarkerState, { kind: 'jump', groupIndex: 3, now: 1000 }))
      .toMatchInlineSnapshot(`
        {
          "paint": 3,
          "state": {
            "at": 1000,
            "kind": "flight",
            "target": 3,
            "wakeAt": 1500,
          },
          "wakeAt": 1500,
        }
      `);
  });

  describe('the flight', () => {
    it('drops a report of anything but its target', () => {
      expect(step(flyingTo3, { kind: 'report', groupIndex: 7, now: 1100 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "at": 1000,
              "kind": "flight",
              "target": 3,
              "wakeAt": 1500,
            },
            "wakeAt": 1500,
          }
        `);
    });

    it('paints the target’s own report and keeps the flight armed', () => {
      expect(step(flyingTo3, { kind: 'report', groupIndex: 3, now: 1100 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 3,
            "state": {
              "at": 1000,
              "kind": "flight",
              "target": 3,
              "wakeAt": 1500,
            },
            "wakeAt": 1500,
          }
        `);
    });

    it('re-arms the check while the scroller travels', () => {
      // Still moving: the last scroll is 100ms back, the stillness window
      // needs 400ms of quiet, so the next check lands 300ms out.
      expect(
        step(flyingTo3, { kind: 'tick', now: 1500, lastScrollAt: 1400, slotGroup: 7 }),
      ).toMatchInlineSnapshot(`
        {
          "paint": null,
          "state": {
            "at": 1000,
            "kind": "flight",
            "target": 3,
            "wakeAt": 1800,
          },
          "wakeAt": 1800,
        }
      `);
    });

    it('waits for the deadline when the list rests off its target', () => {
      // At rest, off target, inside the deadline: no paint, and the deadline
      // counts from the jump, not from this check.
      expect(
        step(flyingTo3, { kind: 'tick', now: 1900, lastScrollAt: 1000, slotGroup: 7 }),
      ).toMatchInlineSnapshot(`
        {
          "paint": null,
          "state": {
            "at": 1000,
            "kind": "flight",
            "target": 3,
            "wakeAt": 3000,
          },
          "wakeAt": 3000,
        }
      `);
    });

    it('paints where the list stopped once it rests on the target', () => {
      expect(
        step(flyingTo3, { kind: 'tick', now: 1900, lastScrollAt: 1000, slotGroup: 3 }),
      ).toMatchInlineSnapshot(`
        {
          "paint": 3,
          "state": {
            "kind": "idle",
            "lastPainted": 3,
          },
          "wakeAt": null,
        }
      `);
    });

    it('paints a landing that clamped short once the deadline passes', () => {
      expect(
        step(flyingTo3, { kind: 'tick', now: 3000, lastScrollAt: 1000, slotGroup: 7 }),
      ).toMatchInlineSnapshot(`
        {
          "paint": 7,
          "state": {
            "kind": "idle",
            "lastPainted": 7,
          },
          "wakeAt": null,
        }
      `);
    });

    it('ends the flight without painting when the slot holds no group', () => {
      expect(
        step(flyingTo3, {
          kind: 'tick',
          now: 3000,
          lastScrollAt: 1000,
          slotGroup: undefined,
        }),
      ).toMatchInlineSnapshot(`
        {
          "paint": null,
          "state": {
            "kind": "idle",
            "lastPainted": 3,
          },
          "wakeAt": null,
        }
      `);
    });

    it('ends the flight quietly on the user’s hand', () => {
      expect(step(flyingTo3, { kind: 'userInput' })).toMatchInlineSnapshot(`
        {
          "paint": null,
          "state": {
            "kind": "idle",
            "lastPainted": 3,
          },
          "wakeAt": null,
        }
      `);
    });

    it('leaves a jump to replace whatever was held', () => {
      expect(step(holding0, { kind: 'jump', groupIndex: 9, now: 500 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 9,
            "state": {
              "at": 500,
              "kind": "flight",
              "target": 9,
              "wakeAt": 1000,
            },
            "wakeAt": 1000,
          }
        `);
    });
  });

  describe('the leap gate', () => {
    it('paints the first report of a fresh marker at once', () => {
      expect(step(initialMarkerState, { kind: 'report', groupIndex: 4, now: 0 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 4,
            "state": {
              "kind": "idle",
              "lastPainted": 4,
            },
            "wakeAt": null,
          }
        `);
    });

    it('paints a report adjacent to the painted group at once', () => {
      expect(step(idleOn4, { kind: 'report', groupIndex: 5, now: 0 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 5,
            "state": {
              "kind": "idle",
              "lastPainted": 5,
            },
            "wakeAt": null,
          }
        `);
      expect(step(idleOn4, { kind: 'report', groupIndex: 3, now: 0 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 3,
            "state": {
              "kind": "idle",
              "lastPainted": 3,
            },
            "wakeAt": null,
          }
        `);
    });

    it('holds a report that leaps groups until it persists in the slot', () => {
      expect(step(idleOn4, { kind: 'report', groupIndex: 0, now: 100 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "at": 100,
              "groupIndex": 0,
              "kind": "holding",
              "lastPainted": 4,
            },
            "wakeAt": 300,
          }
        `);
    });

    it('paints the held leap when the slot still holds it at the window’s end', () => {
      expect(step(holding0, { kind: 'tick', now: 300, lastScrollAt: 0, slotGroup: 0 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 0,
            "state": {
              "kind": "idle",
              "lastPainted": 0,
            },
            "wakeAt": null,
          }
        `);
    });

    it('drops a leap the measured correction reverted inside the window', () => {
      expect(step(holding0, { kind: 'tick', now: 300, lastScrollAt: 0, slotGroup: 4 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "kind": "idle",
              "lastPainted": 4,
            },
            "wakeAt": null,
          }
        `);
    });

    it('keeps the window a repeated report of the held group opened', () => {
      // The slot says the same group again mid-window: the deadline stays the
      // one the first report set.
      expect(step(holding0, { kind: 'report', groupIndex: 0, now: 250 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "at": 100,
              "groupIndex": 0,
              "kind": "holding",
              "lastPainted": 4,
            },
            "wakeAt": 300,
          }
        `);
    });

    it('opens a fresh window for a different leap', () => {
      expect(step(holding0, { kind: 'report', groupIndex: 2, now: 250 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "at": 250,
              "groupIndex": 2,
              "kind": "holding",
              "lastPainted": 4,
            },
            "wakeAt": 450,
          }
        `);
    });

    it('paints at once a report adjacent to the painted group, dropping the hold', () => {
      expect(step(holding0, { kind: 'report', groupIndex: 5, now: 250 }))
        .toMatchInlineSnapshot(`
          {
            "paint": 5,
            "state": {
              "kind": "idle",
              "lastPainted": 5,
            },
            "wakeAt": null,
          }
        `);
    });

    it('leaves the held leap alone when the user’s hand lands', () => {
      expect(step(holding0, { kind: 'userInput' })).toMatchInlineSnapshot(`
        {
          "paint": null,
          "state": {
            "at": 100,
            "groupIndex": 0,
            "kind": "holding",
            "lastPainted": 4,
          },
          "wakeAt": 300,
        }
      `);
    });

    it('wants nothing more when a tick finds no flight and nothing held', () => {
      expect(step(idleOn3, { kind: 'tick', now: 900, lastScrollAt: 0, slotGroup: 2 }))
        .toMatchInlineSnapshot(`
          {
            "paint": null,
            "state": {
              "kind": "idle",
              "lastPainted": 3,
            },
            "wakeAt": null,
          }
        `);
    });
  });
});
