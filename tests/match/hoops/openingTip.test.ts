// Follow the painted fingers, faces and single ball, including the interpolated
// pictures when the runner already knows which side won.
import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { HooperFrames, PAINT, type Worn } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, FLOOR, hooperPose, type Arm } from '../../../src/match/hoops/view/art/hooper/poses';
import { cameraTarget, courtToWorld, hoopsLayout, toScreen } from '../../../src/match/hoops/view/layout';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const cases = [
  ['big-prawns', 'blowflies', 7, 4, 0],
  ['red', 'blue', 2, 9, 5],
] as const;

function opening(home: string, away: string, seed: number, heights?: readonly [number, number], until = 26) {
  const sides = labSides(home, away);
  const sim = new HoopsSim(sides.home, sides.away, seed);
  const snaps: HoopsSnapshot[] = [];
  for (let i = 0; i <= until; i++) {
    if (i) sim.step();
    const s = structuredClone(sim.snapshot());
    // Vary the drawings without changing the contest or its winner.
    if (heights) for (const p of s.players) {
      if (p.slot === 4) s.men[p.man]!.heightCm = heights[p.side === 'home' ? 0 : 1];
    }
    snaps.push(s);
  }
  const history = snaps.flatMap(s => s.events);
  const draw = (stage: Stage, time: number, step = 0) => {
    // Frame stepping paints the end of the previous tick. Live playback
    // already has the next simulation result when the same picture appears.
    const tick = !step && time > 0 ? Math.ceil(time) - 1 : Math.floor(time);
    const prev = snaps[tick]!;
    const cur = snaps[tick + 1]!;
    readMoments(history, cur.tick, stage.moments, cur.men);
    stage.update(prev, cur, time - tick, step * TICK_S, !step, history);
  };
  return { snaps, history, draw };
}

function distances(stage: Stage, i: number) {
  const b = stage.bodies[i]!;
  const f = b.picture;
  const q = hooperPose(b.hooper.look, f);
  const ball = stage.ball;
  const gap = (x: number, y: number) => Math.hypot(
    b.x + (f.left ? -1 : 1) * (x - CENTRE) * HOOPER_SCALE / 2 - ball.x,
    b.ground - b.up + (y - FLOOR) * HOOPER_SCALE / 2 - (ball.ground - ball.height),
  );
  const finger = (a: Arm) => {
    const r = a.aim * Math.PI / 180;
    return gap(a.wrist[0] + 20 * Math.cos(r), a.wrist[1] + 20 * Math.sin(r));
  };
  return {
    head: gap(q.neck[0] + (f.view === 'front' ? 4 : 2), q.neck[1] - 22 + q.headLift),
    lead: finger(q.farArm), off: finger(q.nearArm), wrist: gap(...q.farArm.wrist), q,
  };
}

