// The coaching staff (docs/specs/basketball-staff.md): hiring, room for them, their wages and the Welfare
// Manager's odds. The money itself is in matchIncome.test.ts, the Analyst in scoutRead.test.ts.
import { describe, it, expect, beforeEach } from 'vitest';
import { bus } from '../../src/core/events';
import { createNewGame, emptyFinance, getState, loadState, setState } from '../../src/core/state';
import { STAFF, STAFF_ROLES, WELFARE_CARDS, hireRefusal, hireStaff, releaseStaff, staffRoom, staffWage, staffWages } from '../../src/systems/staff';
import { applyEconomy, registerFinanceSystem, weeklyOverhead } from '../../src/systems/economy';
import { freshCapAccount, renewalAsk } from '../../src/systems/cap';
import { FINANCE_TIERS, STAFF_APPOINTMENT_PRICES, STAFF_WAGES } from '../../src/data/financeRules';
import { MOST_STAFF_WAGES } from '../../src/systems/staffWages';
import { cardWeight, drawEvent } from '../../src/systems/events';
import { EVENT_CARDS } from '../../src/data/events';
import { makeRng } from '../../src/utils/rng';
import { DIFFICULTY, ECON } from '../../src/config';

beforeEach(() => {
  bus.clear();
  createNewGame('Staff FC', 3);
});

describe('hiring and releasing', () => {
  it('one of each role, at the role\'s wage scaled by the difficulty, and released for nothing', () => {
    const m = hireStaff('assistantCoach')!;
    expect(m.wage).toBe(STAFF_WAGES.assistantCoach);
    expect(m.hiredSeason).toBe(1);
    expect(m.name).toMatch(/^\S+ \S+$/);
    expect(hireStaff('assistantCoach')).toBeNull();
    expect(getState().staff).toHaveLength(1);
    const money = getState().money;
    expect(releaseStaff('assistantCoach')).toBe(true);
    expect(releaseStaff('assistantCoach')).toBe(false);
    expect(getState().staff).toEqual([]);
    expect(getState().money).toBe(money);
    loadState({ ...getState(), settings: { ...getState().settings, difficulty: 'hard' } });
    expect(staffWage(getState(), 'welfare')).toBe(Math.round(STAFF_WAGES.welfare * DIFFICULTY.hard.wages));
  });

  it('a hire draws a name from the seed: the same game hires the same man', () => {
    const a = hireStaff('analyst')!.name;
    createNewGame('Staff FC', 3);
    expect(hireStaff('analyst')!.name).toBe(a);
  });
});

describe('room for them', () => {
  const inTier = (tier: 'local' | 'championship' | 'premier', money = 1_000_000): void => setState({ capAccount: freshCapAccount(tier), money });

  it('is two in Local, three in Championship and four in Premier', () => {
    for (const [tier, room] of [['local', 2], ['championship', 3], ['premier', 4]] as const) {
      inTier(tier);
      expect(staffRoom(getState())).toBe(room);
    }
  });

  it('turns away the third in Local, takes him in Championship, and lets nobody go on the way back down', () => {
    inTier('local');
    expect([hireStaff('assistantCoach'), hireStaff('welfare')]).not.toContain(null);
    const before = getState();
    expect(hireRefusal(before, 'analyst')).toBe('Room for 2 staff in this league');
    expect(hireStaff('analyst')).toBeNull();
    expect(getState()).toBe(before);
    inTier('championship');
    expect(hireStaff('analyst')).not.toBeNull();
    inTier('local');
    expect(getState().staff).toHaveLength(3);
    // One goes and there are still two: he cannot be replaced.
    releaseStaff('analyst');
    expect(hireStaff('analyst')).toBeNull();
  });

  it('says so when it is the cash that is short', () => {
    inTier('local', STAFF_APPOINTMENT_PRICES.analyst - 1);
    expect(hireRefusal(getState(), 'analyst')).toBe('Not enough cash');
    inTier('local', STAFF_APPOINTMENT_PRICES.analyst);
    expect(hireRefusal(getState(), 'analyst')).toBeNull();
  });
});

describe('the jobs', () => {
  it('each role has a name, a job, a fee and a wage', () => {
    expect([...STAFF_ROLES].sort()).toEqual(Object.keys(STAFF).sort());
    expect(Object.keys(STAFF_APPOINTMENT_PRICES).sort()).toEqual(Object.keys(STAFF).sort());
    expect(Object.keys(STAFF_WAGES).sort()).toEqual(Object.keys(STAFF).sort());
    expect(new Set(STAFF_ROLES.map((r) => STAFF[r].effect)).size).toBe(STAFF_ROLES.length);
  });
});

describe('the wages', () => {
  it('are nothing for a week without a game', () => {
    setState({ capAccount: freshCapAccount('premier'), money: 1_000_000 });
    for (const role of STAFF_ROLES) hireStaff(role);
    const wages = staffWages(getState());
    expect(wages).toBe(500 + 300 + 400 + 500);
    expect(weeklyOverhead(getState())).toBe(ECON.OVERHEAD_WEEKLY + wages);
    setState({ finance: [emptyFinance(1)] });
    const money = getState().money;
    const off = registerFinanceSystem();
    applyEconomy(getState());
    off();
    expect(getState().finance[0]!.overhead).toBe(0);
    expect(getState().money).toBe(money);
  });

  it('go by today\'s table, not by what an older card said', () => {
    expect(staffWages({ ...getState(), staff: [{ role: 'analyst', name: 'Pat Doyle', wage: 600, hiredSeason: 1 }] })).toBe(STAFF_WAGES.analyst);
  });

  it('can never be more than the smallest match payment', () => {
    expect(MOST_STAFF_WAGES).toBeLessThan(Math.min(...Object.values(FINANCE_TIERS).map((t) => t.matchBase)));
  });
});

describe('the Welfare Manager', () => {
  it('has no say in what a man asks to renew', () => {
    const p = getState().squad[0]!;
    const before = renewalAsk(p);
    hireStaff('welfare');
    expect(renewalAsk(getState().squad[0]!)).toEqual(before);
  });

  it('halves the grievance cards\' weight, and only theirs', () => {
    hireStaff('welfare');
    for (const c of EVENT_CARDS) {
      expect(cardWeight(c, getState())).toBe(WELFARE_CARDS.has(c.id) ? c.weight / 2 : c.weight);
      expect(cardWeight(c, { staff: [] })).toBe(c.weight);
    }
    expect([...WELFARE_CARDS].every((id) => EVENT_CARDS.some((c) => c.id === id))).toBe(true);
  });

  it('makes a grievance card the less likely draw over many weeks', () => {
    const share = (welfare: boolean): number => {
      createNewGame('Staff FC', 3);
      if (welfare) hireStaff('welfare');
      const s = getState();
      let grievance = 0;
      let drawn = 0;
      for (let seed = 1; seed <= 3000; seed++) {
        const ev = drawEvent({ ...s, eventDeck: { ...s.eventDeck, pending: [], lastDrawn: 0 } }, 10, makeRng(seed));
        if (!ev) continue;
        drawn++;
        if (WELFARE_CARDS.has(ev.cardId)) grievance++;
      }
      return grievance / drawn;
    };
    const without = share(false);
    const withWelfare = share(true);
    expect(without).toBeGreaterThan(0);
    expect(withWelfare).toBeLessThan(without * 0.7);
  });
});
