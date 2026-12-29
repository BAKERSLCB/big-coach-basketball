// src/systems/staffWages.ts — what the staff cost and how many a club has room for
// (docs/specs/basketball-staff.md §3, §4). Kept apart from staff.ts so the match's
// money can read it without the store's own week.
import { DIFFICULTY, difficultyMultipliers } from '../config';
import type { GameState, StaffRole } from '../core/state';
import { STAFF_ROOM, STAFF_WAGES } from '../data/financeRules';
import { matchIncomeTier } from './matchIncomeTier';

/** One role's wage for a paid game, at the club's difficulty. */
export function staffWage(state: Pick<GameState, 'settings'>, role: StaffRole): number {
  return Math.round(STAFF_WAGES[role] * difficultyMultipliers(state.settings.difficulty).wages);
}

/** The whole staff's wages for a paid game, at today's rates: what a card said when he was hired does not matter. */
export function staffWages(state: Pick<GameState, 'staff' | 'settings'>): number {
  return state.staff.reduce((t, m) => t + staffWage(state, m.role), 0);
}

/** The most any club's staff can cost for one game: everybody, on the dearest difficulty. */
export const MOST_STAFF_WAGES = Object.values(STAFF_WAGES).reduce((t, w) => t + Math.round(w * Math.max(...Object.values(DIFFICULTY).map((d) => d.wages))), 0);

/** How many staff the club has room for, by its league. A club over it keeps everyone and cannot hire. */
export const staffRoom = (state: GameState): number => STAFF_ROOM[matchIncomeTier(state)];
