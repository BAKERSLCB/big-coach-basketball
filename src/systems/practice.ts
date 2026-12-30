// src/systems/practice.ts — the weekly practice (#290, docs/specs/basketball-practice.md). Each week the team
// works on one offence, defence or set play: that gets sharper and the rest fade. Rivals follow the same rule
// for as many weeks as the club has, each working through its own plan, so nobody's sharpness has to be saved but the club's.
import { getState, setState, type GameState } from '../core/state';
import { leagueIntervalInProgress, registerTickHook, TICK_ORDER, weekHeld } from '../core/time';
import { PRACTICE } from '../data/practice';
import { DEFENCE_NAMES, OFFENCE_NAMES, PLAYS, PRACTISED, SHARPEST, type Practised, type Sharpness } from '../match/club/plans';
import type { TeamSheet } from '../sim/events';
import { playBook, validTactics } from './lineup';
import { parkedLeagueFixture } from './parkedLeagueFixture';
import { hasStaff } from './staff';

/** What the coach has them practise: one thing, or whatever in the game plan is least sharp. */
export type PracticePick = Practised | 'plan';
export interface Practice {
  pick: PracticePick;
  sharp: Sharpness;
  /** Weeks practised in this career; the rivals have had as many. */
  weeks: number;
}

/** More weeks than any career has: a hand-edited save can't ask the rivals to practise for ever. */
const MOST_WEEKS = 2000;

const isPractised = (x: unknown): x is Practised => PRACTISED.includes(x as Practised);
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The club's practice. A career from before there was any starts at nothing, and so does whatever in a save can't be read: it never stops one opening. */
export function practiceOf(state: { practice?: unknown }): Practice {
  const p = isRecord(state.practice) ? state.practice : {};
  const had = isRecord(p.sharp) ? p.sharp : {};
  const sharp = Object.fromEntries(PRACTISED.flatMap((id) => {
    const v = had[id];
    return typeof v === 'number' && v > 0 ? [[id, Math.min(SHARPEST, v)]] : [];
  }));
  return {
    pick: isPractised(p.pick) ? p.pick : 'plan', sharp,
    weeks: typeof p.weeks === 'number' && p.weeks > 0 ? Math.min(MOST_WEEKS, Math.floor(p.weeks)) : 0,
  };
}

/** What a week's practice adds for the club: more with a Practice Coach. Rivals get the plain `PRACTICE.GAIN`. */
export const practiceGain = (state: Partial<Pick<GameState, 'staff'>>): number => PRACTICE.GAIN * (hasStaff(state, 'practiceCoach') ? PRACTICE.COACH : 1);

/** Sharpness after a week on `on`. Kept to a tenth, so a long career adds up the same everywhere. */
export function afterPractice(sharp: Sharpness, on: Practised, gain: number = PRACTICE.GAIN): Sharpness {
  return Object.fromEntries(PRACTISED.flatMap((id) => {
    const had = sharp[id] ?? 0;
    const now = Math.round((id === on ? Math.min(SHARPEST, had + gain) : had * (1 - PRACTICE.FADE)) * 10) / 10;
    return now >= PRACTICE.FORGOTTEN ? [[id, now]] : [];
  }));
}

/** What a side runs, in the order it is practised from nothing. */
const planOf = (t: { offence: Practised; defence: Practised }, plays: readonly Practised[]): Practised[] => [t.offence, t.defence, ...plays];
export const clubPlan = (state: Pick<GameState, 'lineup'>): Practised[] => planOf(validTactics(state.lineup.tactics), playBook(state.lineup));

const leastSharp = (plan: readonly Practised[], sharp: Sharpness): Practised =>
  plan.reduce((a, b) => ((sharp[b] ?? 0) < (sharp[a] ?? 0) ? b : a));

/** What the club works on next. */
export function nextPractice(state: Pick<GameState, 'lineup' | 'practice'>): Practised {
  const { pick, sharp } = practiceOf(state);
  return pick === 'plan' ? leastSharp(clubPlan(state), sharp) : pick;
}

/** How sharp a side that has worked through its plan for `weeks` is. */
export function sharpAfter(plan: readonly Practised[], weeks: number): Sharpness {
  let sharp: Sharpness = {};
  for (let w = 0; w < weeks; w++) sharp = afterPractice(sharp, leastSharp(plan, sharp));
  return sharp;
}

/** A rival's sheet with what `weeks` of practice have done for it. */
export const withRivalPractice = (sheet: TeamSheet, weeks: number): TeamSheet =>
  (weeks > 0 ? { ...sheet, sharp: sharpAfter(planOf(validTactics(sheet.tactics), sheet.plays ?? []), weeks) } : sheet);

/**
 * The coach picks what they practise, from this week until he changes it. Not in the middle of a match, even one
 * parked: its week was practised before the tip, and it must play on with the sheets it started with.
 */
export function setPractice(pick: PracticePick): boolean {
  const s = getState();
  if (weekHeld() || leagueIntervalInProgress() || parkedLeagueFixture(s)) return false;
  const now = practiceOf(s);
  if (now.pick !== pick) setState({ practice: { ...now, pick } });
  return true;
}

/** A week of it. */
export function applyPractice(state: GameState): void {
  const now = practiceOf(state);
  setState({ practice: { ...now, sharp: afterPractice(now.sharp, nextPractice(state), practiceGain(state)), weeks: Math.min(MOST_WEEKS, now.weeks + 1) } });
}

export const practisedName = (id: Practised): string => ({ ...OFFENCE_NAMES, ...DEFENCE_NAMES } as Partial<Record<Practised, string>>)[id] ?? PLAYS[id as keyof typeof PLAYS].name;

/** With the week's training, before the match and in trial weeks too. */
export function registerPracticeSystem(): void {
  registerTickHook('practice', TICK_ORDER.training, () => applyPractice(getState()), { trials: true });
}
