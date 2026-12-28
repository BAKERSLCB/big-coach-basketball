// One picture and one ball, from the open-court approach to the next touch.
import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { attackDir, hoopOf } from '../../../src/match/hoops/court';
import { applyHoops, HOOPS } from '../../../src/match/hoops/knobs';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { netFrame, readMoments, rimBend, rimShake } from '../../../src/match/hoops/view/anim';
import { BALL_TURNS, hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { NET, RIM_RX } from '../../../src/match/hoops/view/art/hoop';
import { courtToWorld, LIFT_PX } from '../../../src/match/hoops/view/layout';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const factory = hoopsFactory(home, away);
function draw(r: Runner<HoopsSnapshot>, alpha = 1, warm?: Stage) {
  const stage = warm ?? new Stage(r.cur);
  readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
  stage.update(r.prev, r.cur, alpha, warm ? TICK_S / 3 : 0, !warm, r.history);
  return stage;
}

function passage(seed: number, start: number, stop: number, check: (stage: Stage, r: Runner<HoopsSnapshot>, step: number) => void) {
  const r = new Runner(factory, seed);
  r.seek(start);
  const stage = draw(r);
  while (r.tick < stop) {
    r.step();
    for (const u of [1 / 3, 2 / 3, 1]) {
      const { x, ground, height } = stage.ball;
      draw(r, u, stage);
      expect(stage.bodies.filter(b => holding(b.picture)).length + Number(stage.ball.loose)).toBe(1);
      check(stage, r, Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - ground + height));
    }
  }
}

