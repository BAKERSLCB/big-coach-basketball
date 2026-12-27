import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { cuesBetween, hear, type Heard } from '../../../src/match/hoops/sound/cues';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const sim = new HoopsSim(home, away, 7);
const frames = new Map<number, HoopsSnapshot>();
while (sim.tick <= 1525) {
  const entry = [248, 605, 1089, 1285].some(t => sim.tick >= t && sim.tick <= t + 4);
  if (entry || sim.tick < 73 || (sim.tick >= 670 && sim.tick <= 737) || sim.tick >= 1499) frames.set(sim.tick, sim.snapshot());
  sim.step();
}

function shown(tick: number, s = frames.get(tick)!, fraction = 0): Stage {
  const stage = new Stage(s);
  readMoments(s.events, s.tick, stage.moments, s.men);
  stage.update(s, frames.get(tick + 1)!, fraction, 1 / 60, true);
  return stage;
}

describe('receiving a pass, Red v Blue, seed 7', () => {
  it('opens the hands before contact, secures the ball on the catch and loads straight into a shot', () => {
    const frame = (tick: number) => shown(tick).bodies[2]!.picture;
    expect(frame(1511)).toMatchObject({ anim: 'receive', ball: false });
    expect(frame(1513)).toMatchObject({ anim: 'receive', ball: false });
    expect(frame(1514)).toMatchObject({ anim: 'receive', frame: 3, ball: true });
    expect(frame(1516)).toMatchObject({ anim: 'receive', ball: true });
    expect(frame(1517)).toMatchObject({ anim: 'jumpShot', ball: true });
    expect(frame(1524)).toMatchObject({ anim: 'jumpShot', ball: false });
  });

  it('cushions a quick return pass, with one ball at every step and no early ownership', () => {
    for (let tick = 678; tick < 694; tick++) {
      for (const alpha of [0, 1 / 3, 2 / 3]) {
        const stage = shown(tick, frames.get(tick), alpha);
        const p = stage.bodies[3]!.picture;
        expect(stage.bodies.filter(b => holding(b.picture)).length + Number(stage.ball.loose)).toBe(1);
        if (tick < 683) expect(stage.ball.by).toBe(-1);
        else if (tick < 686) expect(p).toMatchObject({ anim: 'receive', ball: true });
        else if (tick < 688) expect(p).toMatchObject({ anim: 'pass', ball: true });
        else expect(stage.ball.by).toBe(-1);
      }
    }
  });

  it('schedules one catch when the pass lands, before speed-based sound filtering', () => {
    for (const speed of [1, 4]) {
      const stage = new Stage(frames.get(1509)!);
      let was: Heard | null = null;
      const catches: number[] = [];
      for (let i = 0; i < 33; i += speed) {
        const tick = 1509 + Math.floor(i / 3);
        const prev = frames.get(tick)!;
        const cur = frames.get(tick + 1)!;
        stage.update(prev, cur, (i % 3) / 3, speed / 60, !was);
        const now = hear({ prev, cur, stage }, was);
        if (was && cuesBetween(was, now, []).some(c => c.name === 'catch')) catches.push(now.time);
        was = now;
      }
      expect(catches).toHaveLength(1);
      expect(catches[0]).toBeGreaterThanOrEqual(1514);
      expect(catches[0]).toBeLessThan(1514 + speed / 3);
    }
  });

  it('compresses the reach on a four-tick pass and hands off to the first dribble', () => {
    const at = (tick: number) => shown(tick).bodies[2]!.picture;
    expect(at(62)).toMatchObject({ anim: 'receive', ball: false });
    expect(at(63)).toMatchObject({ anim: 'receive', ball: true });
    expect(at(67)).toMatchObject({ anim: 'dribble', ball: true });
  });

  it('lets the receiver reach for a bad pass without inventing a catch or predicting the result', () => {
    const s = frames.get(731)!;
    if (s.ball.kind !== 'pass') throw Error('Expected the bad pass from 717');
    const to = s.ball.receiver;
    const p = shown(731).bodies[to]!.picture;
    expect(p).toMatchObject({ anim: 'receive', ball: false });
    for (const fate of ['complete', 'deflected', 'intercepted'] as const) {
      const alternate = { ...s, ball: { ...s.ball, fate } };
      expect(shown(731, alternate).bodies[to]!.picture).toEqual(p);
    }
    expect(shown(733).bodies[to]!.picture.anim).not.toBe('receive');
  });

  it.each([605, 1089, 1285])('brings a quick catch in before a first bounce at %i', (tick) => {
    const s = frames.get(tick)!;
    if (s.ball.kind !== 'held') throw Error('Expected a held catch');
    const i = s.ball.by;
    const offsets = [0, 1 / 3, 2 / 3].map(alpha => {
      const stage = shown(tick, s, alpha);
      expect(stage.bodies[i]!.picture.anim).toBe('receive');
      return stage.ball.x - stage.bodies[i]!.x;
    });
    expect(Math.abs(offsets[0]! - offsets[1]!)).toBeLessThan(7);
    expect(Math.abs(offsets[1]! - offsets[2]!)).toBeLessThan(7);
    expect(Math.abs(offsets[2]!)).toBeLessThan(2);
    expect(shown(tick + 1).bodies[i]!.picture.anim).toBe('dribble');
  });

  it.each([[3, 3936], [4, 4098], [6, 3115]])('meets the flight when a passer cuts across it, seed %i tick %i', (seed, tick) => {
    const game = new HoopsSim(home, away, seed);
    while (game.tick < tick - 40) game.step();
    let prev = game.snapshot();
    const live = new Stage(prev);
    const history = [];
    let before = { x: 0, y: 0, left: false, view: '' };
    while (prev.tick <= tick) {
      game.step();
      const cur = game.snapshot();
      history.push(...cur.events);
      readMoments(history, cur.tick, live.moments, cur.men);
      for (const k of [0, 1, 2]) {
        live.update(prev, cur, k / 3, 1 / 60, prev.tick === tick - 40 && !k, history);
        const { x, ground, height, by } = live.ball;
        if (prev.tick === tick - 1 && k === 2 && prev.ball.kind === 'pass') {
          const { left, view } = live.bodies[prev.ball.receiver]!.picture;
          before = { x, y: ground - height, left, view };
        }
        if (prev.tick === tick && !k) {
          const expected = { anim: 'receive', left: before.left, view: before.view, ball: true };
          expect(live.bodies[by]!.picture).toMatchObject(expected);
          expect(Math.hypot(x - before.x, ground - height - before.y)).toBeLessThan(7);
          const seek = new Stage(prev);
          seek.update(prev, cur, 0, 0, true);
          expect(seek.bodies[by]!.picture).toMatchObject(expected);
        }
      }
      prev = cur;
    }
  });

  it('plants the lead foot and keeps the rear catch clear of the jersey', () => {
    const s = frames.get(605)!;
    if (s.ball.kind !== 'held') throw Error('Expected a held catch');
    const b = shown(605).bodies[s.ball.by]!;
    expect(b.picture.view).toBe('back');
    const poses = [3, 4, 5, 6].map(frame => hooperPose(b.hooper.look, { ...b.picture, frame }));
    for (const pose of poses) {
      expect(pose.near.ankle).toEqual(poses[0]!.near.ankle);
      expect(pose.ball[0] - pose.neck[0]).toBeGreaterThanOrEqual(25);
    }
  });

  it('keeps the ball in front of the ribs as the receiver squares to the basket', () => {
    for (const tick of [250, 1500]) {
      const before = shown(tick - 1, frames.get(tick - 1), 2 / 3);
      const after = shown(tick, frames.get(tick), 1 / 3);
      const i = before.ball.by;
      expect(before.bodies[i]!.picture.anim).toBe('receive');
      expect(after.bodies[i]!.picture.anim).toBe('receive');
      const x = (stage: Stage) => stage.ball.x - stage.bodies[i]!.x;
      expect(Math.abs(x(before) - x(after))).toBeLessThan(5);
    }
  });
});
