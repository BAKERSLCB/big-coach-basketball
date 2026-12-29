// src/match/hoops/view/show/choreo.ts — a dunk from take-off to strut: how high he is, how
// far over to the ring, which way round and which way up, picture by picture. The flight
// is told in shares of itself (0 as he leaves the floor, 1 as the sim scores it), what
// comes after in seconds since. `paceOf` says how slowly the match should be played
// through it, and `focusOf` how far the camera leans in. Pure, and it only moves the
// picture: the sim's shot takes as long as it ever did.
import { FRAMES, type HooperPicture, type HoopsAnim, type View } from '../art/hooper/picture';
import { STYLES, type DunkStyle } from './styles';

/** Seconds of match time after the basket, and metres. */
export const SHOW = {
  /** He hangs off the ring until `hang`, is on the floor at `land`, up at `up`, struts until `strut` and has caught up with the play by `back`. */
  hang: 0.5,
  land: 0.66,
  up: 0.82,
  strut: 1.75,
  back: 2.2,
  strutFps: 6,
  /** How high a man gets for a lob, and from where in the pass he is on his way up. */
  lob: 4.5,
  lobFrom: 0.45,
  /** The catch comes this far through a lob's flight, and he has come this far over to the ring by then. */
  lobCaught: 0.42,
  lobOver: 0.35,
  /** The arc of a lob over a straight line, metres. */
  lobArc: 1.6,
  /** He is at the top by `top` of the flight, over the ring by `over`, and comes down on it from `slam`. */
  top: 0.34,
  over: 0.92,
  slam: 0.74,
  /** Degrees he leans back on the way up, and into it on the way down. */
  leanBack: 14,
  leanIn: 12,
  /** The man underneath: in the air until `beaten` of the flight, then ducking; on his backside for `floored` s, and back with the play by `mended`. */
  beaten: 0.34,
  floored: 0.85,
  mended: 1.25,
  /** And pushed this far, metres. */
  shove: 0.7,
  /** A dunk that comes off the ring: he drops off it by `drop`, sits there until `sat`, is up with his hands on his knees until `rueful`, and gone by `slunk`. */
  drop: 0.34,
  sat: 1.15,
  rueful: 1.9,
  slunk: 2.2,
  /** The slowest the match is played as he hangs in the air, by how big a moment it is; through the catch of a lob; and on the ring. */
  slow: [0.42, 0.34, 0.28],
  slowLob: 0.5,
  slowRing: 0.55,
} as const;

/** In a match he comes straight down, acknowledges the feed, then
 * turns to defend. The contest and named reel keep their full routine. */
export const FINISH = { hang: 0.24, land: 0.42, up: 0.56, strut: 0.8, back: 1.18 } as const;

/** Where a show has got to. */
export interface Show {
  /** Going up for a lob, gathering it in the air, on the way to the ring, after the basket, or after it came off the ring instead. */
  part: 'lob' | 'catch' | 'air' | 'after' | 'flop';
  who: number;
  /** A live landing without a whistle. */
  quick?: true;
  style: DunkStyle;
  oop: boolean;
  /** Through the flight, 0..1 (1 once it is in), and seconds since the basket (negative before it). */
  a: number;
  s: number;
}

/** What the choreography sets of a picture. */
export interface Move {
  anim: HoopsAnim;
  frame: number;
  lift: number;
  toRim: number;
  /** How far down onto the ring he has come, 0..1. */
  slam: number;
  /** Sixths of a turn on his axis, and degrees head over heels. */
  yaw: number;
  roll: number;
  /** Turned this way whatever he is doing. */
  view: View | null;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};

/** The way he has turned by `a` of the flight. */
export function yawAt(style: DunkStyle, a: number, oop = false): number {
  return Math.round(turnAt(style, a, oop));
}

/** Keep the part of a turn between two of the six drawings for the hands. */
export function turnAt(style: DunkStyle, a: number, oop: boolean): number {
  const spec = STYLES[style];
  return spec.yaw ? spec.yaw * smooth(turned(style, a, oop)) : 0;
}
function turned(style: DunkStyle, a: number, oop: boolean): number {
  const [from, to] = STYLES[style].turn ?? [0, 1];
  // Off a lob there is no turning until he has it.
  const [f, t] = oop ? [Math.max(from, SHOW.lobCaught + 0.02), Math.max(to, 0.72)] : [from, to];
  return clamp01((a - f) / (t - f));
}

