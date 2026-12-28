// src/match/hoops/view/art/hall.ts — the home courts smaller than The Arena
// (docs/specs/basketball-grounds.md §1): the Tin Shed's iron walls and folding chairs, the
// School Gym's brick, high windows and benches, the Leisure Centre's cladding and canteen.
// arena.ts paints the picture and calls these for what differs. A venue is art only: it is
// handed to the scene, never to the match. Pure.
import { drawText, GLYPH_W } from '../../../../art/match/font';
import type { Canvas3D } from '../../../../art/match/iso3d';
import { luminance } from '../../../../art/match/kit';
import { mix, noise2, shade } from '../../../../art/pixel';
import type { CourtIdentity } from './crest';
import type { Side } from '../../court';
import { HOOPS } from '../../knobs';
import { TILES_PER_M } from '../layout';
import { apron, finishFloor } from './floorMarks';
import { CHALK, INK, KIT_BASE } from './look';

export type HallLevel = 0 | 1 | 2 | 3;
/** Where a match is played: the home court's level, 0 (Tin Shed) to 3 (The Arena), and the share of its seats taken, 0..1. */
export interface Venue {
  level: HallLevel;
  fill: number;
  /** Omitted on older fixtures. Neither a tight score nor a kit makes a rivalry. */
  neutral?: true;
  identity?: CourtIdentity;
  rivalry?: true;
  coaches?: Record<Side, { key: string; press: boolean }>;
  /** Signs put up by whoever pays for them, in capitals. They go up before the house's own. */
  signs?: readonly string[];
  /** Cups the home side has won: they stand in the far corner, as many as there is room for. */
  cups?: number;
}
/** The lab's: the full arena, one seat in ten empty. */
export const HOUSE: Venue = { level: 3, fill: 0.9 };

/** By level: rows beyond the far sideline (and round the far end, where there are `ends`), how far along they run, and rows on the near sides. */
export const HALLS: readonly { rows: number; ends: boolean; standTo: number; nearRows: number }[] = [
  { rows: 1, ends: false, standTo: 1, nearRows: 0 },
  { rows: 2, ends: false, standTo: 1, nearRows: 0 },
  { rows: 3, ends: true, standTo: 0.78, nearRows: 1 },
  { rows: 5, ends: true, standTo: 1, nearRows: 2 },
];
/** A chair's or a bench's seat over the floor, world px. */
export const SEAT_Z = 5;

/** Where the coloured sections meet the mixed seats on the far sideline. */
export const homeEnd = (): number => HOOPS.court.length * 0.3;
export const visitorsFrom = (): number => HOOPS.court.length * 0.62;

/** A painter in metres over Canvas3D's tiles. */
export const at = (x: number, y: number, z = 0): { gx: number; gy: number; z: number } => ({ gx: x * TILES_PER_M, gy: y * TILES_PER_M, z });

/** Court metres of the near end and the near side of the floor, and how far out the far walls stand (negative). */
export interface Place {
  x1: number;
  y1: number;
  wall: number;
}

/** World px along the picture to a metre along either wall. */
const PX_M = 12;
/** Tall enough to reach the top of the picture from any wall. */
const SKY = 260;
/** Where each hall's wall meets its roof, world px. */
const EAVE = [60, 70, 78] as const;

/** Lettering on the long wall, or the far baseline when the slope is reversed. */
function wallText(cv: Canvas3D, text: string, x: number, wall: number, z: number, colour: number, size = 1, slope: 1 | -1 = 1): void {
  const s = cv.at(x * TILES_PER_M, wall * TILES_PER_M);
  drawText(text, (gx, gy) => {
    for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) {
      // Leave one pixel of tracking even on the larger canteen fascia.
      const u = gx * size + a - Math.floor(gx / (GLYPH_W + 1)) * (size - 1);
      cv.buf.set(Math.round(s.x) + u, Math.round(s.y) + slope * Math.floor(u / 2) - z + gy * size + b, colour);
    }
  });
}
/** A flat panel on the far sideline's wall. */
const panel = (cv: Canvas3D, x: number, w: number, wall: number, z0: number, z1: number, c: number, f?: (u: number, v: number) => number): void => cv.face(at(x, wall), at(x + w, wall), z0, z1, c, f);

