// tests/match/hoops/callouts.test.ts — the words over the court: which moments get a big one and
// whose good news it is, how often that is, that a dunk is called what its show calls it, and that a
// word keeps off the ring, the ball and the buttons on a phone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { Callout, onPage, twoLines, WORD, wordFor, wordSpot, type Spot } from '../../../src/match/hoops/view/callouts';
import { clearHeight, clearTop, hoopsLayout, TOUCH_PX } from '../../../src/match/hoops/view/layout';
import { livePopup } from '../../../src/match/hoops/view/popups';
import { callFor, dunkCall, DUNK_STYLES, isDunkMake, STYLES } from '../../../src/match/hoops/view/show/styles';
import { Stage } from '../../../src/match/hoops/view/stage';
import { StubNode, stubDocument } from '../../ui/stubDom';

vi.setConfig({ testTimeout: 60_000 });

const sides = labSides('red', 'blue');
const { players } = new HoopsSim(sides.home, sides.away, 1).snapshot();
const p = players[0]!;
const e = (kind: HoopsEvent['kind'], more: Partial<HoopsEvent> = {}): HoopsEvent => ({ kind, tick: 100, side: 'home', player: 0, text: '', ...more });

describe('what earns a big word', () => {
  it('is a three, an and-one, a block, a foul-out, the shot clock and a dunk, each naming the man', () => {
    const said = (x: HoopsEvent, dunk?: string) => wordFor(x, players, 'home', dunk);
    expect(said(e('make', { points: 3 }))?.text).toBe('Three!');
    expect(said(e('make', { points: 2, fouled: true }))?.text).toBe('And one!');
    expect(said(e('block'))?.text).toBe('Block!');
    expect(said(e('foul-out'))?.text).toBe('Fouled out!');
    expect(said(e('turnover', { detail: 'shot-clock' }))?.text).toBe('Shot clock!');
    for (const x of [e('make', { points: 3 }), e('block'), e('foul-out')]) expect(said(x)?.sub).toBe(`#${p.num} ${p.name}`);
    expect(said(e('make', { points: 2 }), 'TIMBER!')).toMatchObject({ text: 'TIMBER!', sub: `#${p.num} ${p.name}` });
    expect(said(e('make', { points: 2, fouled: true }), 'TIMBER!')?.sub).toBe(`AND ONE! #${p.num} ${p.name}`);
  });

  it('is not the routine of a match, which has a tag over the man or nothing', () => {
    for (const x of [e('make', { points: 2 }), e('make', { points: 1, free: { n: 1, of: 2 } }), e('steal'), e('foul'), e('substitution'), e('injury')]) {
      expect(wordFor(x, players), x.kind).toBeNull();
      expect(livePopup(x, players), x.kind).not.toBeNull();
    }
    for (const x of [e('rebound'), e('shot'), e('miss')]) {
      expect(wordFor(x, players), x.kind).toBeNull();
      expect(livePopup(x, players), x.kind).toBeNull();
    }
    // A contest has calls of its own.
    expect(wordFor(e('make', { points: 3, call: 'MONEY BALL' }), players)).toBeNull();
  });

  it('is good news or bad for the coach, and good for whoever did it when nobody is coaching', () => {
    const tone = (x: HoopsEvent, mine: 'home' | 'away' | null) => wordFor(x, players, mine)?.tone;
    const three = e('make', { points: 3 });
    expect([tone(three, 'home'), tone(three, 'away'), tone(three, null)]).toEqual(['hot', 'cold', 'hot']);
    const out = e('foul-out');
    expect([tone(out, 'home'), tone(out, 'away')]).toEqual(['cold', 'hot']);
    const late = e('turnover', { detail: 'shot-clock' });
    expect([tone(late, 'home'), tone(late, 'away')]).toEqual(['cold', 'hot']);
  });

  it('comes no more than once in twenty seconds over many matches, and calls every dunk what its show does', () => {
    let words = 0;
    let ticks = 0;
    let dunks = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const sim = new HoopsSim(sides.home, sides.away, seed);
      const stage = new Stage(structuredClone(sim.snapshot()));
      const history: HoopsEvent[] = [];
      while (!sim.finished) {
        sim.step();
        const s = sim.snapshot();
        history.push(...s.events);
        for (const x of s.events) {
          const dunk = isDunkMake(x, s) ? dunkCall(x, history, s.men, stage.dunks) : undefined;
          if (wordFor(x, s.players, null, dunk)) words++;
          if (!dunk) continue;
          dunks++;
          readMoments(history, s.tick, stage.moments, s.men, stage.dunks);
          expect(dunk, `seed ${seed}, tick ${x.tick}`).toBe(callFor(stage.moments.style, x.oop === true, x.tick));
        }
      }
      ticks += sim.tick;
    }
    expect(dunks).toBeGreaterThan(30);
    expect((ticks * TICK_S) / words).toBeGreaterThan(20);
  });
});

