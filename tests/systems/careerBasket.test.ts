import { describe, expect, it } from 'vitest';
import { createNewGame, type Fixture, type Player } from '../../src/core/state';
import { migrateState } from '../../src/core/save';
import { applyMatchStats } from '../../src/systems/stats';
import { generateProspects } from '../../src/systems/youth';
import { makeRng } from '../../src/utils/rng';
import { playerBox } from '../helpers/result';
import { leagueSlotState } from '../helpers/leagueSlot';
import { admitRecruitIntake, archiveRetirees } from '../../src/systems/playerCareer';
import { careerFixture } from '../helpers/playerCareer';
import { transferBetweenClubs } from '../../src/systems/playerTransfers';
import { applyQuickBoxes } from '../../src/systems/rivalRound';

const league: Fixture = { round: 1, homeId: 'player', awayId: 'rival' };
const cup: Fixture = { ...league, id: 'cup-s2-7', competitionId: 'open-s2', stageId: 'cup', round: 2, slot: 4 };
const kid = () => generateProspects(makeRng(17), 2)[0]!;
const score = (p: Player, f: Fixture, season: number, goals = 1, frees = 0, teamId = 'player') =>
  applyMatchStats([p], [playerBox({ teamId, playerId: p.id, name: p.name, starter: false, shotsTaken: 2,
    shotsMade: goals, freeMade: frees, freeTaken: frees, points: goals * 2 + frees })], { clubId: teamId, bench: [p] }, season, f)[0]!;