/** A panel on the far baseline, running left to right on screen. */
const endPanel = (cv: Canvas3D, y: number, w: number, wall: number, z0: number, z1: number, c: number, f?: (u: number, v: number) => number): void => cv.face(at(wall, y), at(wall, y - w), z0, z1, c, f);

/**
 * Keep the original committee sign above even the back row's raised hands.
 * In the Arena the long wall sits beyond the camera. Hang it behind the basket.
 */
export function shedSign(cv: Canvas3D, level: HallLevel, wall: number): void {
  const start = [12.9, 17.8, 9, 13.1][level]!;
  const top = [57, 55, 60, 74][level]!;
  const face = level === 3 ? endPanel : panel;
  face(cv, start, 7.5, wall, top - 14, top, 0x593929);
  face(cv, start + (level === 3 ? -0.16 : 0.16), 7.18, wall, top - 12, top - 1, 0xf3dfae,
    (u, v) => Math.floor(v) === top - 11 || (u < 0.04 || u > 0.96) && Math.floor(v) === top - 6 ? 0xb09166 : 0xf3dfae);
  const sign = 'HOME OF HARD KNOCKS';
  if (level === 3) wallText(cv, sign, wall, start - 0.6, top - 4, 0x9d3f2c, 1, -1);
  else wallText(cv, sign, start + 0.6, wall, top - 4, 0x9d3f2c);
}

/** Belt-driven fans, stopped behind wire guards. */
function extractor(cv: Canvas3D, x: number, wall: number, end = false): void {
  const face = end ? endPanel : panel;
  face(cv, x - 0.1, 2.6, wall, 21, 52, 0x543928);
  face(cv, x, 2.4, wall, 23, 51, INK, (u, v) => {
    const dx = (u - 0.5) * 28;
    const dy = v - 37;
    const r = Math.hypot(dx, dy);
    if (r > 13) return Math.abs(dx) > 11 && Math.abs(dy) > 11 ? 0x54493c : 0xb07e54;
    if (r < 2 || r > 11) return dy > 0 ? 0xd3d9c8 : 0x596b70;
    if (Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(r - 8) < 0.5) return 0x929e9a;
    return Math.sin(4 * Math.atan2(dy, dx) + r / 6) > 0 ? 0x64777b : 0x25313d;
  });
}

/** The pennants carry the school's open book. No wins, dates or shirt numbers. */
function pennant(cv: Canvas3D, x: number, wall: number, end = false): void {
  const face = end ? endPanel : panel;
  const point = (d: number, z: number) => end ? at(wall, x - d, z) : at(x + d, wall, z);
  cv.line(point(-0.25, 64), point(2.25, 64), 0x795438);
  cv.poly([point(0, 63), point(2, 63), point(2, 25), point(1, 31), point(0, 25)], 0x184733);
  face(cv, x, 2, wall, 31, 63, 0x235749, (u, v) => {
    const d = Math.abs(u - 0.5);
    if (v > 60 || d > 0.43 || v < 35 - d * 12 || Math.abs(v - 38 + d * 12) < 1) return 0xe6b949;
    if (d < 0.34 && d > 0.025 && Math.abs(v - 48 - d * 8) < 4.5) return CHALK;
    return d > 0.32 ? 0x164230 : 0x27664e;
  });
}

