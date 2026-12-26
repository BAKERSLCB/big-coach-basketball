import { expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { courtToWorld } from '../../../src/match/hoops/view/layout';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const sides = labSides('red', 'blue');
const game = (seed: number) => new HoopsSim(sides.home, sides.away, seed);
const perTick = Math.round(TICK_S * 60);

function offset(stage: Stage, a: HoopsSnapshot, b: HoopsSnapshot, u: number): number {
  const mix = (x: number, y: number): number => x + (y - x) * u;
  const at = courtToWorld(mix(a.ballAt.x, b.ballAt.x), mix(a.ballAt.y, b.ballAt.y), mix(a.ballLift, b.ballLift));
  return Math.hypot(stage.ball.x - at.x, stage.ball.ground - stage.ball.height - at.y);
}

it('keeps tipped passes within 14 px through contact and credits only the first real recovery across 30 matches', () => {
  let missed = 0, clean = 0, kept = 0, lost = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const sim = game(seed);
    const stage = new Stage(sim.snapshot());
    while (!sim.finished) {
      sim.step();
      const pass = sim.state.ball;
      if (pass.kind !== 'pass' || pass.by === null || pass.t0 !== sim.state.tick) continue;
      // Play just the affected windows, starting at release and including every frame of the flight.
      let prev = sim.snapshot();
      const history = [...prev.events];
      while (!sim.finished && (prev.ball.kind === 'pass' || prev.phase === 'loose')) {
        sim.step();
        const cur = sim.snapshot();
        history.push(...cur.events);
        readMoments(history, cur.tick, stage.moments, cur.men);
        for (let k = 0; k < perTick; k++) {
          const alpha = k / perTick;
          stage.update(prev, cur, alpha, 1 / 60, prev.tick === pass.t0 && k === 0);
          if (prev.phase === 'loose') expect(stage.ball.by).toBe(-1);
          else if (stage.ball.by >= 0) expect(stage.ball.by).toBe(pass.passer);
          if (prev.ball.kind !== 'pass' || cur.ball.kind === 'pass' || k !== perTick - 1) continue;
          const where = `seed ${seed}, tick ${cur.tick}`;
          const loose = cur.ball.kind === 'loose';
          const defender = stage.bodies[pass.by]!.picture;
          expect(defender.swipe, where).toBe(loose ? 'tip' : 'pick');
          expect(holding(defender), where).toBe(false);
          if (loose) expect(offset(stage, prev, cur, alpha), where).toBeLessThan(14);
          const x = stage.ball.x, y = stage.ball.ground - stage.ball.height;
          stage.update(prev, cur, 1, 1 / 60, false);
          const jump = Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - y);
          expect(jump, where).toBeLessThan(loose ? 8 : 14);
          if (loose) {
            if (pass.fate === 'intercepted') missed++;
            expect(stage.ball.by, where).toBe(-1);
            expect(offset(stage, cur, cur, 0), where).toBeLessThan(14);
            const seek = new Stage(cur);
            seek.update(cur, cur, 1, 0, true);
            expect(seek.ball.by, where).toBe(-1);
            expect(offset(seek, cur, cur, 0), where).toBeLessThan(14);
          } else {
            clean++;
            expect(stage.ball.by, where).toBe(pass.by);
            expect(holding(defender), where).toBe(true);
          }
        }
        if (prev.phase === 'loose' && cur.ball.kind === 'held') {
          if (cur.offence === prev.offence) kept++;
          else lost++;
          stage.update(prev, cur, 1, 0, true);
          expect(stage.ball.by).toBe(cur.ball.by);
        }
        prev = cur;
      }
    }
  }
  for (const count of [missed, clean, kept, lost]) expect(count).toBeGreaterThan(0);
}, 90_000);

