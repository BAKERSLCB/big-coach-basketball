// src/match/hoops/view/popups.ts — the short pop-up at the moments a coach must be able
// to follow (spec §10): a shot, a make, a miss, a block, a rebound, a steal, a turnover, a foul,
// a man fouled out, a change, a set play called, a trip to the line, each free throw and the tip, each naming the player.
// Pure: an event and the players in, a line out.
import { TICK_S } from '../../core/engine';
import { blockContact } from './anim';
import { disqualified } from './tableWalk';
import { PLAYS } from '../plays/book';
import type { HoopsEvent, HoopsPlayerView, HoopsSnapshot } from '../snapshot';

// The runner reports events up to a tick before their frame is drawn. A block
// is called at the contact, and everything else on its own tick.
export function popupTick(e: Pick<HoopsEvent, 'kind' | 'tick'>, blockHitTicks: number): number {
  if (e.kind !== 'block') return e.tick;
  // A last-tick swat has no spare frame after contact.
  return e.tick + blockHitTicks + (blockHitTicks <= 2 ? 0 : 1);
}

/** The latest tick the words can describe. The picture can lag the runner. */
export function publicThrough(s: HoopsSnapshot, time: number): number {
  if (s.finished) return s.tick;
  const b = s.ball;
  if (b.kind === 'loose' && s.challenge?.blocked && s.challenge.release === b.t0) {
    const at = popupTick({ kind: 'block', tick: b.t0 }, blockContact(s, b.t0) / TICK_S);
    if (time < at) return b.t0 - 1;
  }
  return Math.min(s.tick, Math.floor(time));
}

export interface Popup {
  text: string;
  /** The player it sits over. */
  player: number;
  /** For a substitution, follow the player by identity across the change. */
  anchor?: number;
  /** On a yellow tag, for a make or a steal. */
  big: boolean;
}

// At the handover the slot already belongs to the replacement. Keep the
// reason beside the outgoing shirt, even when the two names would not fit.
export function exchangeLabel(e: HoopsEvent, s: HoopsSnapshot): Popup | null {
  if (e.kind !== 'substitution' || e.player === undefined || e.off === undefined || e.call !== undefined) return null;
  const off = s.men[e.off];
  const on = s.players[e.player];
  if (!off || !on || on.man !== e.man) return null;
  const why = disqualified(e, s) ? 'FOULED OUT' : e.detail === 'hurt' && off.hurt ? 'HURT' : '';
  if (why) return { text: `#${off.num} ${why} · #${on.num} ON`, anchor: off.id, player: on.id, big: false };
  return { text: `ON: #${on.num}${on.name.length <= 18 ? ' ' + on.name : ''}`, anchor: on.man, player: on.id, big: false };
}

/** `dunk`: the shot going up, or the basket, is one. What there is to say goes up in bigger letters (view/show/fx.ts), `AND ONE!` with it (`dunkLine`). */
export function popupFor(e: HoopsEvent, players: readonly HoopsPlayerView[], dunk = false): Popup | null {
  if (e.player === undefined) return null;
  const p = players[e.player];
  if (!p) return null;
  if (e.call !== undefined) return e.call ? { text: e.call, player: p.id, big: e.kind === 'make' || e.flop === true } : null;
  const who = `#${p.num} ${p.name}`;
  switch (e.kind) {
    case 'shot':
      // A fouled shot's call is the whistle, over the man who fouled him.
      if (e.fouled || dunk) return null;
      return { text: `${who} SHOOTS`, player: p.id, big: false };
    case 'foul':
      // A charge is called as the turnover it is.
      return e.detail === 'charge' ? null : { text: `FOUL ${who}`, player: p.id, big: false };
    case 'foul-out':
      return { text: `FOULED OUT! ${who}`, player: p.id, big: true };
    case 'injury':
      return { text: `HURT: ${who}`, player: p.id, big: false };
    case 'substitution':
      return { text: `ON: ${who}`, player: p.id, big: false };
    case 'free-throws':
      // The one after a basket comes with AND ONE!, over the same man on the same tick: that is the call to read.
      if (e.shots === 1) return null;
      return { text: `${e.shots} FREE THROWS ${who}`, player: p.id, big: false };
    case 'make':
      if (e.free) return { text: `GOOD! ${e.free.n} OF ${e.free.of}`, player: p.id, big: true };
      if (dunk) return null;
      if (e.fouled) return { text: `AND ONE! ${who}`, player: p.id, big: true };
      return { text: e.points === 3 ? `THREE! ${who}` : `SCORES! ${who}`, player: p.id, big: true };
    case 'miss':
      if (e.free) return { text: `MISS ${e.free.n} OF ${e.free.of}`, player: p.id, big: false };
      // He is on his way to the line, and that is the pop-up.
      if (e.fouled) return null;
      return { text: `MISS ${who}`, player: p.id, big: false };
    case 'rebound':
      return { text: `REBOUND ${who}`, player: p.id, big: false };
    case 'tip-off':
      return { text: `TIP ${who}`, player: p.id, big: false };
    case 'block':
      return { text: `BLOCK! ${who}`, player: p.id, big: true };
    case 'play':
      // Called over the man it is for. Nothing more until it comes off: a shot or a dunk says the rest.
      return e.detail === 'start' && e.play ? { text: `${PLAYS[e.play].name.toUpperCase()}!`, player: p.id, big: false } : null;
    case 'steal':
      return { text: `STEAL! ${who}`, player: p.id, big: true };
    case 'turnover':
      // A stolen ball is called over the man who stole it.
      if (e.detail === 'shot-clock') return { text: 'SHOT CLOCK!', player: p.id, big: false };
      if (e.detail === 'charge') return { text: `CHARGE ${who}`, player: p.id, big: false };
      return e.detail === 'handling' ? { text: `LOSES IT ${who}`, player: p.id, big: false } : null;
    default:
      return null;
  }
}

/** Keep the full description in the log. In live play the release and an
 * ordinary miss are visible, and a dunk gets its own call. */
export function livePopup(e: HoopsEvent, players: readonly HoopsPlayerView[], dunk = false): Popup | null {
  if (e.call === undefined && !e.free) {
    if (e.kind === 'shot' || e.kind === 'miss' || e.kind === 'rebound') return null;
    if (e.kind === 'make' && !e.fouled && !dunk && e.player !== undefined) {
      const p = players[e.player];
      if (p) return { text: `#${p.num} ${p.name} +${e.points ?? 2}`, player: p.id, big: false };
    }
  }
  return popupFor(e, players, dunk);
}

/** The line under a dunk's word: whose it was, and that he goes to the line for one more if he was fouled on it. */
export function dunkLine(num: number, name: string, fouled: boolean): string {
  return `${fouled ? 'AND ONE! ' : ''}#${num} ${name}`;
}

type TimedCall = { kind: HoopsEvent['kind']; showAt: number };

function priority(kind: HoopsEvent['kind']): number {
  switch (kind) {
    case 'injury':
    case 'foul-out': return 4;
    case 'make':
    case 'steal':
    case 'block': return 3;
    case 'foul':
    case 'free-throws': return 2;
    case 'substitution': return 0;
    default: return 1;
  }
}

/** One overhead at a time. A later event takes the space when it becomes
 * visible, even at 4×. On the same beat, keep the reason for a substitution.
 * Losing a man is not cut short to say how many free throws came of it. */
export function takesCaption(old: TimedCall, next: TimedCall): boolean {
  if (old.kind === 'foul-out' && next.kind === 'free-throws') return false;
  return next.showAt > old.showAt || (next.showAt === old.showAt && priority(next.kind) >= priority(old.kind));
}
