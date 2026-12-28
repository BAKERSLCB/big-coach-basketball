import { describe, expect, it } from 'vitest';
import { migrateState } from '../../../src/core/save';
import { getState, loadState, type Player } from '../../../src/core/state';
import { drillPlayerAppearance } from '../../../src/art/drillPlayer';
import { Runner } from '../../../src/match/core/engine';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import { Stage } from '../../../src/match/hoops/view/stage';
import { makeRng } from '../../../src/utils/rng';
import { rolloverRivals } from '../../../src/systems/rivals';
import { numberSquad } from '../../../src/data/shirts';
import { autoPick, resolveLineup } from '../../../src/systems/lineup';
import { rivalSheet } from '../../../src/systems/rivalRound';
import { transferBetweenClubs } from '../../../src/systems/playerTransfers';
import { hoopsSides, teamSheetFromSquad, teamSheetFromRival } from '../../../src/match/club/sheets';
import { runMatch } from '../../../src/match/club/match';
import { leagueSlotState } from '../../helpers/leagueSlot';
import { careerFixture } from '../../helpers/playerCareer';

function sheet(squad: Player[], id = 'player') {
  return teamSheetFromSquad(squad, id, id, ['#112233', '#efffff'], resolveLineup(autoPick(squad), squad));
}

describe('a player keeps his club shirt (#199)', () => {
  it('keeps every selection home and away against all 23 opponents, with a reorder and an injury replacement', async () => {
    const state = await leagueSlotState();
    const us = sheet(state.squad);
    const shirts = new Map(hoopsSides(us, us).men.slice(0, 10).map(m => [m.entry!.id, m.sheet.num]));
    const rest = state.league.clubs.filter(c => c.id !== state.clubId);
    expect(rest).toHaveLength(23);
    const reordered = { ...us, roster: [...us.roster!].reverse().map((m, i) => ({ ...m, position: us.roster![i]!.position })) };
    const covered = sheet(state.squad.map(p => p.id === us.roster![0]!.id ? { ...p, injuredWeeks: 2 } : p));
    expect(covered.roster!.map(p => p.id)).not.toContain(us.roster![0]!.id);
    for (const team of [us, reordered, covered]) for (const club of rest) {
      const them = rivalSheet(club);
      for (const [home, away] of [[team, them], [them, team]] as const) {
        const fixture = hoopsSides(home, away);
        for (const side of ['home', 'away'] as const) {
          const men = fixture.men.filter(m => m.side === side);
          expect(new Set(men.map(m => m.sheet.num)).size).toBe(10);
          for (const m of men) if (shirts.has(m.entry?.id)) expect(m.sheet.num).toBe(shirts.get(m.entry!.id));
        }
      }
    }
  });
  it('also gives a generated fixture opponent the same shirt as host and visitor', async () => {
    const s = await leagueSlotState();
    const host = sheet(s.squad);
    const them = teamSheetFromRival(s.league.clubs.find(c => c.squad)!);
    const a = hoopsSides(host, them).men.slice(10);
    const b = hoopsSides(them, host).men.slice(0, 10);
    expect(a.map(m => m.sheet.num)).toEqual(b.map(m => m.sheet.num));
  });
  it('fills missing shirts on older careers once without changing the input or reassigning after a release', async () => {
    const old = await leagueSlotState();
    for (const p of [...old.squad, ...old.league.clubs.flatMap(c => c.squad ?? [])]) delete p.shirt;
    const read = migrateState(old);
    if (!read.ok) throw Error(read.message);
    expect(read.state).toEqual(old);
    loadState(read.state);
    const installed = getState();
    expect(old.squad.every(p => p.shirt === undefined)).toBe(true);
    for (const squad of [installed.squad, ...installed.league.clubs.map(c => c.squad ?? [])]) {
      expect(squad.every(p => p.shirt && p.shirt >= 1 && p.shirt <= 55)).toBe(true);
      expect(new Set(squad.map(p => p.shirt)).size).toBe(squad.length);
    }
    const again = migrateState(JSON.parse(JSON.stringify(installed)));
    if (!again.ok) throw Error(again.message);
    loadState(again.state);
    expect(getState()).toBe(again.state);
    expect(getState()).toEqual(installed);
    const active = installed.squad.slice(1);
    const team = sheet(active);
    for (const m of hoopsSides(team, team).men) {
      if (m.entry) expect(m.sheet.num).toBe(active.find(p => p.id === m.entry!.id)!.shirt);
    }
  });
  it('retains a free number on transfer and only moves the newcomer on collision', () => {
    for (const desired of [2, 42]) {
      const s = structuredClone(careerFixture());
      const seller = s.league.clubs.find(c => c.squad)!;
      seller.squad = seller.squad!.map((p, i) => ({ ...p, shirt: i ? 15 + i : desired, deal: { salary: 1000, startSeason: 1, endSeason: 3 } }));
      s.squad = s.squad.map((p, i) => ({ ...p, shirt: i + 1, deal: { salary: 1000, startSeason: 1, endSeason: 3 } }));
      s.money = 1_000_000;
      const r = transferBetweenClubs(s, seller.id, s.clubId, seller.squad[0]!.id, 1234);
      if (!r.ok) throw Error(r.message);
      expect(r.state.squad.slice(0, -1).map(p => p.shirt)).toEqual(s.squad.map(p => p.shirt));
      const incoming = r.state.squad[r.state.squad.length - 1]!;
      expect(incoming.shirt).toBe(desired === 42 ? 42 : s.squad.length + 1);
      expect(drillPlayerAppearance(incoming.id, incoming).number).toBe(incoming.shirt);
    }
  });
  it('a released number is free again, even for a returning player', async () => {
    const s = await leagueSlotState();
    const [left, ...kept] = s.squad;
    const shirt = left!.shirt!;
    expect(shirt).toBeGreaterThan(0);
    const other = { ...left!, id: 'visitor' };
    const back = numberSquad([...kept, other, left!]);
    expect(back.find(p => p.id === other.id)!.shirt).toBe(shirt);
    expect(back.find(p => p.id === left!.id)!.shirt).not.toBe(shirt);
    expect(numberSquad([...kept, left!]).find(p => p.id === left!.id)!.shirt).toBe(shirt);
    const stripped = kept.map(({ shirt: _unused, ...player }) => player);
    expect(numberSquad(stripped)).toEqual(numberSquad([...stripped].reverse()).reverse());
  });
  it('only the admission needs a new shirt at season two', async () => {
    const s = await leagueSlotState();
    const clubs = s.league.clubs.filter(c => c.squad);
    const next = rolloverRivals(clubs, makeRng(20), s.clubId, 2, s.freeAgents);
    for (const c of next.clubs) {
      const shirts = c.squad!.map(p => p.shirt);
      expect(shirts.every(Boolean)).toBe(true);
      expect(new Set(shirts).size).toBe(shirts.length);
      const before = clubs.find(k => k.id === c.id)!.squad!;
      for (const p of c.squad!) {
        const kept = before.find(k => k.id === p.id);
        if (kept) expect(p.shirt).toBe(kept.shirt);
      }
    }
  });
  it('leaves an injured player’s shirt on the rack when a volunteer fills in', async () => {
    const state = await leagueSlotState();
    const squad = state.squad.map((p, i) => i >= 8 ? { ...p, injuredWeeks: 1 } : p);
    const ours = sheet(squad), theirs = rivalSheet({ ...state.league.clubs[0]!, squad });
    for (const team of [ours, theirs]) {
      const { men } = hoopsSides(team, team);
      const reserved = new Set(squad.map(p => p.shirt));
      const vols = men.filter(m => !m.entry && m.side === 'home');
      expect(vols.length).toBeGreaterThan(0);
      for (const m of vols) expect(reserved.has(m.sheet.num)).toBe(false);
      expect(new Set(men.slice(0, 10).map(m => m.sheet.num)).size).toBe(10);
    }
  });
  it('preserves the legacy draw on a saved sheet and the height of every volunteer', async () => {
    const s = await leagueSlotState();
    const team = { ...sheet(s.squad), bench: [] };
    const strip = { ...team, roster: team.roster!.map(({ shirt: _shirt, ...p }) => p) };
    const past = hoopsSides(strip, strip);
    expect(new Set(past.men.map(m => m.sheet.num)).size).toBe(20);
    expect(hoopsSides(team, team).men.map(m => m.sheet.heightCm)).toEqual(past.men.map(m => m.sheet.heightCm));
  });
  it('keeps club shirts on screen either side of a substitution after resuming', async () => {
    const s = await leagueSlotState();
    const club = s.league.clubs.find(c => c.squad)!;
    const saved = JSON.stringify([sheet(s.squad), sheet(club.squad!, club.id)]);
    const [a, b] = JSON.parse(saved);
    const { home, away, men } = hoopsSides(a, b);
    const runner = new Runner(hoopsFactory(home, away), 7);
    const stage = new Stage(runner.cur);
    while (!runner.finished && !runner.cur.events.some(e => e.kind === 'substitution')) runner.step();
    expect(runner.finished).toBe(false);
    const at = runner.tick;
    for (const tick of [at + 3, at - 1, at, 0, at + 3]) {
      runner.seek(tick);
      stage.update(runner.prev, runner.cur, 1, 0, true, runner.history);
      for (const [i, p] of runner.cur.players.entries()) {
        const shirt = men[p.man]!.entry!.shirt;
        expect([p.num, stage.bodies[i]!.hooper.number]).toEqual([shirt, shirt]);
      }
    }
  });
  it('reports two opposing sevens under their own team and player without changing play', async () => {
    const s = await leagueSlotState(), rival = s.league.clubs.find(c => c.squad)!;
    const home = sheet(s.squad), away = sheet(rival.squad!, rival.id);
    const before = runMatch(home, away, { seed: 7 });
    for (const team of [home, away]) [...team.roster!, ...team.bench!].forEach((m, i) => { m.shirt = i + 7; });
    const after = runMatch(home, away, { seed: 7 });
    const sevens = after.players.filter(m => m.num === 7);
    expect(sevens.map(p => [p.teamId, p.playerId])).toEqual([home, away].map(t => [t.clubId, t.roster![0]!.id]));
    const stats = (game: typeof before) => game.players.map(({ num: _shirt, ...p }) => p);
    expect(stats(after)).toEqual(stats(before));
    expect(after.periods).toEqual(before.periods);
    expect(after.shots).toEqual(before.shots);
    expect(after.injuries).toEqual(before.injuries);
  });
});
