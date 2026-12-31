import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { COACH, type CallInput } from '../../../src/match/hoops/calls';
import { Stage } from '../../../src/match/hoops/view/stage';
import { HoopsSim, hoopsFactory } from '../../../src/match/hoops/sim';
import { HOOPS } from '../../../src/match/hoops/knobs';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { emptyMoments } from '../../../src/match/hoops/view/anim';
import { TableWalk } from '../../../src/match/hoops/view/tableWalk';
import { BenchView } from '../../../src/match/hoops/view/bench';
import { benchRush, frameRush, rushPose } from '../../../src/match/hoops/view/ending';
import { clearHeight, courtToWorld, hoopsLayout, worldToCourt } from '../../../src/match/hoops/view/layout';

const horn = 1000;
function ending(side: 'home' | 'away' = 'home') {
  const { home, away } = labSides('red', 'blue');
  const s = new HoopsSim(home, away, 7).snapshot();
  s.phase = 'over';
  s.finished = true;
  s.tick = horn;
  s.score = { home: 65, away: 65, [side]: 66 };
  s.clock = { ...s.clock, quarter: 4, game: 0, running: false };
  const id = side === 'home' ? 0 : 10;
  const make: HoopsEvent = { kind: 'make', tick: horn - 1, side, man: id, points: 2, text: '' };
  s.goAhead = { tick: make.tick, game: TICK_S };
  const end: HoopsEvent = { kind: 'end', tick: horn, side, quarter: 4, text: '' };
  const table = new TableWalk();
  table.read(s, s, []);
  const bench = new BenchView(table, s);
  bench.update(s, horn, [], emptyMoments());
  for (const [i, t] of bench.seats.entries()) {
    const start = courtToWorld(i < 5 ? 10 - 2 * i : 18 + 2 * (i - 5), 17.7);
    t.x = start.x;
    t.ground = start.y;
  }
  return { s, make, end, seats: bench.seats };
}

