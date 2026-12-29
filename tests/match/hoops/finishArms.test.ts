import { describe, expect, it } from 'vitest';
import { motionFor } from '../../../src/art/playerFigure';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperLook } from '../../../src/match/hoops/view/art/hooper/cast';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { FRAMES, holding, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, hooperPose, type Arm } from '../../../src/match/hoops/view/art/hooper/poses';
import { reelFactory, reelItems } from '../../../src/match/hoops/view/show/reel';
import { Stage } from '../../../src/match/hoops/view/stage';

const distance = (a: Arm['elbow'], b: Arm['elbow']) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const look = hooperLook({ side: 'home', name: 'Test', num: 19, pos: 'C', heightCm: 211 });
const still = { view: 'front', left: false, moving: false, ball: true } as const;

function lanwell() {
  const { home, away } = labSides('big-prawns', 'blowflies');
  return new Stage(new Runner(hoopsFactory(home, away), 5).cur).men.find(m => m.number === 5)!;
}

describe('elbows at the ring', () => {
  // Dunling, Red v Blue 3 at 6913. Ashster, Big Prawns v Blowflies 11 at 3116.
  it.each([
    ['dunkBack', 2, 'lean', 0, 3], ['dunkMill', 5, 'stocky', 3, 1],
  ] as const)('carries the elbow with the grip through %s on either side', (anim, frame, build, step, tuck) => {
    const player = { ...look, build };
    for (const left of [false, true]) {
      const at = (step: number) => hooperPose(player, {
        ...still, left, anim, frame, tuck, grip: { from: anim, frame: frame - 1, step },
      });
      const prior = anim === 'dunkBack' ? hooperPose(player, { ...still, left, anim, frame: 1, tuck: 4 }) : at(2);
      const next = at(step);
      for (const k of ['nearArm', 'farArm'] as const) {
        const a = prior[k], b = next[k];
        expect(distance(a.elbow, b.elbow), anim + ' ' + k).toBeLessThan(distance(a.wrist, b.wrist) + 6);
      }
    }
  });

  it('keeps both arm segments visible and every hand on its grip through the full tuck', () => {
    for (const [anim, frame] of [
      ['dunkOne', 0], ['dunkTwo', 0], ['dunkBack', 1], ['dunkLegs', 2], ['dunkMill', 3],
    ] as const) for (const view of VIEWS) for (const build of ['lean', 'athletic', 'stocky'] as const) {
      const at = (tuck: number) => hooperPose({ ...look, build }, { ...still, anim, frame, view, tuck });
      const start = at(0);
      let prev = start;
      for (let tuck = 1; tuck <= 6; tuck++) {
        const next = at(tuck);
        const dx = (CENTRE - start.ball[0]) * tuck / 6;
        expect(next.ball[0]).toBeCloseTo(start.ball[0] + dx);
        for (const k of ['nearArm', 'farArm'] as const) {
          const a = start[k], b = next[k];
          const label = [anim, view, build, k, tuck].join(' ');
          expect(b.wrist[0], label).toBeCloseTo(a.wrist[0] + (distance(a.wrist, start.ball) <= 20 ? dx : 0));
          expect(b.wrist[1], label).toBe(a.wrist[1]);
          expect(Math.min(distance(b.shoulder, b.elbow), distance(b.elbow, b.wrist)), label).toBeGreaterThan(8);
          expect(distance(prev[k].elbow, b.elbow), label).toBeLessThan(distance(prev[k].wrist, b.wrist) + 8);
        }
        prev = next;
      }
    }
  });

  it('keeps the far forearm clear when contact leans into a tucked reverse', () => {
    for (const view of ['front', 'back'] as const) {
      const { farArm: a } = hooperPose({ ...look, build: 'athletic' }, {
        ...still, view, anim: 'dunkBack', frame: 1, tuck: 5, grip: { from: 'dunkBack', frame: 0, step: 5 },
        weight: { move: 'finish', beat: 1 },
      });
      expect(Math.min(distance(a.shoulder, a.elbow), distance(a.elbow, a.wrist))).toBeGreaterThan(8);
    }
  });

  it('opens both elbows on take-off and lowers the near elbow with the rebound, including on contact', () => {
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const action of ['standard', 'power'] as const) {
      const player = { ...look, build, motion: { ...motionFor(), action } };
      for (const view of VIEWS) for (const left of [false, true]) {
        const at = (frame: number, contact = false) => hooperPose(player, {
          ...still, anim: 'rebound', frame, view, left, ...(contact && { weight: { move: 'board', beat: 1 } }),
        });
        for (const arm of [at(1).nearArm, at(1).farArm]) expect(distance(arm.shoulder, arm.elbow)).toBeGreaterThan(14);
        for (const contact of [false, true]) {
          const cheek = at(5, contact).nearArm, tuck = at(6, contact).nearArm;
          expect(cheek.elbow[1]).toBeGreaterThan(cheek.wrist[1]);
          expect(distance(cheek.elbow, tuck.elbow)).toBeLessThan(distance(cheek.wrist, tuck.wrist) + 6);
        }
      }
    }
  });

  it('keeps a bend between the shoulders and the wrists as a grip rises, or the free hand joins the ring', () => {
    for (const [anim, frame, from, prior] of [
      ['dunkTwo', 2, 'dunkTwo', 0], ['dunkBack', 2, 'dunkBack', 1], ['dunkMill', 0, 'dunk', 2],
      ['dunkMill', 3, 'lob', 3], ['dunkLegs', 0, 'dunk', 2], ['dunkLegs', 3, 'dunkLegs', 2],
      ['dunkHang', 1, 'dunkOne', 4], ['dunkHang', 1, 'dunkMill', 8],
    ] as const) for (const view of VIEWS) for (const build of ['lean', 'athletic', 'stocky'] as const) {
      for (let step = 1; step < 6; step++) {
        const p = { ...still, view, anim, frame, ball: anim !== 'dunkHang', grip: { from, frame: prior, step } };
        const pose = hooperPose({ ...look, build }, p);
        for (const a of [pose.nearArm, pose.farArm]) {
          const shorter = Math.min(distance(a.shoulder, a.elbow), distance(a.elbow, a.wrist));
          expect(shorter, [anim, view, build, step].join(' ')).toBeGreaterThan(8);
        }
      }
    }
  });

  // Big Prawns v Blowflies, seed 5 at 7026. Lanwell's elbow used to stay
  // by his ear while his forearm doubled in length across the whole head.
  it('carries the elbow forward over the brow and shows both elbows on the hang', () => {
    for (const view of ['front', 'side'] as const) for (const left of [false, true]) {
      for (const anim of ['dunkOne', 'dunkTwo', 'dunkMill'] as const) {
        const frame = FRAMES[anim] - 1;
        const q = hooperPose(look, { ...still, left, view, anim, frame });
        expect(q.nearArm.elbow[1]).toBeLessThan(q.neck[1] - 39);
        const up = hooperPose(look, { ...still, left, view, anim, frame: frame - 1 });
        expect(q.nearArm.elbow[0] - q.neck[0]).toBeGreaterThan(up.nearArm.elbow[0] - up.neck[0] + 10);
        expect(distance(q.nearArm.wrist, q.ball)).toBeLessThan(16);
        const grip = { from: anim, frame, step: 0 };
        const rim = hooperPose(look, { ...still, left, view, anim: 'dunkHang', frame: 0, ball: false, grip });
        expect(distance(q.nearArm.elbow, rim.nearArm.elbow)).toBeLessThan(distance(q.nearArm.wrist, rim.nearArm.wrist));
      }
      const hang = hooperPose(look, { ...still, left, view, anim: 'dunkHang', frame: 2, ball: false });
      expect(hang.nearArm.elbow[0]).toBeLessThan(hang.neck[0] - 28);
      expect(hang.farArm.elbow[0]).toBeGreaterThan(hang.neck[0] + 32);
    }
  });

  it.each(['dunkOne', 'dunkTwo', 'dunkMill'] as const)('keeps both segments connected through %s and the first swing', anim => {
    const frame = FRAMES[anim] - 1;
    for (const view of ['front', 'side'] as const) for (const left of [false, true]) {
      for (const build of ['lean', 'athletic', 'stocky'] as const) {
        const pose = (p: Pick<HooperPicture, 'anim' | 'frame' | 'ball' | 'grip'>) =>
          hooperPose({ ...look, build }, { ...still, view, left, ...p });
        const stroke = Array.from({ length: 7 }, (_, step) =>
          pose({ anim, frame, ball: true, grip: { from: anim, frame: frame - 1, step } }));
        const swing = Array.from({ length: 7 }, (_, step) =>
          pose({ anim: 'dunkHang', frame: step ? 1 : 0, ball: false, grip: { from: anim, frame, step } }));
        const sequence = [...stroke, ...swing];
        for (const [i, q] of sequence.entries()) {
          const arm = q.nearArm;
          const where = [view, build, i].join(' ');
          expect(arm.layer, where).toBe('top');
          expect(distance(arm.elbow, arm.shoulder), where).toBeLessThan(53);
          expect(distance(arm.elbow, arm.wrist), where).toBeLessThan(53);
          if (i) expect(distance(arm.elbow, sequence[i - 1]!.nearArm.elbow), where).toBeLessThan(16);
        }
        // The same contact points as the stage uses to place the player.
        const last = stroke[6]!;
        expect(last.ball).toEqual([last.neck[0] + (view === 'front' ? 50 : 54), last.neck[1] - 26]);
        const [x, y] = last.ball;
        const two = anim === 'dunkTwo';
        expect(last.nearArm.wrist).toEqual([x - (two ? 13 : 11), y - (two ? 6 : 9)]);
        expect(swing[0]!.nearArm.wrist).toEqual([x - (two ? 6.5 : 5.5), y + 20]);
      }
    }
  });

  it('paints the same arm for fractional and held copies of a cached finish', () => {
    const h = lanwell();
    for (const anim of ['dunkOne', 'dunkTwo', 'dunkMill', 'dunk'] as const) {
      const frame = anim === 'dunk' ? 6 : FRAMES[anim] - 1;
      const p: HooperPicture = { ...still, anim, frame, ball: anim !== 'dunk' };
      const pixels = paintHooper(h, p).data;
      for (const offset of anim === 'dunk' ? [0.5] : [0.5, 1]) {
        const held = { ...p, frame: frame + offset };
        expect(pictureKey(held)).toBe(pictureKey(p));
        const other = paintHooper(h, held).data;
        expect(pixels.every((v, i) => v === other[i]), pictureKey(held)).toBe(true);
      }
    }
  });

  it('paints the upper arm over the hair through contact and the first swing', () => {
    const h = lanwell();
    for (const view of ['front', 'side'] as const) for (const left of [true, false]) {
      const frames: HooperPicture[] = [
        { ...still, left, view, anim: 'dunkTwo', frame: 4 },
        { ...still, left, view, anim: 'dunkHang', frame: 1, ball: false, grip: { from: 'dunkTwo', frame: 4, step: 1 } },
      ];
      for (const p of frames) {
        const pose = hooperPose(h.look, p);
        const arm = pose.nearArm;
        const shown = paintHooper(h, p, { pose });
        const hidden = paintHooper(h, p, { pose: { ...pose, nearArm: { ...arm, layer: 'behind' } } });
        const x = Math.floor((arm.shoulder[0] + arm.elbow[0]) / 4);
        const y = Math.floor((arm.shoulder[1] + arm.elbow[1]) / 4);
        let visible = 0;
        for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) {
          const offset = (j * shown.w + (left ? shown.w - 1 - i : i)) * 4;
          if (shown.data[offset] !== hidden.data[offset]) visible++;
        }
        expect(visible, p.anim + ' ' + view).toBeGreaterThan(10);
      }
    }
  });

  it('keeps the arm visible above the eyes on a show finish and brings it under the chin on a miss', () => {
    for (const view of ['front', 'side'] as const) for (const left of [false, true]) {
      const shot = (anim: 'dunk' | 'dunkHang', frame: number) => hooperPose(look, { ...still, anim, frame, view, left, ball: false });
      const hand = shot('dunkHang', 0);
      expect(hand.nearArm.layer).toBe('top');
      expect(hand.nearArm.elbow[1]).toBeLessThan(hand.neck[1] - 39);
      for (const arm of [hand.nearArm, shot('dunk', 6).nearArm]) {
        expect(distance(arm.shoulder, arm.elbow)).toBeLessThan(53);
        expect(distance(arm.elbow, arm.wrist)).toBeLessThan(53);
      }
      const missed = shot('dunk', 7);
      expect(missed.nearArm.layer).toBe('top');
      expect(missed.nearArm.elbow[1]).toBeGreaterThan(missed.neck[1] + 8);
    }
  });

  it('pulls the fist off the chest without flipping the elbow up past the shoulder', () => {
    for (const view of VIEWS) {
      const thump = (frame: number) => hooperPose(look, { ...still, view, anim: 'swagger', frame, ball: false }).nearArm;
      const hit = thump(2), reset = thump(3);
      expect(reset.elbow[1]).toBeGreaterThan(reset.shoulder[1]);
      expect(hit.wrist[0]).toBeGreaterThan(reset.wrist[0] + 4);
    }
  });
});

