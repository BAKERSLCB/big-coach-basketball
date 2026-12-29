// The Analyst's advice (src/match/hoops/insight/stopper.ts): who should guard their star, and when to leave it alone.
import { describe, expect, it } from 'vitest';
import { starOf, stopperFor } from '../../../src/match/hoops/insight/stopper';
import { labSides, type HoopsTeamSheet, type StatKey } from '../../../src/match/hoops/sheets';

/** A side whose every stat is 60, but for the men `better`. All one height, so only defending tells them apart. */
const side = (better: Record<number, number> = {}): HoopsTeamSheet => {
  const t = labSides('red', 'blue').home;
  return { ...t, players: t.players.map((p, i) => ({ ...p, heightCm: 195, stats: Object.fromEntries((Object.keys(p.stats) as StatKey[]).map((k) => [k, 60 + (better[i] ?? 0)])) as unknown as typeof p.stats })) };
};

describe('the Analyst on their star', () => {
  it('sees a star only when he stands out from his own five', () => {
    expect(starOf(side())).toBeNull();
    expect(starOf(side({ 0: 20 }))).toBe(0);
    expect(starOf(side({ 0: 20, 1: 20, 2: 20, 3: 20, 4: 20 }))).toBeNull();
  });

  it('puts the best stopper on him, and the man he leaves goes the other way', () => {
    expect(stopperFor(side({ 2: 20 }), side({ 0: 20 }))).toEqual({ by: 2, on: 0, guards: [2, 1, 0, 3, 4] });
  });

  it('says nothing with no star, or when his own man is as good as any', () => {
    expect(stopperFor(side({ 2: 20 }), side())).toBeNull();
    expect(stopperFor(side({ 0: 20 }), side({ 0: 20 }))).toBeNull();
    expect(stopperFor(side(), side({ 0: 20 }))).toBeNull();
  });
});