describe('the first verified official field goal (#121, #234)', () => {
  it('starts with a real Academy intake, including fixed-catalogue careers', async () => {
    const s = await leagueSlotState();
    const admitted = admitRecruitIntake(s, [{ player: kid(), cohort: { kind: 'academy', level: 2 } }])!;
    expect(admitted.players[0]!.firstBasket).toBeNull();
    expect(s.squad.some(p => p.firstBasket !== undefined)).toBe(false);
  });
  it('counts trials in normal statistics but reserves the career moment for a field goal', () => {
    const oldTrial = score(kid(), { ...league, round: 0 }, 1);
    const trial = score(oldTrial, { ...league, stageId: 'trial' }, 1);
    const miss = score(trial, league, 1, 0);
    const frees = score(miss, league, 1, 0, 2);
    expect(frees.firstBasket).toBeNull();
    expect(frees.career).toMatchObject({ games: 4, points: 6 });
    const made = score(frees, cup, 2, 2);
    expect(made.firstBasket).toEqual({ season: 2, round: 2, teamId: 'player', opponentId: 'rival',
      competitionId: 'open-s2', fixtureId: 'cup-s2-7' });
    const transferred = score(JSON.parse(JSON.stringify(made)), league, 3, 1, 0, 'rival');
    expect(transferred.firstBasket).toEqual(made.firstBasket);
    expect(transferred.seasonStats).toMatchObject({ season: 3, points: 2, games: 1 });
    expect(frees.firstBasket).toBeNull();
  });
  it('saves the first for the league after a scoring preseason Champions Series', () => {
    const series = score(kid(), { ...league, slot: 1, stageId: 'series' }, 2);
    expect(series.firstBasket).toBeNull();
    expect(series.career).toMatchObject({ games: 1, points: 2 });
    const made = score(series, { ...league, slot: 5, stageId: 'regular', id: 'l1', competitionId: 'premier' }, 2);
    expect(made.firstBasket).toMatchObject({ fixtureId: 'l1', season: 2 });
    expect(score(kid(), { ...league, stageId: 'finals' }, 2).firstBasket).toMatchObject({ season: 2 });
    expect(score(kid(), { ...league, stageId: 'exhibition' }, 2).firstBasket).toBeNull();
  });
  it('never infers a debut from age, new club, old career or a blank season', () => {
    const { firstBasket: _unknown, ...old } = kid();
    expect(score({ ...old, junior: true }, league, 1).firstBasket).toBeUndefined();
    const veteran = { ...createNewGame('Visitors', 7).squad[0]!, age: 32, joinedSeason: 4 };
    expect(score(veteran, league, 4).firstBasket).toBeUndefined();
    expect(score(kid(), { ...league, homeId: 'elsewhere' }, 1).firstBasket).toBeNull();
  });
  it('uses both IDs, including a scoring reserve with less than a second on the floor', () => {
    const scorer = kid();
    const spare = { ...scorer, id: 'other' };
    const pts = playerBox({ teamId: 'rival', playerId: scorer.id, name: scorer.name, starter: false, shotsMade: 1, shotsTaken: 1, threesMade: 1, points: 3, seconds: 0 });
    const sheet = { clubId: 'rival', roster: [spare], bench: [scorer] };
    const [a, b] = applyMatchStats([spare, scorer], [pts, { ...pts, playerId: spare.id, teamId: 'player' }], sheet, 1, league);
    expect(a!.firstBasket).toBeNull();
    expect(b!.firstBasket).toEqual({ season: 1, round: 1, teamId: 'rival', opponentId: 'player' });
    expect(b!.career).toEqual(scorer.career);
  });
  it('includes rival quick boxes so a later signing cannot earn the same first', async () => {
    const s = await leagueSlotState();
    const [a, b] = s.league.clubs.filter(c => c.squad);
    for (const p of a!.squad!) p.firstBasket = null;
    const f = { ...league, homeId: a!.id, awayId: b!.id };
    const played = applyQuickBoxes(s, [{ fixture: f, score: { homeScore: 82, awayScore: 59 }, home: a!, away: b! }]);
    const home = played.league.clubs.find(c => c.id === a!.id)!.squad!;
    const made = home.filter(p => p.firstBasket);
    expect(made.length).toBeGreaterThan(1);
    for (const p of home) expect(Boolean(p.firstBasket)).toBe((p.seasonStats?.floor?.[3] ?? 0) > 0);
    expect(a!.squad!.every(p => p.firstBasket === null)).toBe(true);
  });
  it('keeps the original opponent on a real transfer to that opponent and in the retirement archive', () => {
    const s = structuredClone(careerFixture());
    const seller = s.league.clubs.find(c => c.squad)!;
    const p = seller.squad![0]!;
    const f = { ...league, awayId: seller.id };
    seller.squad![0] = { ...score({ ...p, firstBasket: null }, f, 1, 1, 0, seller.id),
      deal: { salary: 1000, startSeason: 1, endSeason: 3 } };
    s.squad = s.squad.map(x => ({ ...x, deal: { salary: 1000, startSeason: 1, endSeason: 3 } }));
    s.money = 1_000_000;
    const moved = transferBetweenClubs(s, seller.id, s.clubId, p.id, 1234);
    if (!moved.ok) throw Error(moved.message);
    const signed = moved.state.squad.find(k => k.id === p.id)!;
    expect(signed.firstBasket).toEqual({ teamId: seller.id, opponentId: s.clubId, season: 1, round: 1 });
    const gone = { ...moved.state, squad: moved.state.squad.filter(k => k !== signed) };
    const archived = archiveRetirees(gone, [signed], s);
    expect(archived.playerPopulation.retired.find(k => k.id === p.id)!.firstBasket).toEqual(signed.firstBasket);
  });
  it('keeps the original receipt across a save and rejects impossible records', async () => {
    const s = await leagueSlotState();
    const p = s.squad[0]!, visitor = s.league.clubs.find(c => c.squad)!;
    p.firstBasket = { season: 1, round: 1, teamId: s.clubId, opponentId: visitor.id };
    const saved = migrateState(JSON.parse(JSON.stringify(s)));
    if (!saved.ok) throw Error(saved.message);
    expect(saved.state.squad[0]!.firstBasket).toEqual(p.firstBasket);
    p.firstBasket.season = 0;
    expect(migrateState(s).ok).toBe(false);
  });
});
