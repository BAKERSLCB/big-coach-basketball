// The shirt belongs to a person on a club's books, never to a match slot.
// A departed player keeps a preference but does not reserve a place on the rack.
import type { GameState, Player } from '../core/state';
import { hashString } from '../utils/hashString';

const SHIRTS = 55;
export const validShirt = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= SHIRTS;

/** The original club shirt draw. A signing can start at the shirt he last wore. */
export function shirtNumber(id: string, taken: Set<number>, preferred?: number): number {
  let num = validShirt(preferred) ? preferred : hashString(`shirt:${id}`) % SHIRTS + 1;
  for (let i = 0; i < SHIRTS; i++) {
    if (!taken.has(num)) {
      taken.add(num);
      return num;
    }
    num = num % SHIRTS + 1;
  }
  throw new Error('No free shirt in this squad');
}

/**
 * Reserve existing shirts first. The incumbents come before any new signing.
 * On a fresh squad or a legacy save, resolve collisions by permanent ID, not
 * rating or selection order. Preserve the input order and unmodified players.
 */
export function numberSquad(squad: Player[]): Player[] {
  const taken = new Set<number>();
  const needs: Player[] = [];
  for (const p of squad) {
    if (validShirt(p.shirt) && !taken.has(p.shirt)) taken.add(p.shirt);
    else needs.push(p);
  }
  if (!needs.length) return squad;
  needs.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const assigned = new Map(needs.map(p => [p, { ...p, shirt: shirtNumber(p.id, taken, p.shirt) }]));
  return squad.map(p => assigned.get(p) ?? p);
}

/** Fill just the live squads after load. Historical boxes and a match already
 * on screen must replay with the numbers recorded at the time. */
export function withClubShirts(state: GameState): GameState {
  const squad = numberSquad(state.squad);
  let changed = false;
  const clubs = state.league.clubs.map(club => {
    if (!club.squad) return club;
    const players = numberSquad(club.squad);
    if (players === club.squad) return club;
    changed = true;
    return { ...club, squad: players };
  });
  if (changed) return { ...state, squad, league: { ...state.league, clubs } };
  return squad === state.squad ? state : { ...state, squad };
}
