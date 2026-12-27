import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent, HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors, ORIGIN_X, ORIGIN_Y, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, HEIGHT, hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { driveMove, shotMove } from '../../../src/match/hoops/view/offensiveFlair';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');

// Keep the recorded approach and history. As in the lab, the next event
// can already be in history before its tick comes up on screen.
function passage(seed: number, start: number, end: number, keep = (_tick: number) => true) {
  const game = new HoopsSim(home, away, seed);
  const history: HoopsEvent[] = [];
  const snaps = new Map<number, HoopsSnapshot>();
  while (game.tick < end) {
    game.step();
    history.push(...game.state.events);
    if (game.tick >= start && keep(game.tick)) snaps.set(game.tick, game.snapshot());
  }
  const at = (tick: number) => snaps.get(tick)!;
  const show = (tick: number, stage = new Stage(at(tick)), dt = 0) => {
    const s = at(tick);
    readMoments(history, tick, stage.moments, s.men, stage.dunks);
    stage.update(at(tick - 1) ?? s, s, 1, dt, !dt, history);
    return stage;
  };
  return { at, show, history };
}

describe('attacking the lane', () => {
  it('pairs the fake with the beaten guard, only from the reveal and never on a stop', () => {
    const { at, show, history } = passage(1, 259, 966, tick => tick <= 260 || tick >= 944);
    const live = show(260);
    expect(at(260).events[0]?.detail).toBe('contained');
    expect(live.bodies.some(b => b.picture.flair)).toBe(false);
    live.update(at(944), at(945), 0.99, 0, true, history);
    expect(live.bodies.some(b => b.picture.flair)).toBe(false);
    show(945, live, TICK_S);
    const marker = at(945).recovery!.defender;
    expect(live.bodies[live.ball.by]!.picture.flair).toBe('breaker');
    expect(live.bodies[marker]!.picture.flair).toBe('bite');
    expect(live.bodies.filter(b => b.picture.flair)).toHaveLength(2);
    for (let t = 946; t <= 965; t++) {
      show(t, live, TICK_S);
      expect(live.bodies[marker]!.picture.anim).not.toBe('floored');
      expect(live.bodies.filter(b => holding(b.picture))).toHaveLength(1);
    }
    expect(at(965).recovery).toBeUndefined();
    expect(live.bodies[marker]!.picture.flair).toBeUndefined();
  });

  it('turns his back on the guard, protects one bounce and comes out facing the hoop', () => {
    const { at, show } = passage(1, 3230, 3246);
    const live = show(3231);
    const turns = new Set<string>();
    const heights: number[] = [];
    for (let t = 3232; t <= 3245; t++) {
      const { ball, bodies } = show(t, live, TICK_S);
      const f = bodies[ball.by]!.picture;
      expect(holding(f)).toBe(true);
      if (f.flair !== 'spinMove') continue;
      expect(at(t).recovery!.approach).toEqual(at(3232).recovery!.approach);
      expect(pictureKey(show(t).bodies[ball.by]!.picture)).toEqual(pictureKey(f));
      turns.add(f.view + f.left);
      heights.push(ball.height);
    }
    expect(turns.size).toBe(6);
    expect(heights.filter(h => h === 3.5)).toHaveLength(1);
    expect(live.bodies[live.ball.by]!.picture.flair).toBeUndefined();
  });

  it('loads back into the same jumper for a make or miss and keeps the slow catch ordinary', () => {
    const { at, show } = passage(1, 3634, 9870, tick =>
      tick <= 3654 || (tick >= 8599 && tick <= 8606) || (tick >= 9472 && tick <= 9479) || tick >= 9863);
    expect(at(3654).events[0]?.kind).toBe('make');
    expect(show(3636).bodies.some(b => b.picture.flair)).toBe(false);
    for (const [tick, made] of [[8606, false], [9479, false], [9870, true]] as const) {
      expect(at(tick).ball).toMatchObject({ kind: 'shot', made });
      const who = at(tick).takeoff!.id;
      expect(show(tick - 4).bodies[who]!.picture.flair).toBe('stepBack');
      expect(show(tick).ball.by).toBe(-1);
    }
  });

  it('floats a running short shot into a make and a miss', () => {
    const { at, show } = passage(3, 6087, 8775, tick => tick <= 6095 || tick >= 8768);
    for (const tick of [6095, 8775]) {
      expect(at(tick).ball).toMatchObject({ kind: 'shot', made: tick === 6095, zone: 'short' });
      const who = at(tick).takeoff!.id;
      expect(show(tick - 2).bodies[who]!.picture.flair).toBe('floater');
      expect(show(tick).bodies[who]!.picture.flair).toBe('floater');
    }
  });

  it('scoops the ball under the raised arm even on a block', () => {
    const { at, show } = passage(5, 245, 256);
    const who = at(253).takeoff!.id;
    expect(at(253).challenge?.blocked).toBe(true);
    expect(show(248).bodies[who]!.picture.flair).toBe('scoop');
    expect(show(255).ball.by).toBe(who);
    expect(show(256).ball.loose).toBe(true);
  });

  it('keeps a visible plant, soft hand and underhand scoop in the six views with the original release wrist', () => {
    const stage = new Stage(new HoopsSim(home, away, 1).snapshot());
    const { look } = stage.men[0]!;
    for (const view of VIEWS) for (const left of [false, true]) {
      for (const flair of ['stepBack', 'floater', 'scoop'] as const) {
        const f: HooperPicture = { anim: flair === 'scoop' ? 'layup' : 'jumpShot', frame: 2, view, left, moving: false, ball: true, flair };
        const pose = hooperPose(look, f);
        expect(pictureKey(f)).not.toBe(pictureKey({ ...f, flair: undefined }));
        if (flair === 'stepBack') {
          const plant = hooperPose(look, { ...f, frame: 0 });
          expect(plant.hip[0] - pose.hip[0]).toBeGreaterThan(20);
          expect(plant.neck[0] - pose.neck[0]).toBeGreaterThan(28);
        } else {
          expect(pose.farArm.hand).not.toBe('palm');
          expect(pose.nearArm.wrist[1]).toBeGreaterThan(pose.ball[1]);
          if (flair === 'scoop') expect(pose.ball[1]).toBeGreaterThan(pose.neck[1] + 15);
          else expect(pose.near.ankle[1]).toBeLessThan(pose.far.ankle[1] - 15);
        }
        const last = { ...f, frame: 4 };
        const grip = hooperAnchors(look, last);
        const original = hooperAnchors(look, { ...last, flair: undefined });
        expect(grip.ball).toEqual(original.ball);
        expect(grip.nearHand).toEqual(original.nearHand);
        expect(holding({ ...f, frame: 5 })).toBe(false);
      }
    }
  });

  it('offers a false lane with the hips then takes the ball outside the other knee', () => {
    const { look } = new Stage(new HoopsSim(home, away, 1).snapshot()).men[0]!;
    for (const view of VIEWS) for (const left of [false, true]) {
      for (const handle of ['reverse', 'cross'] as const) {
        const sign = handle === 'reverse' ? -1 : 1;
        const frames = Array.from({ length: 12 }, (_, frame) =>
          hooperPose(look, { anim: 'dribble', view, left, moving: true, ball: true, frame, flair: 'breaker', handle }));
        expect((frames[2]!.neck[0] - frames[9]!.neck[0]) * sign).toBeGreaterThan(25);
        expect((frames[2]!.hip[0] - frames[9]!.hip[0]) * sign).toBeGreaterThan(12);
        expect((frames[1]!.ball[0] - frames[10]!.ball[0]) * sign).toBeGreaterThan(80);
        for (const [i, q] of frames.entries()) {
          const palm = (i < 6 ? sign : -sign) === 1 ? q.farArm : q.nearArm;
          expect(palm.hand).toBe('palm');
          if (view !== 'front') continue;
          const other = palm === q.nearArm ? q.farArm : q.nearArm;
          expect(other.hand).toBe('guard');
          expect(other.elbow[1]).toBeGreaterThan(other.shoulder[1] + 8);
          expect((other.elbow[0] - other.shoulder[0]) * (other === q.nearArm ? -1 : 1)).toBeGreaterThan(4);
        }
      }
    }
  });

  it('moves only the reaching upper body of the guard while his shoes keep the original recovery', () => {
    const { show, at } = passage(1, 944, 949);
    const guard = show(945).bodies[at(945).recovery!.defender]!;
    const { picture, hooper } = guard;
    const bite = hooperPose(hooper.look, picture);
    const original = hooperPose(hooper.look, { ...picture, flair: undefined });
    expect(bite.near).toEqual(original.near);
    expect(bite.far).toEqual(original.far);
    expect(bite.nearArm.wrist[1]).toBeGreaterThan(original.nearArm.wrist[1] + 14);
    expect(bite.neck[0]).toBeLessThan(original.neck[0] - 6);
  });

  it('keeps the ball in reach through a change of hand and the rise to release at 60 Hz', () => {
    const starts = [945, 965, 1104, 3232, 7500, 8599];
    const { at, show, history } = passage(1, 900, 8606, t => starts.some(a => t >= a - 45 && t <= a + 14));
    for (const start of starts) {
      const live = show(start - 45);
      const id = show(start).ball.by;
      const b = live.bodies[id]!;
      let x = 0, y = 0;
      for (let t = start - 44; t <= Math.min(start + 13, 8606); ++t) {
        readMoments(history, t, live.moments, at(t).men, live.dunks);
        for (const alpha of [1 / 3, 2 / 3, 1]) {
          live.update(at(t - 1), at(t), alpha, 1 / 60, false, history);
          if (live.ball.by !== id) continue;
          const dx = live.ball.x - b.x;
          const dy = live.ball.height - b.up;
          if (t >= start && b.picture.flair) {
            expect(Math.hypot(dx - x, dy - y), String(t)).toBeLessThan(12);
            expect(live.bodies.filter(p => holding(p.picture))).toHaveLength(1);
          }
          x = dx;
          y = dy;
        }
      }
    }
  });

  it('lifts beside the face with the eyes clear of the shooting forearm', () => {
    const { look } = new Stage(new HoopsSim(home, away, 1).snapshot()).men[0]!;
    for (const flair of ['stepBack', 'floater', 'scoop'] as const) for (const view of VIEWS) {
      for (const left of [false, true]) for (let frame = 2; frame <= 6; ++frame) {
        const f: HooperPicture = { view, left, frame, ball: frame < 5, moving: false, anim: flair === 'scoop' ? 'layup' : 'jumpShot', flair };
        for (const rising of frame < 4 ? [false, true] : [false]) {
          const { neck, nearArm, farArm } = hooperPose(look, { ...f, rising });
          for (const { elbow, wrist, layer } of [nearArm, farArm]) {
            if (layer !== 'top' || view === 'back') continue;
            for (let i = 0; i <= 10; ++i) {
              const x = elbow[0] + (wrist[0] - elbow[0]) * i / 10 - neck[0];
              const y = elbow[1] + (wrist[1] - elbow[1]) * i / 10 - neck[1];
              if (y > -29 && y < -14) expect(Math.abs(x - (view === 'front' ? 4 : 14)), [view, flair, frame].join(' ')).toBeGreaterThan(15);
            }
          }
        }
      }
    }
  });

  it('keeps the leather clear of the hair as a rear-view scoop goes up', () => {
    const stage = new Stage(new HoopsSim(home, away, 1).snapshot());
    const leather = new Set([0x7c2f16, 0xb84d18, 0xe8761f, 0xfb9a3c, 0xffcf8a]);
    for (const h of stage.men) for (const left of [false, true]) {
      const f: HooperPicture = { anim: 'layup', frame: 3, flair: 'scoop', rising: true, ball: true, view: 'back', left, moving: false };
      expect(pictureKey(f)).not.toBe(pictureKey({ ...f, rising: false }));
      const sprite = paintHooper(h, f);
      const { ball } = hooperAnchors(h.look, f);
      let visible = 0;
      for (let y = -7; y < 7; y++) for (let x = -7; x < 7; x++) {
        const at = sprite.get(Math.round(ORIGIN_X + ball.x) + x, Math.round(ORIGIN_Y + ball.y) + y);
        if (at.alpha && leather.has(at.color)) visible++;
      }
      expect(visible).toBeGreaterThan(30);
    }
  });

  it('uses the reserve’s own handle after a change, a fresh seek and a kit swap', () => {
    const { at, show } = passage(5, 5271, 5277);
    const s = at(5276);
    const stage = show(5276);
    const p = s.players[stage.ball.by]!;
    const man = s.men[p.man]!;
    expect(man.num).toBe(44);
    expect(new HoopsSim(home, away, 5).snapshot().players[p.id]!.man).not.toBe(man.id);
    const before = stage.bodies[p.id]!.picture;
    expect(before.flair).toBe('spinMove');
    const changed = { ...s, men: s.men.map(m => m.id === man.id ? { ...m, num: 88, side: 'home' as const } : m) };
    const swapped = new Stage(changed);
    expect(swapped.men[man.id]!.number).toBe(88);
    expect(driveMove(s, s.tick, swapped.men)).toEqual(driveMove(s, s.tick, stage.men));
    show(5271, stage);
    expect(pictureKey(show(5276, stage).bodies[p.id]!.picture)).toBe(pictureKey(show(5276).bodies[p.id]!.picture));
    p.man = 10;
    expect(driveMove(s, s.tick, stage.men)).toBeUndefined();
  });

  it('leaves a short catch, a return pass and an interrupted gather alone', () => {
    const { at, show, history } = passage(5, 245, 258);
    const s = at(248);
    const b = show(248).bodies[s.takeoff!.id]!;
    const select = () => shotMove(s, history, b.hooper, b.picture);
    expect(select()).toBe('scoop');
    const full = s.challenge!.release;
    s.challenge!.release = s.takeoff!.start + 3;
    expect(select()).toBeUndefined();
    s.challenge!.release = full;
    const drive = history.filter(e => e.kind === 'drive').pop()!;
    history.push({ ...drive, kind: 'pass', tick: s.takeoff!.start - 1 });
    expect(select()).toBeUndefined();
    history.pop();
    history.push({ ...drive, tick: s.takeoff!.start - 2 });
    expect(select()).toBeUndefined();
  });

  it('leaves a big man coming out of his dunk in the original finish', () => {
    const { show, at } = passage(30, 5157, 5169);
    const id = at(5158).takeoff!.id;
    expect(show(5164).bodies[id]!.picture.anim).toBe('dunk');
    expect(show(5165).show).toMatchObject({ who: id, part: 'air' });
    expect(show(5165).ball.by).toBe(id);
    for (let t = 5158; t <= 5169; t++) expect(show(t).bodies[id]!.picture.flair).toBeUndefined();
  });

  it('draws the long running bounce back to the shirt before a tight spin', () => {
    const { at, show, history } = passage(96, 0, 379);
    const live = show(1);
    let x = 0;
    for (let t = 2; t <= 379; t++) {
      for (const a of [1 / 3, 2 / 3, 1]) {
        live.update(at(t - 1), at(t), a, 1 / 60, false, history);
        const b = live.bodies[3]!;
        const next = live.ball.x - b.x;
        if (t === 379 && a === 1) {
          expect(b.picture.flair).toBe('spinMove');
          expect(Math.abs(x - next)).toBeLessThan(12);
        }
        x = next;
      }
    }
  });

  it('checks the visible clocks before committing to either full bounce', () => {
    for (const [seed, start] of [[74, 9025], [22, 2992]] as const) {
      const { at, show } = passage(seed, start - 1, start + 8);
      expect(at(start).recovery?.approach).toBeDefined();
      for (let t = start; t <= start + 6; t++) {
        const stage = show(t);
        expect(stage.bodies.some(b => b.picture.flair)).toBe(false);
      }
    }
  });

  it('picks up the trailing heel before the spin or crossover outruns that shoe', () => {
    for (const [seed, start] of [[4, 5774], [5, 5272]] as const) {
      const { show } = passage(seed, start - 1, start + 12);
      for (let t = start; t < start + 9; t++) {
        const stage = show(t);
        const b = stage.bodies[stage.ball.by]!;
        const q = hooperPose(b.hooper.look, b.picture);
        for (const leg of [q.near, q.far]) {
          expect(leg.ankle[1]).toBeLessThan(HEIGHT - 13);
          expect(Math.hypot(leg.hip[0] - leg.ankle[0], leg.hip[1] - leg.ankle[1])).toBeLessThan(66);
        }
      }
    }
  });

  it('keeps the planted shoe still for the braking foot and the crossover push', () => {
    for (const [start, steps, near] of [[945, 3, true], [8599, 2, false]] as const) {
      const { show } = passage(1, start - 1, start + steps);
      const plants: number[][] = [];
      for (let i = 0; i <= steps; ++i) {
        const stage = show(start + i);
        const b = stage.bodies[stage.ball.by]!;
        const q = hooperPose(b.hooper.look, b.picture);
        const foot = near ? q.near : q.far;
        const x = b.x + (b.picture.left ? -1 : 1) * (foot.ankle[0] - CENTRE) / 4;
        plants.push([x, b.ground + foot.ankle[1] / 4]);
      }
      for (const [x, y] of plants) expect(Math.hypot(x - plants[0]![0], y - plants[0]![1])).toBeLessThan(0.65);
    }
  });
});
