import { describe, expect, it } from 'vitest';
import { HoopLabController, parseHoopLabHash } from '../../../src/match/hoops/lab/controller';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { copyHoopsSnapshot, type HoopsEvent, type HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { cuesBetween, type Heard } from '../../../src/match/hoops/sound/cues';
import { bannerOnAir, type Banner } from '../../../src/match/hoops/view/banners';
import { headlineBox } from '../../../src/match/hoops/view/layout';
import { livePopup, publicThrough, popupTick } from '../../../src/match/hoops/view/popups';
import { tickerModel } from '../../../src/match/hoops/view/ticker';
import type { Call } from '../../../src/match/hoops/words/commentary';

const { home, away } = labSides('red', 'blue');
const at = (seed: number, tick: number): HoopsSnapshot => {
  const sim = new HoopsSim(home, away, seed);
  while (sim.tick < tick) sim.step();
  return sim.snapshot();
};
const shot = at(9, 157);
const block = shot.events.find(e => e.kind === 'block')!;
const line: Call = { tick: 157, of: 157, key: 'block', weight: 2, text: block.text };
const lab = (seed: number, tick: number) => new HoopLabController(parseHoopLabHash(`#hooplab?home=red&away=blue&seed=${seed}&tick=${tick}`));

describe('announce the touch on the picture clock', () => {
  it('keeps a block out of the ticker until the open hand has met the ball', () => {
    expect(tickerModel([line], 1, 156)).toBeNull();
    expect(tickerModel([line], 1, 157)?.text).toBe(block.text);
    const later = { ...line, tick: 163 };
    expect(tickerModel([later], 1, 162)).toBeNull();
  });

  it('keeps the full log while the lab waits for contact, including a seek onto the release', () => {
    const c = lab(9, 157);
    expect(c.runner.history[c.runner.history.length - 1]?.kind).toBe('block');
    expect(c.feed(1, 156)[0]?.text).not.toBe(block.text);
    expect(c.feed(1, 157)[0]?.text).toBe(block.text);
    expect(publicThrough(shot, 157)).toBe(156);
    expect(publicThrough(at(9, 160), 160.39)).toBe(156);
    expect(publicThrough(at(9, 160), 160.4)).toBe(160);
  });

  it('does not report the fate of a pass on release', () => {
    const flight = at(16, 3238);
    const tip = at(16, 3239);
    const touched = { ...line, tick: 3236, of: 3236, key: 'pass:touched' };
    expect(flight.ball.kind).toBe('pass');
    expect(tickerModel([touched], 1, 3238, flight.ball)).toBeNull();
    expect(tickerModel([touched], 1, 3239, tip.ball)?.text).toBe(touched.text);
    // The pass itself and unrelated calls are public as soon as they happen.
    expect(tickerModel([{ ...touched, key: 'pass' }], 1, 3238, flight.ball)).not.toBeNull();
    expect(publicThrough({ ...flight, phase: 'over', finished: true }, 3237.7)).toBe(3238);
  });

  it.each([[9, 157, 2.4], [1972, 11447, 0], [2047, 6410, 1]] as const)('sounds once at contact, seed %i', (seed, tick, after) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.tick < tick - 1) sim.step();
    const snaps = [copyHoopsSnapshot(sim.snapshot())];
    for (let i = 0; i < 5; i++) {
      sim.step();
      snaps.push(copyHoopsSnapshot(sim.snapshot()));
    }
    const release = snaps[1]!;
    const hit = tick + after;
    const frame = (time: number): Heard => ({ snap: snaps[Math.floor(time) - tick + 1]!, time, by: -1, grounded: false, feet: [] });
    const slaps = (a: number, b: number) => cuesBetween(frame(a), frame(b), release.events).filter(c => c.name === 'slap');
    expect(slaps(tick - 1, hit - 0.01)).toHaveLength(0);
    expect(slaps(hit - 0.01, hit)).toHaveLength(1);
    expect(slaps(hit, hit + 1)).toHaveLength(0);
    expect(slaps(tick - 0.5, tick + 4)).toHaveLength(1);
    expect(slaps(hit + 1, hit - 0.5)).toHaveLength(0);
    if (after < 2) expect(publicThrough(frame(hit).snap, hit)).toBe(hit);
  });
});

