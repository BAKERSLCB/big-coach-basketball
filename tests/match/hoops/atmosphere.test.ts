// Keep the game running on a real court. The runner can know an event a frame
// before the viewer does. The bench, coach and supporters must wait for it.
import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent, HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { ThreeShow } from '../../../src/match/hoops/allstar/show';
import { reactionAt } from '../../../src/match/hoops/view/atmosphere';
import { ANIM, emptyMoments, readMoments } from '../../../src/match/hoops/view/anim';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';
import { CAST, shirtSide } from '../../../src/art/match/crowd';
import { arenaSeats, paintArena } from '../../../src/match/hoops/view/art/arena';
import { crowd, fanPose, paintCourtside } from '../../../src/match/hoops/view/art/crowd';
import { HOUSE, type Venue } from '../../../src/match/hoops/view/art/hall';
import { worldToCourt } from '../../../src/match/hoops/view/layout';

const sides = labSides('red', 'blue');
const open = (): HoopsSnapshot => new HoopsSim(sides.home, sides.away, 7).snapshot();
const score: HoopsEvent = { tick: 100, side: 'home', kind: 'make', points: 2, at: { x: 22, y: 6 }, text: '' };
const lead: HoopsEvent = { ...score, side: 'away', points: 3, at: { x: 9, y: 7 } };

function picture(stage: Stage, s: HoopsSnapshot, history: HoopsEvent[], time: number, seek = true): void {
  const before = { ...s, tick: Math.floor(time) };
  const after = { ...s, tick: before.tick + 1 };
  readMoments(history, after.tick, stage.moments, after.men);
  stage.update(before, after, time - before.tick, seek ? 0 : TICK_S, seek, history);
}

function watching(stage: Stage, side: 'home' | 'away') {
  return stage.bench.seats.filter(t => t.side === side && t.doing === 'sat' && t.picture.anim !== 'seat').map(t => t.man);
}

