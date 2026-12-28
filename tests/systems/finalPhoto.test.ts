import { describe, expect, it } from 'vitest';
import { buildNewGameState, type SeasonRecord } from '../../src/core/state';
import { buildChampionsSeries } from '../../src/data/championsSeries';
import type { CompetitionFixture, CompetitionInstance } from '../../src/data/competition';
import { matchKits } from '../../src/match/club/kits';
import { runMatch } from '../../src/match/club/match';
import { fixtureBridge } from '../../src/systems/competitionCalendar';
import { finalKind, finalPhotoPatch, fixturePhoto, reviewPhotos } from '../../src/systems/finalPhoto';
import { leagueFixtureView } from '../../src/systems/leagueSeasonView';
import { drawOpenCup } from '../../src/systems/openCup';
import type { TeamSheet } from '../../src/sim/events';
import { buildMatchReport } from '../../src/ui/screens/matchReport';
import { competitions, progress } from '../data/leagueCareerFixtures';
import { cupDefinition } from '../fixtures/competition';

function result(f: CompetitionFixture, winnerId: string) {
  f.status = 'completed';
  f.result = { winnerId, homeScore: winnerId === f.homeId ? 72 : 71,
    awayScore: winnerId === f.awayId ? 72 : 71, decider: 'score' };
}

const sheet = (clubId: string): TeamSheet => ({
  clubId, name: clubId, colors: ['#aaaaff', '#330066'], attack: 60, defense: 60, fitness: 60, shooting: 60,
  captain: clubId + '0',
  roster: (['PG', 'SG', 'SF', 'PF', 'C'] as const).map((position, i) => ({
    position, id: clubId + i, name: 'B. Jones', shirt: 42 + i, heightCm: 186 + i, appearanceKey: 'original' + i,
  })),
  bench: [{ position: 'PG', id: clubId + '5', name: 'B. Jones', shirt: 99 }],
});
const played = runMatch(sheet('player'), sheet('rival'), { seed: 9 });

function game(won = true) {
  const state = buildNewGameState('Test', 12);
  const calendar = competitions();
  calendar.leagueCareer = progress();
  state.competitions = calendar;
  const instance = calendar.instances[0]!;
  const f = instance.fixtures[2]!;
  const rival = instance.entrantIds.find(id => id !== state.clubId)!;
  // An away final, in deliberately clashing colours.
  f.homeId = rival;
  f.awayId = state.clubId;
  instance.winnerId = won ? state.clubId : rival;
  result(f, instance.winnerId);
  const home = sheet(rival), away = sheet(state.clubId);
  const sim = { ...played, ...f.result!, injuries: [], events: [...played.events.filter(e => e.kind === 'basket')],
    players: played.players.map(p => ({ ...p, seconds: 100, teamId: p.teamId === 'rival' ? rival : state.clubId,
      ...(p.playerId ? { playerId: p.playerId.replace('rival', rival) } : {}) })) };
  const bridge = leagueFixtureView(instance, f).bridge;
  const save = () => finalPhotoPatch(state, bridge, home, away, sim);
  const record = { season: 1, premiership: won, ladderPosition: 1, league: {
    instanceId: instance.id, championId: instance.winnerId,
    final: { fixtureId: f.id, homeId: rival, awayId: state.clubId, result: { ...f.result! } },
  } } as SeasonRecord;
  return { state, rival, home, away, sim, instance, f, save, record };
}

function finals(instance: CompetitionInstance, fixture: CompetitionFixture) {
  const view = leagueFixtureView(instance, fixture);
  return buildMatchReport(played, view.bridge, {}, null, [], view).finals;
}

