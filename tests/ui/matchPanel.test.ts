// tests/ui/matchPanel.test.ts — the panel beside a club match (#291): a handful of controls beside the
// court, the rest on a page that holds the match, and the match left as it was when the page goes.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_TACTICS, OFFENCES, OFFENCE_BLURB } from '../../src/match/club/plans';
import type { WatchMode } from '../../src/match/hoops/highlights/watch';
import type { ManView } from '../../src/match/hoops/snapshot';
import { MatchPanel, watchWord, type MatchPanelView } from '../../src/ui/matchPanel';
import { stubDocument, type StubNode } from './stubDom';

vi.mock('../../src/match/hoops/view/callSheet', async () => {
  const { button } = await import('../../src/ui/dom');
  return { CallSheet: class { button = button('Make a call', () => {}); sync(): void {} place(): void {} destroy(): void {} } };
});

beforeEach(() => { stubDocument(); });
afterEach(() => { vi.unstubAllGlobals(); });

const man = (place: number | null, over: Partial<ManView> = {}): ManView => ({
  id: place ?? 5, side: 'home', pos: 'PG', num: 7, name: `Man ${place}`, fouls: 0, trouble: false, out: false, hurt: false, legs: 80, gas: 100, played: 0, place, ...over,
});

function panel(over: Partial<MatchPanelView> = {}) {
  const goOn = vi.fn();
  const hooks = { toggle: vi.fn(), speed: vi.fn(), plan: vi.fn(), hold: vi.fn(() => goOn), saveAndExit: vi.fn(), mute: vi.fn() };
  const watch = { mode: 'highlights' as WatchMode, progress: '3 of 12', off: false, waiting: null as 'break' | 'run' | null, choose: vi.fn() };
  const p = new MatchPanel(DEFAULT_TACTICS, hooks, {} as never, watch);
  const view: MatchPanelView = { playing: true, go: 'Play', speed: 1, muted: false, tactics: DEFAULT_TACTICS, men: [0, 1, 2, 3, 4, null].map((n) => man(n)), ...over };
  p.sync(view, 0);
  const node = (p as unknown as { root: StubNode }).root;
  const at = (sel: string): StubNode => node.querySelector(sel)!;
  return { p, hooks, goOn, watch, view, at, all: (sel: string) => node.querySelectorAll(sel), main: at('.nrl-mp-main'), page: at('.nrl-mp-page') };
}

it('keeps six buttons beside the court, with the five and no bench', () => {
  const { main, all } = panel();
  expect(main.querySelectorAll('button')).toHaveLength(6);
  expect(all('.nrl-mp-man')).toHaveLength(5);
});

it('one speed button goes up through the four and round again', () => {
  const { p, hooks, view, at } = panel();
  const speed = at('.nrl-mp-main').querySelectorAll('button')[1]!;
  for (const now of [1, 2, 4, 8]) {
    p.sync({ ...view, speed: now }, 0);
    expect(speed.textContent).toBe(`×${now}`);
    speed.click();
  }
  expect(hooks.speed.mock.calls.flat()).toEqual([2, 4, 8, 1]);
});

it('Offence opens every choice with what it does, holds the match, and a pick changes only the offence', () => {
  const { hooks, goOn, main, page, at, all } = panel();
  at('[data-plan="offence"]').click();
  expect(hooks.hold).toHaveBeenCalledTimes(1);
  expect([main.hidden, page.hidden]).toEqual([true, false]);
  expect(all('[data-pick]')).toHaveLength(OFFENCES.length);
  for (const id of OFFENCES) expect(page.textContent).toContain(OFFENCE_BLURB[id]);
  expect(at('[data-pick="balanced"]').getAttribute('aria-pressed')).toBe('true');
  expect(goOn).not.toHaveBeenCalled();
  at('[data-pick="motion"]').click();
  expect(hooks.plan.mock.calls).toEqual([[{ ...DEFAULT_TACTICS, offence: 'motion' }]]);
  // The change is in before the match goes on.
  expect(hooks.plan.mock.invocationCallOrder[0]).toBeLessThan(goOn.mock.invocationCallOrder[0]!);
  expect([main.hidden, page.hidden]).toEqual([false, true]);
});

it('closing a page changes nothing and sends the match on once', () => {
  const { hooks, goOn, page, at } = panel();
  at('[data-plan="defence"]').click();
  at('.nrl-mp-x').click();
  expect(hooks.plan).not.toHaveBeenCalled();
  expect(goOn).toHaveBeenCalledTimes(1);
  expect(page.hidden).toBe(true);
});

it('the options hold how to watch, sound and the way out; a way to watch goes back to the match first', () => {
  const { p, hooks, goOn, watch, view, page, at } = panel();
  at('[data-match-options]').click();
  at('.nrl-mp-switch').click();
  expect(hooks.mute).toHaveBeenCalledTimes(1);
  p.sync({ ...view, muted: true }, 0);
  expect(at('.nrl-mp-switch').textContent).toBe('SoundOff');
  at('[data-watch="full"]').click();
  expect(watch.choose.mock.calls).toEqual([['full']]);
  expect(goOn.mock.invocationCallOrder[0]).toBeLessThan(watch.choose.mock.invocationCallOrder[0]!);
  expect(page.hidden).toBe(true);
  at('[data-match-options]').click();
  at('[data-match-exit]').click();
  expect(hooks.saveAndExit).toHaveBeenCalledTimes(1);
});

it('says fouls, trouble and tired legs in more than colour', () => {
  const { all } = panel({ men: [man(0, { fouls: 4, trouble: true, legs: 20 }), man(1)] });
  const [first, second] = all('.nrl-mp-man');
  expect(first!.querySelector('.nrl-mp-fouls')!.textContent).toBe('F4');
  expect(first!.querySelector('.nrl-mp-fouls')!.getAttribute('aria-label')).toBe('4 fouls, in foul trouble');
  expect(first!.querySelector('.nrl-mp-legs')!.getAttribute('aria-label')).toBe('Legs 20%');
  expect(first!.hasAttribute('data-tired')).toBe(true);
  expect(second!.hasAttribute('data-tired')).toBe(false);
});

it('says beside the five where the highlights are, and nothing in a full match', () => {
  expect(watchWord({ mode: 'highlights', progress: '3 of 12', waiting: null })).toBe('Clip 3 of 12');
  expect(watchWord({ mode: 'highlights', progress: '', waiting: 'break' })).toBe('Your call?');
  expect(watchWord({ mode: 'highlights', progress: '', waiting: 'run' })).toBe('Stop the run?');
  expect(watchWord({ mode: 'full', progress: '', waiting: null })).toBe('');
});
