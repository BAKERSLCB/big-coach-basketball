// What the club is told of a rival before the match: the Film Room's part and the Analyst's never overlap (docs/specs/basketball-staff.md).
import { beforeEach, describe, expect, it } from 'vitest';
import { bus } from '../../src/core/events';
import { createNewGame, getState, setState } from '../../src/core/state';
import { initLeague } from '../../src/systems/fixtures';
import { scoutRead, stopperAdvice } from '../../src/ui/scoutRead';

beforeEach(() => { bus.clear(); createNewGame('Scout FC', 600); initLeague(getState()); setState({ facilities: [], staff: [] }); });

const read = (film: 0 | 1 | 2 | 3, analyst: boolean): string[] => {
  setState({ facilities: film ? [{ id: 'v', defId: 'videoRoom', level: film, x: 0, y: 0 }] : [],
    staff: analyst ? [{ role: 'analyst', name: 'Pat Doyle', wage: 300, hiredSeason: 1 }] : [] });
  const s = getState();
  return scoutRead(s, s.league.clubs.find((c) => c.id !== s.clubId)!).map((l) => l.label);
};

describe('the scout read', () => {
  it('is empty with neither', () => {
    expect(read(0, false)).toEqual([]);
    expect(stopperAdvice(getState(), getState().league.clubs.find((c) => c.id !== getState().clubId)!)).toBeNull();
  });

  it('a Film Room shows its own part with nobody hired, and more by level', () => {
    expect(read(1, false)).toEqual(['Main man', 'Stay close to']);
    expect(read(2, false)).toContain('How they play');
    expect(read(3, false).length).toBeGreaterThan(read(2, false).length);
  });

  it('the Analyst says nothing a Film Room does', () => {
    const analyst = read(0, true);
    expect(analyst.length).toBeGreaterThan(1);
    for (const level of [1, 2, 3] as const) {
      const film = read(level, false);
      expect(film.filter((l) => analyst.includes(l))).toEqual([]);
      expect(read(level, true)).toEqual([...film, ...analyst]);
    }
  });
});
