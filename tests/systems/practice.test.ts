// The weekly practice (#290, docs/specs/basketball-practice.md): the rule, the rivals, the save and the match.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import { __setStorage, __unlockSaves, installImportedSave, loadSlot } from '../../src/core/save';
import { liveMatchKey } from '../../src/core/storageKeys';
import { currentRound } from '../../src/core/season';
import { createNewGame, getState, loadState, setState, type GameState } from '../../src/core/state';
import { advanceWeek, clearHeldWeek, clearSeasonHooks, clearTickHooks, weekHeld } from '../../src/core/time';
import { PRACTICE, sharpWord } from '../../src/data/practice';
import { PRACTISED, SHARPEST, type Practised, type Sharpness } from '../../src/match/club/plans';
import { afterPractice, applyPractice, clubPlan, nextPractice, practiceOf, registerPracticeSystem, setPractice, sharpAfter, withRivalPractice } from '../../src/systems/practice';
import type { TeamSheet } from '../../src/sim/events';
import { initLeague, PLAYER_ID } from '../../src/systems/fixtures';
import { registerPlayerMatchSystem } from '../../src/systems/matchday';
import { parkedLeagueFixture } from '../../src/systems/parkedLeagueFixture';
import { rivalJobs, rivalSheet } from '../../src/systems/rivalRound';
import { makeRng } from '../../src/utils/rng';
import { parkedMatch } from '../helpers/parkedMatch';

const fixture = readFileSync(new URL('../fixtures/saves/league-career/week-6.json', import.meta.url), 'utf8');
const bytes = new Map<string, string>();
const career = (extra: Record<string, unknown> = {}) => installImportedSave(JSON.stringify({ ...JSON.parse(fixture) as object, ...extra }), 1);

beforeEach(() => {
  bytes.clear();
  __setStorage({ getItem: (k) => bytes.get(k) ?? null, setItem: (k, v) => { bytes.set(k, v); }, removeItem: (k) => { bytes.delete(k); } });
  __unlockSaves();
  const r = career();
  if (!r.ok) throw Error(r.message);
  loadState(r.state);
});
afterEach(() => {
  clearHeldWeek();
  clearTickHooks();
  clearSeasonHooks();
  bus.clear();
  __setStorage(null);
  vi.unstubAllGlobals();
});

const total = (s: Sharpness): number => Object.values(s).reduce((a, b) => a + b, 0);

describe('a week of practice', () => {
  it('sharpens one thing, fades the rest, and stops at the top', () => {
    expect(afterPractice({ man: 40, zone: 60 }, 'man')).toEqual({ man: 40 + PRACTICE.GAIN, zone: 54 });
    expect(afterPractice({ man: 90 }, 'man')).toEqual({ man: SHARPEST });
    expect(afterPractice({ man: 1 }, 'zone')).toEqual({ zone: PRACTICE.GAIN });
  });

  it('two things in turn stay near the top; five settle around the middle', () => {
    const two = sharpAfter(['gun', 'press'], 60), five = sharpAfter(['gun', 'press', 'feed', 'pop', 'stagger'], 60);
    expect(Math.min(two.gun!, two.press!)).toBeGreaterThanOrEqual(85);
    for (const v of Object.values(five)) {
      expect(v).toBeGreaterThan(35);
      expect(v).toBeLessThan(80);
    }
    expect(total(five)).toBeGreaterThan(total(two));
  });

  it('has a word for every number', () => {
    expect([0, 0.4, 1, 34, 35, 65, 89, 89.6, 100].map(sharpWord)).toEqual(['New to it', 'New to it', 'Rusty', 'Rusty', 'Getting there', 'Sharp', 'Sharp', 'Second nature', 'Second nature']);
  });
});

describe('the club', () => {
  it('starts at nothing and works through its game plan, least sharp first', () => {
    expect(practiceOf(getState())).toEqual({ pick: 'plan', sharp: {}, weeks: 0 });
    const plan = clubPlan(getState());
    const seen: Practised[] = [];
    for (let i = 0; i < plan.length; i++) {
      seen.push(nextPractice(getState()));
      applyPractice(getState());
    }
    expect(seen).toEqual(plan);
    expect(practiceOf(getState()).weeks).toBe(plan.length);
  });

  it('keeps on with what the coach picked until he changes it', () => {
    setPractice('press');
    applyPractice(getState());
    applyPractice(getState());
    expect(practiceOf(getState())).toEqual({ pick: 'press', sharp: { press: 2 * PRACTICE.GAIN }, weeks: 2 });
  });
});

