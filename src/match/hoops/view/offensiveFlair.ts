// Presentation only. Use the approach to the move, never the result of a shot.
import { TICK_S } from '../../core/engine';
import { dist, type Vec } from '../../core/vec';
import { hoopOf } from '../court';
import { HOOPS } from '../knobs';
import type { HoopsEvent, HoopsSnapshot, ShotTakeoff } from '../snapshot';
import { dunks, faceToward, gathersAtRim, type Facing } from './anim';
import type { Hooper } from './art/hooper/body';
import type { HooperPicture } from './art/hooper/picture';
import { PRESSURE_M } from './dribble';
import { courtToWorld } from './layout';

export interface DriveMove {
  kind: 'breaker' | 'spinMove';
  by: number;
  at: Vec;
  face: Facing;
  /** Screen side of the protected hand at entry. */
  left: boolean;
  cycle: number;
}

/** One complete bounce off the revealed first step. Leave a short or crowded
 * lane to the normal live handle. A turn needs a little more room than a fake. */
export function driveMove(s: HoopsSnapshot, time: number, cast: readonly Hooper[]): DriveMove | undefined {
  const r = s.recovery;
  const a = r?.approach;
  const b = s.ball;
  if (!r || !a || b.kind !== 'held' || !b.dribbling || s.phase !== 'half-court') return;
  const driver = s.players[b.by]!;
  const man = s.men[driver.man]!;
  if (man.id !== a.man || driver.job !== 'drive' || s.players[r.defender]!.job !== 'guard') return;
  const handle = cast[man.id]!.look.motion?.handle;
  const kind = handle === 'low' ? 'breaker' : handle === 'hang' ? 'spinMove' : undefined;
  if (!kind || dist(a.mark, a.at) > PRESSURE_M) return;
  const duration = kind === 'spinMove' ? 0.6 : 0.45;
  const cycle = (time - r.start) * TICK_S / duration;
  if (cycle < 0 || cycle >= 1) return;
  // Recover the visible time at the first step. A late-clock shot can cut
  // the move short even when there is plenty of space to the hoop.
  const clock = (s.clock.shot ?? s.clock.game) + (s.tick - r.start) * TICK_S;
  if (clock < HOOPS.decide.forceAt + duration) return;
  const hoop = hoopOf(man.side);
  if (dist(hoop, a.at) < (kind === 'spinMove' ? 4.8 : 4.4) || a.room < 4 * HOOPS.move.bodyRadius) return;
  const line = courtToWorld(hoop.x - a.at.x, hoop.y - a.at.y);
  const face = faceToward(line.x, line.y, { view: 'front', left: line.x < 0 });
  const mark = courtToWorld(a.mark.x - a.at.x, a.mark.y - a.at.y);
  const left = Math.abs(mark.x) < 1 ? face.left : mark.x > 0;
  return { kind, by: b.by, at: a.at, face, left, cycle };
}

/** Read only the drive into this gather. A kick-out and return pass belong
 * to another play, even when the same player ends up with the ball. */
function lastDrive(t: ShotTakeoff, man: number, history: readonly HoopsEvent[]): HoopsEvent | undefined {
  for (let j = history.length - 1; j >= 0; j--) {
    const e = history[j]!;
    if (e.tick > t.start) continue;
    if ((t.start - e.tick) * TICK_S > HOOPS.drive.finishBy) break;
    if (e.kind === 'drive') return e.player === t.id && e.man === man ? e : undefined;
    if (e.kind === 'pass' || e.kind === 'possession' || e.kind === 'post' || e.kind === 'rebound') break;
  }
  return;
}

/** The shot still uses its own reel and last grip. Never borrow a lob,
 * exhibition or free throw, or ask for two steps on a shortened gather. */
export function shotMove(s: HoopsSnapshot, history: readonly HoopsEvent[], h: Hooper, p: HooperPicture): HooperPicture['flair'] {
  const t = s.takeoff;
  if (!t || t.lob || s.exhibition || p.frame >= 7 || (p.anim !== 'jumpShot' && p.anim !== 'layup')) return;
  // Follow the original gather even if contact takes him out of dunk range.
  const rim = gathersAtRim(t, t.speed);
  if ((p.anim === 'layup') !== rim || (rim && dunks(s, t.id, false))) return;
  const gather = s.challenge ? (s.challenge.release - t.start) * TICK_S : HOOPS.shot.gather;
  if (gather < 0.3 || t.speed < 1.5) return;
  const hoop = hoopOf(t.side);
  const d = dist(t.at, hoop);
  if ((hoop.x - t.at.x) * t.heading.x + (hoop.y - t.at.y) * t.heading.y < d * 0.7) return;
  const man = s.men[s.players[t.id]!.man]!;
  const drive = lastDrive(t, man.id, history);
  if (!drive) return;
  if (p.anim === 'jumpShot') {
    const pullUp = drive.detail === 'pull-up' && drive.tick === t.start;
    if (pullUp && d >= 4.5 && p.frame < 4) return 'stepBack';
    if (d <= 4.25 && t.speed >= 2.3 && (drive.detail === 'blow-by' || pullUp)) return 'floater';
  }
  if (p.anim === 'layup' && drive.detail === 'blow-by' && (t.start - drive.tick) * TICK_S >= 0.5
      && d <= 2.25 && t.speed >= 2.5 && h.look.motion?.handle === 'low') return 'scoop';
  return;
}

/** Keep a planted shoe on its court spot while the body moves over it.
 * Quantise to half a world pixel so fractional seeks share cached frames. */
export function plantFrom(at: Vec, x: number, ground: number, left: boolean): NonNullable<HooperPicture['plant']> {
  const origin = courtToWorld(at.x, at.y);
  return { x: (left ? -2 : 2) * Math.round((origin.x - x) * 2), y: 2 * Math.round((origin.y - ground) * 2) };
}
