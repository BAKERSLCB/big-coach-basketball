// tests/ui/matchPanel.test.ts — what a coach has over a club match (#291): four buttons while it plays, his
// five and the plan at a break, and pages that hold the match and leave it as it was.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_TACTICS, OFFENCES, OFFENCE_BLURB, type Sharpness } from '../../src/match/club/plans';
import type { WatchMode } from '../../src/match/hoops/highlights/watch';
import type { ManView } from '../../src/match/hoops/snapshot';
import { MatchPanel, type MatchPanelView } from '../../src/ui/matchPanel';
import { stubDocument, type StubNode } from './stubDom';

vi.mock('../../src/match/hoops/view/callSheet', async () => {
  const { button } = await import('../../src/ui/dom');
  return { CallSheet: class { button = button('Coach', () => {}); sync(): void {} place(): void {} destroy(): void {} } };
});

beforeEach(() => { stubDocument(); });
afterEach(() => { vi.unstubAllGlobals(); });

const man = (place: number | null, over: Partial<ManView> = {}): ManView => ({
  id: place ?? 5, side: 'home', pos: 'PG', num: 7, name: `Man ${place}`, fouls: 0, trouble: false, out: false, hurt: false, legs: 80, gas: 100, played: 0, place, ...over,
});

function panel(over: Partial<MatchPanelView> = {}, waiting: 'break' | 'run' | null = null, sharp?: Sharpness) {
  const goOn = vi.fn();
  const hooks = { toggle: vi.fn(), speed: vi.fn(), plan: vi.fn(), hold: vi.fn(() => goOn), skip: vi.fn(), saveAndExit: vi.fn(), mute: vi.fn() };
  const watch = { mode: 'highlights' as WatchMode, progress: '3 of 12', off: false, waiting, choose: vi.fn() };
  const p = new MatchPanel(DEFAULT_TACTICS, hooks, {} as never, watch, sharp);
  const view: MatchPanelView = { playing: !waiting, go: waiting ? 'Play on' : 'Play', speed: 1, muted: false, tactics: DEFAULT_TACTICS, finished: false, scouting: false, men: [0, 1, 2, 3, 4, null].map((n) => man(n)), ...over };
  p.sync(view, 0);
  const node = (p as unknown as { root: StubNode }).root;
  const at = (sel: string): StubNode => node.querySelector(sel)!;
  return { p, hooks, goOn, watch, view, at, all: (sel: string) => node.querySelectorAll(sel), hud: at('.nrl-mp-hud'), sheet: at('.nrl-mp-sheet'), rest: at('.nrl-mp-rest'), page: at('.nrl-mp-page') };
}

it('has four buttons on the court while it plays, and no plan', () => {
  const { hud, sheet } = panel();
  expect(hud.hidden).toBe(false);
  expect(hud.querySelectorAll('button').filter((b) => !b.hidden)).toHaveLength(4);
  expect(sheet.hidden).toBe(true);
});

it('one speed button goes up through the four and round again', () => {
  const { p, hooks, view, at } = panel();
  for (const now of [1, 2, 4, 8]) {
    p.sync({ ...view, speed: now }, 0);
    expect(at('.nrl-mp-speed').textContent).toBe(`${now}×`);
    at('.nrl-mp-speed').click();
  }
  expect(hooks.speed.mock.calls.flat()).toEqual([2, 4, 8, 1]);
});

it('keeps the sheet back while a basket on the horn is called, and a tap then does not skip the break', () => {
  const { p, hooks, view, sheet, all, at } = panel({ calling: true }, 'break');
  expect(sheet.hidden).toBe(true);
  expect(all('[data-waiting]')).toHaveLength(0);
  at('.nrl-mp-play').click();
  expect(hooks.toggle).not.toHaveBeenCalled();
  expect(at('.nrl-mp-page').hidden).toBe(false);
  at('[data-match-back]').click();
  p.sync({ ...view, calling: false }, 0);
  expect(sheet.hidden).toBe(false);
  expect(all('[data-waiting]')).toHaveLength(1);
});

it('at a break shows his five and the plan, with Play on, until the match goes on', () => {
  const { p, hooks, watch, view, sheet, all, at } = panel({}, 'break');
  expect(sheet.hidden).toBe(false);
  expect(all('.nrl-mp-man')).toHaveLength(5);
  expect(all('[data-waiting]')).toHaveLength(1);
  at('[data-waiting]').click();
  expect(hooks.toggle).toHaveBeenCalledTimes(1);
  watch.waiting = null;
  p.sync({ ...view, playing: true, go: 'Play' }, 0);
  expect(sheet.hidden).toBe(true);
  expect(all('[data-waiting]')).toHaveLength(0);
});

it('on a run only the play button asks: no sheet comes up', () => {
  const { sheet, at, all, hooks, hud } = panel({}, 'run');
  // The options are a button of their own while pause is Play on.
  expect(hud.querySelectorAll('button').filter((b) => !b.hidden)).toHaveLength(5);
  expect(sheet.hidden).toBe(true);
  expect(all('[data-waiting]')).toHaveLength(1);
  at('.nrl-mp-play').click();
  expect(hooks.toggle).toHaveBeenCalledTimes(1);
});