it('swipes low only on a strip, hands over once, then clears the picture', () => {
  const sim = game(7);
  while (sim.state.tick < 474) sim.step();
  const prev = sim.snapshot();
  sim.step();
  const cur = sim.snapshot();
  const stage = new Stage(prev);
  readMoments(cur.events, cur.tick, stage.moments);
  stage.update(prev, cur, 0.8, 0, true);
  const thief = stage.bodies[5]!.picture;
  expect(thief).toMatchObject({ swipe: 'strip', ball: false });
  expect(stage.ball.by).toBe(0);
  expect(pictureKey(thief)).not.toBe(pictureKey({ ...thief, swipe: 'pick' }));
  stage.update(prev, cur, 1, 0, true);
  expect(stage.bodies.filter((b) => holding(b.picture))).toEqual([stage.bodies[5]]);
  expect(stage.ball.by).toBe(5);
  for (let i = 0; i < 12; i++) sim.step();
  const after = sim.snapshot();
  stage.update(after, after, 1, 0, true);
  expect(thief.swipe).toBeUndefined();
});

it('shows a one-tick deflection even when stepping, and never steals on a reach foul', () => {
  const sim = game(2);
  while (sim.state.tick < 4599) sim.step();
  const s = sim.snapshot();
  const stage = new Stage(s);
  expect(s.events.some((e) => e.kind === 'foul' && e.detail === 'reach')).toBe(true);
  readMoments(s.events, s.tick, stage.moments);
  stage.update(s, s, 1, 0, true);
  expect(stage.bodies.some((b) => b.picture.swipe)).toBe(false);
  s.ball = { kind: 'pass', by: 0, receiver: 6, passer: 5, setup: true, fate: 'deflected', ticks: 1, t0: s.tick, from: s.players[5]!.at, to: s.players[0]!.at };
  stage.update(s, s, 1, 0, true);
  expect(stage.bodies[0]!.picture).toMatchObject({ swipe: 'tip', frame: 2, ball: false });
});

it('centres the ball so either hand can take the first bounce after a takeaway', () => {
  const stage = new Stage(game(7).snapshot());
  const { hooper, picture } = stage.bodies[0]!;
  for (const view of ['front', 'side', 'back'] as const) {
    for (const swipe of ['strip', 'pick'] as const) {
      for (const left of [false, true]) {
        const held = { ...picture, anim: 'steal' as const, view, swipe, left, frame: 5, ball: true };
        const at = hooperAnchors(hooper.look, held).ball;
        expect(Math.abs(at.x * HOOPER_SCALE)).toBeLessThan(3.5);
      }
    }
  }
});

it.each([[14, 9632], [7, 8344], [7, 475], [1, 5838], [17, 277]])('follows the live dribble through a strip and turn, seed %i tick %i', (seed, tick) => {
  const sim = game(seed);
  let prev = sim.snapshot();
  const stage = new Stage(prev);
  const history = [...prev.events];
  let x = 0, y = 0;
  // The last bounce depends on the whole run into contact, including the
  // dribble cycle. Starting on the previous tick hides the farthest reaches.
  while (prev.tick <= tick + 10) {
    sim.step();
    const cur = sim.snapshot();
    history.push(...cur.events);
    readMoments(history, cur.tick, stage.moments, cur.men);
    for (let k = 0; k < perTick; k++) {
      stage.update(prev, cur, k / perTick, 1 / 60, prev.tick === 0 && k === 0);
      const ball = stage.ball;
      const height = ball.ground - ball.height;
      if (prev.tick === tick - 1 && k === perTick - 1) {
        const thief = stage.bodies[stage.moments.stealPlayer]!;
        expect(ball.by).toBe(stage.moments.strippedFrom);
        const hand = hooperAnchors(thief.hooper.look, thief.picture).farHand;
        expect(Math.hypot(thief.x + hand.x * HOOPER_SCALE - ball.x, thief.ground - thief.up + hand.y * HOOPER_SCALE - height)).toBeLessThan(14);
      }
      if (prev.tick >= tick) {
        // At 5838 he goes straight into a jump shot, releasing before the window ends.
        expect(ball.by).toBe(prev.ball.kind === 'shot' ? -1 : stage.moments.stealPlayer);
        expect(Math.hypot(ball.x - x, height - y), `tick ${prev.tick} frame ${k}`).toBeLessThan(14);
      }
      x = ball.x;
      y = height;
    }
    prev = cur;
  }
}, 60_000);
