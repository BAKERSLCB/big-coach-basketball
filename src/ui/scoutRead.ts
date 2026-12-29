// src/ui/scoutRead.ts — what the club knows of a rival before the match: how it plays, once the
// Film Room or a meeting has shown it (#90); what the Film Room has on them, which is its part of the
// scout report the match shows before the tip (hoops/insight/scout.ts); and what the Analyst adds, the matchup and
// who should guard their star (docs/specs/basketball-staff.md). All of it is read off the side the coach would send
// out today, so there is time to change the plan.
import { hoopsSides } from '../match/club/sheets';
import { tacticsLabel } from '../match/club/plans';
import { scoutReport } from '../match/hoops/insight/scout';
import { starOf, stopperFor } from '../match/hoops/insight/stopper';
import type { HoopsTeamSheet } from '../match/hoops/sheets';
import { filmLines, matchupLines, type ScoutLine } from '../match/hoops/view/scoutCard';
import type { GameState, RivalClub } from '../core/state';
import { kickoffSheet, rivalSheet, rivalStyle } from '../systems/rivalRound';
import { facilityLevel } from '../systems/economy';
import { ownsFixture, playedResult } from '../systems/sponsorFixture';
import { hasStaff } from '../systems/staff';

/** The Film Room level that shows how a rival plays (systems/facilityLevels.ts SCOUT_REPORT_LINES). */
const STYLE_LEVEL = 2;

/** Whether we have played `clubId` this season, in any match: a trial or a cup tie shows as much as a league one. A forfeit shows nothing. */
const met = (state: GameState, clubId: string): boolean => (state.competitions?.instances ?? []).some((i) => i.season === state.season
  && i.fixtures.some((f) => ownsFixture(state, f) && [f.homeId, f.awayId].includes(clubId) && f.status === 'completed' && !!f.result && playedResult(f.result)));

/** Whether we know how `clubId` plays: the Film Room shows it, or we have met this season (a style lasts a season). */
export const knowsStyle = (state: GameState, clubId: string): boolean =>
  facilityLevel(state, 'videoRoom') >= STYLE_LEVEL || met(state, clubId);

/** "Inside · Man", or null until we know. */
export const knownStyle = (state: GameState, club: RivalClub): string | null =>
  (knowsStyle(state, club.id) ? tacticsLabel(rivalStyle(club)) : null);

/** What stands in for it until then. */
export const UNKNOWN_STYLE = 'not known until you play them, or the Film Room is level 2';

/** Our side against `club`'s, both as they would line up today. Null with nobody fit. */
function sidesToday(state: GameState, club: RivalClub): { us: HoopsTeamSheet; them: HoopsTeamSheet } | null {
  const ours = kickoffSheet(state);
  if (!ours) return null;
  const { home, away } = hoopsSides(ours, rivalSheet(club));
  return { us: home, them: away };
}

const who = (t: HoopsTeamSheet, place: number): string => `#${t.players[place]!.num} ${t.players[place]!.name}`;

export interface StopperAdvice {
  line: ScoutLine;
  /** Everyone's man with the Analyst's stopper on their star; absent when he would leave it alone. */
  guards?: number[];
}

/** The Analyst on who guards their star. Null without one, or with nobody fit. */
export function stopperAdvice(state: GameState, club: RivalClub): StopperAdvice | null {
  if (!hasStaff(state, 'analyst')) return null;
  const sides = sidesToday(state, club);
  if (!sides) return null;
  const star = starOf(sides.them), swap = stopperFor(sides.us, sides.them);
  if (star === null) return { line: { label: 'Who guards whom', fact: 'They have no real star', so: 'Leave everyone on his own man' } };
  const label = 'Their star', name = who(sides.them, star);
  if (!swap) return { line: { label, fact: name, so: 'Leave his own man on him. Moving anyone else costs more than it saves' } };
  return { line: { label, fact: name, so: `Put ${who(sides.us, swap.by)} on him` }, guards: swap.guards };
}

/** What the club knows before the match: the Film Room's part by its level, then the Analyst's. Empty with neither. */
export function scoutRead(state: GameState, club: RivalClub): ScoutLine[] {
  const film = facilityLevel(state, 'videoRoom');
  const advice = stopperAdvice(state, club);
  if (!film && !advice) return [];
  const sides = sidesToday(state, club);
  if (!sides) return [];
  const report = scoutReport(sides.us, sides.them, film);
  return [...filmLines(report), ...(advice ? [advice.line, ...matchupLines(report)] : [])];
}