describe('the Practice Coach', () => {
  const coach = { role: 'practiceCoach' as const, name: 'Pat Doyle', wage: 500, hiredSeason: 1 };

  it('makes a week worth a quarter more, stops at the same top, and leaves the fade alone', () => {
    setPractice('press');
    setState({ staff: [coach], practice: { ...practiceOf(getState()), sharp: { zone: 50 } } });
    applyPractice(getState());
    expect(practiceOf(getState()).sharp).toEqual({ press: 31.3, zone: 45 });
    setState({ practice: { ...practiceOf(getState()), sharp: { press: 90 } } });
    applyPractice(getState());
    expect(practiceOf(getState()).sharp.press).toBe(SHARPEST);
    setState({ staff: [], practice: { ...practiceOf(getState()), sharp: {} } });
    applyPractice(getState());
    expect(practiceOf(getState()).sharp).toEqual({ press: PRACTICE.GAIN });
  });

  it('is the club\'s alone: rivals go on at the plain gain', () => {
    setState({ staff: [coach] });
    applyPractice(getState());
    const jobs = rivalJobs(getState(), makeRng(1), getState().clubId);
    for (const j of jobs) for (const side of [j.home, j.away]) expect(total(side.sharp!)).toBe(PRACTICE.GAIN);
  });

  it('comes back with the career', () => {
    const r = career({ staff: [coach] });
    expect(r.ok && r.state.staff).toEqual([coach]);
  });
});

describe('the rivals', () => {
  it('are level with a club that leaves it alone', () => {
    const s = getState();
    const club = s.league.clubs.find((c) => c.id !== s.clubId)!;
    const theirs = rivalSheet(club);
    setState({ lineup: { ...s.lineup, tactics: theirs.tactics!, plays: [...theirs.plays!] } });
    for (let i = 0; i < 12; i++) applyPractice(getState());
    const ours = practiceOf(getState());
    expect(withRivalPractice(theirs, ours.weeks).sharp).toEqual(ours.sharp);
  });

  it('take it into their own matches too, from the first week of it', () => {
    const seeds = () => makeRng(1);
    const before = rivalJobs(getState(), seeds(), getState().clubId);
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((j) => !j.home.sharp && !j.away.sharp)).toBe(true);
    applyPractice(getState());
    for (const j of rivalJobs(getState(), seeds(), getState().clubId)) for (const side of [j.home, j.away]) expect(total(side.sharp!)).toBe(PRACTICE.GAIN);
  });
});

describe('the week and its match', () => {
  /** The first trial week of a new club, up to the tip. */
  const tip = (): { ours: TeamSheet; theirs: TeamSheet } => {
    clearTickHooks();
    clearSeasonHooks();
    createNewGame('Practisers', 42);
    initLeague(getState());
    registerPracticeSystem();
    registerPlayerMatchSystem();
    setPractice('zone');
    let sheets: { ours: TeamSheet; theirs: TeamSheet } | undefined;
    bus.on('match:started', ({ fixture, home, away }) => { sheets = fixture.homeId === PLAYER_ID ? { ours: home, theirs: away } : { ours: away, theirs: home }; });
    advanceWeek();
    return sheets!;
  };

  it('practises before the tip, trials included, and both sheets carry it', () => {
    const { ours, theirs } = tip();
    expect(currentRound(getState())).toBeLessThanOrEqual(0);
    expect(ours.sharp).toEqual({ zone: PRACTICE.GAIN });
    expect(theirs.sharp).toEqual({ [theirs.tactics!.offence]: PRACTICE.GAIN });
    expect(practiceOf(getState())).toMatchObject({ pick: 'zone', weeks: 1 });
  });

  it('is not changed while that match is on', () => {
    tip();
    expect(weekHeld()).toBe(true);
    const was = getState();
    expect(setPractice('press')).toBe(false);
    expect(getState()).toBe(was);
  });

  it('nor while a match is parked', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => bytes.get(k) ?? null });
    bytes.set(liveMatchKey(1), parkedMatch());
    expect(parkedLeagueFixture(getState())).toBe(true);
    expect(setPractice('press')).toBe(false);
    expect(practiceOf(getState()).pick).toBe('plan');
  });
});

describe('the save', () => {
  it('keeps it', () => {
    setPractice('zone');
    applyPractice(getState());
    const was = practiceOf(getState());
    expect(installImportedSave(JSON.stringify(getState()), 1).ok).toBe(true);
    const back = loadSlot(1);
    expect(back.status === 'ok' && practiceOf(back.state)).toEqual(was);
  });

  it.each<[string, unknown]>([
    ['nothing at all', undefined], ['not a record', 'often'], ['null', null],
    ['a play that is gone', { pick: 'flying-v', sharp: { 'flying-v': 80 }, weeks: 3 }],
    ['numbers that are not', { pick: 'man', sharp: { man: 'lots', zone: -4, press: null }, weeks: 'many' }],
  ])('never stops a League career opening: %s', (_, practice) => {
    const r = career({ practice });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const read = practiceOf(r.state);
    expect(PRACTISED.includes(read.pick as Practised) || read.pick === 'plan').toBe(true);
    expect(read.sharp).toEqual({});
    loadState(r.state);
    applyPractice(getState());
    expect(total(practiceOf(getState()).sharp)).toBe(PRACTICE.GAIN);
  });

  it('holds what it reads to what is possible', () => {
    const read = practiceOf({ practice: { pick: 'gun', sharp: { gun: 900 }, weeks: 1e12 } } as unknown as GameState);
    expect(read.sharp.gun).toBe(SHARPEST);
    expect(read.weeks).toBeLessThanOrEqual(2000);
  });
});
