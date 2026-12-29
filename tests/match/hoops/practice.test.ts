// How sharp a side is at what it runs (docs/specs/basketball-practice.md), in the match.
import { describe, expect, it } from 'vitest';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { practisedPass, practisedPlay, practisedShot, PRACTISED, SHARPEST } from '../../../src/match/hoops/practice';
import { labSides, sheetForId } from '../../../src/match/hoops/sheets';
import { runMatch } from '../../../src/match/hoops/runMatch';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { changePlan } from '../../../src/match/hoops/tactics';

const stateOf = (home: string, away: string) => {
  const s = labSides(home, away);
  return new HoopsSim(s.home, s.away, 1).state;
};
const play = (home: string, away: string, seed: number) => {
  const s = labSides(home, away);
  return runMatch(s.home, s.away, { seed }).events;
};

describe('practice in the match', () => {
  it('a side with none plays every seed as it did, and one at nought the same', () => {
    expect(sheetForId('red').sharp).toBeUndefined();
    for (const seed of [3, 11]) expect(play('red.plays.sharp0', 'blue.plays.sharp0', seed)).toEqual(play('red.plays', 'blue.plays', seed));
  });

  it('helps the offence being run, and a sharp defence takes it back', () => {
    const st = stateOf('red.offsharp100', 'blue');
    st.offence = 'home';
    expect(practisedShot(st)).toBeCloseTo(HOOPS.practice.shot);
    expect(practisedPass(st)).toBeCloseTo(HOOPS.practice.pass);
    st.offence = 'away';
    expect(practisedShot(st)).toBe(0);
    const even = stateOf('red.sharp60', 'blue.sharp60');
    even.offence = 'home';
    expect(practisedShot(even)).toBeCloseTo(0.6 * HOOPS.practice.shot * (1 - HOOPS.practice.guard));
    const guarded = stateOf('red', 'blue.defsharp50');
    guarded.offence = 'home';
    expect(practisedShot(guarded)).toBeCloseTo(-HOOPS.practice.shot * HOOPS.practice.guard / 2);
  });

  it('goes with the plan: a side that turns to something it has not practised has nothing', () => {
    const s = labSides('red', 'blue');
    const st = new HoopsSim({ ...s.home, sharp: { balanced: 80 } }, s.away, 1).state;
    st.offence = 'home';
    expect(practisedShot(st)).toBeGreaterThan(0);
    changePlan(st, 'home', { offence: 'motion' });
    expect(practisedShot(st)).toBe(0);
  });

  it('helps a shot a set play made, by how sharp that play is, and no other', () => {
    const st = stateOf('red.playsharp50', 'blue');
    st.offence = 'home';
    expect(practisedPlay(st)).toBe(0);
    st.play = { id: 'feed', possession: st.possession, on: false } as NonNullable<typeof st.play>;
    expect(practisedPlay(st)).toBe(0);
    st.play.on = true;
    expect(practisedPlay(st)).toBeCloseTo(HOOPS.practice.play / 2);
    st.offence = 'away';
    expect(practisedPlay(st)).toBe(0);
  });

  it('is read off a lab id, each kind alone or all of it, and never past the top', () => {
    expect(Object.keys(sheetForId('red.sharp70').sharp!).sort()).toEqual([...PRACTISED].sort());
    expect(sheetForId('red.offsharp40').sharp).toEqual({ inside: 40, balanced: 40, perimeter: 40, gun: 40, motion: 40 });
    expect(sheetForId('red.defsharp30.playsharp20').sharp).toMatchObject({ man: 30, feed: 20 });
    expect(sheetForId('red.sharp300').sharp!.man).toBe(SHARPEST);
  });
});
