import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { Stage } from '../../../src/match/hoops/view/stage';
import { readMoments } from '../../../src/match/hoops/view/anim';

const { home, away } = labSides('red', 'blue');
describe('shot pressure in live play', () => {
  it.each([
    [11, 5736, 'chase'], [32, 1152, 'chase'], [11, 10290, 'close'], [3, 1399, 'rim'],
  ] as const)('loads, meets the ball and lands on a real block at %i/%i', (seed, tick, kind) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.state.tick < tick - 8) sim.step();
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const events = [...prev.events];
    const seen = new Set<number>();
    for (let t = tick - 7; t <= tick + 12; t++) {
      sim.step();
      const cur = sim.snapshot();
      events.push(...cur.events);
      readMoments(events, t, stage.moments, cur.men);
      stage.update(prev, cur, 1, 0, true, events);
      if (t === tick) {
        const block = cur.events.find(e => e.kind === 'block')!;
        expect(cur.challenge).toMatchObject({ kind, defender: block.player, shooter: block.to, blocked: true });
      }
      const defenders = stage.bodies.filter(b => b.picture.challenge);
      if (t >= tick && t <= tick + 10) {
        expect(defenders).toHaveLength(1);
        const defender = stage.bodies[cur.challenge!.defender]!;
        expect(defender.picture.challenge).toBe(kind);
        expect(defender.picture.ball).toBe(false);
        if (t === tick + 2) expect(defender.picture.frame).toBe(3);
        if (t === tick + 10) expect(defender.up).toBe(0);
      }
      if (t < tick) expect(cur.challenge?.blocked).not.toBe(true);
      if (t === tick + 12) expect(defenders).toHaveLength(0);
      for (const d of defenders) seen.add(d.picture.frame);
      prev = cur;
    }
    for (const f of [1, 2, 3, 4, 5]) expect(seen.has(f), 'frame ' + f).toBe(true);
  });

  it('does not jump at an open shooter or invent a fall on a successful dunk', () => {
    const sim = new HoopsSim(home, away, 11);
    const stage = new Stage(sim.snapshot());
    let contested = false;
    while (sim.state.tick < 1170) {
      sim.step();
      const s = sim.snapshot();
      stage.update(s, s, 1, 0, false);
      if (s.tick === 330) expect(stage.bodies.some(b => b.picture.anim === 'contest')).toBe(false);
      if (s.tick === 1142) contested = stage.bodies.some(b => b.picture.challenge && b.up > 0);
      if (s.tick >= 1140) expect(stage.bodies.some(b => ['cower', 'floored'].includes(b.picture.anim))).toBe(false);
    }
    expect(contested).toBe(true);
  });
});