/** The far sideline's wall and the far baseline's, up to the roof and its beams. */
export function farWalls(cv: Canvas3D, level: 0 | 1 | 2, { x1, y1, wall }: Place, clubPennant = false): void {
  const eave = EAVE[level];
  const skin = (len: number, dark: number) => (u: number, v: number): number => {
    const a = u * len * PX_M;
    if (v > eave) {
      // The underside of the roof, falling away into the dark, a beam every few metres.
      const deep = Math.min(1, (v - eave) / 70);
      const beam = Math.floor(a) % 58 < (level === 0 ? 3 : 4);
      return mix(beam ? [0x5a4a3c, 0x7c6248, 0x55647a][level]! : [0x3a3f44, 0x4a4038, 0x2a3448][level]!, 0x10131f, 0.25 + deep * 0.7);
    }
    if (v > eave - 3) return shade([0x6b4a35, 0xd9c7a2, 0x2f8f8a][level]!, dark);
    if (level === 0) {
      // Corrugated iron on timber rails, a few sheets newer than the rest.
      if (v % 18 < 2) return shade(v % 18 < 1 ? 0x5a4032 : 0x936846, dark);
      if (a % 54 < 3) return shade(a % 54 < 1 ? 0xbb906a : 0x704d38, dark);
      if (Math.abs(v - 52 + Math.abs(a % 54 - 27)) < 1.2) return shade(0x896247, dark);
      const sheet = noise2(Math.floor(a / 24), 1, 19);
      const base = sheet > 0.8 ? 0xa3785a : sheet > 0.62 ? 0xaab5b6 : 0x8f9b9e;
      const rust = noise2(Math.floor(a / 5), Math.floor(v / 4), 23) > 0.46 + v / 87;
      return shade(rust ? mix(base, 0x984a2c, 0.72) : base, dark * (Math.floor(a) % 5 < 2 ? 0.84 : 1));
    }
    if (level === 1) {
      // Brick to shoulder height, cream paint over it.
      const course = Math.floor(v / 3);
      const line = Math.floor(v) % 3 === 0 || Math.floor(a + (course % 2) * 4) % 8 === 0;
      if (v < 27) return shade(line ? 0xb98a70 : noise2(Math.floor((a + (course % 2) * 4) / 8), course, 61) > 0.7 ? 0x93482f : 0xa9543c, dark);
      if (v < 29) return shade(0x4f8a6b, dark);
      return shade(line ? 0xe0d5b9 : 0xeadfc4, dark);
    }
    return shade(Math.floor(a) % 14 === 0 ? 0xa9b6bb : v < 20 ? 0x8fa3ac : 0xc3cfd1, dark);
  };
  cv.face(at(wall, wall), at(x1, wall), 0, SKY, 0, skin(x1 - wall, 1));
  cv.face(at(wall, y1), at(wall, wall), 0, SKY, 0, skin(y1 - wall, 0.84));

  if (level === 0) {
    // The roller door, a hand-lettered reminder and banks of louvres.
    endPanel(cv, 15, 4.4, wall, 0, 45, 0x503b32);
    endPanel(cv, 14.8, 4, wall, 0, 42, 0x687d7b, (_u, v) =>
      v % 4 < 1 ? 0x455451 : v % 4 > 3 ? 0x829593 : 0x677772);
    endPanel(cv, 14.6, 3.6, wall, 18, 29, 0xe6ce99);
    wallText(cv, 'WIPE FEET', wall, 14.3, 26, 0x743927, 1, -1);
    for (const x of [1.2, 8.8, 24]) {
      panel(cv, x, 2.2, wall, 40, 51, 0x4a4f55);
      panel(cv, x + 0.15, 1.9, wall, 41, 50, 0xcfe6e4, (_u, v) => v % 3 < 1 ? 0x5b6a6e : 0xcfe6e4);
    }
    for (const x of [4, 20.8, 27]) extractor(cv, x, wall);
    for (const y of [3.6, 10, 18.6]) extractor(cv, y, wall, true);
    panel(cv, 6.8, 1.6, wall, 0, 32, 0x4c3a30);
    panel(cv, 6.9, 1.4, wall, 0, 30, 0x5f7f74);
    panel(cv, 6.8, 1.6, wall, 36, 44, 0x205451);
    wallText(cv, 'OUT', 7.1, wall, 43, CHALK);
  } else if (level === 1) {
    for (const face of [panel, endPanel]) {
      const starts = face === panel ? [-4, -0.4, 3.2, 28] : [18.6, 12, 6.6, 0.6];
      for (const x of starts) {
        face(cv, x, 2.6, wall, 41, 62, 0x82785f);
        face(cv, x + (face === panel ? 0.12 : -0.12), 2.36, wall, 42, 61, 0x8fc0d0, (u, v) =>
          Math.floor(u * 28) % 9 === 0 || Math.floor(v) === 51 ? CHALK : (u * 28 + v) % 12 < 3 ? 0xd7eef0 : 0x8fc0d0);
      }
    }
    pennant(cv, 7.3, wall);
    if (!clubPennant) pennant(cv, 25.6, wall);
    for (const y of [3.3, 9.2, 14.7]) pennant(cv, y, wall, true);
    // Protective pads below the windows, clear of the wall bars.
    for (let y = y1; y > -4; y -= 1.25) {
      if (y > 3 && y < 8.3) continue;
      endPanel(cv, y, 1.2, wall, 0, 24, 0x235749, (u, v) => v > 22 || u < 0.09 ? 0x4c8c6c : u > 0.91 ? 0x173f38 : 0x29584e);
    }
    // The scoreboard, on loan from the bowls club.
    panel(cv, 10.2, 7.4, wall, 34, 62, 0x3a2a22);
    panel(cv, 10.4, 7, wall, 35, 61, 0x24453a);
    wallText(cv, 'HOME', 10.8, wall, 59, CHALK);
    wallText(cv, 'AWAY', 14.6, wall, 59, CHALK);
    for (const x of [11, 12.2, 14.8, 16]) panel(cv, x, 0.9, wall, 42, 51, 0x15231f);
    wallText(cv, 'ON LOAN', 12.1, wall, 40, 0xffc83d);
    // Wall bars at the far end.
    for (let v = 6; v < 40; v += 4) cv.line(at(wall, 3, v), at(wall, 7, v), 0xc99a5e);
    for (const y of [3, 5, 7]) cv.line(at(wall, y, 4), at(wall, y, 40), 0x8a6238);
  } else {
    // A glazed gallery above the coloured bays, with mullions and a teal rail.
    for (const face of [panel, endPanel]) {
      const start = face === panel ? wall : y1;
      const span = face === panel ? x1 * HALLS[2]!.standTo - wall : y1 - wall;
      face(cv, start, span, wall, 61, 75, 0x36566b, (u, v) => {
        const along = Math.floor(u * span * PX_M);
        if (v < 64 || along % 23 < 2) return 0x266c73;
        return (along + v) % 19 < 4 ? 0xa6d1d2 : 0x77a8bb;
      });
    }
    for (const y of [15, 8, 1]) {
      endPanel(cv, y, 5, wall, 31, 57, 0x17636a);
      endPanel(cv, y - 0.15, 4.7, wall, 31, 54, 0x293c53);
      for (let k = 0; k < 4; k++) endPanel(cv, y - 0.15, 4.7 - k * 0.28, wall, 33 + k * 4, 34 + k * 4, 0x536382);
      endPanel(cv, y - 1.6, 1.8, wall, 49, 56, 0x3e8870);
      wallText(cv, 'EXIT', wall, y - 1.88, 55, CHALK, 1, -1);
    }
  }
}