describe('one short courtside call', () => {
  const e = (kind: HoopsEvent['kind'], more: Partial<HoopsEvent> = {}): HoopsEvent => ({ kind, tick: 100, side: 'home', player: 0, text: '', ...more });
  const p = shot.players[0]!;
  it('lets the picture tell ordinary attempts and keeps the scorer and points together', () => {
    expect(livePopup(e('shot'), shot.players)).toBeNull();
    expect(livePopup(e('miss'), shot.players)).toBeNull();
    expect(livePopup(e('make', { points: 2 }), shot.players)).toEqual({ text: `#${p.num} ${p.name} +2`, player: p.id, big: false });
    expect(livePopup(e('make', { points: 3 }), shot.players)?.text).toContain('+3');
    expect(livePopup(e('make', { points: 2 }), shot.players, true)).toBeNull();
    expect(popupTick(e('make'), 2.4)).toBe(100);
    expect(popupTick(e('steal'), 2.4)).toBe(100);
  });
  it('keeps the special result, the whistle, a call and free throws', () => {
    for (const kind of ['block', 'steal', 'injury', 'foul', 'foul-out', 'substitution', 'rebound'] as const)
      expect(livePopup(e(kind), shot.players)?.text).toContain(p.name);
    expect(livePopup(e('make', { fouled: true }), shot.players)?.text).toContain('AND ONE');
    expect(livePopup(e('miss', { free: { n: 1, of: 2 } }), shot.players)?.text).toContain('1 OF 2');
    expect(livePopup(e('miss', { call: 'NO GOOD' }), shot.players)?.text).toBe('NO GOOD');
  });
});

describe('the next touch comes first', () => {
  const run: Banner = { tick: 9885, side: 'home', kind: 'run', title: '9-0 RUN', line: 'Nobody has an answer' };
  const make = { ...shot, tick: 9885, phase: 'inbound' as const };
  it('lets a dunk or decision have the screen, never restarts a run cut short by the horn', () => {
    expect(bannerOnAir(run, make, 9884, false)).toBeNull();
    expect(bannerOnAir(run, make, 9885, true)).toBeNull();
    expect(bannerOnAir(run, make, 9885, false)).toBe(run);
    expect(bannerOnAir(run, { ...make, phase: 'interval' }, 9885, false)).toBeNull();
    expect(bannerOnAir(run, { ...make, finished: true }, 9885, false)).toBeNull();
    expect(bannerOnAir(null, make, 9886, false)).toBeNull();
  });
  it('keeps the player inside the moving WebKit view as the ball drops below the rim', () => {
    // Red v Blue 53, 4×, tick 9291.33. The ball and rim leave no vertical slot on this side.
    const w = { x: 12.5, y: 79, w: 295.5, h: 178 };
    const ball = { x: 226, y: 209.5 };
    const box = headlineBox(w, { x: 227.1, y: 144.35 }, ball, { width: 362, height: 76.53125 }, { width: 112, height: 27.5625 }, 0.5);
    expect(box.y + box.h / 2).toBeLessThanOrEqual(w.y + w.h);
    expect(Math.abs(box.x - ball.x) >= box.w / 2 + 6 || Math.abs(box.y - ball.y) >= box.h / 2 + 6).toBe(true);
  });
  it('keeps the entire tilted headline and its player clear of the ball in the real close view', () => {
    const w = { x: 112, y: 58, w: 234, h: 171 };
    const rim = { x: 226, y: 144 };
    for (const ball of [{ x: 227, y: 148 }, { x: 227, y: 86 }, { x: 164, y: 94 }]) {
      const box = headlineBox(w, rim, ball, { width: 432, height: 78 }, { width: 255, height: 36 }, 1);
      expect(box.x - box.w / 2).toBeGreaterThanOrEqual(w.x);
      expect(box.y - box.h / 2).toBeGreaterThanOrEqual(w.y);
      expect(box.x + box.w / 2).toBeLessThanOrEqual(w.x + w.w);
      expect(box.y + box.h / 2).toBeLessThanOrEqual(w.y + w.h);
      expect(Math.abs(box.x - ball.x) >= box.w / 2 + 6 || Math.abs(box.y - ball.y) >= box.h / 2 + 6).toBe(true);
    }
  });
});
