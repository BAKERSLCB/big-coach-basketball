import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { BALL_R } from '../../../src/match/hoops/view/art/hooper/kit';
import { FRAMES, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, FLOOR, hooperPose, type Arm } from '../../../src/match/hoops/view/art/hooper/poses';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const game = hoopsFactory(home, away);
const cast = new Stage(new Runner(game, 1).cur).men;
const base: HooperPicture = { anim: 'defend', view: 'front', frame: 0, moving: true, left: false, ball: false };
const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const reach = (a: Arm, joint: 'elbow' | 'wrist') => [a[joint][0] - a.shoulder[0], a[joint][1] - a.shoulder[1]];
const turn = (a: Arm, b: Arm) => Math.abs((a.aim - b.aim + 900) % 360 - 180);

// Play the actual approach. A seek straight to the contact loses the incoming stride.
function watch(seed: number, number: number, start: number, end: number, match = game) {
  const r = new Runner(match, seed);
  r.seek(start - 12);
  const stage = new Stage(r.cur);
  const out = [];
  while (r.tick <= end) {
    r.step();
    readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
    for (const alpha of [0, 1 / 3, 2 / 3]) {
      stage.update(r.prev, r.cur, alpha, TICK_S / 3, false, r.history);
      if (r.prev.tick < start) continue;
      const b = stage.bodies.find(body => body.hooper.number === number)!;
      out.push({ p: { ...b.picture }, q: hooperPose(b.hooper.look, b.picture), time: r.prev.tick + alpha, x: b.x, up: b.up });
    }
  }
  return out;
}