/** Beside the last bay. A step forward from the wall keeps the hatch in shot. */
export const CANTEEN = { front: -5.18, rail: -4.5, places: 5, spacing: 1.35 } as const;

function canteen(cv: Canvas3D, x: number, end: number, wall: number): void {
  const { front, rail } = CANTEEN;
  const span = end - x;
  const m = TILES_PER_M;
  // A striped awning over a warm kitchen. A serving hatch, a drinks fridge
  // with glass doors and the chalkboard in a wooden frame beside it.
  cv.box(x * m, wall * m, end * m, front * m, 0, 64, 0xd4ddd7, 0x16515a, 0x163942);
  panel(cv, x + 0.15, span - 0.3, front, 12, 37, 0x513936);
  panel(cv, x + 0.3, span - 0.6, front, 13, 36, 0xffdfa1, (u, v) => {
    if (u < 0.23) return v % 6 < 1 || (u * 78) % 9 < 1 ? 0x427486 : (u * 100 + v) % 10 < 2 ? 0xd2f1ec : 0x87bdcd;
    if (u > 0.74) return v > 19 && v < 33 && v % 3 < 1 && u < 0.91 ? 0xb4c092 : 0x29504a;
    if (v > 31) return 0xeabc80;
    if (v < 23 && Math.floor(u * 80) % 8 < 5) return u < 0.5 ? 0xb14a32 : 0x8c633a;
    return 0xffdfa1;
  });
  panel(cv, x, span, front, 37, 49, 0xaf3633);
  wallText(cv, 'CANTEEN', x + 0.25, front, 48, CHALK, 2);
  cv.poly([at(x, front, 65), at(end, front, 65), at(end, front + 0.8, 64), at(x, front + 0.8, 64)], CHALK,
    (i) => Math.floor(i / 5) % 2 ? 0xd54c3e : 0xffe4b7);
  panel(cv, x, span, front + 0.8, 61, 64, CHALK, (u) => Math.floor(u * 16) % 2 ? 0xb33c33 : 0xe4c994);
  cv.box(x * m, front * m, end * m, (front + 0.55) * m, 8, 14, 0xfbd28d, 0x94583b, 0x6d4335);
  // The low wall hides the same waist cut as a seat. All customers are
  // actual spectators facing the counter, drawn separately by the crowd.
  cv.box(x * m, rail * m, end * m, (rail + 0.25) * m, 0, SEAT_Z, 0xb9d9c5, 0x22505b, 0x263947);
  cv.line(at(x, rail + 0.25, 2), at(end, rail + 0.25, 2), 0x61a59a);
}

