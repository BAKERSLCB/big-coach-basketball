// Official firsts (#121, #234) are stricter than season averages, which
// include trials. Keep the same eligibility test for play and settlement.
import type { Fixture, Player } from '../core/state';
import type { PlayerBox } from '../sim/events';
import type { MatchSide } from '../sim/matchActors';

export function canEarnFirstBasket(p: Pick<Player, 'firstBasket'>, teamId: string, fixture: Fixture): boolean {
  // A Classic fixture has no stage. The preseason Champions Series also
  // has positive rounds, so require a known competitive stage when present.
  const stage = fixture.stageId;
  return p.firstBasket === null && fixture.round > 0
    && (stage === undefined || stage === 'regular' || stage === 'finals' || stage === 'cup')
    && !fixture.unplayed && fixture.homeId !== fixture.awayId
    && (fixture.homeId === teamId || fixture.awayId === teamId);
}

/** Only a confirmed box and an identified player on that sheet are evidence.
 * Use the actual field-goal count. A free throw is a point, and a reserve's
 * last-second basket can be real even when his minutes round down to zero.
 */
export function withFirstBasket(p: Player, sheet: MatchSide, players: readonly PlayerBox[], season: number, f: Fixture): Player {
  const teamId = sheet.clubId;
  if (!canEarnFirstBasket(p, teamId, f)) return p;
  if (!sheet.roster?.some(m => m.id === p.id) && !sheet.bench?.some(m => m.id === p.id)) return p;
  if (!players.some(m => m.teamId === teamId && m.playerId === p.id && m.shotsMade > 0)) return p;
  return { ...p, firstBasket: {
    season, round: f.round, teamId, opponentId: teamId === f.homeId ? f.awayId : f.homeId,
    ...(f.id && f.competitionId ? { fixtureId: f.id, competitionId: f.competitionId } : {}),
  } };
}
