import { describe, expect, it } from 'vitest';
import { replayTo } from '../../../src/match/core/engine';
import { dist } from '../../../src/match/core/vec';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';

const { home, away } = labSides('red', 'blue');
const factory = hoopsFactory(home, away);

describe('the shot challenge in a Red v Blue replay', () => {
  it('hands the gather to the best rim protector, then holds him through flight even as he boxes out', () => {
    const sim = factory(1);
    while (sim.tick < 87) sim.step();
    expect(sim.snapshot().challenge?.defender).toBe(3);
    while (sim.tick < 93) sim.step();
    const { players, challenge } = sim.snapshot();
    const at = players[8]!.at;
    expect(dist(at, players[3]!.at)).toBeLessThan(dist(at, players[4]!.at));
    expect(challenge).toEqual({
      defender: 4, shooter: 8, kind: 'rim', pressure: 'contested', start: 87, release: 94,
      blocked: false, dx: at.x - players[4]!.at.x, dy: at.y - players[4]!.at.y,
    });
    sim.step();
    const release = sim.snapshot();
    expect(release.ball.kind).toBe('shot');
    expect(release.challenge).toEqual(challenge);
    release.challenge!.defender = 0;
    sim.step();
    expect(sim.snapshot().challenge).toEqual(challenge);
  });

  it.each([
    // Left basket on the break, right basket on a lob. Both are live after contact.
    [11, 5736, 2, 6, 5748, true],
    [32, 1152, 9, 1, 1164, false],
  ] as const)('shows a real trailing defender on seed %i through the deflection and clears on recovery', (seed, tick, defender, shooter, recovery, fast) => {
    const sim = factory(seed);
    while (sim.tick < tick - 1) sim.step();
    const gather = sim.snapshot();
    expect(gather.challenge).toMatchObject({ kind: 'chase', defender, shooter, release: tick, blocked: false });
    expect(gather.challenge!.dx * gather.dir).toBeGreaterThan(0);
    sim.step();
    const release = sim.snapshot();
    expect(release.events).toContainEqual(expect.objectContaining({ kind: 'shot', fast, player: shooter }));
    expect(release.events).toContainEqual(expect.objectContaining({ kind: 'block', player: defender, to: shooter }));
    expect(release.challenge).toEqual({ ...gather.challenge, blocked: true });
    while (sim.tick < recovery - 1) sim.step();
    const loose = sim.snapshot();
    expect(loose.ball.kind).toBe('loose');
    expect(loose.challenge).toEqual(release.challenge);
    expect(replayTo(factory, seed, loose.tick)).toEqual(loose);
    sim.step();
    expect(sim.snapshot().ball.kind).toBe('held');
    expect(sim.snapshot().challenge).toBeUndefined();
  });

  it.each([[32, 1152], [23, 6697]] as const)('keeps a copy of the approach independent of the contest at %i/%i', (seed, tick) => {
    const sim = factory(seed);
    while (sim.tick < tick - 7) sim.step();
    const first = sim.snapshot();
    const start = first.takeoff!;
    expect(start).toMatchObject({ start: tick - 7 });
    if (seed === 32) {
      const lob = replayTo(factory, seed, tick - 8);
      expect(lob.ball.kind).toBe('pass');
      expect(lob.takeoff).toEqual(start);
    } else {
      expect(first.challenge).toBeNull();
      expect(start.at).toEqual(first.players[start.id]!.at);
    }
    while (sim.tick < tick + 2) sim.step();
    const block = sim.snapshot();
    expect(block.challenge?.shooter).toBe(start.id);
    expect(block.takeoff).toEqual(start);
    block.takeoff!.at.x = -1;
    expect(sim.snapshot().takeoff).toEqual(start);
    while (sim.tick < tick + 12) sim.step();
    expect(sim.snapshot().takeoff).toBeUndefined();
  });

  it('requires a real pursuit even when the shot was on the break and the defender is behind', () => {
    const s = replayTo(factory, 7, 552);
    expect(s.ball).toMatchObject({ kind: 'shot', fast: true, zone: 'rim' });
    expect(s.challenge!.dx * s.dir).toBeGreaterThan(0);
    expect(s.challenge?.kind).toBe('rim');
  });

  it('distinguishes a set rim block, a closeout and a tight corner contest', () => {
    expect(replayTo(factory, 5, 253).challenge).toMatchObject({ kind: 'rim', blocked: true });
    expect(replayTo(factory, 1, 612).challenge).toMatchObject({ kind: 'close', pressure: 'contested' });
    expect(replayTo(factory, 1, 788).challenge).toMatchObject({ kind: 'close', pressure: 'tight' });
  });

  it('explicitly leaves an open shot and a free throw unguarded from gather to flight', () => {
    for (const [seed, start, flight] of [[32, 88, 95], [1, 1775, 1780]] as const) {
      const sim = factory(seed);
      while (sim.tick < start) sim.step();
      expect(sim.snapshot()).toMatchObject({ phase: 'shot', ball: { kind: 'held' }, challenge: null });
      while (sim.tick < flight) sim.step();
      expect(sim.snapshot()).toMatchObject({ phase: 'shot', ball: { kind: 'shot' }, challenge: null });
    }
  });
});