/** What stands against the walls once the floor is down: chairs, benches, the canteen and its queue. */
export function sidings(cv: Canvas3D, level: 0 | 1 | 2, { x1, wall }: Place, neutral: boolean): void {
  const y0 = -3.1;
  if (level === 0) {
    // Mismatched folding chairs, worn handles and crossed legs.
    for (let x = y0 - 0.6, k = 0; x < x1 - 0.5; x += 1.5, k++) {
      const c = [0x3f6f8f, 0x8a4038, 0x6a7a4a, 0xb9b0a0][Math.floor(noise2(k, 4, 8) * 4)]!;
      const y = y0 - 1;
      for (const a of [-0.35, 0.35]) {
        cv.line(at(x + a, y - 0.3), at(x + a, y + 0.3, SEAT_Z), 0x303444);
        cv.line(at(x + a, y + 0.3), at(x + a, y - 0.3, SEAT_Z + 1), 0xb3b5ad);
      }
      cv.face(at(x - 0.4, y - 0.35), at(x + 0.4, y - 0.35), SEAT_Z + 1, SEAT_Z + (k % 3 ? 12 : 10), c, (u, v) => {
        if (v > 12 && v < 14 && u > 0.25 && u < 0.75) return 0x484345;
        return u < 0.1 || u > 0.9 ? shade(c, 0.61) : v > 15 ? mix(c, CHALK, 0.3) : c;
      });
      cv.poly([at(x - 0.4, y - 0.35, SEAT_Z), at(x + 0.4, y - 0.35, SEAT_Z), at(x + 0.4, y + 0.35, SEAT_Z), at(x - 0.4, y + 0.35, SEAT_Z)], mix(c, 0xffffff, 0.2));
    }
    return;
  }
  if (level === 1) {
    // Tiered bleachers with folding steel supports under the timber.
    for (const k of [1, 0]) {
      const y = y0 - 1.6 * (k + 0.62);
      const z = SEAT_Z + k * 5;
      for (let x = y; x < x1 - 1; x += 5.4) {
        const [a, b] = [x * TILES_PER_M, Math.min(x + 5, x1 - 0.5) * TILES_PER_M];
        cv.box(a, (y - 0.35) * TILES_PER_M, b, (y + 0.35) * TILES_PER_M, z - 2, z, 0xe0ad6a, 0xb98044, 0x8f6032);
        const gy = (y + 0.35) * TILES_PER_M;
        cv.line({ gx: a, gy, z }, { gx: b, gy, z }, 0xffdc95);
        for (let g = a; g < b - 0.25; g += 0.38) {
          const right = Math.min(b, g + 0.38);
          cv.line({ gx: g, gy, z: 0 }, { gx: right, gy, z: z - 2 }, 0x272e39);
          cv.line({ gx: right, gy, z: 0 }, { gx: g, gy, z: z - 2 }, 0xaab7b4);
        }
        cv.line({ gx: a, gy, z: 0 }, { gx: b, gy, z: 0 }, 0x343642);
        for (const g of [a + 0.15, b - 0.2]) cv.box(g, (y - 0.25) * TILES_PER_M, g + 0.08, (y + 0.3) * TILES_PER_M, 0, z - 2, 0x8f6032, 0x7a5230, 0x5f3f25);
      }
    }
    return;
  }
  // The gates follow the occupied sections. A neutral fixture has no home end.
  for (const [start, end, side] of [[0, homeEnd(), 'home'], [visitorsFrom(), x1 * HALLS[2]!.standTo, 'away']] as const) {
    const colour = neutral ? 0x1b5e61 : KIT_BASE[side].jersey;
    panel(cv, start, end - start, wall, 47, 59, colour);
    const name = neutral ? (side === 'home' ? 'BAY A' : 'BAY B') : side === 'home' ? 'HOME END' : 'VISITORS';
    wallText(cv, name, start + 1, wall, 56, luminance(colour) > 150 ? INK : CHALK);
  }
  canteen(cv, x1 * HALLS[2]!.standTo, x1, wall);
}

