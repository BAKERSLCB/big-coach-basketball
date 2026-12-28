// At the bench. A profile so the viewer can see two separate hands come
// together. The clipboard, club jacket and the coach's own head stay put.
import { buildKit } from '../../../../art/match/kit';
import { head } from '../../../../labs/art/chibi/head';
import { dye, palette, PixelBuffer, tools } from '../../../../labs/art/chibi/ink';
import { reduce } from '../../../../labs/art/chibi/scale';
import { plainAppearance } from '../../../../art/prototype/player';
import type { Side } from '../../court';
import { settled, type Reaction } from '../atmosphere';
import type { Venue } from './hall';
import { CHALK, INK, KIT_BASE } from './look';

const gestures = ['watch', 'open', 'clap', 'point', 'head', 'yes'] as const;
type Gesture = typeof gestures[number];

function gesture(side: Side, press: boolean, r: Reaction | null, reduced: boolean): Gesture {
  if (!r) return 'watch';
  const still = settled(r, reduced);
  if (!still && r.kind !== 'stop' && r.age < 0.09) return 'watch';
  if (side !== r.side) {
    if (r.kind === 'lead' || r.kind === 'win') return 'head';
    if (r.kind === 'level' || r.kind === 'big' || r.kind === 'steal') return 'point';
    return 'watch';
  }
  if (r.kind === 'win') return 'yes';
  if (r.kind === 'block' || r.kind === 'steal') return 'point';
  // Keep pointing through the pickup, then applaud a confirmed stop.
  if (r.kind === 'stop' && (press || still || r.age < 0.4)) return 'point';
  // A press coach wants everyone picking up immediately after a make.
  if (press && (still || r.age > 0.4)) return 'point';
  if (r.kind === 'lead' && (still || r.age < 0.6)) return 'yes';
  return still || Math.floor(r.age * 7) % 2 ? 'clap' : 'open';
}

