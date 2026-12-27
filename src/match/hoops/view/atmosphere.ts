// One read of what the arena has actually seen. No timers, match inputs or
// remembered outcomes. A cut can land anywhere between the block and pickup.
import { TICK_S } from '../../core/engine';
import { hoopOf, otherSide, type Side } from '../court';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';
import { ANIM, blockContact, crowdMood, type Moments } from './anim';
import { MOMENT } from './moment';
import { isDunkMake } from './show/styles';

export interface Reaction {
  kind: 'basket' | 'big' | 'level' | 'lead' | 'steal' | 'block' | 'stop' | 'win';
  side: Side;
  /** Court metres along the sideline. */
  x: number;
  /** Seconds of match time since the event became visible. */
  age: number;
}

/** At full time the match clock stops. Show the settled pose then, and
 * for reduced motion, without a delayed wave or any looping movement. */
export const settled = (r: Reaction, reduced: boolean): boolean => reduced || r.kind === 'win';

/** The three beats after the nearest reserve and then his teammates. */
export function standBeat(r: Reaction, reduced: boolean): number {
  if (settled(r, reduced)) return 3;
  if (r.kind === 'block') return r.age >= 0.15 ? 1 : 0;
  return r.age < 0.34 ? 0 : r.age < 0.43 ? 1 : r.age < 0.53 ? 2 : 3;
}

/** The snapshot on screen supplies the score. The history can be a tick ahead. */
export function reactionAt(s: HoopsSnapshot, time: number, history: readonly HoopsEvent[], moments: Moments): Reaction | null {
  if (s.phase === 'over') {
    if (s.score.home === s.score.away) return null;
    const side = s.score.home > s.score.away ? 'home' : 'away';
    return { kind: 'win', side, x: hoopOf(side).x, age: 0 };
  }
  // A contest or a standalone stage may have moments but no match log.
  if (!history.length) {
    const { mood } = crowdMood(s, moments, time);
    if (mood === 'calm') return null;
    const made = (time - moments.makeTick) * TICK_S;
    const age = made >= 0 && made < ANIM.cheerMake ? made : (time - moments.stealTick) * TICK_S;
    return { kind: 'big', side: mood, x: hoopOf(mood).x, age };
  }

  let pickup: HoopsEvent | undefined;
  let horn: number | undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i]!;
    if (e.tick > time) continue;
    const age = (time - e.tick) * TICK_S;
    if (age >= ANIM.cheerMake) break;
    const side = e.side;
    switch (e.kind) {
      case 'quarter-start':
      case 'timeout':
      case 'miss':
      case 'shot':
      case 'turnover':
        return null;
      case 'inbound':
        // Stay up through the pass. Let the new handler have the floor
        // on the catch, including when that touch restarts a stopped clock.
        if (s.phase !== 'inbound') return null;
        break;
      case 'quarter-end':
        horn = e.tick;
        break;
      case 'rebound':
        pickup = e;
        break;
      case 'block': {
        // A real swat earns a look, never possession. Do not read the chaser
        // of the loose ball. Only the rebound event tells us who kept it.
        // The bench needs a tick to react even when a last-tick label
        // has to share the instant of contact with the ball.
        const reveal = e.tick + blockContact(s, e.tick) / TICK_S + 1;
        if (horn !== undefined || time < reveal) return null;
        const shot = history[i - 1];
        const x = shot?.kind === 'shot' && shot.tick === e.tick && shot.at ? shot.at.x : hoopOf(otherSide(side)).x;
        if (!pickup) {
          const since = (time - reveal) * TICK_S;
          return since < 0.48 ? { kind: 'block', side, x, age: since } : null;
        }
        const since = (time - pickup.tick) * TICK_S;
        return pickup.side === side && since < ANIM.cheerSteal ? { kind: 'stop', side, x, age: since } : null;
      }
      case 'steal': {
        if (horn !== undefined || pickup || age >= ANIM.cheerSteal) return null;
        const thief = e.player !== undefined ? s.players[e.player] : undefined;
        return { kind: 'steal', side, x: e.at?.x ?? thief?.at.x ?? s.ballAt.x, age };
      }
      case 'make': {
        if (pickup || (horn !== undefined && horn !== e.tick)) return null;
        if (s.exhibition) return { kind: 'big', side, x: hoopOf(side).x, age };
        const gap = s.score[side] - s.score[otherSide(side)];
        // Use the time at the basket. The clock can keep running for the
        // inbound and cross into the last minute long after the crowd sat down.
        const left = s.clock.game + (s.clock.running ? (s.tick - e.tick) * TICK_S : 0);
        const last = s.clock.quarter >= s.clock.quarters && left <= MOMENT.last + 1e-6;
        const big = e.points === 3 || e.fouled || isDunkMake(e, s) || e.tick === horn;
        const kind = last && gap > 0 && gap <= (e.points ?? 2) ? 'lead'
          : last && gap === 0 ? 'level' : big ? 'big' : 'basket';
        if (kind === 'basket' && age >= 0.9) return null;
        return { kind, side, x: e.at?.x ?? hoopOf(side).x, age };
      }
    }
  }
  return null;
}
