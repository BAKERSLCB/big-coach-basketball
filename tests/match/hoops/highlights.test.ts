// tests/match/hoops/highlights.test.ts — the match in a minute and a half: which moments
// are picked, how long they take, and that cutting between them changes nothing about
// the match, sounds nothing that was skipped and pops nothing up from it.
import { beforeAll, describe, expect, it } from 'vitest';
import { clipAt, cutFrom, decider, followCall, joinClips, pickMoments, REEL, reelSeconds, runsOf, stopsOf, type Clip } from '../../../src/match/hoops/highlights/moments';
import { recordMatch, type MatchRecord } from '../../../src/match/hoops/highlights/record';
import { Watch } from '../../../src/match/hoops/highlights/watch';
import { COACH } from '../../../src/match/hoops/calls';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import { HoopLabController, labMatch, parseHoopLabHash } from '../../../src/match/hoops/lab/controller';
import type { Side } from '../../../src/match/hoops/court';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { SoundBooth } from '../../../src/match/hoops/sound/booth';
import type { Speaker } from '../../../src/match/hoops/sound/player';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { Stage } from '../../../src/match/hoops/view/stage';

const lab = (seed: number): HoopLabController => new HoopLabController(parseHoopLabHash(`#hooplab?seed=${seed}`));

/** The first seed from `seed` on whose reel starts with a cut: in a few, the first clip is all but at the tip. */
function cutting(seed: number): number {
  for (let s = seed; s < seed + 50; s++) if (cutFrom(pickMoments(lab(s).record()), 0) !== null) return s;
  throw new Error(`No reel that starts with a cut in 50 seeds from ${seed}`);
}
const SEED = cutting(4);
const NEXT = cutting(SEED + 1);

/** A made-up match: four quarters of 2400 ticks with the clock always running, `over` overtimes of 1200, and only the events given. */
const QUARTER = 2400;
type Given = Partial<HoopsEvent> & Pick<HoopsEvent, 'tick' | 'kind' | 'side'>;
const match = (...events: Given[]): MatchRecord => overtimes(0, ...events);
function overtimes(over: number, ...events: Given[]): MatchRecord {
  const end = QUARTER * 4 + 1200 * over;
  const score: Record<Side, number> = { home: 0, away: 0 };
  const all: HoopsEvent[] = [...events, { tick: end, kind: 'end' as const, side: 'home' as const }].map((e) => ({ text: '', ...e }));
  const marks = all.map((e) => {
    if (e.kind === 'make') score[e.side] += e.points!;
    const extra = Math.min(over, Math.floor((e.tick - QUARTER * 4) / 1200) + 1);
    const quarter = e.tick < QUARTER * 4 ? Math.floor(e.tick / QUARTER) + 1 : 4 + extra;
    const horn = quarter <= 4 ? quarter * QUARTER : QUARTER * 4 + 1200 * extra;
    return { tick: e.tick, quarter, game: (horn - e.tick) / 20, score: { ...score } };
  });
  return { events: all, marks, quarters: 4, periods: 4 + over, ticks: end, pos: Array.from({ length: 20 }, (_, i) => (['PG', 'SG', 'SF', 'PF', 'C'] as const)[i % 5]!) };
}
const ball = (tick: number, side: Side) => ({ tick, kind: 'possession' as const, side });
const make = (tick: number, side: Side, more: Partial<HoopsEvent> = {}) => ({ tick, kind: 'make' as const, side, points: 2 as const, zone: 'mid' as const, man: 0, ...more });
/** The clip that shows a tick. */
const at = (clips: readonly Clip[], tick: number): Clip | undefined => clips.find((c) => c.from <= tick && tick <= c.to);
/** How much of a reel comes out of its budget: all but a close finish, which is shown whole on top of it. */
function budgeted(m: MatchRecord, reel: readonly Clip[]): number {
  const from = decider(m)?.from ?? Infinity;
  return reelSeconds(reel.filter((c) => c.from < from).map((c) => ({ ...c, to: Math.min(c.to, from) })));
}