describe('the last match of a competition (#235)', () => {
  it('a series game earns nothing until it clinches, even when looked up after the sweep', () => {
    const { instance, rival } = game();
    const series = buildChampionsSeries(instance, 'player', rival, false);
    const [first, second, third] = series.fixtures;
    result(first!, 'player');
    expect(finals(series, first!)).toBeUndefined();
    result(second!, 'player');
    third!.status = 'cancelled';
    series.status = 'completed';
    series.winnerId = 'player';
    expect(finals(series, first!)).toBeUndefined();
    expect(finals(series, second!)).toMatchObject({ won: true, round: 'Champions Series', endsSeason: false });
    expect(finalKind(series, third!)).toBeUndefined();
    result(first!, rival);
    result(third!, rival);
    series.winnerId = rival;
    expect(finals(series, second!)).toBeUndefined();
    expect(finals(series, third!)).toMatchObject({ won: false, round: 'Champions Series' });
  });

  it.each([true, false])('uses the awarded Open Cup final, won = %s', won => {
    const definition = cupDefinition();
    definition.id = 'au:open-cup';
    definition.stages[0]!.slotIds = [7, 19];
    const { instance } = drawOpenCup({ definition, season: 1, seed: 4, clubIds: ['player', 'rival'], currentSlot: 1 });
    const f = instance.fixtures[0]!;
    instance.winnerId = won ? 'player' : 'rival';
    result(f, instance.winnerId);
    expect(finalKind(instance, f)).toBeUndefined();
    instance.status = 'completed';
    expect(finals(instance, f)).toMatchObject({ won, round: 'Open Cup final', endsSeason: false });
    f.result!.decider = 'forfeit';
    expect(finalKind(instance, f)).toBeUndefined();
  });

  it.each([true, false])('the Open Cup review needs the right title receipt, won = %s', won => {
    const { state, home, away, rival, sim, record } = game(won);
    const definition = cupDefinition();
    definition.id = 'au:open-cup';
    definition.stages[0]!.slotIds = [7, 19];
    const { instance } = drawOpenCup({ definition, season: 1, seed: 4, clubIds: ['player', rival], currentSlot: 1 });
    const f = instance.fixtures[0]!;
    f.homeId = rival;
    f.awayId = state.clubId;
    const winner = won ? state.clubId : rival;
    result(f, winner);
    instance.winnerId = winner;
    instance.status = 'completed';
    state.competitions!.instances.push(instance);
    Object.assign(state, finalPhotoPatch(state, fixtureBridge({ instance, fixture: f }), home, away, sim));
    expect(fixturePhoto(state, instance, f)?.kind).toBe('cup');
    expect(reviewPhotos(state, record).cup).toBeUndefined();
    const receipt = { id: 'trophy', outcomeId: 'title', policyId: 'honour', clubId: winner, kind: 'honour' as const,
      title: 'Open Cup', squad: { clubId: winner, clubName: winner, players: [{ id: winner + '0', name: 'B. Jones' }] } };
    state.competitionRewards = [{
      id: 'prize', version: 1, season: 1, status: 'settled', instanceId: instance.id, fixtureId: f.id,
      definitionId: definition.id, definitionName: definition.name, definitionVersion: definition.version,
      stageId: f.stageId, round: f.round, slot: f.slot!, homeId: f.homeId, awayId: f.awayId,
      neutral: true, matchBase: 7500, policies: [], resolution: { kind: 'result', result: f.result! }, receipts: [receipt],
    }];
    expect(reviewPhotos(state, record).cup).toBe(state.finalPhotos![0]);
    receipt.clubId = won ? rival : state.clubId;
    expect(reviewPhotos(state, record).cup).toBeUndefined();
  });

  it('freezes the away strip, number, identity and actual starters once through transfer and review', () => {
    const { state, instance, f, home, away, record, save } = game();
    expect(finalKind(instance, instance.fixtures[0]!)).toBeUndefined();
    expect(reviewPhotos(state, record)).toEqual({});
    const before = structuredClone(state);
    const patch = save();
    expect(state).toEqual(before);
    Object.assign(state, patch);
    const photo = state.finalPhotos![0]!;
    expect(photo).toMatchObject({ kind: 'league', fixtureId: f.id, captainId: 'player0', award: 'cup',
      kit: { jersey: matchKits(home, away).away.jersey } });
    expect(photo.kit.jersey).not.toBe(matchKits(home, away).home.jersey);
    expect(photo.players[0]).toEqual({ id: 'player0', name: 'B. Jones', shirt: 42, heightCm: 186, appearanceKey: 'original0' });
    expect(photo.players).toHaveLength(5);
    expect(save()).toEqual({});
    const original = JSON.stringify(photo);
    state.squad = [];
    state.season++;
    away.roster![0]!.name = 'Transferred';
    away.colors[1] = '#ffffff';
    expect(JSON.stringify(reviewPhotos(state, record).league)).toBe(original);
    expect(reviewPhotos(state, { ...record, premiership: false })).toEqual({});
    state.finalPhotos = [JSON.parse(original), JSON.parse(original)];
    expect(reviewPhotos(state, record)).toEqual({});
    state.finalPhotos = [{ ...photo, players: [] }];
    expect(reviewPhotos(state, record)).toEqual({});
  });

  it('excludes unverified, injured and fouled-out players and never promotes another captain', () => {
    const { away, sim, save } = game();
    const captain = sim.players.find(p => p.playerId === 'player0')!;
    captain.seconds = 8; // he was substituted, but did start
    expect(save().finalPhotos![0]!.captainId).toBe('player0');
    captain.starter = false;
    expect(save().finalPhotos![0]!.captainId).toBeUndefined();
    away.captain = 'missing';
    captain.starter = true;
    sim.events.push({ t: 5, quarter: 1, teamId: 'player', playerId: 'player5', kind: 'foul-out' });
    sim.events.push({ t: 6, quarter: 1, teamId: 'player', playerId: 'player1', kind: 'injury' });
    delete away.roster![2]!.id;
    const photo = save().finalPhotos![0]!;
    expect(photo.captainId).toBeUndefined();
    expect(photo.players.map(p => p.id)).toEqual(['player3', 'player4', 'player0']);
    expect(save().finalPhotos![0]!.award).toBe('cup');
  });

  it('never borrows a rival, a different trophy or a shirt from a damaged saved picture', () => {
    const { state, instance, f, record, save } = game();
    const photo = save().finalPhotos![0]!;
    for (const broken of [{ ...photo, rivalId: 'player' }, { ...photo, captainId: 'player2' },
      { ...photo, kit: { ...photo.kit, jersey: -1 } }, { ...photo, players: [photo.players[0]!, photo.players[0]!] },
      { ...photo, players: [{ ...photo.players[0]!, shirt: 121 }] }, { ...photo, award: 'series' as const }]) {
      state.finalPhotos = [broken];
      expect(fixturePhoto(state, instance, f)).toBeUndefined();
      expect(reviewPhotos(state, record)).toEqual({});
    }
  });

  it('regroups around the tired player and takes one opponent, with no trophy on defeat', () => {
    const { save, sim, rival, record, state } = game(false);
    sim.players.find(p => p.playerId === 'player3')!.seconds = 350;
    Object.assign(state, save());
    const photo = reviewPhotos(state, record).league!;
    expect(photo.players[0]!.id).toBe('player3');
    expect(photo.opponent?.player.id).toBe(rival + '0');
    expect(photo.award).toBeUndefined();
    expect(photo.captainId).toBeUndefined();
    sim.homeScore++;
    delete state.finalPhotos;
    expect(save()).toEqual({});
  });
});
