// src/match/hoops/view/art/crowd.ts — the people round the court. The crowd is the rugby
// match's own (art/match/crowd.ts: the same faces, shirts, poses and fidgets, dyed in the
// two sides' colours), seated on the arena's stands and terraces. The benches are its
// benches too, empty: the men on them are the match's own (bench.ts). Each coach has room
// to stand in the middle of his bench.
//
// Who sits where, and what they wear, comes from fixed noise, and a pose is a function of
// the seat, the mood and the match's own clock: the same crowd every time, after a seek too.
// Pure: buffers and numbers, no Phaser.
import { noise2, type PixelBuffer } from '../../../../art/pixel';
import { paintBench, drawSeatedPlayer } from '../../../../art/match/bench';
import { CAST, crowdPose, crowdShirts, flipForSeat, memberForSeat, POSE_FRAME, POSE_LIFT, shirtSide, type CrowdFrame, type CrowdMood } from '../../../../art/match/crowd';
import { buildKit, type Kit } from '../../../../art/match/kit';
import { appearanceFor } from '../../../../art/prototype/player';
import type { Side } from '../../court';
import { HOOPS } from '../../knobs';
import { settled, standBeat, type Reaction } from '../atmosphere';
import { BENCH, seatAt } from '../bench';
import { courtToWorld } from '../layout';
import { arenaSeats, TABLE_OUT, type ArenaSeat } from './arena';
import { paintCoach } from './coach';
import { HOUSE, type Venue } from './hall';
import { standArt } from './supporters';
import { KIT_BASE } from './look';

export type Mood = 'calm' | Side;

/** A side's colours as the rugby art wears them (a jersey in place of a singlet: warm-ups, in the stands and on the bench). */
export function warmUps(side: Side): Kit {
  return buildKit(KIT_BASE[side].jersey, KIT_BASE[side].trim, 'plain');
}

// ── The stands ───────────────────────────────────────────────────────────────

/** The shirts in the stands, for buildCrowdAtlas. */
export const standShirts = (): number[] => crowdShirts(warmUps('home'), warmUps('away'));

export interface Fan extends ArenaSeat {
  /** His place in the crowd atlas's cast, whether he is drawn mirrored, and who he is here for. */
  member: number;
  flip: boolean;
  side: Side | null;
}

const members = (side: Side | null): number[] => CAST.flatMap((m, i) => shirtSide(m.shirt) === side ? [i] : []);
const section = { home: members('home'), away: members('away'), plain: members(null) };

function ticket(s: ArenaSeat, neutral: boolean): number {
  if (s.bay === 'mixed' && !neutral) return memberForSeat(s);
  // Keep the shirt independent of the time this person stands up. At a
  // neutral fixture the two teams have the same share of the mixed stand.
  const id = Math.floor(s.r * 1e6);
  const r = noise2(id, 3, 57);
  const group = s.bay === 'mixed' ? r < 0.38 ? 'home' : r < 0.76 ? 'away' : 'plain' : s.bay;
  const cast = section[group];
  return cast[Math.floor(noise2(id, 5, 17) * cast.length)]!;
}

/** Everyone in the stands, farthest up the screen first. */
export function crowd(venue: Venue = HOUSE): Fan[] {
  return arenaSeats(venue).map((s) => {
    const member = ticket(s, !!venue.neutral);
    return { ...s, member, flip: flipForSeat(s), side: shirtSide(CAST[member]!.shirt) };
  });
}

/** Crowd ticks to a second of the match (the rugby crowd's own beat). */
export const CROWD_HZ = 4.5;

/** What the stands feel: the side that just scored (or stole it, or won) up and cheering, the other's heads in hands, or everyone sitting. */
export const FEEL: Readonly<Record<Mood, CrowdMood>> = {
  calm: { home: 0, away: 0 },
  home: { home: 0.9, away: 0, groan: { home: 0, away: 0.45 } },
  away: { home: 0, away: 0.9, groan: { home: 0.45, away: 0 } },
};

/** A fan's frame in the atlas and how many world px he is off his seat, on crowd tick `tick`. Writes into `out`. */
export function fanPose(fan: Pick<Fan, 'r' | 'side'>, tick: number, mood: Mood, out: { frame: CrowdFrame; lift: number }, r?: Reaction | null, reduced = false): { frame: CrowdFrame; lift: number } {
  out.frame = 0;
  out.lift = 0;
  if (r) {
    if (standBeat(r, reduced) <= Math.floor(fan.r * 3)) return out;
    if (r.kind === 'block') {
      if (fan.side === r.side) out.frame = 4; // Look up. The ball is still loose.
      return out;
    }
    if (r.kind === 'basket') {
      if (fan.side === r.side && fan.r < 0.56) out.frame = 5;
      return out;
    }
    if (fan.side !== r.side) {
      if (fan.side && (r.kind === 'lead' || r.kind === 'win') && fan.r < 0.55) out.frame = 3;
      return out;
    }
    if (settled(r, reduced)) {
      out.frame = fan.r < 0.67 ? 1 : 2;
      return out;
    }
  } else if (reduced) return out;
  const pose = crowdPose(fan.r, fan.side, tick, FEEL[mood]);
  out.frame = POSE_FRAME[pose];
  out.lift = POSE_LIFT[pose];
  return out;
}

// ── Beyond the near sideline ─────────────────────────────────────────────────

/** Something (or somebody) beyond the near sideline: in front of every player, too low to hide one. */
export interface Courtside {
  name: string;
  buf: PixelBuffer;
  /** The stand is behind the play. Moving pictures are painted just once. */
  stand?: true;
  /** The coach uses the same two texels per world pixel as the players. */
  scale?: number;
  poses?: readonly PixelBuffer[];
  pose?: (r: Reaction | null, reduced: boolean) => number;
  /** Its top-left in the world. */
  x: number;
  y: number;
}

/** A side's bench beyond the near sideline, at the end it defends, empty (bench.ts seats the men behind it), with the coach between seats two and three. */
function bench(side: Side, venue: Venue): Courtside[] {
  const places = Array.from({ length: BENCH.seats }, (_, k) => {
    const s = seatAt(side, k);
    return courtToWorld(s.x, s.y);
  });
  const coach = paintCoach(side, venue);
  const x = Math.round((places[1]!.x + places[2]!.x) / 2);
  const y = Math.round((places[1]!.y + places[2]!.y) / 2);
  return [
    { name: `bench-${side}`, ...paintBench(places, places.map(() => null), warmUps(side)) },
    { name: `coach-${side}`, ...coach, x: x - coach.buf.w * coach.scale / 2, y: y - coach.buf.h * coach.scale },
  ];
}

/** Both benches with their coaches, and the three officials behind the scorer's table. */
export function paintCourtside(venue: Venue = HOUSE, fans: readonly Fan[] = []): Courtside[] {
  const { length, width } = HOOPS.court;
  const kit = buildKit(0x8c8a96, 0x2c2a33, 'plain');
  const places = [-1.6, 0, 1.6].map((o) => courtToWorld(length / 2 + o, width + TABLE_OUT + 1.5));
  const people = places.map((_, k) => drawSeatedPlayer(appearanceFor(`hoops-table-${k}`), kit));
  return [...bench('home', venue), { name: 'table', ...paintBench(places, people, kit) }, ...bench('away', venue), ...standArt(venue, fans)];
}