describe('picking the moments', () => {
  it('names what made each basket worth it', () => {
    const reel = pickMoments(match(
      ball(100, 'home'), make(300, 'home', { points: 3 }),
      ball(700, 'away'), make(900, 'away', { zone: 'rim', man: 4 }),
      ball(1300, 'away'), make(1500, 'away', { fouled: true }),
      { tick: 1900, kind: 'steal', side: 'home' }, ball(1900, 'home'), make(1960, 'home', { fast: true, zone: 'rim' }),
      ball(5000, 'away'), make(5200, 'away'),
    ));
    expect(at(reel, 300)!.why).toEqual(['three']);
    expect(at(reel, 900)!.why).toEqual(['dunk']);
    expect(at(reel, 1500)!.why).toEqual(['lead', 'and-one']);
    expect(at(reel, 1960)!.why).toEqual(['lead', 'steal', 'dunk', 'fast-break']);
    expect(at(reel, 5200)!.why).toEqual(['lead', 'last-basket']);
    expect(reel.slice(-1)[0]!.why).toEqual(['full-time']);
  });

  it('shows a basket from its possession, five and a half seconds at most, and a steal from just before it', () => {
    const reel = pickMoments(match(
      ball(200, 'home'), make(400, 'home'),
      ball(1000, 'away'), make(1060, 'away'),
      { tick: 1900, kind: 'steal', side: 'home' }, ball(1900, 'home'), make(2040, 'home'),
    ));
    expect(at(reel, 400)!.from).toBe(400 - REEL.lead * 20);
    expect(at(reel, 1060)!.from).toBe(1000);
    expect(at(reel, 1900)!.from).toBe(1900 - REEL.turn * 20);
    expect(at(reel, 2040)).toBe(at(reel, 1900));
    for (const t of [400, 1060, 2040]) expect(at(reel, t)!.to).toBe(t + REEL.after * 20);
  });

  it('finds a run of eight without reply, free throws counted, and shows the basket that capped it', () => {
    const events = match(make(300, 'home'), make(700, 'home', { points: 3 }), make(1100, 'home', { points: 1, free: { n: 1, of: 1 } }), make(1500, 'home'), make(1900, 'away'), make(2100, 'home'));
    const { inRun, top } = runsOf(events.events);
    expect([...inRun]).toEqual([300, 700, 1500]);
    expect([...top]).toEqual([1500]);
    expect(at(pickMoments(events), 1500)!.why).toContain('run');
    expect(runsOf(match(make(300, 'home'), make(700, 'home', { points: 3 }), make(900, 'away')).events).top.size).toBe(0);
  });

  it('shows the plays of a close last minute, and leaves a settled one alone', () => {
    const late = 4 * QUARTER;
    const finish = [make(late - 900, 'away', { points: 1, free: { n: 1, of: 2 } }), { tick: late - 600, kind: 'steal' as const, side: 'home' as const }, { tick: late - 200, kind: 'miss' as const, side: 'away' as const, zone: 'three' as const }];
    const close = pickMoments(match(make(300, 'home'), ...finish));
    for (const e of finish) expect(at(close, e.tick)?.why, String(e.tick)).toContain('closing');
    const settled = pickMoments(match(...[300, 500, 700, 900].map((t) => make(t, 'home')), ...finish));
    for (const e of finish) expect(at(settled, e.tick), String(e.tick)).toBeUndefined();
  });

  it('plays the last half-minute through when it is within a basket, and costs the rest of the reel nothing', () => {
    const late = 4 * QUARTER;
    // More good baskets than there is room for, then nothing much from 30 seconds out.
    const busy = Array.from({ length: 28 }, (_, i) => make(300 + i * 300, i % 2 ? 'home' : 'away', { points: 3 }));
    const end = [ball(late - 640, 'home'), { tick: late - 90, kind: 'turnover' as const, side: 'home' as const }];
    const level = match(...busy, ...end);
    const apart = match(...busy, make(late - 1300, 'home', { points: 1, free: { n: 1, of: 1 } }), make(late - 1290, 'home', { points: 3 }), ...end);
    const reel = pickMoments(level);
    expect(reel.slice(-1)[0]).toMatchObject({ from: late - 640, to: late });
    expect(reel.slice(-1)[0]!.why).toContain('closing');
    expect(decider(apart)).toBeNull();
    expect(pickMoments(apart).slice(-1)[0]!.from).toBeGreaterThan(late - 600);
    // What it shows of everything before is what it would have shown without it.
    const without = pickMoments({ ...level, marks: level.marks.map((k) => (k.game <= REEL.decider || k.tick === late - 640 ? { ...k, score: { home: 50, away: 0 } } : k)) });
    for (const c of without.slice(0, -1)) expect(at(reel, c.from), String(c.from)).toBeDefined();
  });

  it('starts from the basket that made it close when that comes later, led into like any other', () => {
    const late = 4 * QUARTER;
    const m = match(make(300, 'home', { points: 3 }), make(600, 'home', { points: 3 }), make(late - 300, 'away', { points: 3 }), { tick: late - 100, kind: 'miss', side: 'away', zone: 'three' });
    expect(decider(m)).toEqual({ from: late - 300 - REEL.lead * 20, to: late, why: ['closing'] });
    expect(at(pickMoments(m), late - 200)).toBeDefined();
    // The last overtime's finish, not the fourth quarter's.
    expect(decider(overtimes(1, make(300, 'home'), make(late - 400, 'away'), ball(late + 100, 'home')))!.from).toBeGreaterThan(late + 400);
  });

  it('puts a finished lob above any other dunk', () => {
    const lob = pickMoments(match(make(300, 'home'), make(900, 'home', { zone: 'rim', oop: true }), make(5200, 'away')));
    expect(at(lob, 900)!.why).toEqual(['alley-oop', 'dunk']);
    // Among more three-point and ones than the reel has room for, it is in.
    const busy = Array.from({ length: 28 }, (_, i) => make(300 + i * 330, i % 2 ? 'home' : 'away', { points: 3, fouled: true }));
    const reel = pickMoments(match(...busy, make(465, 'home', { zone: 'rim', oop: true })));
    expect(at(reel, 465)!.why).toContain('alley-oop');
  });

  it('in overtime shows the points that forced it, and closes on the overtime and not on the fourth', () => {
    const late = 4 * QUARTER;
    const events = [make(300, 'home'), { tick: late - 700, kind: 'steal' as const, side: 'home' as const }, make(late - 400, 'away'), make(late + 300, 'home', { points: 1, free: { n: 1, of: 1 } }), { tick: late + 700, kind: 'steal' as const, side: 'home' as const }];
    const reel = pickMoments(overtimes(1, ...events));
    expect(at(reel, late - 400)!.why).toContain('overtime');
    expect(at(reel, late - 700)).toBeUndefined();
    for (const t of [late + 300, late + 700]) expect(at(reel, t)?.why, String(t)).toContain('closing');
    // A second one: each is accounted for, and only the last is the finish.
    const again = pickMoments(overtimes(2, ...events, make(late + 900, 'away', { points: 1, free: { n: 1, of: 1 } }), make(late + 1500, 'home')));
    expect(at(again, late + 900)!.why).toEqual(['overtime']);
    expect(at(again, late + 700)).toBeUndefined();
    expect(at(again, late + 1500)!.why).toContain('closing');
  });

  it('shows the basket that won an overtime, however much came after it, and a play from one with no points', () => {
    const late = 4 * QUARTER;
    // Ahead for good early, then more in the last minute than there is room for.
    const after = Array.from({ length: 20 }, (_, i) => ({ tick: late + 330 + i * 42, kind: 'steal' as const, side: 'away' as const }));
    const won = pickMoments(overtimes(1, make(300, 'home'), make(late - 400, 'away'), ball(late + 100, 'home'), make(late + 250, 'home'), ...after));
    expect(at(won, late + 250)!.why).toContain('winner');
    const dry = pickMoments(overtimes(2, make(300, 'home'), make(late - 400, 'away'), { tick: late + 500, kind: 'miss', side: 'home', zone: 'mid' }, make(late + 1500, 'home')));
    expect(at(dry, late + 500)!.why).toEqual(['overtime']);
  });

  it('joins clips that nearly touch, in order, and changes none it was given', () => {
    const clips: Clip[] = [{ from: 500, to: 600, why: ['three'] }, { from: 100, to: 200, why: ['dunk'] }, { from: 220, to: 300, why: ['dunk', 'lead'] }];
    expect(joinClips(clips)).toEqual([{ from: 100, to: 300, why: ['dunk', 'lead'] }, { from: 500, to: 600, why: ['three'] }]);
    expect(clips[1]!.to).toBe(200);
  });

  it('cuts only from outside a clip, and not to one about to start', () => {
    const clips: Clip[] = [{ from: 100, to: 200, why: [] }, { from: 500, to: 600, why: [] }];
    expect([0, 70, 150, 200, 599, 600].map((t) => cutFrom(clips, t))).toEqual([100, null, null, 500, null, null]);
    expect([0, 100, 499, 500].map((t) => clipAt(clips, t))).toEqual([0, 1, 1, 2]);
  });
});