/**
 * A guard comes up out of a layup, a big out of two hands and a lob is
 * caught high. Start with that exact drawing. Then move the wrists and
 * ball together between grips, finishing the swing before the rim.
 */
export function dunkGrip(show: Show, gather: 'dunk' | 'jumpShot' | 'layup'): HooperPicture['grip'] {
  const { a, oop, style } = show;
  const spec = STYLES[style];
  const initial = oop ? SHOW.lobCaught : 0;
  let from: HoopsAnim = oop ? 'lob' : gather;
  let frame = oop ? 3 : gather === 'dunk' ? 2 : 4;
  let start = initial;
  let end = 0.96;
  let current = 0;
  for (const [at, f] of spec.reel) {
    if (at > a) { end = at; break; }
    if (at > initial) {
      from = spec.anim;
      frame = current;
      start = at;
    }
    current = oop && style === 'reverse' ? Math.max(2, f) : f;
  }
  const span = Math.min(end - start, start === initial ? 0.14 : 0.12);
  // Don't shorten a lob catch when a windmill's next pose is close.
  if (oop && a < initial + 0.1) return { from: 'lob', frame: 3, step: Math.floor(6 * (a - initial) / 0.1) };
  const step = Math.round(6 * clamp01((a - start) / span));
  if (step === 6 || (from === spec.anim && current === frame)) return;
  return { from, frame, step };
}

/** In the air with it, `a` of the way, having left the floor at `from` metres. */
export function inFlight(style: DunkStyle, a: number, from: number, oop: boolean, out: Move, live = false): void {
  const spec = STYLES[style];
  out.anim = spec.anim;
  out.frame = 0;
  for (const [at, frame] of spec.reel) if (a >= at) out.frame = frame;
  // A lob arrives overhead. In a reverse he has already cleared the
  // waist-high gather by then, or the ball jumps down and straight back up.
  if (oop && style === 'reverse') out.frame = Math.max(2, out.frame);
  const start = oop ? SHOW.lob : from;
  const rise = oop ? smooth((a - SHOW.lobCaught) / 0.25) : 1 - (1 - clamp01(a / SHOW.top)) ** 2.4;
  // He never quite stops going up until he comes down.
  const still = smooth((a - 0.2) / (SHOW.slam - 0.2));
  // At full match speed a regular jump should peak near the backboard.
  // Leave room for the legs on a trick and keep a lob at its catch height.
  const apex = live && !oop ? spec.apex - (spec.big === 3 ? 1 : 1.6) : spec.apex;
  out.lift = start + (apex - start) * rise * (0.88 + 0.12 * still);
  out.toRim = oop ? SHOW.lobOver + (1 - SHOW.lobOver) * smooth((a - SHOW.lobCaught) / (SHOW.over - SHOW.lobCaught)) : smooth(a / SHOW.over);
  // Release a little earlier into the descent. At match speed the hand
  // must already be near the rim before the final 50 ms of the flight.
  out.slam = live ? smooth((a - 0.61) / 0.35) : clamp01((a - SHOW.slam) / (0.965 - SHOW.slam)) ** 1.8;
  out.yaw = yawAt(style, a, oop);
  // Head over heels, or only leaning back as he goes up and into it as he comes down.
  if (spec.roll) out.roll = (360 * spec.roll * smooth(turned(style, a, oop))) % 360;
  else out.roll = a > 0.95 ? 0 : -SHOW.leanBack * smooth(a / 0.3) + (SHOW.leanBack + SHOW.leanIn) * smooth((a - 0.3) / 0.5) - SHOW.leanIn * smooth((a - 0.86) / 0.09);
}