/** The floor out to the edge of the picture on the near sides, where the bigger places have terraces. */
export function nearFloor(cv: Canvas3D, level: 0 | 1 | 2, { x1, y1, wall }: Place): void {
  const out = 3.2;
  const c = [0x6d675f, 0x5a6b62, 0x6f6880][level]!;
  const speck = (i: number, j: number): number => (noise2(i, j, 31) > 0.9 ? shade(c, 0.88) : c);
  const from = level === 2 ? -3.1 : wall;
  cv.poly([at(from, y1 - 0.2), at(x1 + out, y1 - 0.2), at(x1 + out, y1 + out), at(from, y1 + out)], c, speck);
  cv.poly([at(x1 - 0.2, from), at(x1 + out, from), at(x1 + out, y1 + out), at(x1 - 0.2, y1 + out)], c, speck);
  // Beside the stand, the bare floor back to the wall.
  if (level === 2) cv.poly([at(x1 * HALLS[2]!.standTo, wall), at(x1 + out, wall), at(x1 + out, 0), at(x1 * HALLS[2]!.standTo, 0)], c, speck);
  else cv.poly([at(wall, wall), at(x1, wall), at(x1, 0), at(wall, 0)], c, speck);
  if (level < 2) cv.poly([at(wall, wall), at(0, wall), at(0, y1), at(wall, y1)], c, speck);
}

const LINE = 0.1;
/** The Tin Shed's and the School Gym's floor, `wood` being the arena's at the same spot: worn boards before the crest goes down. The gym has its key painted and somebody else's sport marked on it. */
export function bareFloor(level: 0 | 1, x: number, y: number, i: number, j: number, wood: number, key: number): number {
  const { length, width, freeThrowLine, keyWidth, centreCircle } = HOOPS.court;
  const inX = x >= -LINE && x <= length + LINE;
  const inY = y >= -LINE && y <= width + LINE;
  // Out past the lines: a strip of lino, then boards.
  let c = level === 0 ? mix(wood, 0x8f8878, 0.42) : mix(wood, 0xe9b56f, 0.25);
  if (level === 0 && noise2(Math.floor(x * 1.3), Math.floor(y * 1.7), 71) > 0.84) c = mix(c, 0x6f675c, 0.28);
  if (!inX || !inY) return apron(level, x, y, c);
  const chalk = level === 0 && noise2(i, j, 53) > 0.8 ? mix(CHALK, c, 0.6) : CHALK;
  if (Math.abs(x) < LINE || Math.abs(x - length) < LINE || Math.abs(y) < LINE || Math.abs(y - width) < LINE || Math.abs(x - length / 2) < 0.075) return chalk;
  const depth = Math.min(x, length - x);
  c = finishFloor(level, x, y, i, j, c);
  if (level === 0) return c;
  if (depth < freeThrowLine && Math.abs(y - width / 2) < keyWidth / 2) return mix(key, c, 0.25);
  if (Math.hypot(x - length / 2, y - width / 2) < centreCircle) return mix(key, c, 0.4);
  // Two badminton courts, in blue, that everyone has learned to ignore.
  for (const mid of [length * 0.3, length * 0.7]) {
    const [a, b] = [Math.abs(x - mid), Math.abs(y - width / 2)];
    if ((a < 3.05 && Math.abs(b - 6.7) < 0.05) || (b < 6.7 && (Math.abs(a - 3.05) < 0.05 || Math.abs(a - 2.6) < 0.05))) return mix(c, 0x3a6ea5, 0.55);
  }
  return c;
}