describe('defence in the edit', () => {
  const block = (tick: number, side: Side = 'away'): Given => ({ tick, kind: 'block', side });
  const steal = (tick: number): Given => ({ tick, kind: 'steal', side: 'away' });
  const shot = (tick: number, side: Side = 'home'): Given => ({ tick, kind: 'shot', side, zone: 'rim' });
  const board = (tick: number, side: Side): Given => ({ tick, kind: 'rebound', side, offensive: side === 'home' });
  const miss = (tick: number, side: Side): Given => ({ tick, kind: 'miss', side, zone: 'rim' });

  it.each(['home', 'away'] as const)('follows a swat through a long loose ball that %s gets back', (side) => {
    const reel = pickMoments(match(ball(200, 'home'), shot(260), block(260), board(290, side), ball(290, side), make(900, side)));
    const play = at(reel, 260)!;
    expect(play?.why).toContain('block');
    expect(play.from).toBeLessThanOrEqual(240);
    expect(play.to).toBeGreaterThanOrEqual(300);
    expect(at(reel, 900)).not.toBe(play);
    expect(at(reel, 290)).toBe(play);
  });

  it('includes the putback already in the air, and never cuts a steal just before the miss on the horn', () => {
    const reel = pickMoments(match(
      shot(400), block(400), board(412, 'home'), shot(426), miss(445, 'home'), board(461, 'away'),
      steal(QUARTER - 47), ball(QUARTER - 47, 'away'), shot(QUARTER - 39, 'away'), miss(QUARTER, 'away'),
      { tick: QUARTER, kind: 'quarter-end', side: 'away' }, make(4200, 'away'),
    ));
    expect(at(reel, 400)?.to).toBeGreaterThan(461);
    expect(at(reel, QUARTER - 47)?.why).toContain('steal');
    expect(at(reel, QUARTER - 47)?.to).toBe(QUARTER);
  });

  it('shows the tip that caused a steal even when the ball took a long time to get there', () => {
    const tip: Given = { tick: 211, kind: 'pass', side: 'home', detail: 'deflected' };
    const loss: Given = { tick: 252, kind: 'turnover', side: 'home', detail: 'bad-pass' };
    for (const score of [true, false]) {
      const m = match(ball(130, 'home'), tip, loss, steal(252), ball(252, 'away'),
        shot(295, 'away'), score ? make(310, 'away') : miss(310, 'away'), make(900, 'home'));
      const reel = pickMoments(m);
      const play = at(reel, 252)!;
      expect(play?.why).toContain('steal');
      expect(play.from).toBeLessThan(211);
      expect(play.to).toBeGreaterThanOrEqual(270);
      if (score) expect(at(reel, 310)).toBe(play);
      expect(reel.filter(c => c.why.includes('steal'))).toEqual([play]);
    }
  });

  it('bounds a standalone stop to its period and cannot chase a rebound from a different play', () => {
    const start = QUARTER + 10;
    const reel = pickMoments(match(block(QUARTER - 3), { tick: QUARTER, kind: 'quarter-end', side: 'home' },
      { tick: start, kind: 'quarter-start', side: 'away' }, ball(start, 'away'), board(start + 400, 'away'),
      block(start + 600), { tick: start + 612, kind: 'turnover', side: 'away' },
      ball(start + 612, 'home'), board(start + 680, 'home'), make(4200, 'away')));
    expect(at(reel, QUARTER - 3)?.to).toBe(QUARTER);
    expect(at(reel, start + 400)).toBeUndefined();
    expect(at(reel, start + 600)?.to).toBeLessThan(start + 680);
    const late = pickMoments(match({ tick: start, kind: 'quarter-start', side: 'away' }, block(start + 2), board(start + 14, 'home')));
    expect(at(late, start + 2)?.from).toBe(start);
  });

  it('keeps the denial that launched a scoring break, including in a packed quarter', () => {
    // A short header on a fast-break basket starts after the shot. Budget the two plays as one.
    const m = lab(9).record();
    expect(m.events.some(e => e.tick === 157 && e.kind === 'block')).toBe(true);
    const reel = pickMoments(m);
    const play = at(reel, 262)!;
    expect(play.why).toContain('fast-break');
    expect(play.from).toBeLessThanOrEqual(137);
    expect(play.why).toContain('block');
    expect(at(reel, 157)).toBe(play);
    expect(budgeted(m, reel)).toBeLessThanOrEqual(REEL.target);
  });

  it('shows the attempt if a second-chance alley-oop would start right on the block', () => {
    const m = new HoopLabController(parseHoopLabHash('#hooplab?seed=69&home=forest.tall4&away=peach.legs56')).record();
    expect(m.events.find(e => e.tick === 257 && e.kind === 'block')?.side).toBe('away');
    const reel = pickMoments(m);
    const play = at(reel, 361)!;
    expect(play.why).toContain('alley-oop');
    expect(at(reel, 257)).toBe(play);
    expect(play.from).toBeLessThanOrEqual(247);
    expect(budgeted(m, reel)).toBeLessThanOrEqual(REEL.target);
  });

  it('leaves an unrelated later rebound and an intervening possession alone', () => {
    const r = pickMoments(match(shot(200), block(200), ball(210, 'away'), board(345, 'away'),
      ball(345, 'away'), make(434, 'away', { fast: true })));
    expect(at(r, 200)?.to).toBeLessThan(300);
    expect(at(r, 434)?.why).not.toContain('block');
  });

  it('holds for a fouled shot in flight even when the whistle was at release', () => {
    const reel = pickMoments(match(steal(200), ball(200, 'away'),
      { ...shot(214, 'away'), fouled: true, zone: 'heave' },
      { tick: 214, kind: 'foul', side: 'home', detail: 'shooting' },
      { tick: 214, kind: 'foul-out', side: 'home' },
      { ...miss(246, 'away'), fouled: true, zone: 'heave' },
      { tick: 246, kind: 'free-throws', side: 'away' },
      make(900, 'home')));
    expect(at(reel, 200)?.to).toBeGreaterThan(246);
    expect(at(reel, 200)?.to).toBeLessThan(300);
  });

  it('uses the same budget, preserving a call and the finish even when there is defence on every trip', () => {
    const plays = Array.from({ length: 52 }, (_, i) => {
      const tick = 100 + i * 168;
      return [ball(tick, 'home'), shot(tick + 60), block(tick + 60), board(tick + 72, 'away'), ball(tick + 72, 'away')];
    }).flat();
    const m = match(...plays, make(9100, 'home'));
    const call: Clip = { from: 1250, to: 1480, why: ['call'] };
    const reel = pickMoments(m, [call]);
    expect(reel.some(c => c.why.includes('block'))).toBe(true);
    expect(budgeted(m, reel)).toBeLessThanOrEqual(REEL.target);
    expect(at(reel, 1250)?.why).toContain('call');
    expect(at(reel, 1250)).toBe(at(reel, 1480));
    expect(at(reel, 9100)?.why).toContain('last-basket');
    expect(reel[reel.length - 1]?.why).toContain('full-time');
    expect(pickMoments(m, [call])).toEqual(reel);
    expect(pickMoments(match())).toEqual([{ from: 4 * QUARTER - 50, to: 4 * QUARTER, why: ['full-time'] }]);
  });
});

