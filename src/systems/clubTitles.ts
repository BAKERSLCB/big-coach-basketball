// Official championships still evidenced by this save. Shared by the home court
// and future club records. Read only: never settle a fixture to paint a banner.
import type { GameState } from '../core/state';
import { CHAMPIONS_SERIES_NAME, isChampionsSeries } from '../data/championsSeries';
import { CLASSIC, validClassics } from '../data/classic';
import { completedCompetition, isOpenCupDefinitionId } from '../data/competition';
import { completedLeagueFinal } from '../data/leagueCareer';
import { openCupOutcomeId } from './openCup';

export interface ClubTitle {
  readonly season: number;
  readonly name: string;
  readonly kind: 'league' | 'cup' | 'series' | 'classic';
  /** Final fixture, honour receipt, Series instance/season close, or Classic record. */
  readonly source: string;
}

/** Newest first. For a rival we only know about wins the career actually kept. */
export function clubTitles(state: GameState, clubId: string): readonly ClubTitle[] {
  const titles = new Map<string, ClubTitle>();
  const add = (season: number, kind: ClubTitle['kind'], name: string, source: string): void => {
    if (!Number.isSafeInteger(season) || season < 1 || season > state.season || !name?.trim() || !source) return;
    // A club can enter only one league per season. Some results are also
    // retained as fixtures for a season after the permanent archive is made.
    titles.set(`${season}:${kind}`, { season, kind, name, source });
  };
  const { instances = [], world } = state.competitions ?? {};
  for (const { season, league, premiership } of state.history ?? []) {
    if (!league) continue;
    const { final, championId, championsSeries: series } = league;
    const division = world?.divisions.find(d => d.id === league.leagueId);
    if (division && league.finalsSize > 0 && championId === clubId && premiership === (clubId === state.clubId)
      && final?.result?.winnerId === clubId && (final.homeId === clubId || final.awayId === clubId)) {
      add(season, 'league', division.name, final.fixtureId);
    }
    if (series?.rivalId && series.rivalId !== state.clubId && (
      (clubId === state.clubId && series.wins === 2 && [0, 1].includes(series.losses)) ||
      (clubId === series.rivalId && series.losses === 2 && [0, 1].includes(series.wins))
    )) add(season, 'series', CHAMPIONS_SERIES_NAME, league.closeId);
  }
  // The permanent archive covers only our division. Retained completed
  // instances can also prove another league's final or a current Series.
  for (const instance of instances) {
    if (instance.status !== 'completed' || instance.winnerId !== clubId) continue;
    const final = completedLeagueFinal(instance);
    if (final) add(instance.season, 'league', instance.definition.name, final.id);
    if (isChampionsSeries(instance) && !completedCompetition(instance)) {
      add(instance.season, 'series', instance.definition.name, instance.id);
    }
  }
  for (const record of state.competitionRewards ?? []) {
    if (record.status !== 'settled' || record.resolution?.kind !== 'result' || record.resolution.result?.winnerId !== clubId
      || record.resolution.result.decider === 'forfeit' || !record.neutral || !record.definitionId || !isOpenCupDefinitionId(record.definitionId)) continue;
    const outcome = openCupOutcomeId(record.instanceId, record.fixtureId, clubId, 'title');
    const honour = record.receipts.find(r => r.kind === 'honour' && r.clubId === clubId && r.outcomeId === outcome && r.squad?.clubId === clubId);
    if (honour) add(record.season, 'cup', record.definitionName, honour.id);
  }
  if (clubId === state.clubId && state.classics?.length) {
    const clubs = new Set(state.league.clubs.map(c => c.id));
    for (const run of state.classics) {
      if (run.choice === 'entered' && run.place === 1 && validClassics([run], clubs, state.season, state.week)) {
        add(run.season, 'classic', CLASSIC.name, `classics:s${run.season}`);
      }
    }
  }
  // Keep ties stable across pruning, when the source of a win can change.
  const order = { league: 0, cup: 1, series: 2, classic: 3 };
  return [...titles.values()].sort((a, b) => b.season - a.season || order[a.kind] - order[b.kind]);
}
