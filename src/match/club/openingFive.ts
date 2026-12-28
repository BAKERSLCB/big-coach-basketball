// Join the ten actual places at tip-off to the recorded names and captains.
// The match already dressed the twenty, including stand-ins and the clash strip.
import type { TeamSheet } from '../../sim/events';
import type { Side } from '../hoops/court';
import type { HoopsSnapshot } from '../hoops/snapshot';
import type { Hooper } from '../hoops/view/art/hooper/body';
import type { OpeningFives } from '../hoops/view/startingFive';
import type { HoopsSides } from './sheets';

export function openingFives(
  sheets: Record<Side, TeamSheet>, sides: HoopsSides, snap: HoopsSnapshot, cast: readonly Hooper[],
): OpeningFives {
  const team = (side: Side) => ({
    name: sheets[side].name,
    players: snap.players.filter(p => p.side === side).map(p => {
      const { name, num } = snap.men[p.man]!;
      const { entry } = sides.men[p.man]!;
      return {
        name, num, pos: p.pos, fullName: entry?.name ?? name,
        captain: !!entry?.id && entry.id === sheets[side].captain,
        hooper: cast[p.man]!,
      };
    }),
  });
  return { home: team('home'), away: team('away') };
}
