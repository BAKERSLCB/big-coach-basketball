import { describe, expect, it } from 'vitest';
import { createNewGame, type Fixture } from '../../../src/core/state';
import type { MatchEvent } from '../../../src/sim/events';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { firstBasketCandidates, firstBasketNotes, isFirstBasket } from '../../../src/match/club/firstBasket';
import { leagueSlotState } from '../../helpers/leagueSlot';
import { playerBox } from '../../helpers/result';

const game = createNewGame('Riverside', 42);
const clubId = game.clubId;
const f: Fixture = { homeId: clubId, awayId: 'visitors', round: 1 };
const kid = { ...game.squad[5]!, firstBasket: null };
const vet = { ...game.squad[0]!, joinedSeason: 3, injuredWeeks: 0 };
const sheet = { clubId, roster: [vet], bench: [kid] };
const other = { clubId: f.awayId };
const before = { ...game, squad: [kid, vet] };
const field: MatchEvent = { t: 40, quarter: 1, teamId: clubId, kind: 'basket', points: 2, playerId: kid.id,
  assist: { playerId: vet.id } };
const made: HoopsEvent = { kind: 'make', side: 'home', text: 'Made', player: 2, man: 5, tick: 800, points: 2 };
const players = [
  playerBox({ teamId: clubId, playerId: kid.id, name: kid.name, shotsMade: 2, shotsTaken: 2, starter: false }),
  playerBox({ teamId: clubId, playerId: vet.id, name: vet.name, assists: 1, shotsMade: 1, shotsTaken: 2, starter: true }),
];
const watch = firstBasketCandidates(before, f, sheet, other);

describe('a first basket on court and on the back page', () => {
  it('uses the scoring reserve and the actual assist, once across two goals and after settlement', () => {
    const events = [
      { ...field, detail: 'free-throw', points: 1 as const },
      { ...field, playerId: vet.id },
      field,
      { ...field, t: 82, points: 3 as const, assist: { playerId: 'wrong' } },
    ];
    const notes = firstBasketNotes(watch, { events, players });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain(kid.name);
    expect(notes[0]).toContain(vet.name);
    expect(notes[0]).not.toContain('three');
    expect(firstBasketNotes(watch, { events, players })).toEqual(notes);
    const returning = { ...kid, firstBasket: { teamId: 'former', opponentId: 'other', season: 1, round: 2 } };
    const next = firstBasketCandidates({ ...before, squad: [returning, vet] }, f, sheet, other);
    expect(firstBasketNotes(next, { events, players })).toEqual([]);
  });
  it('keeps the same first across injury, a new season and a move', () => {
    const result = { events: [field], players };
    const rejoin = (player: typeof game.squad[number]) => firstBasketCandidates(
      { ...before, squad: [player] }, { ...f, round: 1 }, { clubId, roster: [player] }, other);
    const back = { ...kid, injuredWeeks: 0 };
    expect(firstBasketNotes(rejoin(back), result)).toHaveLength(1);
    const champion = { ...back, firstBasket: { season: 1, round: 7, teamId: clubId, opponentId: other.clubId } };
    expect(firstBasketNotes(rejoin(champion), result)).toEqual([]);
    expect(firstBasketNotes(rejoin({ ...champion, joinedSeason: 3,
      firstBasket: { ...champion.firstBasket, teamId: 'another-club' } }), result)).toEqual([]);
  });

  it('rejects an unrelated sheet, old save, wrong team, miss, free throw and absent box', () => {
    const absent = firstBasketCandidates(before, f, { clubId, roster: [vet] }, other);
    const nobody = firstBasketCandidates(game, f, sheet, other);
    for (const w of [absent, nobody]) expect(firstBasketNotes(w, { events: [field], players })).toEqual([]);
    const events = [{ ...field, teamId: other.clubId }, { ...field, detail: 'free-throw' },
      { ...field, points: 1 as const }, { ...field, playerId: vet.id, player: kid.name }];
    expect(firstBasketNotes(watch, { events, players })).toEqual([]);
    for (const box of [[], [{ ...players[0]!, teamId: other.clubId }], [{ ...players[0]!, shotsMade: 0 }]]) {
      expect(firstBasketNotes(watch, { events: [field], players: box })).toEqual([]);
    }
  });
  it('recognises an opposing junior even when names match, without crediting an unrelated assist', async () => {
    const opponent = { ...kid, id: 'away-junior' };
    const rivals = (await leagueSlotState()).league.clubs;
    const away = { clubId: rivals.find(c => c.id !== clubId)!.id, bench: [opponent] };
    const s = { ...before, league: { ...before.league, clubs: rivals.map(c => c.id === away.clubId ? { ...c, squad: [opponent] } : c) } };
    const eligible = firstBasketCandidates(s, { ...f, awayId: away.clubId }, sheet, away);
    const otherGoal = { ...field, teamId: away.clubId, playerId: opponent.id, detail: 'dunk' };
    const result = { events: [otherGoal, field, otherGoal], players: [
      ...players, playerBox({ teamId: away.clubId, playerId: opponent.id, name: opponent.name, shotsMade: 2, shotsTaken: 2 }),
    ] };
    const notes = firstBasketNotes(eligible, result);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain('dunk');
    expect(notes[0]).not.toContain(vet.name);
    expect(notes[1]).toContain(vet.name);
    expect(firstBasketNotes(firstBasketCandidates(s, f, away, sheet), result)).toEqual([]);
  });
  it('uses the same eligibility as the saved record for trials, the Series and the Cup', () => {
    const read = (fixture: Fixture) => firstBasketNotes(firstBasketCandidates(before, fixture, sheet, other), {
      events: [{ ...field, points: 3 }], players });
    expect(read({ ...f, stageId: 'trial' })).toEqual([]);
    expect(read({ ...f, round: 0 })).toEqual([]);
    expect(read({ ...f, stageId: 'series' })).toEqual([]);
    expect(read({ ...f, stageId: 'cup' })[0]).toContain('three');
  });
  it('matches the real man after a change of slots and suppresses a second basket on resume', () => {
    const free: HoopsEvent = { ...made, tick: 300, points: 1, free: { n: 1, of: 2 } };
    const history = [free, { ...made, tick: 400, man: 1 }, { ...made, tick: 600, kind: 'miss' as const }, made];
    const first = (goal: HoopsEvent, resume = 0, id = kid.id) => isFirstBasket(watch, clubId, id, goal, [...history, goal], resume);
    expect(first(free)).toBe(false);
    expect(first(made, 799)).toBe(true);
    expect(first(made, 800)).toBe(false);
    expect(first(made, 999)).toBe(false);
    expect(first(made, 0, vet.id)).toBe(false);
    expect(first({ ...made, tick: 801, player: 4 })).toBe(false);
    expect(isFirstBasket(watch, clubId, kid.id, made, [{ ...made, tick: 750, fouled: true }, made], 0)).toBe(false);
  });
});
