// Only the club game knows a player's career. Freeze the eligible IDs before
// anyone takes a shot. Settlement can run before the paper goes to print.
import type { Fixture, GameState } from '../../core/state';
import type { MatchResult, PlayerBox } from '../../sim/events';
import type { MatchSide } from '../../sim/matchActors';
import { canEarnFirstBasket } from '../../systems/careerBasket';
import type { HoopsEvent } from '../hoops/snapshot';

type Candidates = ReadonlyMap<string, ReadonlySet<string>>;

export function firstBasketCandidates(
  s: Pick<GameState, 'clubId' | 'squad' | 'league'>, fixture: Fixture, home: MatchSide, away: MatchSide,
): Candidates {
  const teams = new Map<string, Set<string>>();
  if (home.clubId !== fixture.homeId || away.clubId !== fixture.awayId) return teams;
  for (const sheet of [home, away]) {
    const id = sheet.clubId;
    const squad = id === s.clubId ? s.squad : s.league.clubs.find(c => c.id === id)?.squad;
    if (!squad) continue;
    const listed = new Set([...(sheet.roster ?? []), ...(sheet.bench ?? [])].map(p => p.id));
    const eligible = squad.filter(p => listed.has(p.id) && canEarnFirstBasket(p, id, fixture));
    if (eligible.length) teams.set(id, new Set(eligible.map(p => p.id)));
  }
  return teams;
}

const fieldGoal = (e: HoopsEvent) => e.kind === 'make' && !e.free && (e.points === 2 || e.points === 3);

/** Includes earlier makes skipped in Highlights, at a whistle or before reload.
 * The man stays the same even if he comes back on in another position. */
export function isFirstBasket(
  teams: Candidates, clubId: string, id: string | undefined, made: HoopsEvent, history: readonly HoopsEvent[], resumedAt: number,
): boolean {
  if (!id || !teams.get(clubId)?.has(id) || made.tick <= resumedAt || made.man === undefined || !fieldGoal(made)) return false;
  return history.find(e => e.man === made.man && e.side === made.side && fieldGoal(e))?.tick === made.tick;
}

/** The report comes from all the confirmed events, independent of the frames watched. */
export function firstBasketNotes(teams: Candidates, result: Pick<MatchResult, 'events' | 'players'>): string[] {
  const notes: string[] = [];
  if (!teams.size) return notes;
  const printed = new Set<PlayerBox>();
  for (const e of result.events) {
    if (e.kind !== 'basket' || e.detail === 'free-throw' || (e.points !== 2 && e.points !== 3)) continue;
    if (!e.playerId || !teams.get(e.teamId)?.has(e.playerId)) continue;
    const scorer = result.players.find(p => p.teamId === e.teamId && p.playerId === e.playerId);
    if (!scorer?.shotsMade || printed.has(scorer)) continue;
    printed.add(scorer);
    const from = e.assist?.playerId;
    const passer = from && from !== scorer.playerId && result.players.find(p => p.teamId === e.teamId && p.playerId === from && p.assists > 0);
    const how = e.points === 3 ? 'drained a three' : e.detail === 'dunk' ? 'threw down a dunk' : 'scored from inside the arc';
    notes.push(`${scorer.name} ${how}${passer ? ' off a pass from ' + passer.name : ''}.`);
  }
  return notes;
}
