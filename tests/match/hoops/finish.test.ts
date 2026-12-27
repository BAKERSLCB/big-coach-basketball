// Run the actual correction, swing, landing and next touch through the same
// animator on a seek and in play. The camera can outlive a celebration.
import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { attackDir, hoopOf } from '../../../src/match/hoops/court';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments, rimBend } from '../../../src/match/hoops/view/anim';
import { hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { courtToWorld, LIFT_PX } from '../../../src/match/hoops/view/layout';
import { FINISH } from '../../../src/match/hoops/view/show/choreo';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const factory = hoopsFactory(home, away);

function draw(r: Runner<HoopsSnapshot>, stage = new Stage(r.cur), alpha = 1, dt = 0) {
  readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
  stage.update(r.prev, r.cur, alpha, dt, dt === 0, r.history);
  return stage;
}

describe('back on defence after a dunk', () => {
  it('snaps the visitors’ rim, bends both knees, nods to the passer and gets back', () => {
    const r = new Runner(factory, 1);
    r.seek(106);
    const landing = draw(r);
    expect(landing.moments.makeAssist).toBe(7);
    expect(landing.bodies[8]!.picture.anim).toBe('dunkHang');
    expect(rimBend(r.cur, landing.moments, 106, -1)).toBeGreaterThan(0.25);
    expect(Math.abs(rimBend(r.cur, landing.moments, 115, -1))).toBeLessThan(0.08);
    r.seek(115);
    const feet = draw(r).bodies[8]!;
    expect(feet.up).toBe(0);
    expect(feet.picture).toMatchObject({ anim: 'dunkHang', frame: 6 });
    r.seek(119);
    const head = draw(r).bodies[8]!.picture;
    expect(head).toMatchObject({ anim: 'nod', ball: false });
    const feed = r.history.find(e => e.kind === 'make' && e.tick === 106)!;
    feed.assistMan = -1;
    expect(draw(r).bodies[8]!.picture.anim).not.toBe('nod');
    delete feed.assist;
    expect(draw(r).bodies[8]!.picture.anim).not.toBe('nod');
    r.seek(131);
    expect(draw(r).show).toBeNull();
  });

  it.each([[17, 8291, 8315, 8331, 3], [23, 3143, 3180, 3185, 8], [350, 12740, 12765, 12769, 8]])(
    'releases the scorer before the next play, Red v Blue %i', (seed, made, inbound, next, who) => {
      const r = new Runner(factory, seed);
      r.seek(made - 16);
      const stage = new Stage(r.cur);
      let most = 0;
      while (r.tick < next) {
        r.step();
        const b = stage.bodies[who]!;
        for (let k = 1; k <= 3; k++) {
          const { x, ground } = b;
          draw(r, stage, k / 3, TICK_S / 3);
          if (r.tick > made + 7 && r.tick < inbound) most = Math.max(most, Math.hypot(b.x - x, b.ground - ground));
        }
        if (r.tick < inbound) continue;
        for (const v of [stage, draw(r)]) {
          expect(v.show, String(r.tick)).toBeNull();
          expect(['nod', 'celebrate', 'swagger']).not.toContain(v.bodies[who]!.picture.anim);
        }
      }
      expect(most).toBeLessThan(6);
    });

  it.each([[1, 106, 8], [1, 447, 4], [3, 6919, 8], [115, 5899, 5]])(
    'hangs by a hand from the moving ring in play and after a seek, seed %i tick %i', (seed, rim, who) => {
      const r = new Runner(factory, seed);
      r.seek(rim - 4);
      const stage = draw(r);
      const side = r.cur.players[who]!.side;
      const h = hoopOf(side);
      const ring = courtToWorld(h.x, h.y, HOOPS.court.rimHeight);
      let checked = 0;
      while (r.tick < rim + FINISH.hang / TICK_S) {
        r.step();
        for (let k = 1; k <= 3; k++) {
          const b = stage.bodies[who]!;
          const x = b.x, y = b.ground - b.up;
          draw(r, stage, k / 3, TICK_S / 3);
          const { time, snap } = stage.ctx;
          if (time < rim) continue;
          expect(Math.hypot(b.x - x, b.ground - b.up - y), 'swing at ' + time).toBeLessThan(8);
          if ((time - rim) * TICK_S >= FINISH.hang) continue;
          checked++;
          const at = hooperAnchors(b.hooper.look, b.picture);
          const height = ring.y + rimBend(snap, stage.moments, time, attackDir(side)) * LIFT_PX;
          const gap = Math.min(...[at.nearHand, at.farHand].map(hand => Math.hypot(
            b.x + hand.x * HOOPER_SCALE - ring.x, b.ground - b.up + hand.y * HOOPER_SCALE - height,
          )));
          expect(gap, 'grip at ' + time).toBeLessThan(6);
          if (k === 3) {
            const cold = draw(r).bodies[who]!;
            expect(Math.hypot(b.x - cold.x, b.ground - b.up - cold.ground + cold.up)).toBeLessThan(1);
          }
        }
      }
      expect(checked).toBe(15);
    },
  );

  it.each([[1, 106], [7, 564], [18, 11754]])(
    'brings the ball down to the rim before the last instant at seed %i tick %i', (seed, rim) => {
      const r = new Runner(factory, seed);
      r.seek(rim - 4);
      const stage = draw(r);
      const who = stage.ball.by;
      expect(who).toBeGreaterThanOrEqual(0);
      let before = 0;
      while (r.tick < rim) {
        r.step();
        for (let i = 1; i <= 3; i++) {
          const y = stage.ball.ground - stage.ball.height;
          draw(r, stage, i / 3, TICK_S / 3);
          if (r.tick === rim && i === 1) before = y;
          if (r.tick === rim && i === 3) break;
          expect(stage.ball.by).toBe(who);
          expect(Math.abs(stage.ball.ground - stage.ball.height - y)).toBeLessThan(12);
        }
      }
      // In the final 50 ms the ball should travel less than half the
      // player's height, with the scorer still carrying it to the rim.
      expect(Math.abs(stage.ball.ground - stage.ball.height - before)).toBeLessThan(17);
    },
  );

  it.each([[7, 552], [43, 7899], [4, 2938], [49, 8491], [216, 5288]])(
    'carries the ball from his actual gather into the swing at seed %i tick %i', (seed, shot) => {
      const r = new Runner(factory, seed);
      r.seek(shot - 8);
      const stage = new Stage(r.cur);
      while (r.tick < shot) {
        r.step();
        for (let k = 1; k <= 3; k++) {
          const { x, ground, height, by } = stage.ball;
          draw(r, stage, k / 3, TICK_S / 3);
          if (r.tick !== shot || k < 3) continue;
          expect(stage.show?.part).toBe('air');
          expect(stage.ball.by).toBe(by);
          expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - ground + height)).toBeLessThan(3);
          const cold = draw(r).ball;
          expect(Math.hypot(cold.x - stage.ball.x, cold.ground - cold.height - stage.ball.ground + stage.ball.height)).toBeLessThan(1);
        }
      }
    },
  );

  it.each([[43, 661], [38, 3890], [33, 10372], [20, 4425]])(
    'takes the grip across the body as he turns at seed %i tick %i', (seed, shot) => {
      const r = new Runner(factory, seed);
      r.seek(shot);
      const stage = draw(r);
      expect(stage.show?.part).toBe('air');
      const who = stage.ball.by;
      while (stage.show?.part === 'air') {
        r.step();
        for (let k = 1; k <= 3; k++) {
          const { x, ground, height } = stage.ball;
          draw(r, stage, k / 3, TICK_S / 3);
          if (stage.show?.part !== 'air') break;
          expect(stage.ball.by).toBe(who);
          expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - ground + height)).toBeLessThan(16);
        }
      }
    },
  );

  it.each([[31, 4818], [9, 3639], [36, 3685], [53, 6959]])(
    'moves from two hands on the lob into the chosen finish without switching sides in a frame (seed %i)', (seed, shot) => {
      const r = new Runner(factory, seed);
      r.seek(shot - 12);
      const live = new Stage(r.cur);
      while (r.tick < shot + 1) {
        r.step();
        const who = r.tick < shot ? -1 : live.show!.who;
        for (let k = 1; k <= 3; k++) {
          const before = live.bodies[who];
          const x = before?.x ?? 0, y = before?.ground ?? 0;
          const bx = live.ball.x, by = live.ball.ground - live.ball.height;
          const after = draw(r, live, k / 3, TICK_S / 3);
          if (!before || after.ctx.time < shot) continue;
          expect(after.ball.by).toBe(who);
          expect(Math.hypot(before.x - x, before.ground - y)).toBeLessThan(6);
          expect(Math.hypot(after.ball.x - bx, after.ball.ground - after.ball.height - by)).toBeLessThan(8);
        }
      }
    });

  it('turns to the same side and plants at the same point on a replay', () => {
    const r = new Runner(factory, 1);
    r.seek(80);
    const stage = new Stage(r.cur);
    while (r.tick < 127) {
      r.step();
      for (let k = 1; k <= 3; k++) draw(r, stage, k / 3, TICK_S / 3);
      if (r.tick < 113) continue;
      const live = stage.bodies[8]!;
      const cold = draw(r).bodies[8]!;
      expect(cold.picture).toMatchObject({ anim: live.picture.anim, left: live.picture.left, view: live.picture.view });
      expect(Math.hypot(cold.x - live.x, cold.ground - live.ground)).toBeLessThan(0.5);
    }
  });

  it('finishes the live scoop at the final whistle while his teammates celebrate', () => {
    const r = new Runner(factory, 294);
    r.seek(15272);
    const stage = new Stage(r.cur);
    while (r.tick < 15288 && !r.finished) {
      r.step();
      for (let k = 1; k <= 3; k++) {
        const { x, ground, height } = stage.ball;
        draw(r, stage, k / 3, TICK_S / 3);
        if (r.tick < 15287) continue;
        expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - ground + height)).toBeLessThan(8);
        expect(stage.ball).toMatchObject({ by: 4, loose: false });
      }
    }
    expect(r.cur.phase).toBe('over');
    expect(r.cur.score).toEqual({ home: 41, away: 40 });
    for (const v of [stage, draw(r)]) {
      expect(v.bodies[4]!.picture.weight?.move).toBe('scoop');
      expect(v.bodies.filter(b => b.picture.anim === 'celebrate')).toHaveLength(4);
    }
  });

  it('lets the one-foot landing finish, then lines up at the stripe without a strut', () => {
    const r = new Runner(factory, 1);
    r.seek(1719);
    expect(draw(r).bodies[3]!.picture.weight?.move).toBe('finish');
    r.seek(1723);
    const v = draw(r);
    expect(v.show).toBeNull();
    expect(v.bodies[3]!.picture.anim).not.toBe('swagger');
  });
});