describe('a bench following the play', () => {
  it('lets one reserve acknowledge a routine two without the whole side jumping', () => {
    const s = open();
    s.score.home = 2;
    const stage = new Stage(s);
    picture(stage, s, [score], 99.9);
    expect(watching(stage, 'home')).toEqual([]);
    picture(stage, s, [score], 106);
    expect(watching(stage, 'home')).toEqual([5]);
    expect(stage.bench.seats[0]!.picture.anim).toBe('idle');
    picture(stage, s, [score], 125);
    expect(watching(stage, 'home')).toEqual([]);
  });

  it('starts with the closest available man, lets a substitution interrupt and never lifts a hurt or disqualified reserve', () => {
    const s = open();
    s.score = { home: 34, away: 35 };
    s.clock = { ...s.clock, quarter: 5, game: 3.6 };
    s.men[15]!.hurt = true;
    s.men[16]!.out = true;
    const stage = new Stage(s);
    picture(stage, s, [lead], 101);
    expect(watching(stage, 'away')).toEqual([17]);
    picture(stage, s, [lead], 107);
    expect(watching(stage, 'away')).toEqual([17, 18, 19]);
    s.changes = [{ player: 5, on: 17, at: { x: 16.4, y: 15.7 } }];
    picture(stage, s, [lead], 108, false);
    expect(watching(stage, 'away')).toEqual([18, 19]);
    expect(stage.bench.seats[7]).toMatchObject({ doing: 'up', picture: { anim: 'run' } });
    expect(watching(stage, 'home')).toEqual([]);
  });

  it('starts beside the actual interception and keeps the first reserve up as the thief breaks away', () => {
    const s = open();
    const stage = new Stage(s);
    const steal: HoopsEvent = { side: 'home', kind: 'steal', tick: 100, player: 0, text: '' };
    s.players[0]!.at.x = 6.9;
    picture(stage, s, [steal], 100);
    expect(watching(stage, 'home')).toEqual([7]);
    s.players[0]!.at.x = 7.1;
    picture(stage, s, [steal], 101, false);
    expect(watching(stage, 'home')).toContain(7);
    picture(stage, s, [steal], 107);
    expect(watching(stage, 'home')).toHaveLength(5);
  });

  it('cancels a wave at a new shot or a miss and gives the final whistle to the winner even if the losers scored last', () => {
    const s = open();
    const stage = new Stage(s);
    s.score = { home: 34, away: 35 };
    const events: HoopsEvent[] = [lead, { ...score, tick: 110, kind: 'shot' }, { ...score, tick: 121, kind: 'miss' }];
    picture(stage, s, events, 109.9);
    expect(watching(stage, 'away')).toHaveLength(5);
    for (const t of [110, 121, 130]) {
      picture(stage, s, events, t);
      expect(watching(stage, 'away')).toEqual([]);
      expect(watching(stage, 'home')).toEqual([]);
    }
    s.phase = 'over';
    s.finished = true;
    s.score = { home: 30, away: 31 };
    picture(stage, s, [score, { tick: 101, kind: 'end', side: 'away', text: '' }], 101);
    expect(watching(stage, 'home')).toEqual([]);
    expect(watching(stage, 'away')).toHaveLength(5);
    s.score.home = 31;
    picture(stage, s, [score], 101);
    expect(watching(stage, 'away')).toEqual([]);
    expect(watching(stage, 'home')).toEqual([]);
  });

  it.each([
    [83, 9854, 9897, 'basket', null],
    [155, 11288, 11323, 'big', 'big'],
  ] as const)('never promotes an earlier Red v Blue basket at the one-minute mark (seed %i)', (seed, make, minute, kind, later) => {
    const sim = new HoopsSim(sides.home, sides.away, seed);
    const history: HoopsEvent[] = [];
    const moments = emptyMoments();
    while (sim.tick < minute) {
      sim.step();
      if (sim.tick < make) continue;
      const s = sim.snapshot();
      history.push(...s.events);
      const r = reactionAt(s, s.tick, history, moments);
      if (s.tick === make) expect(r?.kind).toBe(kind);
      if (s.tick === minute) {
        expect(s.clock.game).toBe(60);
        expect(r?.kind ?? null).toBe(later);
      }
    }
  });

  it.each([[155, 11288, 11325, 'big'], [400, 11461, 11503, 'level']] as const)(
    'settles at the actual inbound catch with either a running or stopped clock (seed %i)', (seed, made, catchTick, kind) => {
      const sim = new HoopsSim(sides.home, sides.away, seed);
      const history: HoopsEvent[] = [];
      while (sim.tick < catchTick) {
        sim.step();
        if (sim.tick < made) continue;
        const s = sim.snapshot();
        history.push(...s.events);
        const r = reactionAt(s, s.tick, history, emptyMoments());
        expect(r?.kind ?? null).toBe(s.tick < catchTick ? kind : null);
      }
    });

  it('ends the All-Star cheer at the next shot, even on a seek straight to the miss', () => {
    const { home: crew, away: field } = labSides('red72', 'blue72');
    const show = new ThreeShow({ field, crew }, { seed: 1, field: field.players.slice(0, 4), ours: 0 }, () => ({ rack: 1, pace: 'quick' }));
    const history: HoopsEvent[] = [];
    const reactions = [];
    while (show.tick < 100) {
      show.step();
      const s = show.snapshot();
      history.push(...s.events);
      if (![59, 76, 77, 100].includes(s.tick)) continue;
      const moments = emptyMoments();
      readMoments(history, s.tick, moments, s.men);
      reactions.push(reactionAt(s, s.tick, history, moments)?.kind ?? null);
    }
    expect(reactions).toEqual(['big', 'big', null, null]);
  });

  it('keeps a standalone stage on the last visible moment when the next is already known', () => {
    const s = open();
    const stage = new Stage(s);
    s.score = { home: 0, away: 3 };
    readMoments([lead, { ...score, tick: 112, kind: 'steal' }], 112, stage.moments, s.men);
    stage.update({ ...s, tick: 111 }, { ...s, tick: 112 }, 0.5, 0, true);
    expect(watching(stage, 'away')).toHaveLength(5);
    expect(watching(stage, 'home')).toEqual([]);
  });

  it('holds the same still response during reduced motion and after a seek back in', () => {
    const s = open();
    const stage = new Stage(s);
    s.score = { home: 34, away: 35 };
    stage.bench.reducedMotion = true;
    const paint = (tick: number) => {
      picture(stage, s, [lead], tick);
      return stage.bench.seats.map(t => [t.man, t.picture.anim, t.picture.frame]);
    };
    const still = paint(101);
    expect(paint(117)).toEqual(still);
    expect(paint(98).every(([, anim]) => anim === 'seat')).toBe(true);
    expect(paint(101)).toEqual(still);
  });
});

