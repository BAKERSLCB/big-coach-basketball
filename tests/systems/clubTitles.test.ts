// The real closing save has three finals, a Cup, a minor premier and trial winners.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateState } from '../../src/core/save';
import { buildNewGameState, type GameState } from '../../src/core/state';
import { buildChampionsSeries } from '../../src/data/championsSeries';
import { fixtureBridge } from '../../src/systems/competitionCalendar';
import { homeEdge, matchVenue } from '../../src/systems/homeCourt';

function closed(): GameState {
  const save = migrateState(JSON.parse(readFileSync(new URL('../fixtures/saves/league-career/next-season-choice.json', import.meta.url), 'utf8')));
  if (!save.ok) throw Error(save.message);
  return save.state;
}
const game = (homeId: string) => ({ round: 1, homeId, awayId: homeId === 'player' ? 'rival-scorpions' : 'player' });
const identity = (state: GameState, id = 'player') => matchVenue(state, game(id)).identity!;

describe('whose floor and whose banners', () => {
  it('keeps the badge on a rename and changes ends on a swap, even with identical colours', () => {
    const s = closed();
    const host = s.league.clubs.find(c => c.id === s.clubId)!;
    const rival = s.league.clubs.find(c => c.id === 'rival-scorpions')!;
    rival.colors = host.colors;
    const before = identity(s);
    expect(before).toBeDefined();
    s.clubName = 'A Long Long Name Athletic';
    rival.name = 'Another Long Name Athletic';
    const there = identity(s, rival.id);
    expect(there.home).toEqual({ ...before.away, name: rival.name });
    expect(there.away).toEqual({ ...before.home, name: s.clubName });
    expect(there.home.jersey).toBe(there.away.jersey);
    expect(there.home.trim).toBe(there.away.trim);
    expect(there.home.motif).toBe('blowflies');
    expect(there.away.motif).toBe('player');
  });

  it('wears the saved home trim when the designer has changed the kit, even away', () => {
    const s = closed();
    s.kit = { trim: '#549c79', pattern: 'v', alt: { jersey: '#605abc', trim: '#bbbbbb', pattern: 'v' } };
    expect(identity(s, 'rival-reapers').away.trim).toBe(0x549c79);
  });

  it('uses each actual final once, ignoring exhibitions, minor premiers and the losing finalist', () => {
    const s = closed();
    const bytes = JSON.stringify(s);
    const awards = s.league.clubs.flatMap(c => identity(s, c.id).titles.map(t => [c.id, t.season, t.name])).sort();
    expect(awards).toEqual([
      ['rival-au-timberjacks', 1, 'Championship'], ['rival-brumbies', 1, 'Open Cup'],
      ['rival-reapers', 1, 'Premier League'], ['rival-scorpions', 1, 'Local League'],
    ]);
    expect(JSON.stringify(s)).toBe(bytes);
  });

  it('a new club, an old undated history and an unknown host have no title', () => {
    const s = buildNewGameState('Rookies', 229);
    expect(identity(s).titles).toEqual([]);
    s.history = [{ season: 1, premiership: true, ladderPosition: 1 }];
    expect(identity(s).titles).toEqual([]);
    expect(identity(s, 'unknown')).toMatchObject({ home: { motif: 'plain' }, titles: [] });
  });

  it('retains the dated title of the league actually won after promotion and the pruning of old fixtures', () => {
    const s = closed();
    const league = s.history[0]!.league!;
    const winner = league.championId!;
    s.season = 3;
    s.competitions!.instances = [];
    s.competitions!.world!.divisions[1]!.instanceId = 'unrelated';
    expect(identity(s, winner).titles).toMatchObject([{ season: 1, name: 'Local League', source: league.final!.fixtureId }]);
    expect(identity(s, 'rival-brumbies').titles).toMatchObject([{ season: 1, name: 'Open Cup' }]);
    expect(identity(s, 'rival-reapers').titles).toEqual([]);
    league.final!.result.winnerId = league.final!.homeId;
    expect(identity(s, winner).titles).toEqual([]);
  });

  it('a Cup needs a settled honour for that winner, not a receipt for money or an unverified promise', () => {
    const s = closed();
    for (const record of s.competitionRewards) if (record.status === 'settled') {
      record.receipts = record.receipts.filter(r => r.kind !== 'honour');
    }
    expect(identity(s, 'rival-brumbies').titles).toEqual([]);
  });

  it('keeps an actual Classic win and the winner of an archived best-of-three', () => {
    const s = closed();
    const rivalId = 'rival-diggers';
    const men = s.squad.slice(0, 4).map(({ id, name }) => ({ id, name, xp: 30, hurt: 0 }));
    s.classics = [{ season: 1, choice: 'entered', style: 'fast', place: 1, men,
      games: s.league.clubs.filter(c => c.id !== s.clubId).slice(0, 3).map(c => ({ rivalId: c.id, rivalName: c.name, us: 21, them: 13 })) }];
    const series = { rivalId, wins: 1, losses: 2 };
    s.history[0]!.league!.championsSeries = series;
    expect(identity(s).titles.map(t => t.name)).toEqual(['Concrete Classic']);
    expect(identity(s, rivalId).titles.map(t => t.name)).toEqual(['Champions Series']);
    series.losses = 1;
    men.pop();
    expect(identity(s).titles).toEqual([]);
    s.classics[0] = { choice: 'home', season: 1 };
    expect(identity(s, rivalId).titles).toEqual([]);
    expect(identity(s).titles).toEqual([]);
  });

  it('waits for a clinch in a current Series and keeps one entry after the archive appears', () => {
    const s = closed();
    const rivalId = 'rival-diggers';
    const premier = s.competitions!.instances.find(i => i.definition.name === 'Premier League')!;
    const series = buildChampionsSeries(premier, s.clubId, rivalId, false);
    s.competitions!.instances.push(series);
    series.status = 'completed';
    series.winnerId = s.clubId;
    for (const f of series.fixtures) f.status = 'cancelled';
    for (const f of series.fixtures.slice(0, 2)) {
      expect(identity(s).titles).toEqual([]);
      f.status = 'completed';
      f.result = { winnerId: s.clubId, homeScore: f.homeId === s.clubId ? 52 : 46, awayScore: f.awayId === s.clubId ? 52 : 46, decider: 'score' };
    }
    expect(identity(s).titles.map(t => t.name)).toEqual(['Champions Series']);
    s.history[0]!.league!.championsSeries = { rivalId, wins: 2, losses: 0 };
    expect(identity(s).titles.map(t => t.name)).toEqual(['Champions Series']);
    expect(identity(s, rivalId).titles).toEqual([]);
  });

  it('does not give a neutral final to its nominal home club', () => {
    const s = closed();
    const cup = s.competitions!.instances.find(i => i.definition.name === 'Open Cup')!;
    const f = fixtureBridge({ instance: cup, fixture: cup.fixtures.find(f => f.neutral)! });
    const venue = matchVenue(s, f);
    expect(homeEdge(s, f)).toBe(0);
    expect(venue.neutral).toBe(true);
    expect(venue.identity?.titles).toEqual([]);
    expect(venue.identity!.home.name).toBe(s.league.clubs.find(c => c.id === f.homeId)!.name);
  });
});
