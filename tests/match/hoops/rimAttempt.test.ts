import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { hoopOf } from '../../../src/match/hoops/court';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { missedDunk, readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { HooperFrames, PAINT } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { RIM_RX } from '../../../src/match/hoops/view/art/hoop';
import { courtToWorld, LIFT_PX } from '../../../src/match/hoops/view/layout';
import { STYLES } from '../../../src/match/hoops/view/show/styles';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const factory = hoopsFactory(home, away);

function draw(r: Runner<HoopsSnapshot>, stage = new Stage(r.cur), alpha = 1, dt = 0) {
  readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
  stage.update(r.prev, r.cur, alpha, dt, dt === 0, r.history);
  return stage;
}

describe('the last grip at the rim', () => {
  it.each([[578, 3934, 5], [1452, 7780, 4]])('goes round the lip before turning in to a low catch at %i/%i', (seed, rim, shooter) => {
    const r = new Runner(factory, seed);
    r.seek(rim - 1);
    const stage = draw(r);
    const hoop = hoopOf(r.cur.players[shooter]!.side);
    const ring = courtToWorld(hoop.x, hoop.y, HOOPS.court.rimHeight);
    let outside = false;
    let under = false;
    while (r.tick < rim + 7) {
      r.step();
      for (let i = 1; i <= 20; i++) {
        const x = stage.ball.x;
        const y = stage.ball.ground - stage.ball.height;
        draw(r, stage, i / 20, TICK_S / 20);
        if (stage.ctx.time <= rim) continue;
        const gap = Math.abs(stage.ball.x - ring.x);
        const drop = stage.ball.ground - stage.ball.height - ring.y;
        if (stage.ball.by >= 0) {
          expect(under).toBe(true);
          expect(stage.ball.by).toBe(stage.ctx.boarder);
          expect(Math.hypot(x - stage.ball.x, y - ring.y - drop)).toBeLessThan(3);
          return;
        }
        if (drop >= 0 && drop < RIM_RX) {
          expect(gap).toBeGreaterThan(RIM_RX);
          outside = true;
        }
        if (gap <= RIM_RX && drop >= RIM_RX) {
          expect(outside).toBe(true);
          under = true;
        }
      }
    }
    throw Error('The rebounder never gathered the ball');
  });

  it.each([
    [1, 94], [1, 435], [1, 2290], [1, 4889], [3, 3244],
    [4, 1068], [6, 7530], [7, 552], [8, 1459],
  ])('keeps the same style, wrists and ball for both results at %i/%i', (seed, release) => {
    const r = new Runner(factory, seed);
    r.seek(release);
    const shot = r.cur.ball;
    if (shot.kind !== 'shot') throw Error('expected shot');
    const { shooter, ticks } = shot;
    const live = new Stage(r.cur);
    while (r.tick < release + ticks) {
      const s = r.cur;
      if (s.ball.kind !== 'shot') throw Error('early end to shot');
      const stage = draw(r, live, 1, TICK_S);
      const body = stage.bodies[shooter]!;
      const other = new Stage(s);
      const flipped = { ...s, ball: { ...s.ball, made: !s.ball.made } };
      readMoments(r.history, s.tick, other.moments, s.men, other.dunks);
      other.update(flipped, flipped, 1, 0, true, r.history);
      expect(stage.show).toMatchObject({ part: 'air', who: shooter, style: stage.moments.style });
      expect(body.picture.anim).toBe(STYLES[stage.moments.style].anim);
      expect(other.show).toEqual(stage.show);
      expect(other.bodies[shooter]!.picture).toEqual(body.picture);
      expect(other.ball).toEqual(stage.ball);
      expect(stage.ball.by).toBe(shooter);
      expect(holding(body.picture)).toBe(true);
      r.step();
    }
    // The result is already in history. Keep the actual grip right up to contact.
    draw(r, live, 0.999, TICK_S);
    const { picture, hooper, x, up, ground } = live.bodies[shooter]!;
    const held = hooperAnchors(hooper.look, picture);
    const grip = held.ball;
    const h = hoopOf(r.prev.players[shooter]!.side);
    const at = courtToWorld(h.x, h.y, HOOPS.court.rimHeight);
    expect(live.ball.x).toBeCloseTo(x + grip.x * HOOPER_SCALE);
    expect(live.ball.height).toBeCloseTo(up - grip.y * HOOPER_SCALE);
    expect(Math.hypot(live.ball.x - at.x, ground - live.ball.height - at.y)).toBeLessThan(5);
    expect(live.ball.loose).toBe(false);
    const releaseX = live.ball.x, releaseY = live.ball.ground - live.ball.height;
    draw(r, live, 1, TICK_S / 3);
    expect(live.show?.part ?? null).toBe(shot.made ? 'after' : null);
    expect(live.ball.loose).toBe(true);
    if (!shot.made) {
      expect(live.ball.x).toBeCloseTo(releaseX);
      expect(live.ball.ground - live.ball.height).toBeCloseTo(releaseY);
      const released = live.bodies[shooter]!.picture;
      const open = hooperAnchors(hooper.look, released);
      expect(open.nearHand).toEqual(held.nearHand);
      expect(open.farHand).toEqual(held.farHand);
      const pose = hooperPose(hooper.look, released);
      expect(pose.mouth).not.toBe('smile');
      expect([pose.nearArm.hand, pose.farArm.hand]).toContain('open');
    }
  });

  it('never attributes a fall to the nearest body without evidence of contact', () => {
    const r = new Runner(factory, 1);
    r.seek(105);
    const s = structuredClone(r.cur);
    delete s.challenge;
    s.players[0]!.at = { ...s.players[8]!.at };
    const stage = new Stage(s);
    readMoments(r.history, r.tick, stage.moments, s.men, stage.dunks);
    stage.update(s, s, 1, 0, true, r.history);
    expect(stage.bodies[0]!.picture.anim).toBe('contest');
    r.step();
    draw(r, stage, 1, TICK_S);
    expect(stage.show?.part).toBe('after');
    expect(stage.bodies[0]!.picture.anim).not.toBe('floored');
    expect(stage.bodies[0]!.away).toBe(false);
  });

  it('drops the landing when the player, loose ball or phase has changed', () => {
    const r = new Runner(factory, 3);
    r.seek(3257);
    const stage = draw(r);
    const s = structuredClone(r.cur);
    if (s.ball.kind !== 'loose') throw Error('expected rebound');
    const miss = missedDunk(s, stage.moments);
    expect(miss?.player).toBe(9);
    expect(missedDunk({ ...s, phase: 'timeout' }, stage.moments)).toBeUndefined();
    expect(missedDunk({ ...s, ball: { ...s.ball, t0: s.tick } }, stage.moments)).toBeUndefined();
    s.players[9]!.man++;
    expect(missedDunk(s, stage.moments)).toBeUndefined();
    r.seek(3255);
    draw(r, stage);
    expect(stage.moments.rimMiss).toBeUndefined();
    expect(stage.show?.part).toBe('air');
  });

  it('keeps the same loose ball at the break without lifting a substitute off the floor', () => {
    const r = new Runner(factory, 29);
    r.seek(5191);
    const stage = draw(r);
    expect(stage.bodies[9]!.up).toBeGreaterThan(0);
    r.step();
    const s = structuredClone(r.cur);
    if (s.phase !== 'interval' || s.ball.kind !== 'loose') throw Error('expected interval');
    expect(missedDunk(s, stage.moments)).toMatchObject({ tick: 5189, player: 9, man: 14 });
    expect(missedDunk({ ...s, ball: { ...s.ball, t0: s.tick } }, stage.moments)).toBeUndefined();
    const guard = s.men.find(p => p.side === 'away' && p.pos === 'PG' && p.place === null)!;
    s.players[9]!.man = guard.id;
    s.players[9]!.pos = guard.pos;
    expect(missedDunk(s, stage.moments)).toBeUndefined();
    stage.update(r.prev, s, 1, TICK_S, false, r.history);
    expect(stage.ball).toEqual(draw(r).ball);
    expect(stage.bodies[9]!.up).toBe(0);
    r.seek(5190);
    draw(r, stage);
    expect(missedDunk({ ...r.cur, phase: 'interval' }, stage.moments)).toBeUndefined();
  });

  it.each([[4032, 12060], [4532, 12055], [2260, 10843], [2037, 11557]])('keeps the bounce when time runs out after the miss at %i/%i', (seed, miss) => {
    const r = new Runner(factory, seed);
    r.seek(miss - 1);
    const stage = draw(r);
    r.step();
    draw(r, stage, 1, TICK_S);
    const end = hoopOf(stage.moments.rimMiss!.side);
    const ring = courtToWorld(end.x, end.y, HOOPS.court.rimHeight);
    while (!r.finished && r.tick < miss + 7) {
      r.step();
      for (const part of [1 / 3, 2 / 3, 1]) {
        const x = stage.ball.x, y = stage.ball.ground - stage.ball.height;
        draw(r, stage, part, TICK_S / 3);
        expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - y)).toBeLessThan(6);
      }
    }
    expect(r.cur.phase).toBe('over');
    expect(stage.ball.by).toBe(-1);
    expect(stage.ball).toEqual(draw(r).ball);
    if (stage.ball.ground - stage.ball.height >= ring.y) expect(Math.abs(stage.ball.x - ring.x)).toBeGreaterThan(RIM_RX);
    expect(stage.bodies.every(b => b.up === 0)).toBe(true);
  });

  it('leaves the ball loose when the quarter ends on the first possible rebound tick', () => {
    const r = new Runner(factory, 2215);
    r.seek(9227);
    const stage = draw(r);
    if (r.cur.ball.kind !== 'loose') throw new Error('expected a missed dunk');
    const end = r.tick + r.cur.ball.ticks;
    expect(Math.round(r.cur.clock.game / TICK_S)).toBe(r.cur.ball.ticks);
    while (r.tick < end) {
      r.step();
      draw(r, stage, 1, TICK_S);
      expect(stage.ball.by).toBe(-1);
      expect(draw(r).ball.by).toBe(-1);
      expect(r.cur.events.some(e => e.kind === 'rebound')).toBe(false);
    }
    expect(r.cur.phase).toBe('interval');
  });

  it.each([
    [4434, 6487, 'interval'],
    [5048, 12274, 'over'],
  ] as const)('keeps the chase open when the horn beats the rebound at %i/%i', (seed, miss, phase) => {
    const r = new Runner(factory, seed);
    r.seek(miss);
    const stage = draw(r);
    while (r.tick < miss + 16) {
      r.step();
      for (const part of [1 / 3, 2 / 3, 1]) {
        const x = stage.ball.x, y = stage.ball.ground - stage.ball.height;
        draw(r, stage, part, TICK_S / 3);
        expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - y)).toBeLessThan(6);
        expect(stage.ball.by).toBe(-1);
        expect(draw(r, undefined, part).ball.by).toBe(-1);
      }
      expect(r.cur.events.some(e => e.kind === 'rebound')).toBe(false);
    }
    expect(r.cur.phase).toBe(phase);
    if (phase === 'over') expect(stage.ball).toEqual(draw(r).ball);
  });

  it('keeps a genuine rebound one tick before the horn', () => {
    const r = new Runner(factory, 344);
    r.seek(3044);
    const stage = draw(r);
    while (r.tick < 3058) {
      r.step();
      for (const part of [1 / 3, 2 / 3, 1]) {
        const x = stage.ball.x, y = stage.ball.ground - stage.ball.height;
        draw(r, stage, part, TICK_S / 3);
        if (stage.ctx.time < 3058) expect(stage.ball.by).toBe(-1);
        expect(Math.hypot(stage.ball.x - x, stage.ball.ground - stage.ball.height - y)).toBeLessThan(6);
      }
    }
    const caught = r.cur.events.find(e => e.kind === 'rebound');
    expect(caught?.player).toBe(0);
    expect(stage.ball.by).toBe(0);
    expect(draw(r).ball.by).toBe(0);
    expect(stage.bodies[0]!.picture.anim).toBe('rebound');
    r.step();
    expect(r.cur.phase).toBe('interval');
  });

  it('leaves both sides on their feet when the last miss ends the game', () => {
    const r = new Runner(factory, 230);
    r.seek(11413);
    const live = draw(r);
    expect(live.ball.by).toBe(8);
    const h = hoopOf(r.cur.players[8]!.side);
    const ring = courtToWorld(h.x, h.y, HOOPS.court.rimHeight);
    r.step();
    expect(r.cur.phase).toBe('over');
    draw(r, live, 1, TICK_S);
    const cold = draw(r);
    expect(cold.ball).toEqual(live.ball);
    for (const v of [live, cold]) {
      expect(v.bodies.every(b => b.up === 0)).toBe(true);
      expect(v.show).toBeNull();
    }
    expect(live.ball).toMatchObject({ by: -1, loose: true });
    expect(Math.abs(live.ball.x - ring.x)).toBeGreaterThanOrEqual(RIM_RX);
    expect(live.ball.ground - live.ball.height).toBeLessThan(ring.y);
  });

  it.each([105, 107, 109, 111])('paints the ball and rim grips through a busy frame at tick %i', tick => {
    const r = new Runner(factory, 1);
    r.seek(tick);
    const stage = draw(r);
    const { picture, hooper } = stage.bodies[8]!;
    const frames = new HooperFrames();
    frames.begin(false);
    for (const b of stage.bodies.slice(0, PAINT.most)) {
      frames.next({ shown: '', man: null, ball: false, waited: 0 }, b.hooper, b.picture);
    }
    const old = frames.key(hooper, { ...picture, frame: picture.frame - 1 });
    const worn = { man: hooper, shown: old, ball: holding(picture), waited: 0 };
    expect(frames.next(worn, hooper, picture)).toBe(frames.key(hooper, picture));
  });

  it.each([
    // A lob with a whistle, a live lob to the defence, a fast-break guard,
    // a drifting lob, a reversed finish and the shooter's own long chase.
    [1, 2302, 4], [3, 3256, 9], [4, 1080, 0], [6, 3599, 2],
    [7, 564, 5], [30, 5176, 3],
    // Short caroms can line up with the net, or with a rising rebounder.
    [4, 1505, 5], [10, 7718, 8],
    // A boarder catching on the opposite side cannot pull a miss through the hoop.
    [145, 4148, 8], [277, 2017, 5], [254, 7942, 9], [215, 4823, 2],
    // The late jumper and low catches on either side of the ring.
    [10, 2004, 8], [117, 6395, 3], [255, 5249, 9], [483, 9689, 9],
    // A crossing boarder, and hands arriving directly underneath the basket.
    [626, 857, 8], [781, 8637, 9], [1267, 9104, 8], [1452, 7780, 4], [578, 3934, 5],
    // Wide, late and low reaches on either side of the net.
    [1189, 11129, 9], [1396, 3374, 1], [2023, 8910, 9], [2823, 10687, 3],
    // The original finisher lands, then goes back up for his own miss.
    [4399, 1069, 0],
    // A long reverse off either side needs a quick, even flight back to his hands.
    [359, 2390, 4], [1009, 6579, 8], [5875, 1471, 6],
    // The horn at either end on the miss, or one or two ticks later.
    [155, 6854, 9], [215, 8496, 3], [38, 5662, 4], [29, 5189, 9], [317, 8592, 8],
    // A late reach would otherwise pull it across the net and back at the break.
    [235, 2896, 8], [185, 11488, 8], [532, 2639, 9],
  ])('releases one ball and lands on his feet live and on a seek at %i/%i', (seed, rim, shooter) => {
    const r = new Runner(factory, seed);
    r.seek(rim - 2);
    const live = draw(r);
    const steps = draw(r);
    const h = hoopOf(r.cur.players[shooter]!.side);
    const ring = courtToWorld(h.x, h.y, HOOPS.court.rimHeight);
    let height = 0;
    let planted = false;
    while (r.tick < rim + 7) {
      r.step();
      draw(r, steps);
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        const b = live.bodies[shooter]!;
        const prior = { x: b.x, ground: b.ground, up: b.up };
        const bx = live.ball.x, by = live.ball.ground - live.ball.height;
        const loose = live.ball.by === -1;
        draw(r, live, alpha, TICK_S / 3);
        const age = live.ctx.time - rim;
        expect(b.motion.lift * LIFT_PX).toBeCloseTo(b.up);
        if (age < 0) continue;
        const cold = draw(r, undefined, alpha);
        const replays = alpha === 1 ? [cold, steps] : [cold];
        expect(live.show).toBeNull();
        expect(live.bodies.some(q => ['floored', 'swagger', 'celebrate'].includes(q.picture.anim))).toBe(false);
        expect(live.bodies.filter(q => holding(q.picture)).length + Number(live.ball.loose)).toBe(1);
        // Include the handover at 45% of a 14-tick flight, between ticks 6 and 7.
        if (age <= 6 || (loose && live.ball.by !== -1)) {
          expect(Math.hypot(live.ball.x - bx, live.ball.ground - live.ball.height - by)).toBeLessThan(6);
        }
        if (age <= 6) {
          expect(live.ball.by).toBe(-1);
          const dy = live.ball.ground - live.ball.height - ring.y;
          // While dropping past the hoop, the miss must be outside the ring.
          if (dy >= 0 && dy < 6) expect(Math.abs(live.ball.x - ring.x)).toBeGreaterThan(RIM_RX);
          for (const replay of replays) {
            expect(live.ball.x).toBeCloseTo(replay.ball.x);
            expect(live.ball.ground - live.ball.height).toBeCloseTo(replay.ball.ground - replay.ball.height);
          }
        }
        if (age === 0) {
          height = b.up;
          expect(height).toBeGreaterThan(0);
          expect(height).toBeCloseTo(prior.up);
          expect(b.x).toBeCloseTo(prior.x);
          expect(b.ground).toBeCloseTo(prior.ground);
        }
        if (age < 5) {
          if (live.ctx.snap.phase === 'interval') expect(b.up > 0).toBe(age < 3);
          expect(Math.hypot(b.x - prior.x, b.ground - b.up - prior.ground + prior.up)).toBeLessThan(10);
          for (const v of replays) {
            const replay = v.bodies[shooter]!;
            expect(replay.picture).toEqual(b.picture);
            expect(replay.x).toBeCloseTo(b.x);
            expect(replay.ground).toBeCloseTo(b.ground);
            expect(replay.up).toBeCloseTo(b.up);
          }
          if (b.picture.anim === 'rebound' && live.ctx.boarder === shooter) {
            if (age === 3) {
              expect(b.up).toBe(0);
              planted = true;
            } else {
              expect(planted).toBe(true);
              expect(b.up).toBeGreaterThan(height);
            }
          } else expect(b.up).toBeLessThanOrEqual(height);
          height = b.up;
          const q = hooperPose(b.hooper.look, b.picture);
          expect(q.mouth).not.toBe('smile');
          if (!b.up && q.near.angle === 0 && q.far.angle === 0) planted = true;
        }
      }
    }
    expect(planted).toBe(true);
    expect(live.bodies[shooter]!.away).toBe(false);
    if (r.cur.phase !== 'rebound') return;
    while (!r.cur.events.some(e => e.kind === 'rebound') && r.tick < rim + 60) {
      r.step();
      // At 1009/6600 the whistle sends the ball straight out for an inbound.
      if (r.cur.events.some(e => e.kind === 'foul')) {
        expect(r.cur.events.find(e => e.kind === 'rebound')?.player).toBe(shooter);
        expect(live.ball.by).toBe(shooter);
        expect(live.bodies[shooter]!.picture.anim).toBe('rebound');
        draw(r, live, 1, TICK_S);
        expect(r.cur.phase).toBe('inbound');
        expect(live.ball.by).toBe(-1);
        return;
      }
      draw(r, live, 1, TICK_S);
    }
    const board = r.cur.events.find(e => e.kind === 'rebound')!;
    expect(live.ball.by).toBe(board.player);
    expect(live.bodies[board.player!]!.picture.anim).toBe('rebound');
  });
});
