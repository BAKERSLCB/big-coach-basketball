import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors, ORIGIN_X, ORIGIN_Y, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { BALL_R } from '../../../src/match/hoops/view/art/hooper/kit';
import { holding, VIEWS } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, FLOOR, hooperPose, WIDTH } from '../../../src/match/hoops/view/art/hooper/poses';
import { FIGURE_ART_PX } from '../../../src/match/hoops/view/layout';
import { HOOPER_SCALE, Stage, type StageBody } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const game = hoopsFactory(home, away);
const pose = (body: StageBody) => hooperPose(body.hooper.look, body.picture);
const move = (body: StageBody) => body.picture.weight?.move;

function seek(seed: number, tick: number) {
  const r = new Runner(game, seed);
  r.seek(tick);
  const draw = (s: HoopsSnapshot = r.cur) => {
    const stage = new Stage(s);
    readMoments(r.history, s.tick, stage.moments, s.men, stage.dunks);
    stage.update(s, s, 1, 0, true, r.history);
    return stage;
  };
  return { r, draw };
}

describe('weight of a contest', () => {
  it.each([[3, 6384], [12, 8482]])('only the named defender goes down and pushes back up, seed %i tick %i', (seed, tick) => {
    const { r, draw } = seek(seed, tick);
    const foul = r.cur.events.find(e => e.kind === 'foul' && e.detail === 'charge')!;
    const by = foul.player!, on = foul.to!;
    const stage = draw();
    expect(move(stage.bodies[by]!)).toBe('shoulder');
    expect(move(stage.bodies[on]!)).toBe('charge');
    expect(stage.bodies.filter(b => move(b) === 'charge')).toHaveLength(1);
    const first = pose(stage.bodies[on]!);
    r.seek(tick + 6);
    const down = draw().bodies[on]!;
    const low = pose(down);
    expect(move(down)).toBe('charge');
    expect(down.away).toBe(true);
    expect(down.up).toBe(0);
    expect(low.hip[1]).toBeGreaterThan(FLOOR - 18);
    expect(low.nearArm.wrist[1]).toBeGreaterThan(FLOOR - 12);
    expect(low.far.ankle[0]).toBeGreaterThan(first.far.ankle[0] + 10);
    expect(down.picture.left).toBe(seed === 3);
    expect(down.picture.ball).toBe(false);
    const sub = structuredClone(r.cur);
    sub.players[on]!.man++;
    expect(move(draw(sub).bodies[on]!)).toBeUndefined();
    expect(move(draw({ ...r.cur, phase: 'timeout' }).bodies[on]!)).toBeUndefined();
    const planted = [down.x, down.ground];
    r.seek(tick + 7);
    const push = draw().bodies[on]!;
    expect(Math.hypot(push.x - planted[0]!, push.ground - planted[1]!)).toBeLessThan(0.5);
    r.seek(tick + 11);
    expect(pose(draw().bodies[on]!).hip[1]).toBeLessThan(low.hip[1] - 15);
    r.seek(tick + 15);
    expect(draw().bodies.some(move)).toBe(false);
  });

  it('leaves the inbounder free to fetch the ball and releases a fall back to the live court spot', () => {
    const inbound = seek(7, 4165);
    if (inbound.r.cur.ball.kind !== 'loose') throw Error('expected whistle');
    const target = inbound.r.cur.impact!.on;
    expect(inbound.r.cur.ball.chaser).toBe(target);
    expect(inbound.draw().bodies.some(b => move(b) === 'charge')).toBe(false);
    const { r, draw } = seek(3, 6383);
    const stage = draw();
    while (r.tick < 6397) {
      r.step();
      readMoments(r.history, r.tick, stage.moments, r.cur.men);
      for (const u of [1 / 3, 2 / 3, 1]) stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
      const player = stage.bodies[5]!, replay = draw().bodies[5]!;
      expect(player.away).toBe(r.tick < 6397);
      expect(player.x).toBeCloseTo(replay.x);
      expect(player.ground).toBeCloseTo(replay.ground);
    }
  });

  it('plants both players on real close contact, leaving an ordinary stop and a distant whistle alone', () => {
    const { draw } = seek(1, 339);
    const stage = draw();
    const driver = stage.bodies[2]!;
    expect(move(driver)).toBe('shoulder');
    expect(move(stage.bodies[7]!)).toBe('resist');
    const q = pose(driver);
    expect(q.neck[0] - q.hip[0]).toBeGreaterThan(14);
    expect(q.far.ankle[1]).toBe(FLOOR - 13);
    expect(stage.ball.by).toBe(-1);
    expect(seek(1, 260).draw().bodies.some(move)).toBe(false);
    expect(seek(2, 6828).draw().bodies.some(move)).toBe(false);
  });

  it('backs down the assigned defender while keeping the bounce, then turns to shoot or ends at the whistle', () => {
    const { r, draw } = seek(1, 2622);
    const stage = draw();
    const attacker = stage.bodies[7]!, marker = stage.bodies[2]!;
    expect(move(attacker)).toBe('post');
    expect(move(marker)).toBe('resist');
    expect(attacker.picture.anim).toBe('dribble');
    expect(stage.ball.by).toBe(7);
    for (const body of [attacker, marker]) {
      const usual = { ...body.picture, weight: undefined };
      expect(pictureKey(body.picture)).not.toBe(pictureKey(usual));
      expect(pose(body).hip[1]).toBeGreaterThan(hooperPose(body.hooper.look, usual).hip[1]);
    }
    const open = structuredClone(r.cur);
    open.players[2]!.at.x += 3;
    expect(draw(open).bodies.some(move)).toBe(false);
    open.players[2]!.at = r.cur.players[2]!.at;
    open.players[2]!.job = 'help';
    expect(draw(open).bodies.some(move)).toBe(false);
    r.seek(2629);
    expect(draw().bodies.some(move)).toBe(false);
    r.seek(7358);
    const backdown = draw().bodies[9]!;
    r.step();
    const pushed = draw().bodies[9]!;
    expect(move(pushed)).toBe('shoulder');
    expect(pushed.picture.left).toBe(backdown.picture.left);
    r.seek(7368);
    expect(draw().bodies.some(move)).toBe(false);
  });

  it('keeps the moving defender’s lead step under the resistance', () => {
    const { r, draw } = seek(1, 2609);
    const stage = draw();
    for (let tick = 2610; tick <= 2617; tick++) {
      r.step();
      stage.update(r.prev, r.cur, 1, TICK_S, false, r.history);
      const marker = stage.bodies[2]!;
      expect(move(marker)).toBe('resist');
      expect(marker.picture.moving).toBe(true);
      const step = hooperPose(marker.hooper.look, { ...marker.picture, weight: undefined });
      expect(pose(marker).near.ankle).toEqual(step.near.ankle);
      expect(pose(marker).far.ankle).toEqual(step.far.ankle);
    }
  });

  it('absorbs a shooting foul after release, leaving a clean finish and a live block untouched', () => {
    const { r, draw } = seek(1, 2295);
    const s = draw();
    const shooter = s.bodies[4]!, defender = s.bodies[5]!;
    expect(move(shooter)).toBe('finish');
    expect(move(defender)).toBe('brace');
    expect(shooter.up).toBeGreaterThan(0);
    expect(s.ball.by).toBe(4);
    expect(s.show).toMatchObject({ part: 'air', oop: true });
    const clean = structuredClone(r.cur);
    if (clean.ball.kind !== 'shot') throw Error('expected shot');
    clean.ball.fouled = false;
    expect(draw(clean).bodies.some(move)).toBe(false);
    r.seek(2302);
    expect(r.cur.events.map(e => e.kind)).toContain('miss');
    const rim = draw();
    expect(rim.ball.by).toBe(-1);
    expect(rim.bodies[4]!.up).toBeGreaterThan(0);
    r.seek(2305);
    const landing = draw().bodies[4]!;
    expect(move(landing)).toBe('finish');
    expect(landing.up).toBe(0);
    expect(pose(landing).hip[1]).toBeGreaterThan(pose(shooter).hip[1] + 15);
    expect(seek(3, 1402).draw().bodies.some(move)).toBe(false);
    expect(seek(1, 2638).draw().bodies.some(move)).toBe(false);
  });

  it('keeps the same contact range on a missed lob as the ball leaves his hands', () => {
    const { r, draw } = seek(58, 1133);
    const { on, dx, dy } = r.cur.impact!;
    expect(Math.hypot(dx, dy)).toBeGreaterThan(1.2);
    expect(move(draw().bodies[on]!)).toBe('finish');
    r.seek(1145);
    expect(draw().bodies[on]!.picture.weight).toEqual({ move: 'finish', beat: 3 });
  });

  it('lands a fouled lob on the same shoe at the same height in play and on a seek', () => {
    const { r, draw } = seek(1, 2287);
    const stage = draw();
    while (r.tick < 2308) {
      r.step();
      readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
      for (const u of [1 / 3, 2 / 3, 1]) stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
      if (r.tick < 2290) continue;
      const player = stage.bodies[4]!, cold = draw().bodies[4]!;
      expect(player.up, String(r.tick)).toBeCloseTo(cold.up);
      if (player.picture.weight?.beat === 3) expect(player.up).toBeCloseTo(0);
    }
  });

  it('holds the original ball and wrists through a fouled dunk, lands on one foot without flattening a defender', () => {
    const { r, draw } = seek(1, 1695);
    const s = draw();
    const player = s.bodies[3]!;
    expect(move(player)).toBe('finish');
    expect(move(s.bodies[9]!)).toBe('brace');
    const normal = hooperAnchors(player.hooper.look, { ...player.picture, weight: undefined });
    const braced = hooperAnchors(player.hooper.look, player.picture);
    for (const key of ['ball', 'nearHand', 'farHand'] as const) expect(braced[key]).toEqual(normal[key]);
    r.seek(1719);
    const landed = draw();
    const q = pose(landed.bodies[3]!);
    expect(move(landed.bodies[3]!)).toBe('finish');
    expect(Math.abs(q.near.ankle[1] - q.far.ankle[1])).toBeGreaterThan(6);
    expect(landed.bodies.some(b => move(b) === 'charge' || b.picture.anim === 'floored')).toBe(false);
  });

  it.each([[1, 1693], [5, 9648], [6, 6180]])('meets the body below a fouled lob, seed %i tick %i', (seed, tick) => {
    const { r, draw } = seek(seed, tick + 3);
    const { on, by } = r.cur.impact!;
    const stage = draw(), shooter = stage.bodies[on]!, defender = stage.bodies[by]!;
    expect(move(defender)).toBe('brace');
    const gap = defender.ground - defender.up - (shooter.ground - shooter.up);
    expect(gap).toBeLessThanOrEqual(FIGURE_ART_PX + 1);
    expect(gap).toBeGreaterThan(20);
    expect(stage.ball.by).toBe(on);
    expect(defender.picture.swat).toBeUndefined();
    const clean = structuredClone(r.cur);
    if (clean.ball.kind !== 'shot') throw Error('expected shot');
    clean.ball.fouled = false;
    expect(draw(clean).bodies[by]!.up).toBeLessThan(defender.up - 12);
    r.seek(tick + 10);
    expect(draw().bodies[by]!.up).toBe(0);
  });

  it('keeps both hands of the real rebounder anchored, his opponent empty and both braced on landing', () => {
    const { r, draw } = seek(3, 151);
    const stage = draw();
    const winner = stage.bodies[4]!, opponent = stage.bodies[9]!;
    expect(move(winner)).toBe('board');
    expect(move(opponent)).toBe('give');
    expect(holding(opponent.picture)).toBe(false);
    expect(stage.ball.by).toBe(4);
    const base = hooperPose(winner.hooper.look, { ...winner.picture, weight: undefined });
    const contact = pose(winner);
    expect(contact.ball).toEqual(base.ball);
    expect(contact.nearArm.wrist).toEqual(base.nearArm.wrist);
    expect(contact.farArm.wrist).toEqual(base.farArm.wrist);
    expect(contact.hip[1]).toBeGreaterThan(base.hip[1]);
    const remote = structuredClone(r.cur);
    remote.players[9]!.at.y += 4;
    expect(draw(remote).bodies.some(move)).toBe(false);
    r.seek(154);
    expect(draw().bodies.some(move)).toBe(false);
  });
});

