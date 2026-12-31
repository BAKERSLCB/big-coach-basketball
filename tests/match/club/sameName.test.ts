// Two men on the floor with one surname are told apart, whichever sides they are on.
import { expect, it } from 'vitest';
import { hoopsSides, teamSheetFromSquad } from '../../../src/match/club/sheets';
import { autoPick, resolveLineup } from '../../../src/systems/lineup';
import { leagueSlotState } from '../../helpers/leagueSlot';

it('uses an initial for two of a name, and the whole name when that is the same too', async () => {
  const { squad, league } = await leagueSlotState();
  const rival = league.clubs.find(c => c.squad)!.squad!;
  const sheet = (men: typeof squad, id: string) => teamSheetFromSquad(men, id, id, ['#30172c', '#fff2bd'], resolveLineup(autoPick(men), men));
  const call = (names: Record<number, string>) => {
    const [home, away] = [sheet(squad, 'player'), sheet(rival, 'rival')];
    const starters = [...home.roster!, ...away.roster!];
    starters.forEach((man, i) => { man.name = names[i] ?? `Man Plain${i}`; });
    const sides = hoopsSides(home, away);
    // The floor and the bench read the same sheets the match does.
    expect(sides.men.slice(0, 10).map(m => m.sheet.name)).toEqual([...sides.home.players, ...sides.home.bench].map(p => p.name));
    return (i: number) => sides.men.find(m => m.entry === starters[i])!.sheet.name;
  };
  const apart = call({ 0: 'Tane Bootle', 7: 'Ollie Bootle', 1: 'Sam Radbourne', 6: 'Sid Radbourne' });
  expect([0, 7, 1, 6, 2].map(apart)).toEqual(['T. Bootle', 'O. Bootle', 'Sam Radbourne', 'Sid Radbourne', 'Plain2']);
});