describe('real matches', () => {
  it('that go to overtime show every period and what forced it, and finished lobs are shown', () => {
    let lobs = 0;
    let shown = 0;
    let over = 0;
    for (let seed = 1; over < 2 || lobs < 20; seed++) {
      if (seed > 300) throw new Error(`In 300 matches: ${over} overtimes, ${lobs} finished lobs`);
      const m = lab(seed).record();
      const reel = pickMoments(m);
      const oops = m.events.filter((e) => e.kind === 'make' && e.oop);
      lobs += oops.length;
      shown += oops.filter((e) => at(reel, e.tick)).length;
      if (m.periods === m.quarters) continue;
      over++;
      expect(budgeted(m, reel), `seed ${seed}`).toBeLessThan(120);
      expect(reel.some((c) => c.why.includes('overtime')), `seed ${seed}`).toBe(true);
      for (let q = 1; q <= m.periods; q++) expect(reel.some((c) => m.marks.some((k) => k.quarter === q && c.from <= k.tick && k.tick <= c.to)), `seed ${seed} period ${q}`).toBe(true);
    }
    expect(shown / lobs).toBeGreaterThan(0.85);
  }, 120_000);

  it('take 75 to 120 seconds, in order, with the last basket and full time in every one', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const m = lab(seed).record();
      const reel = pickMoments(m);
      expect(reelSeconds(reel), `seed ${seed}`).toBeGreaterThan(75);
      expect(reelSeconds(reel), `seed ${seed}`).toBeLessThan(120);
      reel.forEach((c, i) => {
        expect(c.to).toBeGreaterThan(c.from);
        if (i) expect(c.from - reel[i - 1]!.to).toBeGreaterThan(REEL.join * 20);
      });
      const last = m.events.filter((e) => e.kind === 'make' && !e.free).slice(-1)[0]!;
      expect(at(reel, last.tick)!.why).toContain('last-basket');
      expect(reel.slice(-1)[0]!.to).toBe(m.ticks);
      expect(reel.map((c) => m.marks.filter((k) => k.tick <= c.to).slice(-1)[0]!.quarter)).toEqual(expect.arrayContaining([1, 2, 3, 4]));
      expect(pickMoments(m)).toEqual(reel);
    }
  }, 120_000);
});