describe('where a big word goes', () => {
  const SCREENS = [{ w: 667, h: 375, full: true }, { w: 844, h: 390, full: true }, { w: 390, h: 844, full: true }, { w: 844, h: 390, full: false }, { w: 390, h: 844, full: false }];
  /** A short word, the widest there can be (`WORD.widest`), and a long one on its two lines, with the name under each, CSS px. */
  const sizes = (win: { w: number }) => [[200, 86], [win.w, 86], [300, 138]].map(([w, h]) => [Math.min(w!, win.w * WORD.widest), h!] as const);

  it.each(SCREENS)('is on the court of a $w × $h phone (whole screen: $full), clear of the ring, the ball and the buttons, wherever they are', ({ full, ...vp }) => {
    const l = hoopsLayout(vp, undefined, 2, full);
    const foot = full ? WORD.buttons : WORD.foot;
    const all = { x: 0, y: 0, w: l.view.w, h: l.view.h };
    const page = { x: l.court.x, y: l.court.y, px: l.artPx };
    const win = onPage(page, all, { x: 0, y: clearTop(l, all), w: all.w, h: clearHeight(l, all) });
    const [ringW, ringH] = [26 * l.artPx, 28 * l.artPx];
    let low = 0;
    let tried = 0;
    for (const [w, h] of sizes(win))
      for (let rx = win.x + 30; rx < win.x + win.w - 30; rx += 23)
        for (let ry = win.y + 10; ry < win.y + win.h * 0.6; ry += 19)
          // Under the ring and round it: a basket has just gone in, or a shot has just been blocked.
          for (const [dx, dy] of [[0, 20], [0, 70], [-60, 40], [60, 40], [-120, 0], [120, 0]] as const) {
            const ring = { x: rx - ringW / 2, y: ry - ringH / 2, w: ringW, h: ringH };
            const ball = { x: rx + dx, y: ry + dy };
            const at = wordSpot(win, ring, ball, w, h, foot);
            const [hw, hh] = [(w * at.scale) / 2, (h * at.scale) / 2];
            const why = `${Math.round(w)} wide, ring ${Math.round(rx)},${Math.round(ry)}, ball ${dx},${dy}`;
            tried++;
            if (at.y > win.y + win.h / 2) low++;
            expect(at.x - hw, why).toBeGreaterThanOrEqual(win.x);
            expect(at.x + hw, why).toBeLessThanOrEqual(win.x + win.w);
            expect(at.y - hh, why).toBeGreaterThanOrEqual(win.y);
            expect(at.y + hh, why).toBeLessThanOrEqual(win.y + win.h - foot);
            expect(Math.abs(at.x - ring.x - ringW / 2) >= hw + ringW / 2 || Math.abs(at.y - ry) >= hh + ringH / 2, `${why}: ring`).toBe(true);
            expect(Math.abs(at.x - ball.x) >= hw + 6 || Math.abs(at.y - ball.y) >= hh + 6, `${why}: ball`).toBe(true);
          }
    // The foot of the court is where the players are: it is the last resort.
    expect(low / tried).toBeLessThan(0.25);
  });

  it('is never most of the picture, and leaves room for the buttons', () => {
    expect(WORD.widest).toBeLessThanOrEqual(0.6);
    // Pause, speed and Skip (matchPanel.ts): a row of buttons in a 4 px frame, 10 px off the foot.
    expect(WORD.buttons).toBeGreaterThanOrEqual(TOUCH_PX + 2 * 4 + 10);
  });

  it('is the top middle when that is clear, stays put as the camera moves on, and gives way to the ball', () => {
    const win = { x: 0, y: 72, w: 844, h: 318 };
    const ring = { x: 560, y: 210, w: 52, h: 56 };
    const first = wordSpot(win, ring, { x: 580, y: 260 }, 300, 88, WORD.buttons);
    expect(first).toEqual({ x: 422, y: 72 + WORD.top + 44, scale: 1 });
    expect(wordSpot(win, { ...ring, x: 420, y: 90 }, { x: 440, y: 260 }, 300, 88, WORD.buttons, first)).toBe(first);
    const moved: Spot = wordSpot(win, ring, { x: 422, y: 120 }, 300, 88, WORD.buttons, first);
    expect(moved).not.toEqual(first);
  });
});