describe('defensive arms through the turn', () => {
  const sides = labSides('big-prawns', 'blowflies');
  const clubs = hoopsFactory(sides.home, sides.away);

  it('keeps both hands open when a shuffle briefly brushes running pace', () => {
    const steps = watch(10, 28, 7765, 7768, clubs);
    for (const { p, time } of steps) {
      expect(p, String(time)).toMatchObject({ anim: 'defend', moving: true, view: 'front', left: false });
    }
  });

  it('keeps the running arms through a brief dip in a chase', () => {
    const steps = watch(10, 35, 3432, 3434);
    for (const { p, time } of steps) {
      expect(p, String(time)).toMatchObject({ anim: 'run', view: 'front', left: false });
    }
  });

  it.each([[18, 5, 3296, 'run'], [7, 26, 5429, 'defend']] as const)(
    'keeps the stride when actual speed reverses first in seed %i, #%i at %i', (seed, number, tick, stride) => {
      const steps = watch(seed, number, tick - 1, tick + 1);
      for (const { p, time } of steps) expect(p.anim, String(time)).toBe(stride);
    },
  );

  it('keeps the arms up on the approach and braces on the first tick of the box-out', () => {
    const steps = watch(1, 54, 13269, 13273, clubs);
    for (const { p, time } of steps) {
      expect(p.anim, String(time)).toBe('defend');
      expect(p.seal, String(time)).toBe(time < 13273 ? undefined : 'brace');
    }
  });

  it('chooses a fresh stride on a seek even for the same defender', () => {
    const r = new Runner(game, 10);
    r.seek(3432);
    const stage = new Stage(r.prev);
    const cut = () => {
      readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
      stage.update(r.prev, r.cur, 0, 0, true, r.history);
      return stage.bodies.find(b => b.hooper.number === 35)!.picture.anim;
    };
    expect(cut()).toBe('run');
    r.step();
    expect(cut()).toBe('defend');
  });

  it.each(['roll', 'trail', 'drop'] as const)('keeps the elbow on the same side of a short wrist swing on a %s', anim => {
    for (const view of VIEWS) for (const moving of [true, false]) {
      const pose = (frame: number) => hooperPose(cast[0].look, { ...base, anim, view, moving, frame });
      for (let f = 0; f < FRAMES[anim]; f++) for (const key of ['nearArm', 'farArm'] as const) {
        const a = pose(f)[key], b = pose(f + 1)[key];
        expect(gap(reach(a, 'elbow'), reach(b, 'elbow')), [view, f, key].join('/')).toBeLessThan(12);
        expect(turn(a, b)).toBeLessThan(42);
      }
    }
  });

  it('keeps the low elbow on its arc when the chaser plants for a closeout', () => {
    for (const left of [false, true]) for (const view of VIEWS) {
      const look = cast[0].look;
      const close = hooperPose(look, { ...base, left, view, anim: 'contest', challenge: 'close', frame: 0 }).nearArm;
      for (let frame = 0; frame < FRAMES.trail; frame++) {
        const trail = hooperPose(look, { ...base, left, view, anim: 'trail', frame }).nearArm;
        // The profile opens farther than the front. In either view the
        // elbow should follow the hand without overtaking it.
        const hand = gap(reach(trail, 'wrist'), reach(close, 'wrist'));
        expect(gap(reach(trail, 'elbow'), reach(close, 'elbow')), view + '/' + frame).toBeLessThanOrEqual(hand);
      }
    }
  });

  it('keeps the low arm bent the same way when a closeout leaves the floor', () => {
    for (const view of VIEWS) {
      const arm = (frame: number) => hooperPose(cast[2].look, { ...base, anim: 'contest', challenge: 'close', view, frame }).nearArm;
      expect(gap(reach(arm(1), 'elbow'), reach(arm(2), 'elbow'))).toBeLessThan(13);
    }
  });

  it.each([[1, 6378], [11, 10290]])('keeps the blocking hand outside the eyes in seed %i at %i', (seed, tick) => {
    const r = new Runner(game, seed);
    r.seek(tick + 3);
    const stage = new Stage(r.prev);
    readMoments(r.history, r.prev.tick, stage.moments, r.prev.men, stage.dunks);
    stage.update(r.prev, r.cur, 0.4, 0, true, r.history);
    const b = stage.bodies[stage.moments.blockPlayer];
    const q = hooperPose(b.hooper.look, b.picture);
    expect(b.picture.view).toBe('front');
    expect(b.picture.swat).toBeDefined();
    expect(q.farArm.wrist[0] - q.neck[0]).toBeGreaterThan(28);
    // At 120 ms the fingertips must still brush the actual release.
    const { wrist, aim } = q.farArm;
    const theta = aim * Math.PI / 180;
    const fingers = [wrist[0] + 19 * Math.cos(theta), wrist[1] + 19 * Math.sin(theta)];
    const x = CENTRE + (stage.ball.x - b.x) * (b.picture.left ? -4 : 4);
    const y = FLOOR + (stage.ball.ground - stage.ball.height - b.ground + b.up) * 4;
    expect(gap(fingers, [x, y])).toBeLessThan(BALL_R);
  });

  it('eases into a block at eye height and lands without a sideways snap', () => {
    const frames = watch(17, 18, 6165, 6176);
    expect(frames.some(s => s.p.swat && s.up > 0)).toBe(true);
    expect(frames[frames.length - 1].up).toBe(0);
    for (let i = 1; i < frames.length; i++) {
      expect(Math.abs(frames[i].x - frames[i - 1].x)).toBeLessThan(2.4);
    }
  });

  it.each([[19, 956, 959], [3, 293, 295]])('keeps #%i’s hands with the shuffle through a cut back', (number, start, end) => {
    const steps = watch(1, number, start, end);
    expect(steps.every(s => s.p.anim === 'defend' && s.p.view === 'front' && s.p.left === steps[0].p.left)).toBe(true);
    expect(new Set(steps.map(s => s.p.slide!.dx)).size).toBeGreaterThan(1);
    for (let i = 1; i < steps.length; i++) for (const key of ['nearArm', 'farArm'] as const) {
      const a = steps[i - 1].q[key], b = steps[i].q[key];
      expect(gap(reach(a, 'wrist'), reach(b, 'wrist')), String(steps[i].time)).toBeLessThan(17);
    }
  });

  it('sweeps the recovering hand around the elbow as the player turns into his own stride', () => {
    for (const view of VIEWS) for (const { look } of cast.slice(0, 4)) for (const anim of ['run', 'trudge'] as const) {
      for (let frame = 0; frame < FRAMES[anim]; frame++) for (const recovery of [3, 4, 5]) {
        const q = hooperPose(look, { ...base, anim, view, frame, recovery });
        for (const arm of [q.nearArm, q.farArm]) {
          expect(gap(arm.elbow, arm.wrist), [view, anim, frame, recovery].join('/')).toBeGreaterThan(8);
        }
      }
    }
  });

  it('keeps the pursuit through the first running stride even as the defender brakes', () => {
    const frames = watch(4, 42, 2243, 2247);
    expect(frames[0].p.recovery).toBe(2);
    expect(frames[frames.length - 1].p.recovery).toBe(5);
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].p.recovery).toBeDefined();
      expect(turn(frames[i - 1].q.nearArm, frames[i].q.nearArm)).toBeLessThan(110);
    }
  });

  it('keeps each foot planted as the heading crosses screen vertical', () => {
    const steps = watch(1, 19, 956, 957);
    const i = steps.findIndex(s => s.p.slide!.dx === 0);
    expect(i).toBeGreaterThan(0);
    for (const side of ['near', 'far'] as const) {
      expect(gap(steps[i].q[side].ankle, steps[i - 1].q[side].ankle)).toBeLessThan(6);
    }
  });

  it('keeps the dribbling forearm visible under a post-up without moving the wrist', () => {
    const p = { ...base, anim: 'dribble', view: 'back', handle: 'shield', entry: 0, moving: false, left: true, ball: true } as const;
    const plain = hooperPose(cast[0].look, p);
    const q = hooperPose(cast[0].look, { ...p, weight: { move: 'post', beat: 0 } });
    expect(q.farArm.wrist).toEqual(plain.farArm.wrist);
    expect(gap(q.farArm.wrist, q.farArm.elbow)).toBeGreaterThan(9);
  });

  it('keeps both parts of the arm visible under a low collection or a contact finish', () => {
    for (const [who, p] of [
      [9, { ...base, anim: 'rebound', view: 'side', frame: 6, weight: { move: 'collect', beat: 2 } }],
      [13, { ...base, anim: 'dunkTwo', grip: { from: 'dunk', frame: 2, step: 2 }, weight: { move: 'finish', beat: 0 } }],
    ] as const) {
      const q = hooperPose(cast[who].look, { ...p, moving: false, ball: true });
      expect(gap(q.nearArm.shoulder, q.nearArm.elbow)).toBeGreaterThan(9);
      expect(gap(q.nearArm.wrist, q.nearArm.elbow)).toBeGreaterThan(9);
    }
  });

  it.each([[9, 48, 7056, 'dive'], [11, 52, 8492, 'scoop'], [4, 3, 1422, 'scoop']] as const)(
    'keeps the elbow off the face in seed %i as #%i tracks a loose ball', (seed, number, start, move) => {
      const frames = watch(seed, number, start, start + 3).filter(s => s.p.weight?.move === move);
      expect(frames.length).toBeGreaterThan(6);
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1].q.farArm, b = frames[i].q.farArm;
        if (!frames[i].p.ball) expect(b.layer).toBe('over');
        const wrist = gap(reach(a, 'wrist'), reach(b, 'wrist'));
        if (wrist < 12) expect(gap(reach(a, 'elbow'), reach(b, 'elbow')), String(frames[i].time)).toBeLessThan(19);
      }
    });

  it.each(['dive', 'scoop'] as const)('keeps the far elbow outside the grip as a %s rises into the outlet', move => {
    // Seed 1, #36 at 6640. The quick rise shows beats 7, 9 and 11 in successive pictures.
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const view of VIEWS) {
      const pose = (beat: number) => hooperPose({ ...cast[19].look, build }, {
        ...base, view, anim: 'hold', moving: false, ball: true, weight: { move, beat },
      });
      for (const beat of [7, 8.5, 9]) {
        const a = pose(beat).farArm, b = pose(beat + 2).farArm;
        expect(gap(reach(a, 'elbow'), reach(b, 'elbow')), [build, view, beat].join('/')).toBeLessThan(18);
        expect(gap(b.elbow, b.wrist)).toBeGreaterThan(9);
      }
      const q = pose(11);
      expect(q.farArm.wrist).toEqual([q.ball[0] + 17, q.ball[1] + 1]);
      expect(q.farArm.elbow[0]).toBeGreaterThan(q.farArm.shoulder[0]);
    }
  });

  it.each(['strip', 'pick'] as const)('keeps both forearms through the %s and first held beats', swipe => {
    for (const { look } of cast.slice(0, 4)) for (const view of VIEWS) for (let frame = 0; frame < FRAMES.steal; frame++) {
      const q = hooperPose(look, { ...base, view, anim: 'steal', swipe, frame, ball: true, contact: { x: -12, up: 48 } });
      for (const a of [q.nearArm, q.farArm]) {
        expect(gap(a.elbow, a.wrist)).toBeGreaterThan(9);
        expect(gap(a.elbow, a.shoulder)).toBeGreaterThan(9);
      }
    }
  });

  it('does not throw the tipping hand out to the wrong side while the pass is leaving the passer', () => {
    const frames = watch(5, 24, 2071, 2072).filter(s => s.p.swipe === 'tip');
    expect(frames.length).toBeGreaterThan(2);
    for (let i = 1; i < frames.length; i++) {
      expect(gap(frames[i].q.farArm.wrist, frames[i - 1].q.farArm.wrist)).toBeLessThan(30);
    }
  });
});