describe('the hand, then the pickup', () => {
  it('stays quiet when the horn interrupts a live block before the response (Red v Blue 1972)', () => {
    const sim = new HoopsSim(sides.home, sides.away, 1972);
    const history: HoopsEvent[] = [];
    const stage = new Stage(sim.snapshot());
    while (sim.tick < 11460) {
      sim.step();
      if (sim.tick < 11447) continue;
      const s = sim.snapshot();
      history.push(...s.events);
      picture(stage, s, history, s.tick);
      expect(stage.bench.reaction).toBeNull();
    }
    expect(history.map(e => e.kind)).toContain('block');
    expect(history.map(e => e.kind)).toContain('quarter-end');
  });

  for (const [seed, block, kept] of [[11, 5736, false], [32, 1152, false], [3, 1399, true], [11, 10290, true]] as const) {
    it(`reads Red v Blue ${seed}/${block} on screen, including a seek into the loose ball`, () => {
      const sim = new HoopsSim(sides.home, sides.away, seed);
      const history: HoopsEvent[] = [];
      const stage = new Stage(sim.snapshot());
      const reveal = block + ANIM.blockHit / TICK_S + 1;
      let before = sim.snapshot();
      while (sim.tick < block + 24) {
        sim.step();
        const s = sim.snapshot();
        history.push(...s.events);
        if (s.tick >= block) {
          const side = history.find(e => e.kind === 'block' && e.tick === block)!.side;
          for (const alpha of [0, 0.3, 0.5]) {
            const meet = (v: Stage, seek: boolean) => {
              readMoments(history, s.tick, v.moments, s.men);
              v.update(before, s, alpha, TICK_S / 3, seek, history);
              return watching(v, side);
            };
            const at = before.tick + alpha;
            const on = meet(stage, s.tick === block && alpha === 0);
            expect(on).toEqual(meet(new Stage(before), true));
            if (at < reveal || (!kept && at >= block + 12)) expect(on).toHaveLength(0);
            else if (at < block + 12) {
              expect(on).toHaveLength(1);
              expect(stage.bench.seats.some(t => t.picture.anim === 'celebrate')).toBe(false);
            } else if (at >= block + 19) expect(on.length).toBeGreaterThan(1);
          }
        }
        before = s;
      }
    });
  }
});