it('puts a long call on two even lines, with every dunk short enough on each', () => {
  expect(twoLines("DIDN'T EVEN LOOK!")).toEqual(["DIDN'T", 'EVEN LOOK!']);
  expect(twoLines('NUTMEGGED HIMSELF!')).toEqual(['NUTMEGGED', 'HIMSELF!']);
  expect(twoLines('BACKWARDS!')).toEqual(['BACKWARDS!']);
  for (const call of DUNK_STYLES.flatMap((d) => STYLES[d].calls)) for (const line of twoLines(call)) expect(line.length, call).toBeLessThanOrEqual(11);
});

describe('a word on the page', () => {
  beforeEach(() => stubDocument());
  afterEach(() => vi.unstubAllGlobals());

  it('goes on two lines when it is too wide for the court, and only then gets smaller', () => {
    // Lettering of 0.7 em a character, at the 50 px of a phone.
    const size = (n: StubNode): number => parseFloat(n.style.fontSize ?? '') || 50;
    const lines = (n: StubNode): string[] => n.childNodes.reduce<string[]>((all, c) => (c.tagName === 'BR' ? [...all, ''] : [...all.slice(0, -1), all[all.length - 1]! + c.textContent]), ['']);
    const wide = (n: StubNode): number => (n.tagName === 'STRONG' ? Math.max(...lines(n).map((l) => l.trim().length)) * 0.7 * size(n) : 0);
    vi.stubGlobal('getComputedStyle', (n: StubNode) => ({ fontSize: `${size(n)}px` }));
    Object.defineProperty(StubNode.prototype, 'offsetWidth', { configurable: true, get(this: StubNode) { return wide(this); } });
    try {
      const said = (text: string, room: number) => {
        const word = new Callout('big', text, 'hot', { sub: '#7 Barrow', room });
        const node = (document.body as unknown as StubNode).querySelector('strong')!;
        const seen = { lines: lines(node).map((l) => l.trim()), size: size(node), wide: wide(node) };
        word.destroy();
        return seen;
      };
      expect(said('THREE!', 667)).toMatchObject({ lines: ['THREE!'], size: 50 });
      expect(said('NUTMEGGED HIMSELF!', 667)).toMatchObject({ lines: ['NUTMEGGED', 'HIMSELF!'], size: 50 });
      const small = said('NUTMEGGED HIMSELF!', 390);
      expect(small.lines).toHaveLength(2);
      expect(small.size).toBeLessThan(50);
      expect(small.wide).toBeLessThanOrEqual(390 * WORD.widest);
    } finally {
      delete (StubNode.prototype as unknown as { offsetWidth?: number }).offsetWidth;
    }
  });

  it('comes up without moving when the device asks for less motion', () => {
    new Callout('tag', '#7 Barrow +2', 'gold').destroy();
    expect(document.getElementById('hoops-callout-styles')!.textContent).toMatch(/prefers-reduced-motion: reduce\) \{ \.hc-layer \* \{ animation: none/);
  });

  it('names the man, says whose news it is, and is gone when it is done with', () => {
    const page = document.body as unknown as StubNode;
    const word = new Callout('big', 'Three!', 'cold', { sub: '#7 Barrow' });
    const tag = new Callout('tag', '#7 Barrow +2', 'gold');
    const [big, small] = [page.querySelector('.hc-big')!, page.querySelector('.hc-tag')!];
    expect(big.textContent).toBe('Three!#7 Barrow');
    expect(big.getAttribute('data-tone')).toBe('cold');
    expect(small.textContent).toBe('#7 Barrow +2');
    word.show(false);
    expect([big.hidden, word.visible]).toEqual([true, false]);
    word.destroy();
    tag.destroy();
    expect(page.querySelector('.hc-big')).toBeNull();
    expect(page.querySelector('.hc-tag')).toBeNull();
  });
});
