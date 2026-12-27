// src/match/hoops/highlights/record.ts — a match played out with nobody watching, kept as
// what the highlights are picked from: every event, and the clock and the score as each
// one left them. It runs a sim of its own from the same seed, so the one on screen is
// not touched and will play the very same match.
import { MAX_MATCH_TICKS, type SimFactory } from '../../core/engine';
import type { Side } from '../court';
import type { Position } from '../sheets';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';

/** The clock and the score on a tick, once its events have happened. */
export interface Mark {
  tick: number;
  quarter: number;
  /** Seconds left in the quarter. */
  game: number;
  score: Record<Side, number>;
}

/** When the first trip affected by a live call or timeout ended. Only used when
 * recutting Highlights for a coach. Never added to the match history. */
interface CallTrip {
  side: Side;
  tick: number;
  until: number;
}

export interface MatchRecord {
  callTrips?: readonly CallTrip[];
  events: readonly HoopsEvent[];
  /** One for each tick an event names, in order. A coach's call names the tick it was made on, the one before the step that takes it. */
  marks: readonly Mark[];
  /** Quarters in the match, how many periods were played (more, with overtime), and the tick it ended on. */
  quarters: number;
  periods: number;
  ticks: number;
  /** Each of the twenty's position, by `man`. */
  pos: readonly Position[];
}

export function recordMatch(factory: SimFactory<HoopsSnapshot>, seed: number): MatchRecord {
  const sim = factory(seed);
  const events: HoopsEvent[] = [];
  const marks: Mark[] = [];
  const callTrips: CallTrip[] = [];
  const pending: Partial<Record<Side, { trip: CallTrip; left: number }>> = {};
  const huddles: CallTrip[] = [];
  let s = sim.snapshot();
  while (!sim.finished) {
    if (sim.tick >= MAX_MATCH_TICKS) throw new Error(`Match did not finish in ${MAX_MATCH_TICKS} ticks (seed ${seed})`);
    const before = s;
    sim.step();
    s = sim.snapshot();
    if (!s.events.length) continue;
    // The sim knows which possession actually counts. A coach can call
    // while the opponents have the ball, during a shot or at a break.
    // A timeout or a change of matchup does not spend a live call.
    for (const side of ['home', 'away'] as const) {
      const left = s.calls[side]?.active?.trips ?? 0;
      const p = pending[side];
      if (p && left < p.left) {
        p.trip.until = s.tick;
        delete pending[side];
      }
    }
    for (const e of s.events) {
      // The request may wait several possessions for a legal stoppage.
      // The next possession after the huddle ends its first play.
      if (e.kind === 'timeout') {
        const tick = before.calls[e.side]?.asked?.tick ?? e.tick - 1;
        const trip = { side: e.side, tick, until: Infinity };
        callTrips.push(trip);
        huddles.push(trip);
      }
      if (e.kind === 'possession' && huddles.length) {
        for (const trip of huddles) trip.until = e.tick;
        huddles.length = 0;
      }
      if (e.kind !== 'call' || e.detail === 'matchup') continue;
      const left = s.calls[e.side]?.active?.trips ?? 0;
      const trip = { side: e.side, tick: e.tick, until: left ? Infinity : s.tick };
      callTrips.push(trip);
      if (left) pending[e.side] = { trip, left };
    }
    events.push(...s.events);
    for (const { tick } of s.events) {
      if (marks.length && marks[marks.length - 1]!.tick >= tick) continue;
      marks.push({ tick, quarter: s.clock.quarter, game: s.clock.game, score: s.score });
    }
  }
  for (const trip of callTrips) trip.until = Math.min(trip.until, s.tick);
  return { events, marks, ...(callTrips.length ? { callTrips } : {}), quarters: s.clock.quarters, periods: s.clock.quarter, ticks: s.tick, pos: s.men.map((m) => m.pos) };
}
