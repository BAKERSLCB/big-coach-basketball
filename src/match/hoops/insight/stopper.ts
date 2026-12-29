// src/match/hoops/insight/stopper.ts — who of ours should guard their star, before the tip: the Analyst's advice
// (docs/specs/basketball-staff.md). Pure and no dice. It weighs a swap as a rival's coach does in a match
// (matchups.ts `answer`), and says nothing unless there is a star and a better man for him. scoutCheck.ts plays it out.
import { HOOPS } from '../knobs';
import { OWN_MEN, putOn, swapGain } from '../matchups';
import { overall, type HoopsTeamSheet } from '../sheets';

export interface Stopper {
  /** Our place, and theirs that he should take. */
  by: number;
  on: number;
  /** Everyone's man once he does. */
  guards: number[];
}

/** The place of the best of `them`, when he is far enough above his own five for a stopper to bite in full (matchups.ts `bite`); null when nobody is. */
export function starOf(them: HoopsTeamSheet): number | null {
  const rated = them.players.map((p) => overall(p));
  const best = rated.indexOf(Math.max(...rated));
  return rated[best]! - rated.reduce((a, b) => a + b, 0) / rated.length >= HOOPS.matchup.starAt ? best : null;
}

/** The swap to make on their star, or null: they have no star, or his own man is the one for him. */
export function stopperFor(us: HoopsTeamSheet, them: HoopsTeamSheet): Stopper | null {
  const on = starOf(them);
  if (on === null) return null;
  const gain = (by: number): number => swapGain(us.players, them.players, OWN_MEN, on, by);
  const by = OWN_MEN.filter((i) => i !== on).reduce((a, b) => (gain(b) > gain(a) ? b : a));
  return gain(by) >= HOOPS.matchup.better ? { by, on, guards: putOn(OWN_MEN, by, on) } : null;
}
