// TRAINING ▸ Practice (#290): every offence, defence and set play with how sharp it is, and the pick saved at a tap.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../../src/core/events';
import { __setStorage, __unlockSaves, installImportedSave, loadSlot, setActiveSlot } from '../../../src/core/save';
import { getState, loadState, setState } from '../../../src/core/state';
import { PRACTISED } from '../../../src/match/club/plans';
import { practiceOf } from '../../../src/systems/practice';
import { closeScreen } from '../../../src/ui/dom';
import { openPlanScreen } from '../../../src/ui/screens/lineup';
import { openPracticeScreen } from '../../../src/ui/screens/practice';
import { StubNode, stubDocument } from '../stubDom';

const fixture = readFileSync(new URL('../../fixtures/saves/league-career/week-6.json', import.meta.url), 'utf8');
const bytes = new Map<string, string>();

beforeEach(() => {
  stubDocument();
  vi.stubGlobal('HTMLElement', StubNode);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  bytes.clear();
  __setStorage({ getItem: (k) => bytes.get(k) ?? null, setItem: (k, v) => { bytes.set(k, v); }, removeItem: (k) => { bytes.delete(k); } });
  __unlockSaves();
  setActiveSlot(1);
  const r = installImportedSave(fixture, 1);
  if (!r.ok) throw Error(r.message);
  loadState(r.state);
});
afterEach(() => {
  closeScreen();
  bus.clear();
  __setStorage(null);
  vi.unstubAllGlobals();
});

const tile = (screen: StubNode, id: string): StubNode => screen.querySelector(`[data-practice="${id}"]`)!;

describe('TRAINING ▸ Practice', () => {
  it('shows all fourteen, and starts by working through the game plan', () => {
    const screen = openPracticeScreen() as unknown as StubNode;
    for (const id of PRACTISED) expect(tile(screen, id).textContent).toContain('New to it');
    expect(tile(screen, 'plan').attrs['aria-pressed']).toBe('true');
  });

  it('saves the pick at a tap and says what the week will do', () => {
    setState({ practice: { pick: 'plan', sharp: { zone: 30, man: 50 }, weeks: 4 } });
    const screen = openPracticeScreen() as unknown as StubNode;
    expect(tile(screen, 'man').textContent).toContain('50 · Getting there');
    tile(screen, 'zone').click();
    expect(tile(screen, 'zone').attrs['aria-pressed']).toBe('true');
    expect(tile(screen, 'plan').attrs['aria-pressed']).toBe('false');
    expect(screen.querySelector('[data-practice-week]')!.textContent).toContain('Zone, 30 to 55.');
    const saved = loadSlot(1);
    expect(saved.status === 'ok' && practiceOf(saved.state).pick).toBe('zone');
  });

  it('says what a Practice Coach makes of the week, and who he is', () => {
    setState({ practice: { pick: 'zone', sharp: { zone: 30 }, weeks: 4 } });
    const screen = openPracticeScreen() as unknown as StubNode;
    const week = (): string => screen.querySelector('[data-practice-week]')!.textContent;
    expect(week()).not.toContain('Practice Coach');
    setState({ staff: [{ role: 'practiceCoach', name: 'Pat Doyle', wage: 500, hiredSeason: 1 }] });
    expect(week()).toContain('Zone, 30 to 61.');
    expect(week()).toContain('Pat Doyle, your Practice Coach');
  });

  it('puts the sharpness on the Game plan', () => {
    setState({ practice: { pick: 'plan', sharp: { zone: 30, feed: 72.4 }, weeks: 4 } });
    const plan = openPlanScreen() as unknown as StubNode;
    expect(plan.querySelector('[data-sharp="zone"]')!.textContent).toBe('30');
    expect(plan.querySelector('[data-sharp="press"]')!.textContent).toBe('0');
    expect(plan.querySelector('[data-set-play="feed"]')!.textContent).toContain('72');
    expect(getState().practice!.sharp.feed).toBe(72.4);
  });
});