function coachPainter(side: Side, venue: Venue) {
  const identity = venue.coaches?.[side];
  const who = plainAppearance('bench/' + (identity?.key ?? side));
  // No scrum gear. Keep the silhouette plain enough to see the hand on the head.
  const look = { ...who, head: who.head === 'headgear' || who.head === 'headband' ? 'short' as const : who.head };
  const { jersey, trim } = KIT_BASE[side];
  const c = palette(look, buildKit(jersey, trim, 'plain'));
  const suit = dye(0x384262);
  return (g: Gesture | 'brief' | 'tap') => {
    const briefing = g === 'brief' || g === 'tap';
    const b = new PixelBuffer(briefing ? 84 : 72, 76);
    const { f, l, r, oval } = tools(b);
    // Planted trainers, neat slacks and a club tracksuit with twin stripes.
    for (const x of [29, 42]) {
      f(suit[1], x - 4, 52, x + 4, 52, x + 3, 68, x - 5, 68);
      r(suit[2], x - 4, 55, 4, 12);
      l(suit[3], x - 3, 57, x - 4, 65);
      f(INK, x - 5, 68, x + 2, 68, x + 8, 71, x + 8, 73, x - 5, 73);
      r(CHALK, x - 5, 72, 14, 2);
      r(trim, x - 2, 69, 4);
    }
    f(suit[2], 24, 39, 29, 33, 42, 32, 47, 38, 48, 54, 25, 54);
    r(suit[1], 25, 38, 6, 15);
    r(jersey, 25, 36, 22, 7);
    r(trim, 25, 43, 22, 2);
    r(trim, 25, 46, 22);
    r(suit[4], 39, 36, 1, 17);
    r(INK, 25, 53, 23, 2);

    // A whiteboard tucked under the elbow when giving directions.
    const board = g === 'watch' || g === 'point';
    if (board) {
      r(INK, 16, 41, 16, 21);
      r(CHALK, 17, 42, 14, 19);
      r(0xa07a49, 20, 41, 8, 3);
      r(0xcb9364, 18, 53, 12);
      l(0xbd6c3e, 21, 59, 21, 55, 26, 55, 26, 59);
      l(0x2a5479, 20, 51, 26, 46, 26, 49);
    }
    const arm = (near: boolean, ex: number, ey: number, x: number, y: number) => {
      const sx = near ? 26 : 45;
      for (let i = -3; i <= 3; i++) {
        l(suit[near ? 2 : 1], sx + i, 39, ex + i, ey);
        l(suit[near ? 2 : 1], sx, 39 + i, ex, ey + i);
        l(c.top[near ? 2 : 1], ex + i, ey, x + i, y);
        l(c.top[near ? 2 : 1], ex, ey + i, x, y + i);
      }
      l(trim, sx, 37, ex, ey - 2, x, y - 2);
      oval(c.skin[near ? 2 : 1], x, y, 4, 4);
      r(c.skin[near ? 3 : 2], x - 2, y - 4, 5, 3);
      r(c.skin[4], x - 2, y - 4, 3);
      r(c.skin[1], x + 1, y - 1, 3);
      r(c.skin[near ? 3 : 2], x - 3, y, 4, 2);
      l(c.skin[0], x + 3, y + 2, x + 1, y + 3);
    };
    const down = g === 'head';
    const open = g === 'open';
    if (g === 'point') {
      arm(false, 53, 34, 61, 25);
      l(c.skin[3], 62, 24, 68, 17, 69, 17, 63, 25);
    } else if (briefing) arm(false, 50, 43, 62, 39);
    else if (g === 'yes') arm(false, 55, 29, 55, 12);
    else if (down) arm(false, 56, 31, 47, 16);
    else if (g === 'watch') arm(false, 50, 46, 46, 52);
    else arm(false, 52, 42, open ? 60 : 53, 32);
    const mouth = briefing || g === 'point' ? 'parted' : board ? 'closed' : down ? undefined : 'smile';
    const face = head(look, c, 'side', 0, down, down, mouth);
    b.blit(reduce(face, 2), down ? 24 : 20, down ? 9 : 4);
    if (briefing) {
      // The whiteboard has only the half court printed on it. No route
      // or target is inferred from a play that has yet to start.
      r(INK, 41, 39, 39, 29);
      r(0x96a3b0, 42, 40, 37, 27);
      r(CHALK, 43, 41, 35, 24);
      const blue = 0x6091ad;
      l(blue, 45, 43, 75, 43, 75, 63, 45, 63, 45, 43);
      l(blue, 47, 43, 47, 48, 50, 53, 55, 56, 65, 56, 70, 53, 73, 48, 73, 43);
      l(blue, 56, 43, 56, 51, 64, 51, 64, 43);
      r(0xce5036, 58, 45, 5);
      r(0xce5036, 59, 46, 3, 2);
      r(0x344765, 56, 39, 9, 3);
      r(0xf5ba73, 58, 39, 5);
      const tap = g === 'tap';
      arm(true, 30, 52, tap ? 49 : 42, tap ? 50 : 60);
      if (tap) {
        l(INK, 49, 50, 57, 48);
        l(0xc22d36, 49, 49, 56, 47);
      }
    } else if (down) arm(true, 14, 26, 30, 11);
    else if (board || g === 'yes') arm(true, 20, 45, 32, 48);
    else arm(true, 38, 46, open ? 43 : 50, 34);
    b.outline(INK);
    return b;
  };
}

export function paintHuddleCoach(side: Side, venue: Venue) {
  const draw = coachPainter(side, venue);
  return { hold: draw('brief'), point: draw('tap') };
}

export function paintCoach(side: Side, venue: Venue) {
  const identity = venue.coaches?.[side];
  const poses = gestures.map(coachPainter(side, venue));
  return {
    buf: poses[0]!, poses, scale: 0.5,
    pose: (r: Reaction | null, reduced: boolean) => gestures.indexOf(gesture(side, !!identity?.press, r, reduced)),
  };
}
