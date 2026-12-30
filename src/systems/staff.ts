// src/systems/staff.ts — the coaching staff (docs/specs/basketball-staff.md): one job each, a fee to hire and a
// wage out of every paid game (staffWages.ts, matchIncome.ts), and room for only so many.
import { awaitingCampReplay } from './parkedLeagueFixture';
import { bus } from '../core/events';
import { getState, setState, type GameState, type StaffMember, type StaffRole } from '../core/state';
import { randomName } from '../data/names';
import { makeRng } from '../utils/rng';
import { STAFF_APPOINTMENT_PRICES } from '../data/financeRules';
import { weekHeld } from '../core/time';
import { staffRoom, staffWage } from './staffWages';
export { STAFF_APPOINTMENT_PRICES } from '../data/financeRules';
export { staffRoom, staffWage, staffWages } from './staffWages';

export interface StaffDef {
  title: string;
  /** His one job, as his card says it before he is hired. */
  effect: string;
  blurb: string;
}

export const STAFF: Record<StaffRole, StaffDef> = {
  assistantCoach: {
    title: 'Skills Coach', effect: 'Doubles the XP players earn for playing well.',
    blurb: 'Doubles the XP your players earn for what they do in a match: points, rebounds, assists and player of the match.',
  },
  analyst: {
    title: 'Analyst', effect: 'Says who should guard their star.',
    blurb: 'Says who of yours should guard their star, and one tap in the Game plan puts him on. He also tells you who is bigger, quicker and stronger days before the tip, while you can still change the side.',
  },
  welfare: {
    title: 'Welfare Manager', effect: 'Halves the trouble: grievances and big nights out.',
    blurb: 'Halves the trouble. A player’s grievance turns up half as often, and a risky night out or trip is half as likely to go wrong.',
  },
  practiceCoach: {
    title: 'Practice Coach', effect: 'What you practise sharpens a quarter faster.',
    blurb: 'Whatever the team practises each week, an offence, a defence or a set play, gets sharp a quarter faster. The rest still fades.',
  },
};

/** The roles in the order the panel lists them (and the soak's manager hires them). */
export const STAFF_ROLES: readonly StaffRole[] = ['assistantCoach', 'analyst', 'welfare', 'practiceCoach'];

/** Grievance cards the Welfare Manager makes half as likely (WEEKLY_CARDS ids): the unhappy man, the star
 *  who wants his own way and the one worried about home. */
export const WELFARE_CARDS: ReadonlySet<string> = new Set(['hoopsFirstToLeave', 'hoopsLoudShoes', 'hoopsNanInHospital']);

export function hasStaff(state: Partial<Pick<GameState, 'staff'>>, role: StaffRole): boolean {
  return (state.staff ?? []).some((m) => m.role === role);
}

/** The job's title on a card. */
export function staffTitle(member: Pick<StaffMember, 'role'>): string {
  return STAFF[member.role].title;
}

/** Why the club cannot hire `role` now, in the card's words, or null when it can. */
export function hireRefusal(state: GameState, role: StaffRole): string | null {
  if (hasStaff(state, role)) return 'Already hired';
  const room = staffRoom(state);
  if (state.staff.length >= room) return `Room for ${room} staff in this league`;
  return state.money < STAFF_APPOINTMENT_PRICES[role] ? 'Not enough cash' : null;
}

/** The member a hire appoints, at today's wage (pure). The name is the caller's roll. */
export function newStaffMember(state: Pick<GameState, 'settings' | 'season'>, role: StaffRole, name: string): StaffMember {
  return { role, name, wage: staffWage(state, role), hiredSeason: state.season };
}

/** Hire `role` for its upfront fee. Refuses one the club has, has no room for or cannot pay for. */
export function hireStaff(role: StaffRole): StaffMember | null {
  const s = getState();
  if (awaitingCampReplay(s) || weekHeld() || !(role in STAFF) || hireRefusal(s, role)) return null;
  const rng = makeRng(s.rngSeed);
  const member = newStaffMember(s, role, randomName(rng));
  const fee = STAFF_APPOINTMENT_PRICES[role];
  const balance = s.money - fee;
  setState({ staff: [...s.staff, member], rngSeed: rng.state(), money: balance });
  bus.emit('money:changed', { delta: -fee, reason: `staff:${role}`, balance });
  bus.emit('ui:notify', { text: `${member.name} joins as ${STAFF[role].title}.`, kind: 'success' });
  return member;
}

/** Let `role` go (no payout). False if nobody holds it. */
export function releaseStaff(role: StaffRole): boolean {
  const s = getState();
  const member = s.staff.find((m) => m.role === role);
  if (awaitingCampReplay(s) || weekHeld() || !member) return false;
  setState({ staff: s.staff.filter((m) => m !== member) });
  bus.emit('ui:notify', { text: `${member.name} has left the ${staffTitle(member)} job.`, kind: 'info' });
  return true;
}