describe('actual sections and attendance', () => {
  it('keeps every original seat including zero occupied seats in the sparsest Shed', () => {
    for (const level of [0, 1, 2, 3] as const) {
      for (const fill of [0, 0.06, 0.3, 1]) {
        const venue = { level, fill };
        const seats = arenaSeats(venue);
        const fans = crowd(venue);
        expect(fans.map(f => [f.x, f.y, f.r])).toEqual(seats.map(f => [f.x, f.y, f.r]));
        if (fill === 1) expect(fans).toHaveLength([23, 47, 145, 287][level]!);
        if (fill === 0 || (fill === 0.06 && level === 0)) {
          expect(fans).toHaveLength(0);
          expect(paintCourtside(venue, fans).filter(c => c.stand)).toEqual([]);
          continue;
        }
        for (const fan of fans) {
          expect(fan.side).toBe(shirtSide(CAST[fan.member]!.shirt));
          if (fan.bay !== 'mixed') expect(fan.side).toBe(fan.bay);
        }
      }
    }
  });

  it('keeps two balanced sets of supporters at neutral matches without a home mascot', () => {
    const venue: Venue = { level: 3, fill: 1, neutral: true };
    const fans = crowd(venue);
    expect(fans.every(f => f.bay === 'mixed')).toBe(true);
    const by = (side: 'home' | 'away') => fans.filter(f => f.side === side).length;
    expect(Math.abs(by('home') - by('away'))).toBeLessThan(fans.length * 0.1);
    // Neither shirt colour should make one half of a neutral crowd
    // systematically cheer earlier than the other half.
    for (const side of ['home', 'away'] as const) {
      const wave = { kind: 'big', side, age: 0.37, x: 20 } as const;
      const up = fans.filter(f => f.side === side && fanPose(f, 3, side, { frame: 0, lift: 0 }, wave).frame !== 0);
      expect(up.length).toBeGreaterThan(by(side) * 0.15);
      expect(up.length).toBeLessThan(by(side) * 0.5);
    }
    const cast = paintCourtside(venue, fans);
    expect(cast.some(c => c.name === 'mascot')).toBe(false);
    expect(cast.filter(c => c.stand)).toHaveLength(2);
  });

  it('anchors recurring handmade signs to real supporters and the mascot off the far line', () => {
    for (const venue of [{ level: 0, fill: 0.3 }, { level: 3, fill: 1 }] as const) {
      const fans = crowd(venue);
      const extras = paintCourtside(venue, fans).filter(c => c.stand);
      expect(extras.filter(c => c.name === 'mascot')).toHaveLength(1);
      for (const side of ['home', 'away']) {
        const sign = extras.find(c => c.name === 'sign-' + side)!;
        expect(sign).toBeDefined();
        const holder = fans.find(f => f.side === side && f.row === 0 && f.x === sign.x + sign.buf.w / 2);
        expect(holder).toBeDefined();
        // The lowered card must leave the supporter's face visible.
        expect(sign.y + sign.buf.h).toBeGreaterThanOrEqual(holder!.y + 6);
        expect(sign.y + sign.buf.h).toBeLessThanOrEqual(holder!.y + 9);
      }
      for (const c of extras) {
        for (const b of c.poses!) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
          if (!b.get(x, y).alpha) continue;
          const at = worldToCourt(x + c.x, y + c.y);
          if (at.x >= 0 && at.y >= 0) throw new Error(c.name + ' on the court');
        }
      }
    }
  });

  it('keeps the lettering on a full set of sponsor boards clear in every pose', () => {
    const venue: Venue = { level: 3, fill: 1, signs: Array(8).fill("CRACKIN' BACKS") };
    const { buf, map } = paintArena(venue);
    const blank = paintArena({ ...venue, signs: Array(8).fill('') }).buf;
    for (const c of paintCourtside(venue, crowd(venue)).filter(c => c.stand)) {
      for (const b of c.poses!) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
        if (!b.get(x, y).alpha) continue;
        const px = x + c.x - map.x;
        const py = y + c.y - map.y;
        if (buf.get(px, py).color !== blank.get(px, py).color) throw new Error(c.name + ' over sponsor');
      }
    }
  });

  it('raises only the travelling sign for an away lead and lowers the home card at full time', () => {
    const art = paintCourtside(HOUSE, crowd());
    const local = art.find(c => c.name === 'sign-home')!.pose!;
    const visitors = art.find(c => c.name === 'sign-away')!.pose!;
    const mascot = art.find(c => c.name === 'mascot')!.pose!;
    const shot = { kind: 'lead', side: 'away', age: 0.2, x: 9 } as const;
    expect(visitors(shot, false)).toBe(visitors(null, false));
    const lead = { ...shot, age: 0.8 };
    const result = { ...lead, kind: 'win' } as const;
    expect(visitors(lead, false)).not.toBe(visitors(null, false));
    expect(local(result, false)).not.toBe(local(null, false));
    expect(local(result, false)).not.toBe(local({ ...result, side: 'home' }, false));
    expect(mascot(result, true)).not.toBe(mascot(null, true));
    for (const pose of [local, visitors, mascot]) {
      expect(pose(lead, true)).toBe(pose({ ...lead, age: 1.2 }, true));
    }
  });

  it('waits for the bench, claps for a routine make and leaves the losing home end still', () => {
    const home = crowd().filter(f => f.side === 'home');
    const away = crowd().filter(f => f.side === 'away');
    const poses = (fans: typeof home, r: NonNullable<Stage['bench']['reaction']>, t = 3, reduced = false) =>
      fans.map(f => fanPose(f, t, r.side, { frame: 0, lift: 0 }, r, reduced));
    const two = { kind: 'basket', side: 'home', age: 0.5, x: 27 } as const;
    const applause = poses(home, two);
    expect(applause.some(p => p.frame === 5)).toBe(true);
    expect(applause.every(p => p.lift === 0)).toBe(true);
    const three = { kind: 'lead', side: 'away', age: 0.25, x: 4 } as const;
    expect(poses(away, three).every(p => p.lift === 0)).toBe(true);
    const wave = { ...three, age: 0.6 };
    expect(poses(away, wave).some(p => p.lift > 0)).toBe(true);
    expect(poses(away, wave, 1, true)).toEqual(poses(away, wave, 5, true));
    expect(poses(away, wave, 1, true).every(p => p.lift === 0)).toBe(true);
    expect(poses(home, { ...wave, kind: 'win' }).every(p => p.lift <= 0 && [0, 3].includes(p.frame))).toBe(true);
  });
});

