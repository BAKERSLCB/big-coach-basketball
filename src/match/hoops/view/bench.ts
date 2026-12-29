// src/match/hoops/view/bench.ts — the ten men who are off the court: five a side, each in his
// own seat, up when he is sent for, waiting at the scorer's table, and walked back to the
// seat of the man who came on for him. A seat belongs to whoever the substitutions so far
// leave in it, read off the match's own events, so a seek lands on the same bench as playing
// there. Pure and Phaser-free. It only reads the match.
import { TICK_S } from '../../core/engine';
import type { Side } from '../court';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';
import { ANIM, cycleFrame, faceToward, type Moments } from './anim';
import { BENCH, seatAt, type TableWalk, type Walk } from './tableWalk';
import { reactionAt, settled, type Reaction } from './atmosphere';
import { FRAMES, type HooperPicture } from './art/hooper/picture';
import { courtToWorld, headingToScreen, type Point } from './layout';

export { BENCH, seatAt } from './tableWalk';

/** Keep looking down the aisle through short stops and sidesteps around a teammate. */
export function walkPose(f: HooperPicture, trip: Walk, tired: boolean, time: number): void {
  // Hold this stride through a one- or two-tick jam in the aisle. The
  // stride follows distance, so the feet stay planted while he waits.
  const moving = trip.lastStep !== undefined && time - trip.lastStep < 3;
  const arrived = !trip.via.length && trip.kind !== 'on';
  if (arrived || !moving) {
    f.anim = tired ? 'spent' : 'idle';
    f.frame = Math.floor(time * TICK_S * ANIM.breathe) % FRAMES.idle;
    f.view = trip.kind === 'off' ? 'front' : 'back';
    f.left = false;
    if (arrived) return;
  } else {
    f.anim = tired ? 'trudge' : 'run';
    f.frame = cycleFrame(f.anim, trip.gone / ANIM.strideM);
  }
  const aim = headingToScreen(trip.aim.x, trip.aim.y);
  f.view = 'front';
  f.left = aim.x < 0;
  faceToward(aim.x, aim.y, f);
}

/** One seat of the ten, and the man it belongs to. */
export interface Sitter {
  side: Side;
  /** His id among the twenty. */
  man: number;
  /** In his seat, on his way to the table or waiting there, or on his way back from it. */
  doing: 'sat' | 'up' | 'back';
  /** The floor under him, world px. */
  x: number;
  ground: number;
  picture: HooperPicture;
}

export class BenchView {
  /** Home's five seats, then away's. */
  readonly seats: Sitter[];
  reaction: Reaction | null = null;
  reducedMotion = false;
  private readonly ready: Sitter[] = [];
  private readonly pt: Point = { x: 0, y: 0 };

  constructor(private readonly table: TableWalk, s: HoopsSnapshot) {
    this.seats = table.frame(s).seats.map((man, i): Sitter => ({
      side: i < BENCH.seats ? 'home' : 'away', man, doing: 'sat', x: 0, ground: 0,
      picture: { anim: 'seat', frame: 0, view: 'back', left: false, moving: false, ball: false },
    }));
  }

  update(now: HoopsSnapshot, time: number, history: readonly HoopsEvent[], moments: Moments): void {
    const { seats, walks } = this.table.frame(now);
    this.seats.forEach((t, i) => {
      t.man = seats[i]!;
      const job = walks.get(t.man)?.kind;
      t.doing = job === 'up' || job === 'back' ? job : 'sat';
    });
    this.reaction = reactionAt(now, time, history, moments);
    // Decide the order after everyone called to the table has left his seat.
    const r = this.reaction;
    this.ready.length = 0;
    if (r) {
      for (const t of this.seats) {
        const m = now.men[t.man];
        if (t.side === r.side && t.doing === 'sat' && m && !m.out && !m.hurt) this.ready.push(t);
      }
      const distance = (t: Sitter): number => Math.abs(seatAt(t.side, this.seats.indexOf(t) % BENCH.seats).x - r.x);
      this.ready.sort((a, b) => distance(a) - distance(b));
    }
    this.seats.forEach((t, i) => this.show(t, i % BENCH.seats, now, time, this.ready.indexOf(t)));
  }

  private show(t: Sitter, chair: number, now: HoopsSnapshot, time: number, rank: number): void {
    const f = t.picture;
    const trip = this.table.walk(now, time, t.man);
    const p = trip?.at ?? seatAt(t.side, chair);
    courtToWorld(p.x, p.y, 0, this.pt);
    t.x = this.pt.x;
    t.ground = this.pt.y;
    const man = now.men[t.man];
    const spent = !!man && man.legs < ANIM.tired;
    const slow = (fps: number, n: number): number => Math.floor(time * TICK_S * fps + t.man * 2.7) % n;
    f.response = undefined;
    f.exit = undefined;
    f.exitStep = undefined;
    f.view = 'back';
    f.left = false;
    if (!trip) {
      const r = this.reaction;
      const still = r && settled(r, this.reducedMotion);
      // A thief can cross between seats on the break. His nearest neighbour
      // joins on the next tick and the rest a tick later.
      const delay = r?.kind === 'steal' ? TICK_S * Math.min(rank, 2) : rank === 0 ? 0 : 0.08 + rank * 0.045;
      const since = r ? r.age - delay : -1;
      f.anim = 'seat';
      f.frame = (spent || man?.out || man?.hurt ? 2 : 0) + (this.reducedMotion ? 0 : slow(ANIM.breathe / 2, 2));
      if (!r || rank < 0 || (!still && since < 0)) return;
      if (r.kind === 'basket' || r.kind === 'block') {
        if (rank === 0) {
          f.anim = 'idle';
          f.frame = 0;
        }
        return;
      }
      f.anim = 'celebrate';
      const elapsed = r.kind === 'steal' ? r.age : since;
      if (r.kind === 'win' || now.exhibition || now.reel) {
        f.frame = still ? 2 : Math.floor(elapsed * ANIM.party) % FRAMES.celebrate;
        return;
      }
      // One personal response to the play, then settle instead of repeating.
      f.frame = still ? 3 : Math.min(FRAMES.celebrate - 1, Math.floor(elapsed * ANIM.party));
      f.response = { kind: 'support', beat: f.frame, tired: spent };
      return;
    }
    walkPose(f, trip, spent || !!man?.hurt || !!trip.disqualified, time);
    if (trip.kind !== 'back' || this.reducedMotion || man?.hurt) return;
    const age = (time - trip.since) * TICK_S;
    if (trip.disqualified) {
      // Let the replacement pass before the palms open.
      f.exit = age < 0.48 ? 'glance' : age < 0.95 ? 'appeal' : age < 1.25 ? 'drop' : undefined;
      if (f.exit === 'appeal' || f.exit === 'drop') {
        const elapsed = age - (f.exit === 'appeal' ? 0.48 : 0.95);
        const step = 1 + Math.floor(elapsed / TICK_S);
        if (step < 4) f.exitStep = step;
      }
    } else if (age < 0.32) f.exit = 'breath';
  }
}
