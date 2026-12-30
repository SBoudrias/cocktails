import { match } from 'ts-pattern';

/**
 * The index bar's marker, as a state machine with no clock and no DOM: `step`
 * takes the state as it is and one event, and says what the marker paints,
 * what the state becomes, and when the machine next wants to be woken
 * (`wakeAt` — the hook is the only thing that turns it into a timer).
 *
 * The events are the sticky slot's reports, the rail's jumps, the user's hand
 * on the list, and the wake `wakeAt` asked for, carrying the clock and the
 * scroller's stillness the machine may not read for itself.
 *
 * A rail jump's "flight": while the list travels, the jump owns the marker.
 * On a list this long, virtuoso scrolls a far jump on size estimates first
 * and then re-scrolls through its retry loop (150ms-debounced hops, up to
 * 1200ms) until the measured position lands — mid-flight, the sticky slot
 * faithfully reports those landings, and an overshoot can pin the list's
 * very bottom (Z) or top (#) for a moment before the correction arrives.
 *
 * A clock cannot tell travel from rest (a slow phone's travel outlasts any
 * fixed window), so the flight ends on the scroller's stillness instead:
 * while the flight is live, reports of anything but the jump's target are
 * dropped; the target's own report paints immediately but the flight stays
 * armed. A grace window opens it (the quiet inside one hop of the retry
 * loop is not rest; the stillness window itself sits above the loop's
 * 150ms re-measure debounce plus the work of a slow frame), and while the
 * scroller scrolls, real travel outranks every clock — the stillness
 * window keeps re-arming until the list truly stops. At rest the sticky
 * slot must hold the jump's target (a far jump lands at its group's
 * start); rest off-target is ambiguous — a gap before the retry loop's
 * next hop, or a landing that clamped short — so it waits for the decision
 * deadline, which then paints wherever the list really stopped. Two
 * backstops close a flight early and quietly: the user's hand (a new
 * touch, wheel, or key means the list is theirs) and, between checks,
 * nothing — the marker freezes on the jump's label, which the observer's
 * next genuine report replaces.
 */
const FLIGHT_GRACE_MS = 500;
const FLIGHT_STILL_MS = 400;
const FLIGHT_MAX_MS = 2000;

/**
 * How long a distant group report must persist in the sticky slot before
 * it paints during ordinary scrolling (see the signature gate below).
 */
const DISTANT_REPORT_MS = 200;

type IdleState = {
  kind: 'idle';
  /** The group the marker last painted; null until the first report. */
  lastPainted: number | null;
};

type FlightState = {
  kind: 'flight';
  /** The group the jump aims at: the only one that paints while it travels. */
  target: number;
  /** When the jump started, which the decision deadline counts from. */
  at: number;
  /** When the machine wants its next check. */
  wakeAt: number;
};

type HoldingState = {
  kind: 'holding';
  /** The distant group waiting for the slot to prove it is really there. */
  groupIndex: number;
  /** When it was first reported: its window runs from here. */
  at: number;
  /** The last painted group, kept to measure the next report's leap. */
  lastPainted: number | null;
};

export type MarkerState = IdleState | FlightState | HoldingState;

type ReportEvent = { kind: 'report'; groupIndex: number; now: number };

type JumpEvent = { kind: 'jump'; groupIndex: number; now: number };

/**
 * The wake `wakeAt` asked for: the clock, when the scroller last moved, and
 * the group the sticky slot holds now (undefined: it holds none).
 */
type TickEvent = {
  kind: 'tick';
  now: number;
  lastScrollAt: number;
  slotGroup: number | undefined;
};

type UserInputEvent = { kind: 'userInput' };

export type MarkerEvent = ReportEvent | JumpEvent | TickEvent | UserInputEvent;

/** The marker at mount: nothing painted yet, nothing pending. */
export const initialMarkerState: MarkerState = { kind: 'idle', lastPainted: null };

type MarkerStep = {
  state: MarkerState;
  /** The group the marker paints now; null when it paints nothing. */
  paint: number | null;
  /** When the machine wants its next check; null when nothing is pending. */
  wakeAt: number | null;
};

/**
 * One event, one answer: the state it leaves behind, the group the marker
 * paints if any, and when the machine next needs a `tick`.
 */
export function step(state: MarkerState, event: MarkerEvent): MarkerStep {
  const { state: next, paint = null } = advance(state, event);
  return { state: next, paint, wakeAt: wakeOf(next) };
}

/**
 * The state a step leaves and the group it paints. Every arm answers with the
 * state alone: the check the state owes comes from the state itself, so no arm
 * can drop a pending one.
 */
type Advance = { state: MarkerState; paint?: number };

function advance(state: MarkerState, event: MarkerEvent): Advance {
  return match(event)
    .with({ kind: 'jump' }, ({ groupIndex, now }) => jump(groupIndex, now))
    .with({ kind: 'userInput' }, () => takeTheHand(state))
    .with({ kind: 'tick' }, (tick) =>
      match(state)
        .with({ kind: 'idle' }, (idle) => ({ state: idle }))
        .with({ kind: 'holding' }, (holding) => tickHolding(holding, tick))
        .with({ kind: 'flight' }, (flight) => tickFlight(flight, tick))
        .exhaustive(),
    )
    .with({ kind: 'report' }, (report) =>
      match(state)
        .with({ kind: 'flight' }, (flight) => reportInFlight(flight, report))
        .with({ kind: 'idle' }, (idle) => reportFree(idle.lastPainted, null, report))
        .with({ kind: 'holding' }, (holding) =>
          reportFree(holding.lastPainted, holding, report),
        )
        .exhaustive(),
    )
    .exhaustive();
}