const uncoached = (c: HoopLabController) => ({ runner: c.runner, record: () => c.record() });

/** The lab without its browser, run as boot.ts and the scene run them, with the way of watching on top. */
class Room {
  readonly ctrl: HoopLabController;
  readonly watch = new Watch(() => void this.cuts.push(this.ctrl.tick));
  readonly cuts: number[] = [];
  /** Ticks of the events handed to the pop-ups. */
  readonly popped: number[] = [];
  /** Every sound and crowd level, by the frame it came on. */
  readonly heard: { frame: number; tick: number; what: string }[] = [];
  readonly crowd: { frame: number; level: number }[] = [];
  /** Frames on which everything was stopped. */
  readonly hushed = new Set<number>();
  /** The first frame drawn after each cut. */
  readonly after: number[] = [];
  n = 0;
  private last = -1;
  private readonly stage: Stage;
  private readonly booth: SoundBooth;

  constructor(seed: number) {
    this.ctrl = lab(seed);
    const { runner } = this.ctrl;
    this.stage = new Stage(runner.cur);
    const speaker: Speaker = {
      play: (cue) => void this.heard.push({ frame: this.n, tick: runner.tick, what: cue.name }),
      crowd: (level) => void this.crowd.push({ frame: this.n, level }),
      hush: () => void this.hushed.add(this.n),
    };
    this.booth = new SoundBooth(speaker);
    runner.onEvents = (events) => this.popped.push(...events.map((e) => e.tick));
    // Nobody coaching: the reel runs through.
    this.watch.open(uncoached(this.ctrl));
  }

