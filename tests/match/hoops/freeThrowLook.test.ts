import { describe, expect, it } from 'vitest';
import { motionFor } from '../../../src/art/playerFigure';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { HooperFrames } from '../../../src/match/hoops/view/art/hooper/frames';
import { FRAMES, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');

describe('waiting beside the key', () => {
  it('keeps both elbows low and the hands inside a bent reach through the load and rise', () => {
    const man = new Stage(new HoopsSim(home, away, 13).snapshot()).men[2]!;
    for (const view of VIEWS) for (const build of ['lean', 'athletic', 'stocky'] as const) {
      for (let frame = 0; frame < FRAMES.lane; frame++) {
        const pose = hooperPose({ ...man.look, build }, { anim: 'lane', frame, view, left: true, moving: false, ball: false });
        if (view === 'side') expect(pose.nearArm.wrist[1] - pose.farArm.wrist[1]).toBeGreaterThan(4);
        for (const { shoulder, elbow, wrist } of [pose.nearArm, pose.farArm]) {
          expect(elbow[1]).toBeGreaterThan(shoulder[1] + 5);
          expect(Math.hypot(wrist[0] - shoulder[0], wrist[1] - shoulder[1])).toBeLessThan(32);
          if (view === 'side') {
            expect(wrist[0]).toBeGreaterThan(elbow[0]);
            expect(wrist[0]).toBeGreaterThanOrEqual(shoulder[0]);
          } else {
            expect(Math.abs(wrist[0] - shoulder[0])).toBeLessThan(16);
          }
        }
      }
    }
  });
});

describe('finding the ring at the line', () => {
  it('keeps the same bounce, fingers and shoes in all six views, with a different outline for each shot form', () => {
    const man = new Stage(new HoopsSim(home, away, 6).snapshot()).men[13]!;
    const frames = new HooperFrames();
    for (const handle of ['standard', 'low', 'hang'] as const) for (const view of VIEWS) for (const left of [false, true]) {
      const outlines = new Set<string>();
      for (const shotForm of ['standard', 'snap', 'high'] as const) {
        const h = { ...man, look: { ...man.look, shotForm, motion: { ...motionFor(), handle } } };
        for (let frame = 0; frame < FRAMES.dribble; frame++) {
          const p: HooperPicture = { anim: 'dribble', view, left, frame, moving: false, ball: true };
          const line = { ...p, atLine: true };
          const base = hooperPose(h.look, p);
          const pose = hooperPose(h.look, line);
          expect([pose.near, pose.far, pose.hip, pose.ball, pose.spin]).toEqual([base.near, base.far, base.hip, base.ball, base.spin]);
          for (const arm of ['nearArm', 'farArm'] as const) {
            expect([pose[arm].wrist, pose[arm].hand, pose[arm].aim]).toEqual([base[arm].wrist, base[arm].hand, base[arm].aim]);
          }
          if (frame === 0) expect(pose).toEqual(base);
          if (frame !== 6) continue;
          expect(pose.headAngle).toBeLessThan(-8);
          expect(frames.key(h, line)).not.toBe(frames.key(h, p));
          const wrapped = { ...line, frame: frame + FRAMES.dribble };
          expect(frames.key(h, wrapped)).toBe(frames.key(h, line));
          expect(hooperPose(h.look, wrapped)).toEqual(pose);
          expect(hooperAnchors(h.look, line).ball).toEqual(hooperAnchors(h.look, p).ball);
          expect(paintHooper(h, line).data).not.toEqual(paintHooper(h, p).data);
          outlines.add(pose.neck.join(','));
        }
      }
      expect(outlines.size).toBe(3);
    }
  });

  it('looks up once per attempt, with the return pass, lane, gather and release left alone', () => {
    const sim = new HoopsSim(home, away, 6);
    const stage = new Stage(sim.snapshot());
    const calm = new Stage(sim.snapshot(), undefined, undefined, true);
    const history: HoopsSnapshot['events'] = [];
    const looks: number[][] = [];
    const releases: number[] = [];
    let passing = false;
    const repeat: HoopsSnapshot[] = [];
    let last = -1;
    // Two attempts off one whistle, including the tap back to the same shooter.
    while (sim.snapshot().tick < 270) {
      sim.step();
      const s = sim.snapshot();
      history.push(...s.events);
      for (const v of [stage, calm]) {
        readMoments(history, s.tick, v.moments, s.men);
        v.update(s, s, 0, TICK_S, false, history);
      }
      const b = s.ball;
      expect(calm.bodies.some(body => body.picture.atLine)).toBe(false);
      if (s.phase === 'free-throw' && b.kind === 'pass') passing = true;
      if (passing && s.phase === 'free-throw' && b.kind === 'held' && b.dribbling) repeat.push(structuredClone(s));
      if (b.kind === 'shot' && b.points === 1 && s.tick === b.t0) releases.push(s.tick);
      if (s.phase === 'free-throw' || s.phase === 'shot') expect(stage.ball).toEqual(calm.ball);
      stage.bodies.forEach(({ picture: p }, i) => {
        if (!p.atLine) return;
        if (s.phase !== 'free-throw' || b.kind !== 'held' || !b.dribbling) throw new Error('look outside a free-throw dribble');
        expect([i, stage.ball.by, p.anim, p.moving]).toEqual([b.by, b.by, 'dribble', false]);
        if (p.frame === 6) {
          expect(stage.bodies.filter(body => body.picture.anim === 'lane')).toHaveLength(5);
        }
        if (last !== s.tick - 1) looks.push([]);
        looks[looks.length - 1]!.push(p.frame);
        last = s.tick;
      });
    }
    expect(passing).toBe(true);
    expect(releases).toHaveLength(2);
    expect(looks).toHaveLength(2);
    expect(looks[0]).toEqual(looks[1]);
    expect(looks[0]).toContain(6);

    // A direct seek restarts the bounce in the hand, just like a fresh load.
    const [start, next, end] = repeat.slice(5, 8);
    if (!start || start.ball.kind !== 'held') throw new Error('missing second attempt');
    const by = start.ball.by;
    for (const v of [stage, new Stage(start)]) {
      readMoments(history, start.tick, v.moments, start.men);
      v.update(start, start, 0, 0, true, history);
      expect(v.bodies[by]!.picture.atLine).toBeFalsy();
      v.update(start, next!, 1, TICK_S, false, history);
      v.update(next!, end!, 1, TICK_S, false, history);
      expect(v.bodies[by]!.picture.atLine).toBe(true);
      expect(v.bodies[by]!.hooper.look.shotForm).toBe('high');
    }
  });
});