/** On the ring, off it, and what he has to say about it, `s` seconds after. `cycle` is his running, for the way back. */
export function afterwards(style: DunkStyle, oop: boolean, s: number, tick: number, cycle: number, out: Move, quick?: 'nod' | 'run'): void {
  const { hang, land, up, strut, back } = quick ? FINISH : SHOW;
  const spec = STYLES[style];
  out.toRim = 1;
  out.anim = 'dunkHang';
  if (s < hang) {
    const swing = s / hang;
    out.frame = swing < 0.12 ? 0 : swing < 0.4 ? 1 : swing < 0.54 ? 2 : swing < 0.84 ? 3 : 4;
    out.slam = 1;
    out.yaw = yawAt(style, 1, oop) % 6;
    // Take the ring in the reverse grip. Turn one drawing at a time as
    // the legs swing round, finishing before the hands let go.
    if (spec.yaw === 3) out.yaw = swing < 0.5 ? 3 : swing < 0.64 ? 2 : swing < 0.78 ? 1 : 0;
    return;
  }
  out.slam = 1 - clamp01((s - hang) / (land - hang)) ** 2;
  if (s < up) {
    out.frame = s < land ? 5 : s < (land + up) / 2 + 0.02 ? 6 : 7;
    return;
  }
  if (quick === 'nod' && s < strut) {
    out.anim = 'nod';
    out.frame = Math.floor((s - up) * FRAMES.nod / (strut - up));
    return;
  }
  if (!quick && s < strut) {
    // To the camera. Off a lob he points out the man who threw it.
    const act = oop ? 2 : [0, 1, 3][tick % 3]!;
    out.anim = 'swagger';
    out.frame = act * 2 + (Math.floor((s - SHOW.up) * SHOW.strutFps) % 2);
    out.view = 'front';
    return;
  }
  out.anim = 'run';
  out.frame = Math.floor((cycle - Math.floor(cycle)) * FRAMES.run) % FRAMES.run;
  // From the plant, ease his feet back to his real position as he turns.
  const turn = quick === 'run' ? up : strut;
  out.toRim = 1 - smooth((s - turn) / (back - turn));
}

/** Off the ring without it, `s` seconds after: down on his backside, up again, and nothing to say about it. */
export function flopped(s: number, out: Move): void {
  out.toRim = 1 - smooth((s - SHOW.rueful) / (SHOW.slunk - SHOW.rueful));
  out.slam = 1 - clamp01(s / SHOW.drop) ** 2;
  if (s < SHOW.sat) {
    out.anim = 'floored';
    out.frame = s < SHOW.drop ? 0 : s > SHOW.sat - 0.16 ? 3 : 1 + (Math.floor(s * 5) % 2);
    return;
  }
  out.anim = 'spent';
  out.frame = Math.floor(s * 2.6) % FRAMES.spent;
  out.view = 'front';
}

/** Up from 0 at `a` to 1 at `b`, held to `c`, and back to 0 at `d`. */
const hill = (v: number, a: number, b: number, c: number, d: number): number => smooth((v - a) / (b - a)) * (1 - smooth((v - c) / (d - c)));

/** How fast to play the match through a show, 0..1 of real time. */
export function paceOf(w: Show): number {
  const big = STYLES[w.style].big;
  if (w.part === 'flop') return 1;
  if (w.part === 'after') return SHOW.slowRing + (1 - SHOW.slowRing) * smooth((w.s - 0.25) / 0.25);
  if (w.part === 'catch') return SHOW.slowLob;
  if (w.part === 'lob') return 1 - (1 - SHOW.slowLob) * smooth((w.a - 0.7) / 0.3);
  const slow = SHOW.slow[big - 1]!;
  const h = w.oop ? 1 - smooth((w.a - 0.4) / 0.2) : hill(w.a, 0.2, 0.34, 0.66, 0.76);
  return 1 - (1 - slow) * h;
}

/** How far the camera leans in on it, 0..1. */
export function focusOf(w: Show): number {
  if (w.part === 'flop') return w.s < 0.2 ? 1 : 0;
  if (w.part === 'after') return w.s < SHOW.hang + 0.1 ? 1 : 0;
  if (w.part === 'lob') return w.a > 0.6 ? 0.6 : 0;
  return 1;
}

/** How far the ring is bent down, metres, `s` seconds after: under his weight, then springing. */
export function ringBend(s: number, hang: number = SHOW.hang, calm = false): number {
  if (s < 0 || s > 1.4) return 0;
  if (calm) return s < hang ? 0.2 : 0;
  if (s < hang) return 0.2 + 0.1 * Math.exp(-s * 14) * Math.cos(s * 60);
  const t = s - hang;
  return 0.2 * Math.exp(-t * 6) * Math.cos(t * 38);
}