it('Offence opens every choice with what it does, holds the match, and a pick changes only the offence', () => {
  const { hooks, goOn, rest, page, at, all } = panel({}, 'break');
  at('[data-plan="offence"]').click();
  expect(hooks.hold).toHaveBeenCalledTimes(1);
  expect([rest.hidden, page.hidden]).toEqual([true, false]);
  expect(all('[data-pick]')).toHaveLength(OFFENCES.length);
  for (const id of OFFENCES) expect(page.textContent).toContain(OFFENCE_BLURB[id]);
  expect(at('[data-pick="balanced"]').getAttribute('aria-pressed')).toBe('true');
  expect(goOn).not.toHaveBeenCalled();
  at('[data-pick="motion"]').click();
  expect(hooks.plan.mock.calls).toEqual([[{ ...DEFAULT_TACTICS, offence: 'motion' }]]);
  // The change is in before the match goes on.
  expect(hooks.plan.mock.invocationCallOrder[0]).toBeLessThan(goOn.mock.invocationCallOrder[0]!);
  expect([rest.hidden, page.hidden]).toEqual([false, true]);
});

it('before the tip the plan is on the scouting card, and nothing else is over the court', () => {
  const { p, view, hud, sheet, page } = panel();
  const tiles = p.tiles() as unknown as StubNode;
  p.sync({ ...view, playing: false, scouting: true }, 0);
  expect([hud.hidden, sheet.hidden]).toEqual([true, true]);
  tiles.querySelector('[data-plan="defence"]')!.click();
  expect([sheet.hidden, page.hidden]).toEqual([false, false]);
  p.sync({ ...view, playing: false, scouting: true, tactics: { ...DEFAULT_TACTICS, defence: 'zone' } }, 0);
  expect(tiles.querySelector('[data-plan="defence"]')!.textContent).toBe('DefenceZone');
});

it('pause stops the match and offers the rest; closing it changes nothing and sends the match on once', () => {
  const { p, hooks, goOn, view, at, page, sheet } = panel();
  at('.nrl-mp-play').click();
  expect(hooks.hold).toHaveBeenCalledTimes(1);
  expect([sheet.hidden, page.hidden]).toEqual([false, false]);
  at('.nrl-mp-switch').click();
  expect(hooks.mute).toHaveBeenCalledTimes(1);
  p.sync({ ...view, playing: false, muted: true }, 0);
  expect(at('.nrl-mp-switch').textContent).toBe('SoundOff');
  at('[data-match-back]').click();
  expect(goOn).toHaveBeenCalledTimes(1);
  expect(hooks.plan).not.toHaveBeenCalled();
  expect(sheet.hidden).toBe(true);
});

it('from the pause: a way to watch goes back to the match first, and the way out leaves', () => {
  const { hooks, goOn, watch, at } = panel();
  at('.nrl-mp-play').click();
  at('[data-watch="full"]').click();
  expect(watch.choose.mock.calls).toEqual([['full']]);
  expect(goOn.mock.invocationCallOrder[0]).toBeLessThan(watch.choose.mock.invocationCallOrder[0]!);
  at('.nrl-mp-play').click();
  at('[data-match-exit]').click();
  expect(hooks.saveAndExit).toHaveBeenCalledTimes(1);
});

it('Skip asks once, and forgets a tap left alone', () => {
  vi.useFakeTimers();
  const { hooks, at } = panel();
  at('[data-match-skip]').click();
  expect(at('[data-match-skip]').textContent).toBe('Sure?');
  vi.advanceTimersByTime(3000);
  at('[data-match-skip]').click();
  expect(hooks.skip).not.toHaveBeenCalled();
  at('[data-match-skip]').click();
  expect(hooks.skip).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

it('says fouls, trouble and tired legs in more than colour', () => {
  const { all } = panel({ men: [man(0, { fouls: 4, trouble: true, legs: 20 }), man(1)] }, 'break');
  const [first, second] = all('.nrl-mp-man');
  expect(first!.querySelector('.nrl-mp-fouls')!.textContent).toBe('4 fouls');
  expect(first!.querySelector('.nrl-mp-fouls')!.getAttribute('aria-label')).toBe('4 fouls, in foul trouble');
  expect(first!.querySelector('.nrl-mp-legs')!.getAttribute('aria-label')).toBe('Legs 20%');
  expect(first!.hasAttribute('data-tired')).toBe(true);
  expect(second!.hasAttribute('data-tired')).toBe(false);
});

it('shows how sharp a side that practises is at each choice, and nothing for one that does not', () => {
  const { at, page } = panel({}, 'break', { [DEFAULT_TACTICS.offence]: 58.2 });
  expect(at('[data-plan="offence"]').textContent).toContain('Offence · 58');
  expect(at('[data-plan="defence"]').textContent).toContain('Defence · 0');
  at('[data-plan="offence"]').click();
  expect(page.querySelector(`[data-pick="${DEFAULT_TACTICS.offence}"]`)!.textContent).toContain(' · 58');
  expect(panel({}, 'break').at('[data-plan="offence"]').textContent).not.toContain('·');
});