/** The check the state it leaves behind owes: a flight its own, a hold its window. */
function wakeOf(state: MarkerState): number | null {
  return match(state)
    .with({ kind: 'idle' }, () => null)
    .with({ kind: 'flight' }, ({ wakeAt }) => wakeAt)
    .with({ kind: 'holding' }, ({ at }) => at + DISTANT_REPORT_MS)
    .exhaustive();
}

/** The jump paints its own target at once (the finger's zone). */
function jump(groupIndex: number, now: number): Advance {
  return {
    state: {
      kind: 'flight',
      target: groupIndex,
      at: now,
      wakeAt: now + FLIGHT_GRACE_MS,
    },
    paint: groupIndex,
  };
}

/**
 * The user's hand on the list ends a flight at once and quietly: the scroll is
 * theirs, and the sticky slot may hold a transient group, so the observer's
 * next report (their scroll finds a boundary at once) paints truth instead.
 * A held leap is none of its business.
 */
function takeTheHand(state: MarkerState): Advance {
  return match(state)
    .with({ kind: 'flight' }, (flight): Advance => ({
      state: { kind: 'idle', lastPainted: flight.target },
    }))
    .otherwise((): Advance => ({ state }));
}

/** The decision deadline: a check that arrived while the list travels. */
function tickFlight(
  flight: FlightState,
  { now, lastScrollAt, slotGroup }: TickEvent,
): Advance {
  const stillFor = now - lastScrollAt;
  if (stillFor < FLIGHT_STILL_MS) {
    // Traveling: the next check lands at the stillness window.
    return { state: { ...flight, wakeAt: now + (FLIGHT_STILL_MS - stillFor) } };
  }
  if (slotGroup !== flight.target && now - flight.at < FLIGHT_MAX_MS) {
    // Still, off-target, inside the deadline: wait for the decision, which
    // counts from the jump rather than from this check.
    return { state: { ...flight, wakeAt: flight.at + FLIGHT_MAX_MS } };
  }
  // On target, or off-target past the deadline (the landing clamped short):
  // the sticky slot now holds where the list really stopped, and that truth
  // is what paints.
  if (slotGroup == null) {
    return { state: { kind: 'idle', lastPainted: flight.target } };
  }
  return { state: { kind: 'idle', lastPainted: slotGroup }, paint: slotGroup };
}

/**
 * The held leap's window elapsed: paint it only if the slot still holds it,
 * since a mis-mapped leap is reverted by the measured correction inside the
 * window.
 */
function tickHolding(holding: HoldingState, { slotGroup }: TickEvent): Advance {
  if (slotGroup !== holding.groupIndex) {
    return { state: { kind: 'idle', lastPainted: holding.lastPainted } };
  }
  return {
    state: { kind: 'idle', lastPainted: holding.groupIndex },
    paint: holding.groupIndex,
  };
}

/**
 * A report while a jump's flight is live: only its own target paints —
 * mid-flight landings (estimate overshoots, retry hops that land elsewhere)
 * flicker nothing. A target report does NOT end the flight: the list can
 * still be correcting when it arrives; only the scroller's stillness hands
 * the marker back.
 */
function reportInFlight(flight: FlightState, report: ReportEvent): Advance {
  if (report.groupIndex !== flight.target) {
    return { state: flight };
  }
  return { state: flight, paint: report.groupIndex };
}

/**
 * A report with no flight live — the free-scroll signature gate. Ordinary
 * finger scrolling crosses one group boundary at a time, so a report adjacent
 * to the last painted group is genuine; a report that LEAPS groups is the
 * signature of a mis-mapped render — momentum scrolling into unmeasured
 * territory renders on stale size estimates, and the mis-mapped range pins
 * the list's FIRST or LAST group in the sticky slot for the few frames the
 * measured correction takes (the user's mid-list #/Z flicker). A leap paints
 * only after it has persisted in the slot for DISTANT_REPORT_MS: a mis-map
 * reverts inside the window (the correction replaces it), so it never
 * satisfies persistence; a genuine leap (a fling that truly crossed many
 * groups, or truly reaching the end) persists and paints, late by at most
 * the window — imperceptible while the list glides.
 */
function reportFree(
  lastPainted: number | null,
  pending: HoldingState | null,
  { groupIndex, now }: ReportEvent,
): Advance {
  if (lastPainted == null || Math.abs(groupIndex - lastPainted) <= 1) {
    return { state: { kind: 'idle', lastPainted: groupIndex }, paint: groupIndex };
  }
  // The same leap reported again keeps the window it first opened; a
  // different one starts its own.
  return match(pending)
    .with({ groupIndex }, (held) => ({ state: held }))
    .otherwise(() => ({
      state: { kind: 'holding', groupIndex, at: now, lastPainted },
    }));
}
