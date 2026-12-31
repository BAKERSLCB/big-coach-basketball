import { afterEach, expect, it, vi } from 'vitest';
import { sheetFigure } from '../../../src/art/playerFigure';
import { Runner } from '../../../src/match/core/engine';
import { matchKits } from '../../../src/match/club/kits';
import { clubFactory, clubResult, runMatch } from '../../../src/match/club/match';
import { openingFives } from '../../../src/match/club/openingFive';
import { hoopsSides, teamSheetFromSquad } from '../../../src/match/club/sheets';
import { scoutReport } from '../../../src/match/hoops/insight/scout';
import { dressSides } from '../../../src/match/hoops/view/art/look';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { ScoutCard } from '../../../src/match/hoops/view/scoutCard';
import { Stage } from '../../../src/match/hoops/view/stage';
import { introducePlayers, introPose, StartingFive } from '../../../src/match/hoops/view/startingFive';
import { autoPick, resolveLineup } from '../../../src/systems/lineup';
import { leagueSlotState } from '../../helpers/leagueSlot';
import { stubDocument, type StubNode } from '../../ui/stubDom';

afterEach(() => { vi.unstubAllGlobals(); dressSides(); });

async function opening(short = false) {
  const { squad, league } = await leagueSlotState();
  const colours: [string, string] = ['#30172c', '#fff2bd'];
  const rival = league.clubs.find(c => c.squad)!;
  const home = teamSheetFromSquad(rival.squad!, rival.id, rival.name, colours, resolveLineup(autoPick(rival.squad!), rival.squad!));
  const choice = autoPick(squad);
  const injured = squad.find(p => p.id === choice.starters[1])!;
  injured.injuredWeeks = 3;
  const centre = squad.find(p => p.id === choice.starters[4])!;
  centre.name = 'Teo McVeryLong-Surname';
  choice.starters[4] = choice.starters[0]!;
  choice.starters[0] = choice.captain = centre.id;
  if (short) for (const p of squad) if (!choice.starters.includes(p.id)) p.injuredWeeks = 3;
  const picked = resolveLineup(choice, squad);
  const away = teamSheetFromSquad(squad, 'player', 'Visitors', colours, picked);
  // Give both point guards a 42. A captain listed on the bench must not be labelled.
  for (const team of [home, away]) {
    const all = [...team.roster!, ...team.bench ?? []];
    all.forEach((p, i) => { p.shirt = i + 1; });
    team.roster!.find(p => p.position === 'PG')!.shirt = 42;
  }
  home.captain = home.bench![0]!.id!;
  const kits = matchKits(home, away);
  dressSides(kits);
  const sides = hoopsSides(home, away);
  const runner = new Runner(clubFactory(sides), 7);
  const stage = new Stage(runner.cur, m => sheetFigure(sides.men[m.id]!.entry, m.rosterKey));
  const teams = openingFives({ home, away }, sides, runner.cur, stage.men);
  return { home, away, teams, runner, stage, sides, kits, injured, picked, centre };
}

it('uses the opening ten, including an injury replacement, the changed captain playing out of position and the clash strip', async () => {
  const { teams, runner, stage, kits, injured, centre, picked, away } = await opening();
  expect(centre.position).toBe('C');
  expect(teams.away.players[0]).toMatchObject({ name: 'McVeryLong-Surname', fullName: centre.name, captain: true, pos: 'PG', num: 42 });
  expect(teams.away.players[1]!.fullName).toBe(picked.fills[0]!.player.name);
  const omitted = [injured.name, ...away.bench!.map(p => p.name)];
  expect(teams.away.players.every(p => !omitted.includes(p.fullName))).toBe(true);
  expect(teams.home.players.some(p => p.captain)).toBe(false);
  expect(teams.home.players[0]!.num).toBe(42);
  expect(kits.home.jersey).not.toBe(kits.away.jersey);
  for (const side of ['home', 'away'] as const) {
    const five = teams[side].players;
    expect(five).toHaveLength(5);
    for (const p of runner.cur.players.filter(p => p.side === side)) {
      const starter = five[p.slot]!;
      expect([starter.name, starter.pos, starter.num]).toEqual([p.name, p.pos, p.num]);
      expect(starter.hooper).toBe(stage.men[p.man]);
      expect(starter.hooper.strip.kit.jersey).toBe(kits[side].jersey);
    }
  }
});

it('keeps the actual emergency stand-in and cannot mistake a missing ID for the captain', async () => {
  const { teams, runner } = await opening(true);
  const fill = runner.cur.players.find(p => p.side === 'away' && p.name === 'Club Volunteer')!;
  expect(teams.away.players[fill.slot]).toMatchObject({ fullName: fill.name, num: fill.num, pos: fill.pos, captain: false });
});

