// src/match/club/occasion.ts — what match this is, for the card before the tip: the round of an
// ordinary week, or the final it is.
import type { Fixture, GameState } from '../../core/state';
import { isChampionsSeries } from '../../data/championsSeries';
import { isOpenCupDefinitionId, type CompetitionFixture, type CompetitionInstance } from '../../data/competition';
import { calendarFixtureContext } from '../../systems/competitionCalendar';
import { FINALS_ROUNDS } from '../../systems/fixtures';
import { leagueFinalsRound, leagueFixtureView } from '../../systems/leagueSeasonView';
import { roundLabel } from '../../systems/matchday';

export interface Occasion {
  /** `Week 5`; empty for a final, or where the round says it all. */
  when: string;
  /** `Local League · round 3`, `Local League Grand Final`. */
  what: string;
  /** There is a title on it. */
  final: boolean;
}

export function matchOccasion(state: GameState, fixture: Fixture): Occasion {
  const saved = calendarFixtureContext(state, fixture);
  return saved ? occasionOf(saved.instance, saved.fixture) : { when: '', what: roundLabel(fixture.round), final: fixture.round === FINALS_ROUNDS.GF };
}

export function occasionOf(instance: CompetitionInstance, match: CompetitionFixture): Occasion {
  const { name, stages } = instance.definition;
  const { dateLabel: when, stageLabel, stageKind } = leagueFixtureView(instance, match);
  const round = leagueFinalsRound(instance, match);
  if (round) return round.next ? { when, what: `${name} ${round.name}`, final: false } : { when: '', what: `${name} Grand Final`, final: true };
  if (stageKind === 'league') return { when, what: `${name} · round ${match.round}`, final: false };
  if (isChampionsSeries(instance)) return { when, what: stageLabel, final: true };
  if (isOpenCupDefinitionId(instance.definition.id)) {
    const left = stages.reduce((n, s) => n + s.rounds, 0) - match.round;
    if (left === 0) return { when: '', what: `${name} Final`, final: true };
    if (left === 1) return { when, what: `${name} Semi Final`, final: false };
  }
  return { when, what: stageLabel, final: false };
}