describe('the contact and next touch', () => {
  it('turns back on a jumper, stops on the floor and stays still with reduced motion', () => {
    const r = new Runner(factory, 1);
    r.seek(795);
    const v = draw(r);
    const still = new Stage(r.cur, undefined, undefined, true);
    const seen = new Set<number>();
    while (r.tick < 803) {
      r.step();
      for (const u of [1 / 3, 2 / 3, 1]) {
        draw(r, u, v);
        draw(r, u, still);
        expect(v.ctx.snap.ball.kind).toBe('shot');
        const frame = v.ballFrame();
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(BALL_TURNS);
        expect(frame).toBe(draw(r, u).ballFrame());
        expect(still.ballFrame()).toBe(0);
        seen.add(frame);
      }
    }
    expect(seen.size).toBeGreaterThan(8);
    r.seek(1554);
    const floor = draw(r).ballFrame();
    r.seek(1560);
    expect(draw(r).ballFrame()).toBe(floor);
  });

  it('uses the recorded drop duration even when the lab rounds it to one tick', () => {
    const r = new Runner(factory, 1);
    r.seek(806);
    const undo = applyHoops({ 'inbound.netDrop': 0.01 });
    try {
      r.step();
      expect(r.cur.ball).toMatchObject({ kind: 'loose', t0: 807, ticks: 1 });
      r.step();
      const b = draw(r, 2 / 3).ball;
      expect(b.height).toBeGreaterThan(0);
      expect(b.height).toBeLessThan(HOOPS.court.rimHeight * LIFT_PX);
    } finally {
      undo();
    }
  });

  it('pulls the mesh on a make and recoils sooner on a dunk, without a shake under reduced motion', () => {
    const r = new Runner(factory, 1);
    const net = (tick: number, end: 1 | -1) => {
      r.seek(tick);
      const m = draw(r).moments;
      const frames = Array.from({ length: 14 }, (_, i) => netFrame(m, tick + i, end));
      expect(frames[0]).toBe(NET.swish);
      expect(frames.indexOf(NET.stretch)).toBeGreaterThan(0);
      expect(frames.indexOf(NET.whip)).toBeGreaterThan(frames.indexOf(NET.stretch));
      expect(frames[frames.length - 1]).toBe(NET.rest);
      expect(netFrame(m, tick + 3, end, true)).toBe(NET.swish);
      expect(netFrame(m, tick + 10, end, true)).toBe(NET.rest);
      return frames.indexOf(NET.whip);
    };
    expect(net(106, -1)).toBeLessThan(net(807, 1));
    r.seek(106);
    const slam = draw(r).moments;
    expect(rimBend(r.cur, slam, 106, -1, true)).toBeGreaterThan(0);
    expect(rimBend(r.cur, slam, 108, -1, true)).toBe(rimBend(r.cur, slam, 106, -1, true));
    expect(rimBend(r.cur, slam, 112, -1, true)).toBe(0);
    r.seek(984);
    const soft = draw(r).moments;
    r.seek(3519);
    const hard = draw(r).moments;
    expect(rimShake(soft, 989, -1)).toBe(0);
    expect(Math.abs(rimShake(hard, 3524, -1))).toBeGreaterThan(0);
    expect(rimShake(hard, 3520, -1, true)).toBe(0);
    expect(netFrame(hard, 3520, -1, true)).toBe(NET.rest);
  });

  it.each([[1, 1705, 3], [1, 2864, 4], [6, 6192, 9], [19, 561, 5]])(
    'keeps the closing wrist on the moving ring after a shooting foul at %i/%i', (seed, made, who) => {
      passage(seed, made - 26, made + 10, (v, r) => {
        const { time, snap } = v.ctx;
        if (time < made || time >= made + 10) return;
        const b = v.bodies[who]!;
        const side = snap.players[who]!.side;
        const h = hoopOf(side);
        const ring = courtToWorld(h.x, h.y, HOOPS.court.rimHeight);
        const y = ring.y + rimBend(snap, v.moments, time, attackDir(side)) * LIFT_PX;
        const a = hooperAnchors(b.hooper.look, b.picture);
        const wrist = Math.min(...[a.nearHand, a.farHand].map(q =>
          Math.hypot(b.x + q.x * HOOPER_SCALE - ring.x, b.ground - b.up + q.y * HOOPER_SCALE - y)));
        expect(wrist, String(time)).toBeLessThan(6);
        if (time === r.tick) {
          const cold = draw(r).bodies[who]!;
          expect(cold.picture).toEqual(b.picture);
          expect(cold.x).toBeCloseTo(b.x);
          expect(cold.ground - cold.up).toBeCloseTo(b.ground - b.up);
        }
      });
    });

  it.each([
    [1, 1705, 3], [1, 2864, 4], [6, 6192, 9], // lobs and a reverse on a whistle
    [7, 1819, 0], [10, 4103, 6], // fouled jumpers
    [1, 106, 8], [1, 807, 2], [1, 5119, 8], // normal dunk, jumper, first of two
  ])('drops through the net before leaving the basket at %i/%i', (seed, made, who) => {
    let inside = false, out = false, caught = false;
    passage(seed, made - 25, made + 50, (v, r, step) => {
      const { time, snap } = v.ctx;
      if (time < made || caught) return;
      const { ball, moments: m } = v;
      const side = snap.players[who]!.side;
      const dir = attackDir(side);
      const h = hoopOf(side);
      const p = courtToWorld(h.x, h.y);
      const y = ball.ground - ball.height - (p.y - (HOOPS.court.rimHeight - rimBend(snap, m, time, dir)) * LIFT_PX);
      if (time === made) {
        expect(snap.events.find(e => e.kind === 'make')).toMatchObject({ player: who, side });
        if (m.makeFouled) expect(snap.events.find(e => e.kind === 'free-throws')).toMatchObject({ player: who, shots: 1 });
      }
      expect(step, String(time)).toBeLessThan(6);
      if (ball.by >= 0) {
        if (m.makeFouled) expect(ball.by).toBe(who);
        caught = true;
        return;
      }
      if (!out) {
        expect(Math.abs(ball.x - p.x), String(time)).toBeLessThan(2.5);
        if (y >= 0 && y <= 12) {
          inside = true;
          // Hoop sprites sort at the rounded floor point ±0.01.
          expect(ball.depth).toBe(Math.round(p.y));
        }
        out = y > 12;
      }
      if (time === r.tick) {
        const cold = draw(r).ball;
        expect(cold.x, String(time)).toBeCloseTo(ball.x);
        expect(cold.ground - cold.height, String(time)).toBeCloseTo(ball.ground - ball.height);
      }
      if (time >= made + 5) expect(out).toBe(true);
    });
    expect({ inside, out, caught }).toEqual({ inside: true, out: true, caught: true });
  });

  it.each([[11, 3602], [10, 10689], [15, 3674], [24, 9607]])(
    'keeps a rebound tucked through a delayed award and a cold seek at %i/%i', (seed, take) => {
      let held = -1;
      passage(seed, take - 8, take + 3, (v, r, step) => {
        const { time } = v.ctx;
        if (time === take - 1) held = v.ball.by;
        if (time < take) return;
        const cold = draw(r, time - r.tick + 1);
        expect(held).toBeGreaterThanOrEqual(0);
        expect(v.ball.by).toBe(held);
        expect(v.bodies[held]!.picture.weight?.move).not.toBe('collect');
        expect(cold.bodies[held]!.picture.weight?.move).not.toBe('collect');
        expect(cold.ball.height).toBeCloseTo(v.ball.height);
        if (time === take) {
          expect(r.cur.events.find(e => e.kind === 'rebound')?.player).toBe(held);
          expect(step).toBeLessThan(3);
        }
      });
    });

  it.each([[1, 7948, 4], [4, 8705, 1], [9, 7825, 8]])(
    'meets a deflected ball on the floor after the block at %i/%i', (seed, take, who) => {
      passage(seed, take - 20, take, (v, r, step) => {
        if (v.ctx.time < take - 1) return;
        expect(step).toBeLessThan(6);
        if (v.ctx.time < take) {
          expect(v.ball.by).toBe(-1);
          return;
        }
        expect(v.ball.by).toBe(who);
        expect(v.bodies[who]!.picture.weight?.move).toBe('collect');
        expect(draw(r).ball.height).toBeCloseTo(v.ball.height);
        expect(v.ball.height).toBeLessThan(6);
      });
    });

  it.each([[1172, 11756, 11781, 3], [7, 564, 584, 2], [344, 3044, 3058, 0], [1, 4260, 4303, 8], [1, 9496, 9515, 8], [3, 804, 848, 5], [16, 11140, 11184, 1]])(
    'meets the ball low, on the actual award, after %i/%i', (seed, miss, take, who) => {
      passage(seed, miss - 5, take + 7, (v, r, step) => {
        const { time, snap } = v.ctx;
        if (time < miss) return;
        const b = v.bodies[who]!;
        if (time <= take) expect(step, String(time)).toBeLessThan(6);
        if (time < take) {
          expect(v.ball.by).toBe(-1);
          if (time >= take - 1) {
            expect(b.up).toBe(0);
            const p = hooperPose(b.hooper.look, b.picture);
            expect(p.nearArm.hand).toBe('open');
            expect(p.farArm.hand).toBe('open');
          }
        }
        if (time === take) {
          expect(snap.events.find(e => e.kind === 'rebound')?.player).toBe(who);
          if (snap.events.some(e => e.kind === 'foul')) {
            expect(v.ball.by).toBe(-1);
            expect(snap.phase).toBe('inbound');
          } else {
            expect(v.ball.by).toBe(who);
            expect(b.picture.anim).toBe('rebound');
            if (take - miss > Math.round(HOOPS.rebound.caromTime / TICK_S)) {
              expect(v.ball.height).toBeLessThan(6);
              expect(b.picture.weight?.move).toBe('collect');
            }
          }
        }
        if (time === r.tick && time <= take) {
          const cold = draw(r).ball;
          expect(cold.by).toBe(v.ball.by);
          expect(cold.x, String(time)).toBeCloseTo(v.ball.x);
          expect(cold.ground - cold.height, String(time)).toBeCloseTo(v.ball.ground - v.ball.height);
        }
        if (miss === 4260 && time === take + 7) expect(b.picture.anim).toBe('pass');
      });
    });

  it.each([[6, 104, 124, 8], [8, 7861, 7883, 7], [8, 4956, 4970, 8]])(
    'returns a miss to the right hands at the line at %i/%i', (seed, miss, take, who) => {
      passage(seed, miss - 5, take, (v, r, step) => {
        if (v.ctx.time < miss) return;
        expect(step, String(v.ctx.time)).toBeLessThan(6);
        expect(v.ball.by).toBe(v.ctx.time === take ? who : -1);
        if (v.ctx.time === r.tick) {
          const cold = draw(r).ball;
          expect(cold.x).toBeCloseTo(v.ball.x);
          expect(cold.ground - cold.height).toBeCloseTo(v.ball.ground - v.ball.height);
        }
      });
    });

  it.each([[6, 10988, 5, 8], [23, 9116, 6, 8], [11, 209, 0, 4]])(
    'leaves a late miss on the floor for the teammate who gets there at %i/%i', (seed, take, chasing, winner) => {
      passage(seed, take - 16, take, (v, _r, step) => {
        const { snap, time } = v.ctx;
        expect(step, String(time)).toBeLessThan(6);
        if (time < take) {
          expect(snap.ball).toMatchObject({ kind: 'loose', chaser: chasing });
          expect(v.ball.by).toBe(-1);
        } else {
          expect(snap.events.find(e => e.kind === 'rebound')?.player).toBe(winner);
          expect(v.ball.by).toBe(winner);
          expect(v.ball.height).toBeLessThan(6);
        }
      });
    });

  it.each([[1, 984], [1, 2823], [1, 3519], [1, 2397], [1, 4782], [8, 349], [8, 4956], [8, 7861], [1172, 11938]])(
    'sends a miss clear of the net at %i/%i', (seed, tick) => {
      passage(seed, tick - 12, tick + 8, (v, r, step) => {
        const { time } = v.ctx;
        if (time < tick || v.ball.by >= 0) return;
        const dir = attackDir(v.moments.missSide);
        const hoop = hoopOf(v.moments.missSide);
        const ring = courtToWorld(hoop.x, hoop.y, HOOPS.court.rimHeight);
        const y = v.ball.ground - v.ball.height - ring.y;
        if (y >= 0 && y < 6) expect(Math.abs(v.ball.x - ring.x), String(time)).toBeGreaterThan(RIM_RX);
        expect(step, String(time)).toBeLessThan(6);
        expect([NET.swish, NET.stretch, NET.whip]).not.toContain(netFrame(v.moments, time, dir));
        if (time === r.tick) {
          const cold = draw(r).ball;
          expect(cold.x).toBeCloseTo(v.ball.x);
          expect(cold.ground - cold.height).toBeCloseTo(v.ball.ground - v.ball.height);
        }
      });
    });

  it('waits for the last shot to reach the basket at the horn', () => {
    passage(33, 12240, 12246, (v, r, step) => {
      if (r.tick < 12246) return;
      expect(step).toBeLessThan(6);
      expect(netFrame(v.moments, v.ctx.time, 1)).toBe(v.ctx.time < 12246 ? NET.rest : NET.swish);
    });
  });

  it('keeps a miss loose through the break until the sideline inbound starts', () => {
    passage(11, 6144, 6206, (v, r, step) => {
      if (v.ctx.time < 6146) return;
      expect(step, String(v.ctx.time)).toBeLessThan(6);
      expect(v.ball.by).toBe(-1);
      if (v.ctx.time === r.tick && r.tick > 6200) {
        expect(v.ball.x).toBeCloseTo(draw(r).ball.x);
        expect(v.ball.height).toBeCloseTo(draw(r).ball.height);
      }
    });
  });

  it.each([2146, 5736, 10290])('keeps the swat off the rim through the recovery at 11/%i', tick => {
    passage(11, tick - 8, tick + 12, (v) => {
      if (v.ctx.time < tick) return;
      for (const dir of [-1, 1] as const) {
        expect(netFrame(v.moments, v.ctx.time, dir)).toBe(NET.rest);
        expect(rimShake(v.moments, v.ctx.time, dir)).toBe(0);
      }
      if (v.ctx.time === tick + 12) expect(v.ball.by).toBe(v.ctx.snap.events.find(e => e.kind === 'rebound')!.player);
    });
  });
});