describe('the loose ball', () => {
  it.each([[5, 304, 9], [1, 6638, 9]])('dives to a real loose ball without taking it early, seed %i tick %i', (seed, tick, i) => {
    const { r, draw } = seek(seed, tick - 1);
    const stage = draw();
    const body = stage.bodies[i]!;
    expect(move(body)).toBe('dive');
    expect(pose(body).nearArm.wrist[1]).toBeGreaterThan(FLOOR - 12);
    expect(pose(body).farArm.hand).toBe('open');
    expect(stage.ball.by).toBe(-1);
    expect(stage.ball.height).toBeLessThan(6);
    const before = { ...stage.ball };
    r.step();
    readMoments(r.history, r.tick, stage.moments, r.cur.men);
    stage.update(r.prev, r.cur, 0.99, 1 / 60, false, r.history);
    expect(stage.ball.by).toBe(-1);
    stage.update(r.prev, r.cur, 1, 1 / 60, false, r.history);
    expect(stage.ball.by).toBe(i);
    expect(move(body)).toBe('dive');
    expect(stage.bodies.filter(b => holding(b.picture))).toEqual([body]);
    const low = pose(body);
    expect(low.ball[1]).toBeGreaterThanOrEqual(FLOOR - 18);
    expect(Math.hypot(stage.ball.x - before.x, stage.ball.ground - stage.ball.height - before.ground + before.height)).toBeLessThan(7);
    const at = hooperAnchors(body.hooper.look, body.picture).ball;
    expect(stage.ball.x).toBeCloseTo(body.x + at.x * HOOPER_SCALE);
    expect(stage.ball.height).toBeCloseTo(-at.y * HOOPER_SCALE);
    r.seek(tick + 2);
    const tuck = draw().bodies[i]!;
    expect(pose(tuck).ball[1]).toBeLessThan(low.ball[1]);
    expect(pose(tuck).nearArm.hand).toBe('palm');
    expect(pose(tuck).farArm.hand).toBe('palm');
    if (seed === 5) {
      r.seek(311);
      expect(pose(draw().bodies[i]!).hip[1]).toBeLessThan(low.hip[1] - 15);
    }
    r.seek(seed === 5 ? 316 : 6641);
    expect(draw().bodies[i]!.picture).toMatchObject({ anim: 'pass', weight: undefined });
  });

  it('scoops a tip at his feet, leaving a clean interception upright and yielding to the first bounce', () => {
    const { r, draw } = seek(3, 4805);
    expect(move(draw().bodies[7]!)).toBe('scoop');
    r.step();
    expect(draw().bodies[7]!.picture).toMatchObject({ anim: 'dribble', weight: undefined });
    const clean = seek(4, 619).draw();
    expect(clean.bodies.some(move)).toBe(false);
    expect(clean.bodies[clean.ball.by]!.picture.swipe).toBe('pick');
  });

  it.each([
    [1, 6638, 3], [2, 8536, 1], [5, 304, 8], [11, 7519, 1], [4, 609, 3], [6, 2915, 3], [17, 9864, 3],
    [24, 11540, 5], [39, 3385, 3], [49, 9840, 3], [21, 8492, 5], [36, 11506, 5], [53, 5783, 3], [118, 549, 1], [143, 1651, 1],
  ])(
    'carries the gather into a quick pass, dribble, hold or shot, seed %i tick %i', (seed, tick, wait) => {
      const { r, draw } = seek(seed, tick - 1);
      const stage = draw();
      r.step();
      readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
      stage.update(r.prev, r.cur, 1, TICK_S, false, r.history);
      const owner = stage.ball.by;
      expect(owner).toBeGreaterThanOrEqual(0);
      while (r.tick < tick + wait) {
        r.step();
        readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
        for (const u of [1 / 3, 2 / 3, 1]) {
          const before = { ...stage.ball };
          stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
          const { x, ground, height, by } = stage.ball;
          expect(by).toBe(owner);
          const gap = Math.hypot(x - before.x, ground - height - before.ground + before.height);
          expect(gap, r.tick + '/' + u).toBeLessThan(8);
        }
        if (r.cur.phase === 'shot') expect(stage.ball).toEqual(draw().ball);
      }
      expect(move(stage.bodies[owner]!)).toBeUndefined();
    },
  );

  it.each([[20, 8053, 8084], [13, 4656, 4660]])(
    'yields to the post and its defender after the same player recovers the ball, seed %i tick %i', (seed, tick, post) => {
      const { r, draw } = seek(seed, tick);
      const owner = r.cur.looseReach!.player;
      expect(draw().ball.by).toBe(owner);
      r.seek(post);
      const stage = draw();
      expect(stage.ball.by).toBe(owner);
      expect(move(stage.bodies[owner]!)).toBe('post');
      expect(move(stage.bodies[r.cur.pressureMark!]!)).toBe('resist');
    },
  );

  it('follows a vertical tip past the shoulder, scoops and starts the dribble without a jump', () => {
    const { r, draw } = seek(3, 4792);
    const stage = draw();
    while (r.tick < 4806) {
      r.step();
      readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
      for (const u of [1 / 3, 2 / 3, 1]) {
        const before = { ...stage.ball };
        stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
        const { x, ground, height } = stage.ball;
        const distance = Math.hypot(x - before.x, ground - height - before.ground + before.height);
        expect(distance, r.tick + '/' + u).toBeLessThan(7);
        if (r.tick >= 4797 && r.tick <= 4800) expect(Math.abs(x - stage.bodies[7]!.x)).toBeGreaterThan(7);
        expect(stage.ball.by).toBe(r.tick - (u < 1 ? 1 : 0) < 4805 ? -1 : 7);
      }
    }
  });

  it.each([
    [4, 1646], [5, 2084], [17, 9903], [3, 9485], [2, 8536], [37, 6037],
    [50, 4763], [12, 6806], [18, 104], [7, 2107], [61, 5798],
  ])(
    'keeps both hands clear through the whole approach, seed %i at %i', (seed, tick) => {
      const { r, draw } = seek(seed, tick - 12);
      const stage = draw();
      const beats = new Set<number>();
      while (r.tick < tick) {
        r.step();
        readMoments(r.history, r.tick, stage.moments, r.cur.men);
        for (const u of [1 / 3, 2 / 3, 1]) {
          const before = { ...stage.ball };
          stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
          const { looseReach } = stage.ctx.snap;
          if (!looseReach) continue;
          const b = stage.bodies[looseReach.player]!, ball = stage.ball;
          const gap = Math.hypot(ball.x - before.x, ball.ground - ball.height - before.ground + before.height);
          expect(gap).toBeLessThan(7);
          if (looseReach.caught !== undefined) continue;
          expect(ball.by).toBe(-1);
          if (!b.picture.weight) continue;
          beats.add(b.picture.weight.beat);
          if (u === 1) expect(b.picture.weight).toEqual(draw().bodies[looseReach.player]!.picture.weight);
          // Put the ball in the unmirrored drawing, then undo each wrist's
          // rotation. Check the spread fingers of callingHand and the planted palm.
          const x = CENTRE + (ball.x - b.x) * (b.picture.left ? -4 : 4);
          const y = FLOOR + (ball.ground - ball.height - b.ground + b.up) * 4;
          const q = pose(b);
          for (const arm of [q.farArm, q.nearArm]) {
            expect(Math.hypot(arm.elbow[0] - arm.wrist[0], arm.elbow[1] - arm.wrist[1])).toBeGreaterThan(9);
            expect(Math.hypot(arm.elbow[0] - arm.shoulder[0], arm.elbow[1] - arm.shoulder[1])).toBeGreaterThan(9);
            const dx = x - arm.wrist[0], dy = y - arm.wrist[1];
            const a = arm.aim * Math.PI / 180;
            const along = dx * Math.cos(a) + dy * Math.sin(a);
            const across = dy * Math.cos(a) - dx * Math.sin(a);
            const tips = arm.hand === 'open'
              ? [[9, -11], [12, -10], [19, -5], [21, 2], [18, 6], [13, 10], [11, 12]] as const
              : [[13, 1], [7, -6], [5, 5]] as const;
            const clearance = Math.min(Math.hypot(along, across), ...tips.map(([u, v]) => Math.hypot(along - u, across - v)));
            expect(clearance, stage.ctx.time + '/' + arm.hand).toBeGreaterThan(BALL_R + 2);
          }
        }
      }
      expect([...beats]).toEqual([0, 1, 2, 3, 4]);
      expect(stage.ball.by).toBe(r.cur.looseReach!.player);
    },
  );

  it('keeps a tall chaser’s waiting palm inside the picture on a wide drop', () => {
    const { r, draw } = seek(61, 5791);
    const stage = draw();
    r.step();
    stage.update(r.prev, r.cur, 2 / 3, 1 / 30, false, r.history);
    const b = stage.bodies[r.prev.looseReach!.player]!;
    const arm = hooperPose({ ...b.hooper.look, build: 'stocky', stature: 6 }, b.picture).farArm;
    const angle = arm.aim * Math.PI / 180;
    expect(arm.wrist[0] + 9 * Math.cos(angle) + 11 * Math.sin(angle)).toBeLessThan(WIDTH - 1);
  });

  it('keeps the elbows bent through both floor transitions and the open hand clear until contact', () => {
    const original = seek(5, 304).draw().bodies[9]!;
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const view of VIEWS) {
      for (const move of ['dive', 'scoop', 'charge'] as const) for (let beat = 0; beat < 13; beat++) {
        const q = hooperPose({ ...original.hooper.look, build }, { ...original.picture, view, weight: { move, beat } });
        const label = [move, beat, view, build].join('/');
        for (const { shoulder, elbow, wrist } of [q.nearArm, q.farArm]) {
          expect(Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]), label).toBeGreaterThan(9);
          expect(Math.hypot(shoulder[0] - elbow[0], shoulder[1] - elbow[1]), label).toBeGreaterThan(9);
        }
        if (move === 'charge' || beat < 4 || beat > 5) continue;
        const wrist = q.farArm.wrist;
        const reach = Math.hypot(wrist[0] - q.ball[0], wrist[1] - q.ball[1]);
        // Four drawing texels to a world pixel. The open hand extends
        // twenty-one, and the leather has a radius of fourteen.
        if (beat === 4) expect(reach, label).toBeGreaterThan(35);
        else expect(reach, label).toBeLessThan(18);
      }
    }
  });

  it('leaves leather visible through the reach and gather across builds', () => {
    const h = seek(5, 304).draw().bodies[9]!.hooper;
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const view of VIEWS) {
      const look = { ...h.look, build, skin: 0xd59a68 };
      for (const move of ['dive', 'scoop'] as const) for (const beat of [5, 6, 7, 9, 12]) {
        const picture = { anim: 'hold' as const, frame: 0, view, moving: false, ball: true, left: view === 'back', weight: { move, beat } };
        const sprite = paintHooper({ ...h, look }, picture);
        const centre = hooperAnchors(look, picture).ball;
        const label = [move, beat, view, build].join('/');
        let leather = 0;
        for (let y = -7; y < 7; y++) for (let x = -7; x < 7; x++) {
          const { color } = sprite.get(Math.round(ORIGIN_X + centre.x) + x, Math.round(ORIGIN_Y + centre.y) + y);
          if ([0xb84d18, 0xe8761f, 0xfb9a3c].includes(color)) leather++;
        }
        expect(leather, label).toBeGreaterThan(30);
      }
    }
  });

  it('uses the same hands and facing after a cold seek as through a live chase in either direction', () => {
    for (const [seed, tick] of [[5, 304], [5, 5714]]) {
      const { r, draw } = seek(seed, tick - 15);
      const stage = draw();
      let samples = 0;
      while (r.tick < tick + 3) {
        r.step();
        readMoments(r.history, r.tick, stage.moments, r.cur.men);
        for (const u of [1 / 3, 2 / 3, 1]) stage.update(r.prev, r.cur, u, TICK_S / 3, false, r.history);
        const i = stage.bodies.findIndex(b => move(b) === 'dive');
        if (i < 0) continue;
        const replay = draw();
        const { view, left, weight } = stage.bodies[i]!.picture;
        expect(replay.bodies[i]!.picture).toMatchObject({ view, left, weight });
        expect(replay.ball.by).toBe(stage.ball.by);
        if (r.tick >= tick) expect(replay.ball).toEqual(stage.ball);
        samples++;
      }
      expect(samples).toBeGreaterThan(5);
    }
  });
});