  frame(): void {
    const r = this.ctrl.runner;
    this.n++;
    const dt = 1 / 60;
    r.update(dt * 1000);
    const jumped = this.last < 0 || r.cur.tick < this.last || r.cur.tick - this.last > 12;
    this.last = r.cur.tick;
    readMoments(r.history, r.cur.tick, this.stage.moments);
    this.stage.update(r.prev, r.cur, r.alpha, r.playing ? dt * r.speed : 0, jumped);
    this.booth.frame(r, this.stage, dt);
    const cuts = this.cuts.length;
    this.watch.frame();
    if (this.cuts.length > cuts) this.after.push(this.n + 1);
  }

  playOut(): this {
    while (!this.ctrl.runner.finished) this.frame();
    return this;
  }
}

describe('watching the highlights', () => {
  let room: Room;
  let clips: Clip[];
  let record: MatchRecord;
  beforeAll(() => {
    room = new Room(SEED);
    record = room.ctrl.record();
    clips = pickMoments(record);
    room.frame();
    room.watch.choose('highlights');
    room.playOut();
  });

  it('plays each clip from its start, once, and takes as long as it says', () => {
    expect(room.cuts).toEqual(clips.map((c) => c.from));
    expect(Math.abs(room.n / 60 - reelSeconds(clips))).toBeLessThan(1);
    expect(room.watch.progress).toBe(`${clips.length} of ${clips.length}`);
  });

  it('ends on the very match the full one is', () => {
    const full = lab(SEED);
    full.seek(Infinity);
    expect(room.ctrl.runner.cur).toEqual(full.runner.cur);
    expect(room.ctrl.runner.history).toEqual(full.runner.history);
    expect(record.events).toEqual(full.runner.history);
  });

  it('has the right score wherever it cuts to', () => {
    const other = lab(SEED);
    other.runner.onStep = null;
    const w = new Watch(() => {
      const mark = record.marks.filter((k) => k.tick <= other.tick).slice(-1)[0]!;
      expect(other.runner.cur.score).toEqual(mark.score);
    });
    w.open(uncoached(other));
    w.choose('highlights');
    while (!other.runner.finished) {
      other.update(50);
      w.frame();
    }
    expect.assertions(clips.length);
  });

  it('pops up nothing from what it skipped', () => {
    expect(room.popped.length).toBeGreaterThan(clips.length);
    for (const t of room.popped) expect(clips.some((c) => t > c.from && t <= c.to + 1), String(t)).toBe(true);
  });

  it('cuts in silence: all stopped on the first frame of a clip, and nothing skipped is heard later', () => {
    expect(room.after.length).toBeGreaterThan(5);
    for (const f of room.after) {
      expect(room.hushed.has(f), String(f)).toBe(true);
      expect(room.heard.filter((h) => h.frame === f)).toEqual([]);
      expect(room.crowd.filter((c) => c.frame === f)).toEqual([]);
    }
    const makes = record.events.filter((e) => e.kind === 'make' && clips.some((c) => e.tick > c.from && e.tick <= c.to));
    // A dunk includes the swish. Each shown make has just one sound,
    // when its tick comes into view between the runner's two snapshots.
    const hits = room.heard.filter(h => h.what === 'net' || h.what === 'dunk');
    expect(hits).toHaveLength(makes.length);
    hits.forEach((h, i) => expect([0, 1]).toContain(h.tick - makes[i]!.tick));
    // The horn at full time is heard, as in the full match.
    expect(room.heard.slice(-1)[0]!.tick).toBe(record.ticks);
  });
});

describe('choosing how to watch', () => {
  it('goes straight to the result, which is the full match\'s, without a sound or a pop-up', () => {
    const room = new Room(7);
    room.frame();
    room.watch.choose('result');
    room.frame();
    room.frame();
    expect(room.ctrl.runner.finished).toBe(true);
    expect(room.popped).toEqual([]);
    expect(room.heard).toEqual([]);
    expect(room.crowd).toEqual([]);
    const full = lab(7);
    full.seek(Infinity);
    expect(room.ctrl.runner.cur).toEqual(full.runner.cur);
    // Wound back and played, it is watched in full.
    room.ctrl.seek(100);
    room.ctrl.play();
    room.frame();
    expect(room.watch.mode).toBe('full');
    expect(room.ctrl.tick).toBeLessThan(110);
  });

  it('starts again from the tip when the match is over, and carries on from where it is when it isn\'t', () => {
    const c = lab(SEED);
    const w = new Watch();
    w.open(c);
    c.seek(6000);
    w.choose('highlights');
    expect(c.tick).toBeGreaterThanOrEqual(6000);
    expect(c.runner.playing).toBe(true);
    w.choose('result');
    w.choose('full');
    expect([c.tick, c.runner.playing, w.mode, w.progress]).toEqual([0, true, 'full', '']);
  });

  it('keeps its pause, a scrub and the speed: only play cuts', () => {
    const c = lab(SEED);
    const w = new Watch();
    w.open(c);
    c.setSpeed(2);
    w.choose('highlights');
    c.seek(5);
    w.frame();
    expect(c.tick).toBe(5);
    c.play();
    w.frame();
    expect(c.tick).toBe(pickMoments(c.record())[0]!.from);
    expect([c.runner.speed, c.runner.playing]).toEqual([2, true]);
  });

  it('carries over to the next match, but a Flag\'s moment is shown as it was', () => {
    const w = new Watch();
    w.open(lab(SEED));
    expect(w.mode).toBe('full');
    w.choose('highlights');
    const next = lab(NEXT);
    w.open(next);
    expect([w.mode, next.runner.playing, next.tick]).toEqual(['highlights', true, pickMoments(next.record())[0]!.from]);
    const flagged = new HoopLabController(parseHoopLabHash('#hooplab?seed=4&tick=700'));
    w.open(flagged);
    expect([w.mode, flagged.tick, flagged.runner.playing]).toEqual(['full', 700, false]);
  });
});