it('presents one ball and a mix of gestures, settling on the same stills as reduced motion', async () => {
  const { teams } = await opening();
  for (const team of Object.values(teams)) {
    const players = introducePlayers(team.players);
    const pose = (ms: number) => players.map((p, i) => introPose(p, ms - i * 600));
    for (let ms = 0; ms <= 3000; ms += 50) expect(pose(ms).filter(holding)).toHaveLength(1);
    expect(pose(3000)).toEqual(pose(Infinity));
    expect(new Set(pose(Infinity).map(p => p.signal?.kind ?? p.anim)).size).toBe(5);
    players.forEach((p, i) => expect(pose(i * 600 + 280)[i]).not.toEqual(introPose(p, -1)));
  }
});

it('lists full identities to readers, swaps sides inside the scout report and lets one tap start at once', async () => {
  stubDocument();
  const { teams, runner, sides, home, away, centre } = await opening();
  const root = document.body as unknown as StubNode;
  const scout = new ScoutCard(home.name, scoutReport(sides.away, sides.home), () => runner.play());
  const change = 'Lineup: A volunteer fills in at shooting guard.';
  scout.occasion({ when: 'Week 5', what: 'Local League · round 3', final: false });
  scout.introduce(new StartingFive(teams, 'away', change));
  scout.sync(runner);
  const card = root.querySelector('.ht-card')!;
  // Beside the club's name, and still there with their five up.
  expect(card.querySelector('.hf-top')!.textContent).toContain('Week 5Local League · round 3');
  expect(root.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  expect(card.textContent).toContain('Scout report');
  expect(card.textContent).toContain(change);
  expect(card.querySelectorAll('[role="listitem"]')).toHaveLength(5);
  expect(card.querySelector('[role="listitem"]')!.getAttribute('aria-label')).toBe(`#42 ${centre.name}, point guard, captain`);
  const swap = card.querySelector('[data-switch-five]')!;
  expect(swap.getAttribute('aria-label')).toContain(home.name);
  swap.click();
  expect(card.querySelector('[role="listitem"]')!.getAttribute('aria-label')).toContain(teams.home.players[0]!.fullName);
  expect(swap.getAttribute('aria-label')).toContain(away.name);
  expect(card.querySelector('.hf-change')!.hidden).toBe(true);
  swap.click();
  expect(card.querySelector('.hf-change')!.hidden).toBe(false);
  expect(runner.tick).toBe(0);
  card.querySelector('[data-tip-off]')!.click();
  expect(runner.playing).toBe(true);
  scout.sync(runner);
  expect(card.hidden).toBe(true);
  expect(root.querySelector('[data-starting-five]')).toBeNull();
  runner.pause();
  scout.sync(runner);
  expect(card.hidden).toBe(true);
  scout.destroy();
  expect(root.querySelector('.ht-card')).toBeNull();
  runner.seek(Infinity);
  const firstSub = runner.history.find(e => e.kind === 'substitution')!;
  const sixth = sides.men[firstSub.man!]!.entry!;
  expect((firstSub.side === 'home' ? home : away).bench).toContain(sixth);
  expect(teams[firstSub.side].players.map(p => p.fullName)).not.toContain(sixth.name);
  expect(clubResult(home, away, sides, { seed: 7 }, runner.history, runner.cur)).toEqual(runMatch(home, away, { seed: 7 }));
});

it('holds a useful still at reduced motion, without starting a new show when swapping sides', async () => {
  stubDocument();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { teams, sides, runner } = await opening();
  const root = document.body as unknown as StubNode;
  const scout = new ScoutCard(teams.home.name, scoutReport(sides.away, sides.home), () => runner.play());
  scout.introduce(new StartingFive(teams, 'away'));
  scout.sync(runner);
  for (const side of ['away', 'home'] as const) {
    expect(root.querySelectorAll('[data-called]')).toHaveLength(0);
    expect(root.querySelector('[role="list"]')!.getAttribute('aria-label')).toContain(teams[side].name);
    expect(root.querySelectorAll('canvas')).toHaveLength(5);
    root.querySelector('[data-switch-five]')!.click();
  }
  root.querySelectorAll('button').find(b => b.textContent === 'View court')!.click();
  expect(root.querySelector('.ht-card')!.hidden).toBe(true);
  expect(runner.playing).toBe(false);
  expect(root.querySelector('[data-starting-five]')).toBeNull();
});
