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

  it.each([
    [1, 3259, 'close'], [1, 11537, 'rim'], [8, 9837, 'chase'],
    [11, 5736, 'chase'], [2, 8793, 'rim'], [22, 3340, 'rim'], [51, 8894, 'rim'], [1, 10274, 'rim'],
    [97, 11547, 'rim'], // A lob taken across the basket.
  ] as const)('keeps the same shoulder through the release live and on a seek at %i/%i', (seed, tick, kind) => {
    const sim = new HoopsSim(home, away, seed);
    while (sim.tick < tick - 20) sim.step();
    let prev = sim.snapshot();
    const live = new Stage(prev);
    const events = [...prev.events];
    const turns = new Set<string>();
    while (prev.tick < tick + 10) {
      sim.step();
      const cur = sim.snapshot();
      events.push(...cur.events);
      readMoments(events, cur.tick, live.moments, cur.men);
      for (const alpha of [1 / 3, 2 / 3, 1]) live.update(prev, cur, alpha, 1 / 60, false, events);
      prev = cur;
      const c = cur.challenge;
      if (!c || c.release !== tick) continue;
      if (cur.tick === tick) expect(c.kind).toBe(kind);
      const p = live.bodies[c.defender]!.picture;
      if (!p.challenge) continue;
      if (cur.tick === tick + 2 && p.swat) {
        // These shots include a near-vertical reach for a layup and lobs
        // held behind the head on either side of the defender.
        expect(p.left).toBe(live.ball.x < live.bodies[c.defender]!.x);
      }
      const seek = new Stage(cur);
      readMoments(events, cur.tick, seek.moments, cur.men);
      seek.update(cur, cur, 1, 0, true, events);
      expect(seek.bodies[c.defender]!.picture, 'tick ' + cur.tick).toMatchObject({
        challenge: p.challenge, frame: p.frame, view: p.view, left: p.left,
      });
      // Once he springs, a small change in the shooter's position should
      // move the arm to the ball without turning the player over in mid-air.
      if (p.frame >= 2 && p.frame < 5) turns.add(p.view + p.left);
    }
    expect(turns.size).toBe(1);
  });

  it('does not replay a previous lob when the same player dribbles into a new contest', () => {
    const sim = new HoopsSim(home, away, 23);
    while (sim.tick < 4655) sim.step();
    let prev = sim.snapshot();
    const live = new Stage(prev);
    const events = [...prev.events];
    while (prev.tick < 4724) {
      sim.step();
      const cur = sim.snapshot();
      events.push(...cur.events);
      readMoments(events, cur.tick, live.moments, cur.men);
      live.update(prev, cur, 1, 1 / 20, false, events);
      if (cur.tick === 4717) {
        expect(live.moments.lobTo).toBe(9);
        expect(prev.ball).toMatchObject({ kind: 'held', by: 9, dribbling: true });
        expect(live.bodies[9]!.up).toBe(0);
        expect(live.bodies[9]!.picture.anim).toBe('dunk');
      }
      if (cur.tick === 4721) expect(live.bodies[4]!.up).toBe(0);
      prev = cur;
    }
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