const direction = (p: HooperPicture) => ['front>', 'side>', 'back>', 'back<', 'side<', 'front<'].indexOf(p.view + (p.left ? '<' : '>'));

// Sample the actual show at 60 Hz. At each tick a seek must choose the
// same facing as playback, including halfway round a turn.
function checkTurn(r: Runner<HoopsSnapshot>, rim: number, duration: number) {
  r.seek(rim - 3);
  const stage = new Stage(r.cur);
  const seen = new Set<number>();
  let nod = false, camera = false, running = false;
  let last: number | undefined;
  while (r.tick < rim + duration) {
    r.step();
    readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
    for (const alpha of [1 / 3, 2 / 3, 1]) {
      stage.update(r.prev, r.cur, alpha, TICK_S / 3, false, r.history);
      if (stage.show?.part !== 'after') continue;
      const slot = stage.show.who;
      const p = stage.bodies[slot]!.picture;
      const next = direction(p);
      if (last !== undefined) {
        const delta = Math.abs(next - last);
        expect(Math.min(delta, 6 - delta), 'turn at ' + stage.ctx.time).toBeLessThanOrEqual(1);
      }
      if (p.anim === 'dunkHang') seen.add(next);
      if (p.anim === 'nod') nod = true;
      if (p.anim === 'swagger' && p.view === 'front') camera = true;
      if (p.anim === 'run') running = true;
      if (!r.cur.reel) expect(stage.bodies.filter(b => holding(b.picture)).length + Number(stage.ball.loose)).toBe(1);
      if (alpha === 1) {
        const cold = new Stage(r.cur);
        readMoments(r.history, r.tick, cold.moments, r.cur.men, cold.dunks);
        cold.update(r.prev, r.cur, 1, 0, true, r.history);
        expect(direction(cold.bodies[slot]!.picture), 'seek at ' + r.tick).toBe(next);
      }
      last = next;
    }
  }
  return { seen, nod, camera, running };
}

describe('turns after a dunk', () => {
  const { home, away } = labSides('red', 'blue');

  it.each([[1, 2864], [2, 8298], [4, 2950]])('turns through profile after a reverse, seed %i at %i', (seed, rim) => {
    const { seen, nod } = checkTurn(new Runner(hoopsFactory(home, away), seed), rim, 16);
    expect(seen.size).toBeGreaterThanOrEqual(4);
    if (seed !== 1) expect(nod).toBe(true);
  });

  it('turns to the camera and back through profile at both ends of the reel', () => {
    const r = new Runner(reelFactory(home, away, reelItems('all')!), 1);
    for (const rim of [190, 1510]) {
      const { camera, running } = checkTurn(r, rim, 40);
      expect(camera).toBe(true);
      expect(running).toBe(true);
    }
  });
});
