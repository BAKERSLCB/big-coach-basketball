import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { ANIM, readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { HooperFrames, PAINT, pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');

function fingerGap(stage: Stage): number {
  const { ball } = stage;
  const b = stage.bodies[stage.moments.blockPlayer]!;
  const hand = hooperAnchors(b.hooper.look, b.picture).farHand;
  // Project onto the actual open fingers. A nearby wrist pointing
  // away from the ball is not a touch. The ball radius is 3.5 px.
  const aim = hooperPose(b.hooper.look, b.picture).farArm.aim * Math.PI / 180;
  const dx = Math.cos(aim) * (b.picture.left ? -1 : 1);
  const dy = Math.sin(aim);
  const x = ball.x - b.x - hand.x * HOOPER_SCALE;
  const h = ball.ground - ball.height - b.ground + b.up - hand.y * HOOPER_SCALE;
  const along = Math.max(0, Math.min(5, x * dx + h * dy));
  return Math.hypot(x - along * dx, h - along * dy);
}

describe('blocked shot contact', () => {
  it('refreshes the release hand when three other pictures were painted first', () => {
    // Seed 3 at 1399. A waiting shooter used to keep his ball 6 px from
    // the launch position while the blocker was already meeting that shot.
    const sim = new HoopsSim(home, away, 3);
    while (sim.tick < 1398) sim.step();
    const prev = sim.snapshot();
    const stage = new Stage(prev);
    sim.step();
    const cur = sim.snapshot();
    readMoments(cur.events, cur.tick, stage.moments, cur.men, stage.dunks);
    stage.update(prev, cur, 1, TICK_S, false, cur.events);
    const { picture, hooper } = stage.bodies[cur.challenge!.shooter]!;
    expect(picture).toMatchObject({ anim: 'dunk', frame: 3, ball: true });
    const frames = new HooperFrames();
    const last = frames.key(hooper, { ...picture, frame: 2 });
    frames.begin(false);
    for (const b of stage.bodies.slice(0, PAINT.most)) {
      frames.next({ shown: '', man: null, ball: false, waited: 0 }, b.hooper, b.picture);
    }
    const current = { shown: last, man: hooper, ball: true, waited: 0 };
    expect(frames.next(current, hooper, picture)).toBe(frames.key(hooper, picture));
    expect(current.waited).toBe(0);
  });

  it('lands a blocked lob before chasing the rebound, at the same height on a seek', () => {
    // Red #19 meets the pass at 10267, is blocked at 10274 and gets it back at 10286.
    const sim = new HoopsSim(home, away, 1);
    while (sim.tick < 10240) sim.step();
    let prev = sim.snapshot();
    const history = [...prev.events];
    const stage = new Stage(prev);
    stage.moments.style = 'flip'; // A finish from before the replay window.
    let planted = false;
    while (prev.tick < 10289) {
      sim.step();
      const cur = sim.snapshot();
      history.push(...cur.events);
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        const now = alpha < 1 ? prev : cur;
        readMoments(history, now.tick, stage.moments, now.men);
        stage.update(prev, cur, alpha, TICK_S / 3, false, history);
        if (now.tick < 10267) continue;
        const replay = new Stage(now);
        readMoments(history, now.tick, replay.moments, now.men);
        replay.update(prev, cur, alpha, 0, true, history);
        const man = stage.bodies[4]!;
        expect(man.up, 'tick ' + now.tick).toBeCloseTo(replay.bodies[4]!.up);
        if (now.tick >= 10283) {
          expect(man.up).toBe(0);
          if (man.picture.anim === 'run') planted = true;
        }
        if (stage.ball.by === 4) {
          expect(replay.ball.by).toBe(4);
          expect(stage.ball.x).toBeCloseTo(replay.ball.x);
          expect(stage.ball.ground - stage.ball.height).toBeCloseTo(replay.ball.ground - replay.ball.height);
        }
        expect(stage.bodies.filter(b => holding(b.picture)).length + Number(stage.ball.loose)).toBe(1);
      }
      prev = cur;
    }
    expect(planted).toBe(true);
    expect(stage.ball.by).toBe(4);
  });

  it.each([
    [32, 1152], [11, 5736], [35, 7690], [1, 7935], [43, 7067],
    // In both of these the shooter starts the gather unguarded.
    [5, 2184], [23, 6697],
  ] as const)('keeps the shooter on his takeoff line through a block live and on a seek at %i/%i', (seed, tick) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.tick < tick - 40) sim.step();
    let prev = sim.snapshot();
    const live = new Stage(prev);
    const events = [...prev.events];
    const turns = new Set<string>();
    while (prev.tick < tick + 8) {
      sim.step();
      const cur = sim.snapshot();
      events.push(...cur.events);
      readMoments(events, cur.tick, live.moments, cur.men);
      for (const alpha of [1 / 3, 2 / 3, 1]) live.update(prev, cur, alpha, 1 / 60, false, events);
      prev = cur;
      if (cur.tick < tick - 7) continue;
      const { blockOn, blockPlayer } = live.moments;
      const who = cur.ball.kind === 'held' ? cur.ball.by : blockOn;
      const seek = new Stage(cur);
      readMoments(events, cur.tick, seek.moments, cur.men);
      seek.update(cur, cur, 1, 0, true, events);
      const body = live.bodies[who]!, p = body.picture;
      const replay = seek.bodies[who]!;
      expect(replay.picture, 'tick ' + cur.tick).toMatchObject({
        anim: p.anim, view: p.view, left: p.left, frame: p.frame, ball: p.ball,
      });
      expect(replay.up, 'tick ' + cur.tick).toBeCloseTo(body.up);
      if (body.up > 0) turns.add(p.view + p.left);
      // The first motion out of a dribble can still be drawing in the
      // previous bounce. By the rise the ball must be on the same side.
      if ((p.ball && body.up > 0) || (cur.tick >= tick && cur.tick <= tick + 4)) {
        expect(seek.ball.x).toBeCloseTo(live.ball.x, 1);
        expect(seek.ball.ground - seek.ball.height).toBeCloseTo(live.ball.ground - live.ball.height, 1);
      }
      if (cur.tick >= tick) {
        expect(cur.challenge?.blocked).toBe(true);
        expect(seek.bodies[blockPlayer]!.picture.swat).toEqual(live.bodies[blockPlayer]!.picture.swat);
      }
    }
    expect(turns.size).toBe(1);
  });

  it.each([
    [1, 7935, 'layup'], [3, 1399, 'layup'],
    // A defender bumps him out of the rim zone after he has already gathered.
    [77, 1474, 'jumpShot'],
  ] as const)('brings the dunk grip over the head before a block at %i/%i', (seed, tick, finish) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.tick < tick - 12) sim.step();
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const history = [...prev.events];
    const seen = new Set<string>();
    let x = 0, y = 0;
    while (prev.tick < tick + 2) {
      sim.step();
      const cur = sim.snapshot();
      history.push(...cur.events);
      readMoments(history, cur.tick, stage.moments, cur.men);
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        stage.update(prev, cur, alpha, TICK_S / 3, false, history);
        const { ball } = stage;
        if (stage.ctx.time >= tick - 1) {
          const p = stage.bodies[ball.by]!.picture;
          seen.add(p.anim + p.frame);
          expect(Math.hypot(ball.x - x, ball.ground - ball.height - y)).toBeLessThan(11);
        }
        x = ball.x;
        y = ball.ground - ball.height;
      }
      prev = cur;
    }
    expect([...seen]).toEqual(['dunk2', 'dunk3', 'dunk4', finish + '4']);
  });

  it.each<[number, number, 'home' | 'away', string?, string?]>([
    [1, 7935, 'away'], [3, 1399, 'home'], [11, 5736, 'home'], [6, 10863, 'home'],
    // Fast deflections on lobs, one at each end.
    [9, 10702, 'home'], [15, 5860, 'away'], [32, 1152, 'away'], [62, 2134, 'away'], [4, 8691, 'home'],
    // A tall defender in front of the ball can need a low, folded reach.
    [32, 4890, 'away'], [16, 505, 'home'], [30, 993, 'home'],
    // The release can also fall outside his sprite at the opposite angle.
    [63, 2305, 'home'], [116, 4861, 'away'], [46, 5773, 'home'],
    // The longest lateral reaches, highest lob and first frame after release.
    [166, 5332, 'home'], [492, 6674, 'home'], [688, 10212, 'home'],
    [815, 6822, 'home'], [871, 3708, 'home'], [1033, 6513, 'home'],
    [1109, 1514, 'away', 'breeze.tall4', 'gold.legs35'],
    [416, 5127, 'home', 'forest.tall4', 'peach.legs56'], [13, 9579, 'home', 'blue', 'red'],
  ])('seed %i tick %i meets the release with one open hand', (seed, tick, side, a = 'red', b = 'blue') => {
    const teams = labSides(a, b);
    const sim = new HoopsSim(teams.home, teams.away, seed);
    // Include the lob pass so the receiver is in the air before the block.
    while (sim.state.tick < tick - 30) sim.step();
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const history = [...prev.events];
    const directions = new Set<boolean>();
    let last = { x: 0, y: 0 };
    let touches = 0;
    while (prev.tick < tick + 7) {
      sim.step();
      const cur = sim.snapshot();
      history.push(...cur.events);
      readMoments(history, cur.tick, stage.moments, cur.men);
      if (prev.tick === tick + 2) {
        const atHit = new Stage(prev);
        readMoments(history, prev.tick, atHit.moments, prev.men);
        atHit.update(prev, cur, 0.4, 0, true, history); // 120 ms after the release
        expect(atHit.ball.by).toBe(-1);
        expect(atHit.ball.loose).toBe(true);
        expect(fingerGap(atHit)).toBeLessThan(3.5);
        expect(atHit.bodies[atHit.moments.blockPlayer]!.picture.swat).toBeDefined();
        // On a high lob the camera leaves just enough room above the hand.
        // Flattening this flight would draw the ball below the fingers.
        expect(atHit.ballHeight(atHit.ball.height + 5)).toBe(atHit.ball.height);
      }
      for (let k = 0; k < 3; k++) {
        stage.update(prev, cur, k / 3, 1 / 60, false);
        const { ball, bodies, moments: m } = stage;
        const elapsed = (stage.ctx.time - tick) * TICK_S;
        expect(bodies.filter(b => holding(b.picture)).length + Number(ball.loose)).toBe(1);
        const hands = bodies.filter(b => b.picture.swat);
        if (elapsed < 0 || elapsed > ANIM.blockHit + 0.09) expect(hands).toHaveLength(0);
        if (elapsed >= 0 && elapsed < 0.3) directions.add(bodies[m.blockPlayer]!.picture.left);
        const y = ball.ground - ball.height;
        if (Math.abs(elapsed - ANIM.blockHit) < 1 / 60) {
          touches++;
          const b = bodies[m.blockPlayer]!;
          expect(hands).toEqual([b]);
          expect(b.hooper.strip.side).toBe(side);
          expect(holding(b.picture)).toBe(false);
          expect(pictureKey(b.picture)).not.toBe(pictureKey({ ...b.picture, swat: undefined }));
          expect(ball.by).toBe(elapsed < ANIM.blockHit ? m.blockOn : -1);
          expect(fingerGap(stage)).toBeLessThan(3.5);
          expect(Math.hypot(last.x - ball.x, last.y - y)).toBeLessThan(3);
          const seek = new Stage(prev);
          readMoments(history, prev.tick, seek.moments, prev.men);
          seek.update(prev, cur, k / 3, 0, true, history);
          const other = seek.bodies[m.blockPlayer]!;
          expect(pictureKey(other.picture)).toBe(pictureKey(b.picture));
          expect(other.x).toBeCloseTo(b.x);
          expect(other.up).toBeCloseTo(b.up);
          expect(seek.ball.by).toBe(ball.by);
          expect(seek.ball.x).toBeCloseTo(ball.x);
          expect(seek.ball.ground - seek.ball.height).toBeCloseTo(y);
        }
        if (elapsed > ANIM.blockHit && elapsed < 0.27) {
          expect(Math.hypot(last.x - ball.x, last.y - y)).toBeLessThan(18);
        }
        last = { x: ball.x, y };
      }
      prev = cur;
    }
    expect(touches).toBe(2);
    expect(directions.size).toBe(1);
  });
});

describe('a denial with no time left for a normal jump', () => {
  it.each([[1972, 11447, 0], [2047, 6410, 1]] as const)('shows the contact before the break, seed %i', (seed, tick, hit) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.tick < tick - 10) sim.step();
    let prev = sim.snapshot();
    const live = new Stage(prev);
    const history = [...prev.events];
    while (prev.tick <= tick + hit) {
      sim.step();
      const s = sim.snapshot();
      history.push(...s.events);
      readMoments(history, s.tick, live.moments, s.men);
      live.update(prev, s, 1, TICK_S, false, history);
      if (s.tick === tick + hit) {
        const landed = new Stage(s);
        readMoments(history, s.tick, landed.moments, s.men);
        landed.update(s, s, 1, 0, true, history);
        for (const stage of [live, landed]) {
          expect(stage.moments.blockTick).toBe(tick);
          expect(stage.ball.by).toBe(-1);
          expect(stage.bodies[stage.moments.blockPlayer]!.picture).toMatchObject({ anim: 'contest', frame: 3 });
          expect(fingerGap(stage)).toBeLessThan(3.5);
        }
      }
      prev = s;
    }
    expect(prev.phase).toBe('interval');
  });
});