describe('bench direction', () => {
  it('keeps the coach in a gap between his real reserves, clear of the change lane', () => {
    const s = open();
    const stage = new Stage(s);
    picture(stage, s, [], 1);
    for (const side of ['home', 'away'] as const) {
      const coach = paintCourtside().find(c => c.name === 'coach-' + side)!;
      expect(coach.scale).toBe(HOOPER_SCALE);
      const x = coach.x + coach.buf.w * HOOPER_SCALE / 2;
      const bench = stage.bench.seats.filter(t => t.side === side);
      expect(bench.filter(t => t.x < x).length).toBeGreaterThanOrEqual(2);
      expect(bench.filter(t => t.x > x).length).toBeGreaterThanOrEqual(2);
      for (const t of bench) expect(Math.abs(t.x - x)).toBeGreaterThanOrEqual(20);
      expect(worldToCourt(x, coach.y + coach.buf.h * HOOPER_SCALE).y).toBeGreaterThan(17);
    }
  });

  it('holds the point through a confirmed defensive pickup and sends a pressing team back early', () => {
    const venue: Venue = { ...HOUSE, coaches: {
      home: { key: 'local', press: false }, away: { key: 'visitors', press: true },
    } };
    const coaches = paintCourtside(venue);
    const home = coaches.find(c => c.name === 'coach-home')!.pose!;
    const away = coaches.find(c => c.name === 'coach-away')!.pose!;
    const block = { kind: 'block', side: 'away', x: 25, age: 0.4 } as const;
    const point = away(block, false);
    expect(point).not.toBe(away(null, false));
    expect(away({ ...block, kind: 'stop', age: 0 }, false)).toBe(point);
    const local = { ...block, side: 'home', kind: 'stop', age: 0.6 } as const;
    expect(home(local, false)).not.toBe(home({ ...local, age: 0.8 }, false));
    expect(home(local, true)).toBe(home({ ...local, age: 0.8 }, true));
    const made = { ...block, kind: 'big', age: 0.65 } as const;
    expect(away(made, false)).toBe(point);
    expect(home({ ...made, side: 'home' }, false)).not.toBe(point);
  });

  it('shows the lead and equaliser differently, never giving either a full-time pose', () => {
    const s = open();
    s.clock = { ...s.clock, quarter: 4, game: 8 };
    s.score = { home: 34, away: 34 };
    const stage = new Stage(s);
    const coach = paintCourtside().find(c => c.name === 'coach-home')!;
    expect(coach.pose).toBeTypeOf('function');
    const response = (away: number) => {
      s.score.away = away;
      picture(stage, s, [lead], 112);
      return coach.pose!(stage.bench.reaction, false);
    };
    const level = response(34);
    expect(stage.bench.reaction?.kind).toBe('level');
    const ahead = response(35);
    expect(stage.bench.reaction?.kind).toBe('lead');
    expect(level).not.toBe(ahead);
    expect(ahead).not.toBe(coach.pose!(null, false));
    expect(coach.pose!({ ...stage.bench.reaction!, age: 0.4 }, true)).toBe(coach.pose!({ ...stage.bench.reaction!, age: 1 }, true));
    expect(coach.poses![level]!.data).not.toEqual(coach.poses![ahead]!.data);
  });

  it('changes the words on the signs for a recorded rivalry without changing the crowd', () => {
    const rival: Venue = { ...HOUSE, rivalry: true };
    const signs = (v: Venue) => paintCourtside(v, crowd(v)).filter(c => c.name.startsWith('sign-'));
    expect(signs(HOUSE).length).toBeGreaterThan(1);
    expect(signs(HOUSE)[0]!.buf.data).not.toEqual(signs(rival)[0]!.buf.data);
    expect(crowd(rival)).toEqual(crowd(HOUSE));
  });
});
