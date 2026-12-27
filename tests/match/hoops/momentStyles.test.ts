import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { STYLES, styleOf } from '../../../src/match/hoops/view/show/styles';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const start = new HoopsSim(home, away, 1).snapshot();
function fixture(seed: number, through: number) {
  const sim = new HoopsSim(home, away, seed);
  const events: HoopsEvent[] = [];
  while (sim.tick < through) {
    sim.step();
    events.push(...sim.snapshot().events);
  }
  return events;
}

describe('repeat protection follows the attempts on screen', () => {
  it.each([[2, 146, 215], [4, 1068, 1493]])('separates missed tricks in Red v Blue %i', (seed, first, second) => {
    const history = fixture(seed, second + 18);
    const live = new Stage(start);
    const moves = [first, second].map(tick => {
      const k = history.findIndex(e => e.tick === tick && e.kind === 'shot');
      expect(k).toBeGreaterThan(0);
      const move = styleOf(history.slice(0, k + 1), k, start.men, live.dunks);
      expect(styleOf(history, k, start.men, new Stage(start).dunks)).toBe(move);
      return move;
    });
    expect(moves[0]).not.toBe(moves[1]);
    expect(moves.filter(move => STYLES[move].big === 3).length).toBeLessThanOrEqual(1);
  });

  it('keeps the acrobatics out of tight lanes, including on a break and a lob', () => {
    for (const tick of [1727, 7811]) {
      const shot = { tick, kind: 'shot', side: 'home', player: 0, man: tick === 7811 ? 11 : 0, zone: 'rim', fast: true, contest: 'tight', text: '' } as const;
      for (const attempt of [shot, { ...shot, oop: true } as const]) expect(STYLES[styleOf([attempt], 0, start.men)].big).toBeLessThan(3);
    }
  });
});
