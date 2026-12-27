// Picture only. Track on simulation ticks so a seek or skipped highlight sees the same pursuit.
import { dist, len, type Vec } from '../core/vec';
import { contestOf } from './contests';
import { attackDir, hoopOf, zoneOf } from './court';
import { HOOPS } from './knobs';
import { contesterOf, contesting } from './phases/shot';
import type { HoopsEvent, ShotChallenge, ShotTakeoff } from './snapshot';
import { ticks, type HoopsState, type Phase } from './state';

type Shot = Extract<Phase, { kind: 'shot' }>;

export class ShotChallenges {
  // The run into a gather, two gather lengths back. moveBodies replaces each position
  // every tick, so reusing these rows needs no extra vectors in an unwatched match.
  private readonly trail = Array.from({ length: 2 * ticks(HOOPS.shot.gather) }, (): Vec[] => []);
  private next = 0;
  private released: ShotChallenge | null = null;
  private approach: ShotTakeoff | undefined;

  takeoff(): ShotTakeoff | undefined {
    const a = this.approach;
    return a && { ...a, at: { ...a.at }, heading: { ...a.heading } };
  }

  track(st: HoopsState): void {
    const ph = st.phase, b = st.ball;
    // A defender can arrive or leave mid-gather. Keep the shooter's line
    // independently, from the lob pass or the start of his own gather.
    if (b.kind === 'pass' && b.lob && b.fate === 'complete') {
      if (b.t0 === st.tick) this.launch(st, b.receiver, b.t0 + b.ticks, true);
    } else if (ph.kind === 'shot') {
      if (ph.start === st.tick && !ph.oop) this.launch(st, ph.shooter, ph.start, false);
    } else if (ph.kind !== 'rebound' || ph.blocked === undefined) this.approach = undefined;

    const phase = ph.kind;
    if (phase === 'shot') return; // Hold the same run-up throughout the gather.
    if (phase !== 'fast-break' && phase !== 'half-court' && phase !== 'bring-up') {
      this.next = 0;
      return;
    }
    const row = this.trail[this.next++ % this.trail.length]!;
    for (const p of st.players) row[p.id] = p.body.pos;
  }

  private launch(st: HoopsState, id: number, start: number, lob: boolean): void {
    const { side, body } = st.players[id]!;
    this.approach = { id, side, start, lob, at: body.pos, heading: body.heading, speed: len(body.vel) };
  }

  /** Read the shot before bodies move to box out. A block has already replaced the shot with a loose ball. */
  release(st: HoopsState, shot: Shot): void {
    this.released = this.read(st, shot, st.events.find((e) => e.kind === 'shot'));
  }

  view(st: HoopsState): ShotChallenge | null | undefined {
    const ph = st.phase;
    if (ph.kind === 'free-throws') return null;
    if (ph.kind === 'shot' && st.ball.kind === 'held') return this.read(st, ph);
    if (ph.kind === 'shot' || (ph.kind === 'rebound' && ph.blocked !== undefined)) {
      return this.released && { ...this.released };
    }
    return undefined;
  }

  private read(st: HoopsState, shot: Shot, event?: HoopsEvent): ShotChallenge | null {
    const shooter = st.players[shot.shooter]!;
    const at = shooter.body.pos;
    const near = contesterOf(st, shooter, at);
    const pressure = event?.contest ?? contestOf(near && contesting(st, near.p, near.d));
    if (pressure === 'open') return null;
    const contact = event && st.events.find((e) => e.kind === 'block' || e.kind === 'foul');
    const defender = contact?.player ?? near?.p.id;
    if (defender === undefined) return null;
    const from = st.players[defender]!.body.pos;
    const rim = (event?.zone ?? zoneOf(at, attackDir(st.offence))) === 'rim';
    const kind = !rim ? 'close' : this.chasing(st, shot.shooter, defender) ? 'chase' : 'rim';
    return {
      defender, shooter: shot.shooter, kind, pressure, start: shot.start, release: shot.releaseAt,
      blocked: contact?.kind === 'block', dx: at.x - from.x, dy: at.y - from.y,
    };
  }

  /** Both ran to the basket. The defender came from behind, made up at least a body
   * radius and is still trailing. A waiting big or a defender sliding across isn't a chase. */
  private chasing(st: HoopsState, shooter: number, defender: number): boolean {
    if (this.next < this.trail.length) return false;
    const then = this.trail[this.next % this.trail.length]!;
    const a = then[shooter]!, b = then[defender]!;
    const gather = this.trail[(this.next - 1) % this.trail.length]!;
    const p = gather[shooter]!, q = gather[defender]!;
    const dir = attackDir(st.offence), hoop = hoopOf(st.offence);
    const radius = HOOPS.move.bodyRadius;
    return (a.x - b.x) * dir > radius && (p.x - q.x) * dir > radius
      && (st.players[shooter]!.body.pos.x - st.players[defender]!.body.pos.x) * dir > 0
      && dist(a, hoop) - dist(p, hoop) >= radius
      && dist(b, hoop) - dist(q, hoop) >= HOOPS.shot.near
      && dist(a, b) - dist(p, q) >= radius;
  }
}