describe('a coach at the highlights', () => {
  it('shows the result when the second possession changes on the scoring tick', () => {
    const outcome = 2832;
    const reel = match(ball(2550, 'home'), make(outcome, 'home', { points: 3 }), ball(outcome, 'away'));
    const call = followCall(reel, 2466);
    expect(call).toEqual({ from: 2466, to: outcome + 32, why: ['call'] });
    expect(cutFrom([call, { from: 4292, to: 4344, why: ['three'] }], outcome + 1)).toBeNull();
    expect(followCall(reel, reel.ticks - 1).to).toBe(reel.ticks);
  });

  it.each([
    [19, 8732, 9117, 'make'],
    [18, 7971, 8417, 'rebound'],
    [53, 2660, 3194, 'rebound'],
  ] as const)('stays for our actual trip when the other team receives first (seed %i)', (seed, tick, outcome, kind) => {
    const c = new HoopLabController(parseHoopLabHash(`#hooplab?seed=${seed}&home=red&away=blue&tick=${tick}`));
    c.make({ call: 'three' });
    const reel = c.record();
    expect(reel.events.some(e => e.tick === outcome && e.kind === kind)).toBe(true);
    expect(followCall(reel, tick, 'home')).toEqual({ from: tick, to: outcome + 32, why: ['call'] });
  });

  it.each([['three', 'timeout'], ['timeout', 'three']] as const)(
    'keeps the pending shot when the coach orders %s then %s', (first, second) => {
      const { home, away } = labMatch('red', 'blue');
      const reel = recordMatch(hoopsFactory(home, away, [
        { tick: 8732, side: 'home', call: first }, { tick: 8752, side: 'home', call: second },
      ]), 19);
      expect(reel.events.some(e => e.kind === 'timeout' && e.tick === 8793)).toBe(true);
      expect(reel.events.some(e => e.kind === 'make' && e.tick === 9284)).toBe(true);
      expect(followCall(reel, 8752, 'home').to).toBe(9284 + 32);
    });

  it.each([[19, 8732, 'three', 9117], [3, 2466, 'press', 2865]] as const)(
    'returns to Highlights without skipping a pending call, seed %i', (seed, tick, call, outcome) => {
      const c = new HoopLabController(parseHoopLabHash(`#hooplab?seed=${seed}&home=red&away=blue&tick=${tick}`));
      const w = new Watch();
      w.open(c);
      c.make({ call });
      w.called();
      c.play();
      for (let i = 0; i < 20; i++) c.update(50);
      w.choose('highlights');
      expect(c.tick).toBe(tick + 20);
      while (c.tick <= outcome) {
        const at = c.tick;
        c.update(50);
        w.frame();
        expect(c.tick).toBe(at + 1);
      }
    });

  it.each([[1, 9083, 9178], [2, 8796, 9062]])(
    'waits for a delayed timeout and the play out of it, seed %i', (seed, tick, taken) => {
      const { home, away } = labMatch('red', 'blue');
      const reel = recordMatch(hoopsFactory(home, away, [{ tick, side: 'home', call: 'timeout' }]), seed);
      expect(reel.events.some(e => e.kind === 'timeout' && e.tick === taken)).toBe(true);
      const after = reel.events.find(e => e.tick > taken && e.kind === 'possession')!;
      expect(followCall(reel, tick, 'home').to).toBe(after.tick + 32);
      expect(followCall(reel, tick, 'away').to).toBeLessThan(taken);
    });

  it('follows the right team when both coaches press at a break', () => {
    const { home, away } = labMatch('red', 'blue');
    const tick = 2466;
    const reel = recordMatch(hoopsFactory(home, { ...away, calls: COACH }, [
      { tick, side: 'home', call: 'press' }, { tick, side: 'away', call: 'press' },
    ]), 3);
    const trips = reel.events.filter(e => e.tick > tick && e.kind === 'possession');
    expect(trips.slice(0, 3).map(e => e.side)).toEqual(['home', 'away', 'home']);
    // Red presses on Blue’s first possession, Blue on Red’s. Neither
    // must wait for the entire multi-trip order to expire.
    expect(followCall(reel, tick, 'home').to).toBe(trips[2]!.tick + 32);
    expect(followCall(reel, tick, 'away').to).toBe(trips[1]!.tick + 32);
  });

  it.each([1, 4])('holds a made three on the exact half-time tick at ×%i', speed => {
    const watch = new Watch();
    const c = new HoopLabController(parseHoopLabHash('#hooplab?seed=53&home=red&away=blue&tick=5811'), r => watch.stepped(r));
    watch.open(c);
    c.runner.setSpeed(speed);
    watch.choose('highlights');
    for (let i = 0; i < 100 && c.runner.playing; i++) c.update(16);
    expect(c.runner.tick).toBe(5826);
    expect(c.runner.alpha).toBe(0);
    expect(c.runner.cur.score).toEqual({ home: 14, away: 18 });
    expect(watch.waiting).toBe('break');
    c.play();
    c.update(50);
    watch.frame();
    expect(watch.waiting).toBeNull();
    expect(c.runner.tick).toBeGreaterThan(5826);
  });


  /** Watch the reel through, pressing play at each stop; `at` is told of each. */
  const through = (c: HoopLabController, w: Watch, at: (why: string) => void): void => {
    w.open(c);
    w.choose('highlights');
    for (let guard = 0; !c.runner.finished && guard < 100_000; guard++) {
      c.update(50);
      w.frame();
      if (c.runner.playing || c.runner.finished) continue;
      at(w.waiting!);
      c.play();
    }
  };

  it('finds the breaks, and the first run of eight against him in each half that his timeout did not end', () => {
    const three = (tick: number, side: Side) => make(tick, side, { points: 3 });
    const m = match(three(100, 'away'), three(300, 'away'), three(500, 'away'), three(700, 'away'), { tick: QUARTER - 1, kind: 'quarter-end', side: 'home' }, three(QUARTER + 100, 'home'), three(QUARTER + 200, 'away'), three(QUARTER + 300, 'away'), three(QUARTER + 400, 'away'),
      make(2 * QUARTER + 50, 'home'), three(2 * QUARTER + 100, 'away'), { tick: 2 * QUARTER + 200, kind: 'timeout', side: 'home' }, three(2 * QUARTER + 300, 'away'), three(2 * QUARTER + 400, 'away'), three(2 * QUARTER + 500, 'away'));
    expect(stopsOf(m, 'home')).toEqual([{ tick: 500, why: 'run' }, { tick: QUARTER - 1, why: 'break' }, { tick: 2 * QUARTER + 500, why: 'run' }]);
    expect(stopsOf(m, 'away').map((s) => s.why)).toEqual(['break']);
  });

  it('stops only at the breaks and once a half for a run, and leaves the match as it was', () => {
    for (const seed of [SEED, NEXT, 21]) {
      const c = lab(seed);
      const w = new Watch();
      const seen: string[] = [];
      const at: number[] = [];
      through(c, w, (why) => {
        seen.push(why);
        at.push(c.tick);
      });
      const stops = stopsOf(c.record(), 'home');
      expect(seen).toEqual(stops.map((s) => s.why));
      expect(seen.filter((s) => s === 'break').length).toBeGreaterThanOrEqual(3);
      expect(seen.filter((s) => s === 'run').length).toBeLessThanOrEqual(2);
      at.forEach((t, i) => expect(t - stops[i]!.tick).toBeLessThanOrEqual(2));
      const full = lab(seed);
      full.seek(Infinity);
      expect(c.runner.cur).toEqual(full.runner.cur);
    }
  }, 60_000);

  it('after a call the rest of the reel is the new match, the call first', () => {
    const c = lab(SEED);
    const w = new Watch();
    let from = 0;
    through(c, w, () => {
      if (from) return;
      from = c.tick;
      c.make({ call: 'pace' });
      w.called();
      c.play();
      w.frame();
      // No cut away from it.
      expect(c.tick).toBe(from);
    });
    const events = c.runner.history;
    expect(events.find((e) => e.kind === 'call')).toMatchObject({ detail: 'pace', tick: from });
    // What was watched is what the seed and the call make, and not the match without it.
    expect(events).toEqual(c.record().events);
    expect(events).not.toEqual(lab(SEED).record().events);
  }, 60_000);

  it('several changes while it stands still pick the reel once, as it goes on', () => {
    const c = lab(SEED);
    const w = new Watch();
    let picked = 0;
    w.open({ runner: c.runner, side: 'home', record: () => (picked++, c.record()) });
    w.choose('highlights');
    while (!w.waiting) { c.update(50); w.frame(); }
    expect(picked).toBe(1);
    for (let i = 0; i < 3; i++) { w.called(); w.frame(); }
    expect(picked).toBe(1);
    c.play();
    w.frame();
    w.frame();
    expect(picked).toBe(2);
  }, 60_000);
});