describe('the last lead at the final horn (#235)', () => {
  it('needs the confirmed result and a late, sustained go-ahead score', () => {
    const { s, make, end, seats } = ending();
    const rush = (...log: HoopsEvent[]) => benchRush(s, log, seats);
    expect(rush(make)).toBeNull();
    expect(rush({ ...make, tick: horn - 2 }, end)).toBeNull();
    s.goAhead!.game = 15 + TICK_S;
    expect(rush(make, end)).toBeNull();
    s.goAhead!.game = 15;
    expect(rush(make, end)?.scorer).toBe(0);
    s.finished = false;
    expect(rush(make, end)).toBeNull();
    s.finished = true;
    s.score.home = 65;
    expect(rush(make, end)).toBeNull();
    s.score.home = 69;
    expect(rush(make, end)).toBeNull();
  });

  it.each([
    { seed: 84, tick: 11784, seconds: 14.55, final: [29, 30], automatic: true },
    { seed: 178, tick: 12953, seconds: .6, final: [38, 39], automatic: false },
    { seed: 18, tick: 13299, seconds: 3.6, final: [34, 35], automatic: false },
  ])('uses the game clock through stoppages and a seek, seed $seed', ({ seed, tick, seconds, final, automatic }) => {
    const { home, away } = labSides('red', 'blue');
    home.calls = away.calls = automatic ? { ...COACH, auto: true } : COACH;
    const calls: CallInput[] = automatic ? [] : [{ tick, side: 'home', call: 'timeout' }, { tick, side: 'away', call: 'timeout' }];
    const sim = new HoopsSim(home, away, seed, calls);
    const events: HoopsEvent[] = [];
    while (!sim.finished) {
      sim.step();
      events.push(...sim.state.events);
      if (sim.tick === tick) {
        const atMake = sim.snapshot();
        expect(atMake.clock.game).toBeCloseTo(seconds);
        expect(atMake.goAhead).toBeUndefined();
      }
    }
    const end = sim.snapshot();
    const made = events.find(e => e.tick === tick && e.kind === 'make')!;
    expect(made.side).toBe('away');
    expect(sim.state).not.toHaveProperty('goAhead');
    expect(events.some(e => 'goAhead' in e)).toBe(false);
    expect((end.tick - tick) * TICK_S).toBeGreaterThan(15);
    expect(events.filter(e => e.tick > tick && e.kind === 'timeout')).toHaveLength(automatic ? 1 : 2);
    if (automatic) expect(events.filter(e => e.tick > tick && e.kind === 'foul')).toHaveLength(2);
    expect([end.score.home, end.score.away]).toEqual(final);
    const stage = new Stage(end);
    stage.update(end, end, 1, 0, true, events);
    const rush = benchRush(end, events, stage.bench.seats);
    expect(rush?.scorer).toBe(made.man);
    expect(end.goAhead?.tick).toBe(tick);
    expect(end.goAhead?.game).toBeCloseTo(seconds);
    const runner = new Runner(hoopsFactory(home, away, calls), seed);
    runner.seek(end.tick);
    expect(runner.cur).toEqual(end);
    expect(runner.history).toEqual(events);
    expect(benchRush(runner.cur, runner.history, stage.bench.seats)).toEqual(rush);
  });

  it('never celebrates a tying buzzer in the interval or attributes the eventual win to it', () => {
    const { s, make, end, seats } = ending();
    s.phase = 'interval';
    expect(benchRush(s, [make, end], seats)).toBeNull();
    s.phase = 'over';
    s.clock.quarter = 5;
    const overtime: HoopsEvent = { ...end, kind: 'quarter-start', tick: horn - 10, quarter: 5 };
    expect(benchRush(s, [{ ...make, tick: horn - 12 }, overtime, { ...end, quarter: 5 }], seats)).toBeNull();
    const swing = [overtime, { ...make, tick: horn - 8 }, { ...make, tick: horn - 6, side: 'away' as const, man: 11 },
      { ...make, man: 4 }, { ...end, quarter: 5 }];
    expect(benchRush(s, swing, seats)?.scorer).toBe(4);
  });

  it('still credits a free throw when its shooter has since been replaced', () => {
    const { s, make, end, seats } = ending();
    const place = s.men[0]!.place!;
    s.players[place]!.man = 5;
    s.men[5]!.place = place;
    s.men[0]!.place = null;
    seats[0]!.man = 0;
    const rush = benchRush(s, [{ ...make, points: 1, free: { n: 2, of: 2 } }, end], seats)!;
    expect(rush.scorer).toBe(0);
    const scorer = rushPose(rush.runners.find(r => r.man === 0)!, 1.6);
    expect(rush.aim.x).toBeCloseTo(scorer.x);
    expect(rush.aim.y).toBeCloseTo(scorer.ground);
  });

  it.each([
    { dx: -40, dy: -60, left: false, path: ['back<', 'side<', 'front<', 'front>'] },
    { dx: 40, dy: -60, left: true, path: ['back>', 'side>', 'front>', 'front<'] },
    { dx: -40, dy: -60, left: true, path: ['back<', 'side<', 'front<'] },
    { dx: 80, dy: 5, left: true, path: ['side>', 'front>', 'front<'] },
    { dx: 80, dy: 5, left: false, path: ['side>', 'front>'] },
  ])('turns through the last strides from ($dx, $dy) towards left=$left, even at 15 Hz', ({ dx, dy, left, path }) => {
    const r = { dx, dy, left, x: 20, ground: 200, man: 7, delay: .26, distance: 8 };
    const at = (t: number) => rushPose(r, r.delay + t);
    // Sample different phases of the display clock. A one-frame bridge
    // can disappear altogether when a phone skips a couple of frames.
    for (const hz of [15, 60]) for (const offset of [0, .33, .67]) {
      const seen: string[] = [];
      let previous;
      for (let i = 0; i + offset < .45 * hz; i++) {
        const p = at(.75 + (i + offset) / hz).picture;
        const key = p.view + (p.left ? '<' : '>');
        if (key !== seen[seen.length - 1]) seen.push(key);
        if (previous && previous.left !== p.left) {
          expect(previous.pivot).toBe(true);
          expect(p.pivot).toBe(true);
        }
        previous = p;
      }
      expect(seen).toEqual(path);
    }
    expect(at(0)).toMatchObject({ x: r.x, ground: r.ground, picture: { anim: 'idle' } });
    expect(at(1.08).picture.anim).toBe('run');
    expect(at(1.1)).toMatchObject({ x: r.x + dx, ground: r.ground + dy,
      picture: { anim: 'celebrate', frame: 0, view: 'front', left } });
    expect(at(1.2).picture.frame).toBe(2);
    expect(rushPose(r, 1.6)).toEqual(rushPose(r, 100));
  });

  it('keeps an arriving away bench clear of a crowded sideline', () => {
    const { s, make, end, seats } = ending('away');
    const occupied = [[54, 111], [79, 190], [200, 140], [223, 192], [81, 113],
      [66, 115], [53, 153], [191, 145], [217, 186], [68, 107]] as const;
    occupied.forEach(([x, y], i) => s.players[i]!.at = worldToCourt(x, y));
    const rush = benchRush(s, [make, end], seats)!;
    const spots: [number, number][] = [];
    for (const runner of rush.runners) {
      const at = rushPose(runner, 1.6);
      for (const [x, y] of [...occupied, ...spots]) expect(Math.hypot(at.x - x, .65 * (at.ground - y))).toBeGreaterThan(22);
      spots.push([at.x, at.ground]);
    }
    expect(spots).toHaveLength(5);
  });

  it.each(['home', 'away'] as const)('the real %s reserves run on, including a substituted starter', side => {
    const { s, make, end, seats } = ending(side);
    const id = side === 'home' ? 0 : 10;
    const rows = seats.filter(t => t.side === side);
    const place = s.men[id + 1]!.place!;
    rows[0]!.man = id + 1;
    s.men[id + 1]!.place = null;
    s.men[id + 5]!.place = place;
    s.players[place]!.man = id + 5;
    s.men[id + 6]!.out = true;
    s.men[id + 7]!.hurt = true;
    const log = [make, end];
    const before = structuredClone({ s, seats, log });
    const rush = benchRush(s, log, seats, man => man !== id + 8)!;
    expect(rush.runners.map(r => r.man).sort((a, b) => a - b)).toEqual([id + 1, id + 9]);
    for (const runner of rush.runners) {
      const row = rows.find(t => t.man === runner.man)!;
      expect(rushPose(runner, 0)).toMatchObject({ x: row.x, ground: row.ground });
      const middle = rushPose(runner, .75);
      expect(middle.picture).toMatchObject({ anim: 'run', ball: false });
      const last = rushPose(runner, 1.6);
      expect(last.picture).toMatchObject({ anim: 'celebrate', ball: false });
      expect(worldToCourt(last.x, last.ground).y).toBeLessThan(HOOPS.court.width);
      expect(rushPose(runner, 100)).toEqual(last);
      for (const vp of [{ w: 667, h: 375 }, { w: 844, h: 390 }]) {
        const l = hoopsLayout(vp, undefined, 2);
        const win = { ...l.view, x: side === 'home' ? 80 : -210, y: 30 };
        frameRush(l, win, rush, 1.1, { x: win.x + 45, y: 45 });
        expect(last.x).toBeGreaterThan(win.x);
        expect(last.x).toBeLessThan(win.x + win.w);
        expect(last.ground).toBeLessThan(win.y + clearHeight(l, win));
      }
    }
    expect({ s, seats, log }).toEqual(before);
  });
});