describe('the opening jump', () => {
  it.each(cases)('keeps the tap visible in %s v %s when the display drops to 15 Hz', (home, away, seed, winner) => {
    const { snaps, draw } = opening(home, away, seed);
    const stage = new Stage(snaps[0]!);
    // At normal speed the next paint can land anywhere in this interval.
    for (let sample = 0; sample <= 16; sample++) {
      const t = 18 + sample / 16 / 15 / TICK_S;
      draw(stage, t);
      expect(distances(stage, winner).lead, 'winning fingers at ' + t).toBeLessThan(4.5);
      expect(distances(stage, winner === 4 ? 9 : 4).lead).toBeGreaterThan(6);
    }
  });

  it.each(cases)('holds centre court through the touch when stepping %s v %s', (home, away, seed) => {
    const { snaps } = opening(home, away, seed);
    for (const l of [hoopsLayout({ w: 844, h: 390 }), hoopsLayout({ w: 667, h: 375 })]) {
      const ball = snaps[17]!.ballAt;
      const centre = courtToWorld(ball.x, ball.y);
      let cam = cameraTarget(l, snaps[17]!);
      expect(toScreen(l, cam, centre).x).toBeCloseTo(l.court.x + l.court.w / 2);
      expect(cameraTarget(l, snaps[18]!, undefined, 17.9)).toEqual(cam);
      expect(cameraTarget(l, snaps[18]!)).toEqual(cam);
      for (let t = 19; t <= 24; t++) {
        const next = cameraTarget(l, snaps[t]!);
        expect(Math.hypot(next.x - cam.x, next.y - cam.y) * l.artPx, 'step ' + t).toBeLessThan(20);
        cam = next;
      }
    }
  });

  it.each(cases)('%s v %s has one fingertip tap and one catch', (home, away, seed, winner, guard) => {
    const { snaps, history, draw } = opening(home, away, seed);
    expect(history.find(e => e.kind === 'tip-off')).toMatchObject({ tick: 18, player: winner });
    expect(snaps[18]!.ball).toMatchObject({ kind: 'pass', ticks: 6, passer: winner, receiver: guard });
    const stage = new Stage(snaps[0]!);
    for (let tick = 0; tick <= 24; tick++) {
      draw(stage, tick);
      const owners = stage.bodies.flatMap(({ picture }, i) => holding(picture) ? [i] : []);
      expect(owners, 'tick ' + tick).toEqual(tick < 24 ? [] : [guard]);
      expect(stage.ball.loose).toBe(tick < 24);
      expect(stage.ball.by).toBe(tick < 24 ? -1 : guard);
      if (tick !== 18) continue;
      const touch = distances(stage, winner);
      expect(touch.q.farArm.hand).toBe('open');
      expect(touch.lead).toBeLessThan(3.5);
      expect(touch.wrist).toBeGreaterThan(6);
      expect(touch.off).toBeGreaterThan(14);
      expect(distances(stage, winner === 4 ? 9 : 4).lead).toBeGreaterThan(6);
    }
    draw(stage, 23.999);
    const { x, ground, height } = stage.ball;
    draw(stage, 24);
    expect(Math.hypot(x - stage.ball.x, ground - height - stage.ball.ground + stage.ball.height)).toBeLessThan(0.05);
  });

  it.each([
    ['red', 'blue', 1],
    ['big-prawns', 'blowflies', 2],
  ] as const)('keeps the receiving guard turned up court in %s v %s', (home, away, seed) => {
    const { snaps, draw } = opening(home, away, seed);
    // Even a tall opponent in the passing lane has to fit under the arc.
    for (const s of snaps) s.men[s.players[0]!.man]!.heightCm = 203;
    const stage = new Stage(snaps[0]!);
    expect(snaps[18]!.ball).toMatchObject({ receiver: 5 });
    for (let k = 18 * 3; k <= 25 * 3; k++) {
      draw(stage, k / 3, k === 18 * 3 ? 0 : 1 / 3);
      expect(stage.bodies[5]!.picture, 'guard at ' + k / 3).toMatchObject({ view: 'back', left: true });
      if (k <= 24 * 3) {
        const other = distances(stage, 0);
        expect(other.head, 'other guard at ' + k / 3).toBeGreaterThan(10);
        expect(Math.min(other.lead, other.off), 'other guard at ' + k / 3).toBeGreaterThan(4);
      }
    }
  });

  it.each([
    ['red.tight.legs60', 'blue', 3, 0],
    ['blue', 'red.tight.legs60', 7, 5],
  ] as const)('keeps the tired guard in his own stride as he retreats in %s v %s', (home, away, seed, defender) => {
    const { snaps, draw } = opening(home, away, seed);
    const stage = new Stage(snaps[0]!);
    for (let t = 22; t <= 25; t++) {
      draw(stage, t);
      expect(stage.bodies[defender]!.picture.anim).toBe('trudge');
      expect(distances(stage, defender).head).toBeGreaterThan(10);
    }
  });

  it.each(cases)('both centres spring and land as the ball clears their faces in %s v %s', (home, away, seed) => {
    for (const heights of [[180, 216], [216, 180]] as const) {
      const { snaps, draw } = opening(home, away, seed, heights);
      const stage = new Stage(snaps[0]!);
      let previous: { x: number; y: number } | undefined;
      const height = [0, 0];
      const elbows = new Map<string, [number, number]>();
      draw(stage, 0);
      const feet = stage.bodies.map(b => [b.x, b.ground]);
      for (let frame = 0; frame <= 24 * 6; frame++) {
        const t = frame / 6;
        draw(stage, t, frame ? 1 / 6 : 0);
        const { x, ground, height: up } = stage.ball;
        const y = ground - up;
        expect(stage.bodies.filter(b => holding(b.picture)).length + Number(stage.ball.loose)).toBe(1);
        if (previous) expect(Math.hypot(x - previous.x, y - previous.y), 'ball at ' + t).toBeLessThan(3);
        previous = { x, y };
        // In this projection the long tap also crosses the other guard.
        if (t >= 18) for (const i of [0, 5]) expect(distances(stage, i).head, 'guard ' + i + ' at ' + t).toBeGreaterThan(10);
        for (const [index, i] of [4, 9].entries()) {
          const b = stage.bodies[i]!;
          const d = distances(stage, i);
          expect(d.head, 'head ' + i + ' at ' + t).toBeGreaterThan(10);
          if (t < 18) expect(d.lead, 'early touch ' + i + ' at ' + t).toBeGreaterThan(4);
          if (t <= 18) expect([b.x, b.ground]).toEqual(feet[i]);
          if (t < 24) for (const side of ['nearArm', 'farArm'] as const) {
            const arm = d.q[side];
            // Watch for an elbow suddenly bending the other way.
            const x = arm.elbow[0] - arm.shoulder[0], y = arm.elbow[1] - arm.shoulder[1];
            const prev = elbows.get(i + side);
            if (prev) expect(Math.hypot(x - prev[0], y - prev[1]), side + ' at ' + t).toBeLessThan(18);
            elbows.set(i + side, [x, y]);
            for (const p of [arm.shoulder, arm.wrist]) {
              expect(Math.hypot(p[0] - arm.elbow[0], p[1] - arm.elbow[1])).toBeLessThan(22);
            }
          }
          const change = b.up - height[index]!;
          expect(Math.abs(change)).toBeLessThan(1.6);
          expect(t <= 18 ? change : -change).toBeGreaterThanOrEqual(-1e-6);
          height[index] = b.up;
          if (t === 18) expect(b.up).toBeGreaterThan(6);
          if (t === 24) expect(b).toMatchObject({ up: 0, away: false });
        }
      }
    }
  });

  it('does not reveal the winner on a subframe of the toss', () => {
    const draws = [7, 2].map(seed => {
      const { draw, snaps } = opening('red', 'blue', seed);
      const stage = new Stage(snaps[0]!);
      return (time: number) => {
        draw(stage, time);
        return [structuredClone(stage.ball), ...[4, 9].map(i => structuredClone(stage.bodies[i]!.picture))];
      };
    });
    for (const t of [0, 10, 14, 17, 17.33, 17.99]) expect(draws[0]!(t)).toEqual(draws[1]!(t));
    expect(draws[0]!(18)).not.toEqual(draws[1]!(18));
  });

  it.each(cases)('agrees live, on a seek and with reduced motion in %s v %s', (home, away, seed) => {
    const { draw, snaps } = opening(home, away, seed);
    const frame = (s: Stage) => structuredClone({
      ball: s.ball, pair: [4, 9].map(i => {
        const { x, ground, up, picture } = s.bodies[i]!;
        return { x, ground, up, picture };
      }),
    });
    const live = new Stage(snaps[0]!);
    const frames = Array.from({ length: 24 * 3 }, (_, k) => {
      draw(live, k / 3, k ? 1 / 3 : 0);
      return frame(live);
    });
    for (const calm of [false, true]) {
      const seek = new Stage(snaps[0]!, undefined, undefined, calm);
      for (const k of [54, 64, 53, 55, 0, 40, 71, 54, 0]) {
        draw(seek, k / 3);
        expect(frame(seek)).toEqual(frames[k]);
      }
    }
  });

  it.each([
    ...cases,
    ['big-prawns', 'blowflies', 2, 9, 5],
  ] as const)('replays the same tap, catch and first push after a seek in %s v %s seed %i', (home, away, seed, _winner, guard) => {
    const { draw, snaps } = opening(home, away, seed, undefined, 70);
    const stepped = new Stage(snaps[0]!);
    const live = new Stage(snaps[0]!);
    const seek = new Stage(snaps[0]!);
    const frame = (s: Stage) => ({
      ball: { ...s.ball },
      faces: [guard, 4, 9].map(i => {
        const { view, left } = s.bodies[i]!.picture;
        return { view, left };
      }),
    });
    draw(live, 16);
    for (let tick = 17; tick <= 25; tick++) {
      draw(stepped, tick);
      const expected = frame(stepped);
      for (let k = 1; k <= 3; k++) draw(live, tick - 1 + k / 3, 1 / 3);
      expect(live.ball, 'live at ' + tick).toEqual(expected.ball);
      expect(frame(live).faces[0], 'guard at ' + tick).toEqual(expected.faces[0]);
      // A turn after the catch can leave the guard side-on. It must not
      // change the shoulder he showed the passer, or the end of the flight.
      for (const from of [27, 70]) {
        draw(seek, from);
        draw(seek, tick);
        expect(frame(seek), from + ' to ' + tick).toEqual(expected);
      }
    }
  });

  it.each(cases)('starts the bounce from the same grip when a slow paint skips the catch in %s v %s', (home, away, seed, _, guard) => {
    const { draw, snaps } = opening(home, away, seed);
    for (const t of [23.8, 23.96]) {
      const first = t + 1 / 15 / TICK_S;
      const frame = (skip: boolean) => {
        const stage = new Stage(snaps[0]!);
        draw(stage, t);
        if (!skip) draw(stage, t + 2 / 3, 2 / 3);
        draw(stage, first, skip ? 4 / 3 : 2 / 3);
        expect(stage.bodies[guard]!.picture.anim).toBe('dribble');
        return stage.ball;
      };
      expect(frame(true)).toEqual(frame(false));
    }
  });

  it('paints both jumpers in time even on a busy frame', () => {
    const { draw, snaps } = opening('red', 'blue', 2);
    const stage = new Stage(snaps[0]!);
    const store = new HooperFrames();
    draw(stage, 18);
    store.begin(false);
    const worn = (): Worn => ({ man: null, ball: false, shown: '', waited: 0 });
    for (const b of stage.bodies.slice(0, PAINT.most)) store.next(worn(), b.hooper, b.picture);
    for (const i of [4, 9]) {
      const b = stage.bodies[i]!;
      const on = { ...worn(), man: b.hooper };
      expect(store.next(on, b.hooper, b.picture)).toBe(store.key(b.hooper, b.picture));
    }
  });
});
