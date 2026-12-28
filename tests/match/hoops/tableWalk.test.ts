import { describe, expect, it, vi } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { dist, type Vec } from '../../../src/match/core/vec';
import { COACH, type CallInput } from '../../../src/match/hoops/calls';
import { applyHoops, HOOPS } from '../../../src/match/hoops/knobs';
import { callSubs, stepSubs } from '../../../src/match/hoops/rotation';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { headView } from '../../../src/match/hoops/view/art/hooper/signal';
import { exchangeLabel } from '../../../src/match/hoops/view/popups';
import { seatAt } from '../../../src/match/hoops/view/bench';
import { worldToCourt } from '../../../src/match/hoops/view/layout';
import { Stage } from '../../../src/match/hoops/view/stage';

vi.setConfig({ testTimeout: 60_000 });

function match(seed: number, injury = false, calls: readonly CallInput[] | 'auto' | 'away-auto' = []) {
  const { home, away } = labSides('red', 'blue');
  if (injury) home.players[2]!.injury = 1;
  if (calls.length) home.calls = away.calls = COACH;
  if (typeof calls === 'string') {
    away.calls = { ...COACH, auto: true };
    if (calls === 'auto') home.calls = away.calls;
  }
  const r = new Runner(n => new HoopsSim(home, away, n, typeof calls === 'string' ? [] : calls), seed);
  const stage = new Stage(r.cur);
  r.onStep = () => stage.offBall.read(r.prev, r.cur);
  function draw(alpha = 1, dt = 0) {
    readMoments(r.history, r.tick, stage.moments, r.cur.men);
    stage.update(r.prev, r.cur, alpha, dt, !dt, r.history);
  }
  function jump(tick: number) {
    r.seek(tick);
    draw();
  }
  return { r, stage, draw, jump };
}

function positions(stage: Stage) {
  const s = stage.ctx.snap;
  return [
    ...stage.bodies.map((b, i) => ({
      man: s.players[i]!.man, pose: b.picture, at: worldToCourt(b.x, b.ground),
      job: s.changes.some(c => c.player === i) ? 'off' : 'playing',
    })),
    ...stage.bench.seats.map(t => ({
      man: t.man, pose: t.picture, at: worldToCourt(t.x, t.ground), job: t.doing,
    })),
  ];
}

function walk(seed: number, start: number, end: number, injury = false, calls: readonly CallInput[] = []) {
  const { stage, r, draw, jump } = match(seed, injury, calls);
  jump(start);
  const last = new Map<number, Vec>();
  const dt = TICK_S / 3;
  let exits = 0, called = 0, peak = 0, gap = Infinity, waiting = Infinity;
  const wrong = new Set<number>();
  while (r.tick < end) {
    r.step();
    for (const alpha of [1 / 3, 2 / 3, 1]) {
      draw(alpha, dt);
      const s = stage.ctx.snap;
      exits = Math.max(exits, s.changes.filter(c => s.players[c.player]!.side === 'home').length);
      called = Math.max(called, s.changes.length);
      const shown = positions(stage);
      for (const [i, a] of shown.entries()) {
        const p = last.get(a.man);
        if (p && a.job !== 'playing') peak = Math.max(peak, dist(p, a.at) / dt);
        last.set(a.man, a.at);
        if (i < 10 && stage.bodies[i]!.hooper !== stage.men[a.man]) wrong.add(a.man);
        if (i >= 10 && s.men[a.man]!.place !== null) wrong.add(a.man);
        if (a.job === 'playing') {
          if (stage.bodies[i]?.atTable) for (const b of shown) {
            if (b.job === 'up' || b.job === 'back') waiting = Math.min(waiting, dist(a.at, b.at));
          }
          continue;
        }
        if (a.job === 'sat') continue;
        for (const b of shown) {
          if (b === a || b.job === 'playing') continue;
          if (a.job === 'back' || b.job === 'back') gap = Math.min(gap, dist(a.at, b.at));
          if (b.job === 'up') waiting = Math.min(waiting, dist(a.at, b.at));
        }
      }
    }
  }
  return { exits, called, peak, gap, waiting, wrong, r, stage, jump };
}

describe('the whole walk to and from the table', () => {
  it('knows both teams’ reserves before the first frame, even when the game is already underway', () => {
    const { stage, r, jump } = match(29);
    expect(stage.bench.seats.map(t => t.man)).toEqual([5, 6, 7, 8, 9, 15, 16, 17, 18, 19]);
    jump(3410);
    const resumed = new Stage(r.cur, undefined, stage.offBall);
    expect(resumed.bench.seats.map(t => t.man)).toEqual(stage.bench.seats.map(t => t.man));
    const late = new Stage(r.cur);
    expect(late.bench.seats.map(t => t.man).sort()).toEqual(stage.bench.seats.map(t => t.man).sort());
  });

  it('keeps a departing defender planted through a charge and within sprint speed all the way back', () => {
    const { stage, r, jump, draw } = match(3);
    jump(6384);
    const where = () => positions(stage).find(p => p.man === 15)!;
    expect(where().pose.weight?.move).toBe('charge');
    let last = where().at, peak = 0;
    const dt = TICK_S / 3;
    while (r.tick < 6530) {
      r.step();
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        draw(alpha, dt);
        const { at } = where();
        if (r.tick === 6391) expect(dist(at, last)).toBeLessThan(0.01);
        peak = Math.max(peak, dist(last, at) / dt);
        last = at;
      }
    }
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(where().job).toBe('sat');
  });

  it('takes the remaining steps after a charge when the player cannot catch the moving spot in time', () => {
    const { stage, r, jump } = match(3);
    jump(6384);
    let from = positions(stage).find(p => p.man === 15)!.at;
    let prev = r.cur;
    for (let n = 1; n <= 16; n++) {
      const next = structuredClone(prev);
      next.tick++;
      next.events = [];
      // His place is already sprinting to the sideline while his hand is down.
      next.players[5]!.at.y += HOOPS.move.fastest * TICK_S;
      stage.update(prev, next, 1, TICK_S, false, r.history);
      const at = positions(stage).find(p => p.man === 15)!.at;
      expect(dist(from, at)).toBeLessThanOrEqual(HOOPS.move.fastest * TICK_S + 1e-7);
      prev = next;
      from = at;
    }
  });

  it('keeps the seed 29 five-player change and the four opposite inside sprint speed at 60 fps', () => {
    // The old link starts at 4390. The nine-man whistle now falls at 11257.
    const { called, exits, peak, gap, waiting, wrong, stage } = walk(29, 11250, 11460);
    expect([exits, called]).toEqual([5, 9]);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(waiting).toBeGreaterThan(0.8);
    expect(gap).toBeGreaterThan(0.8);
    expect([...wrong]).toEqual([]);
    for (const [i, t] of stage.bench.seats.entries()) {
      expect(t.doing).toBe('sat');
      expect(dist(worldToCourt(t.x, t.ground), seatAt(t.side, i % 5))).toBeLessThan(1e-6);
    }
  });

  it('steps past the old link and keeps the two returners from passing through each other at 5506', () => {
    const { peak, gap, waiting, stage } = walk(29, 4390, 5700);
    expect(stage.bench.seats.filter(t => t.doing !== 'sat').map(t => t.man)).toEqual([]);
    expect(gap).toBeGreaterThan(0.8);
    expect(waiting).toBeGreaterThan(0.8);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
  });

  it.each([
    { seed: 29, tick: 3410, side: 'away', five: [15, 16, 17, 18, 19] },
    { seed: 29, tick: 3412, side: 'away', five: [19, 18, 17, 16, 15] },
    { seed: 29, tick: 3415, side: 'away', five: [19, 18, 17, 11, 10] },
    { seed: 18, tick: 11951, side: 'home', five: [5, 6, 7, 8, 9] },
  ] as const)('seats everyone when the $side timeout at $tick overlaps the last change', ({ seed, tick, side, five }) => {
    const { r, stage, gap, waiting, peak, jump } = walk(seed, tick - 1, tick + 245, false, [
      { tick, side, call: 'timeout', five },
    ]);
    expect(r.history).toContainEqual(expect.objectContaining({ kind: 'timeout', side, tick: tick + 1 }));
    const walking = () => stage.bench.seats.filter(t => t.doing !== 'sat').map(t => t.man);
    expect(walking()).toEqual([]);
    expect(stage.bodies.some(b => b.atTable)).toBe(false);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(Math.min(gap, waiting)).toBeGreaterThan(0.8);
    jump(tick + 65);
    expect(walking().length).toBeGreaterThan(0);
    jump(tick + 245);
    expect(walking()).toEqual([]);
  });

  it('lets the last two returners pass each other when their seats are in the opposite order', () => {
    const { stage, gap, peak } = walk(322, 4453, 4650, false, [
      { tick: 3307, side: 'home', call: 'timeout', five: [0, 1, 2, 3, 4] },
      { tick: 4454, side: 'away', call: 'timeout', five: [10, 11, 12, 13, 14] },
    ]);
    expect(stage.bench.seats.slice(8).map(t => [t.man, t.doing])).toEqual([[18, 'sat'], [19, 'sat']]);
    expect(gap).toBeGreaterThan(0.8);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
  });

  it('keeps an arriving reserve clear of the next player on his last step', () => {
    const { stage, jump } = match(29, false, [
      { tick: 3415, side: 'away', call: 'timeout', five: [10, 11, 17, 18, 19] },
    ]);
    jump(3474);
    const shown = positions(stage);
    expect(dist(shown.find(p => p.man === 10)!.at, shown.find(p => p.man === 19)!.at)).toBeGreaterThan(0.8);
  });

  it.each([3410, 3412])('turns a replacement back from his visible spot when a timeout interrupts his run at %i', tick => {
    const { stage, r, draw, jump } = match(29, false, [
      { tick, side: 'away', call: 'timeout', five: [15, 11, 12, 13, 14] },
    ]);
    jump(3410);
    expect(r.cur.events).toContainEqual(expect.objectContaining({ kind: 'substitution', man: 16 }));
    let last = positions(stage).find(p => p.man === 16)!.at;
    const dt = TICK_S / 3;
    let peak = 0, gap = Infinity;
    while (r.tick < 3550) {
      r.step();
      if (r.tick === tick + 1) {
        expect(r.cur.phase).toBe('timeout');
        expect(r.cur.changes.some(c => r.cur.players[c.player]!.man === 16)).toBe(true);
      }
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        draw(alpha, dt);
        const shown = positions(stage);
        const player = shown.find(p => p.man === 16)!;
        peak = Math.max(peak, dist(last, player.at) / dt);
        last = player.at;
        for (const [i, p] of shown.entries()) {
          if (p === player || (p.job === 'playing' && !stage.bodies[i]?.atTable)) continue;
          gap = Math.min(gap, dist(player.at, p.at));
        }
      }
    }
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(gap).toBeGreaterThan(0.8);
    expect(stage.bench.seats.find(p => p.man === 16)?.doing).toBe('sat');
    expect(stage.bench.seats.every(p => p.doing === 'sat')).toBe(true);
  });

  it.each([
    [45, 12453, 4, 12670],
    [13, 4746, 18, 4981],
    [29, 4228, 19, 4462],
  ])('clears the return lane before the restart with both coaches calling changes in seed %i', (seed, start, man, end) => {
    const { stage, r, jump, draw } = match(seed, false, 'auto');
    jump(start);
    expect(r.cur.events).toContainEqual(expect.objectContaining({ kind: 'substitution', man }));
    const id = r.cur.men[man]!.place!;
    const body = stage.bodies[id]!;
    const dt = TICK_S / 3;
    let last = worldToCourt(body.x, body.ground);
    let gap = Infinity, peak = 0, sideline = 0;
    while (r.tick < end) {
      r.step();
      for (const alpha of [1 / 3, 2 / 3, 1]) {
        draw(alpha, dt);
        const at = worldToCourt(body.x, body.ground);
        if (body.atTable) {
          for (const t of stage.bench.seats) {
            if (t.doing === 'back') gap = Math.min(gap, dist(at, worldToCourt(t.x, t.ground)));
          }
          peak = Math.max(peak, dist(last, at) / dt);
        }
        if (seed === 45 && r.tick >= 12635) sideline = Math.max(sideline, worldToCourt(stage.ball.x, stage.ball.ground).y);
        last = at;
      }
    }
    expect(body.atTable).toBe(false);
    expect(dist(last, r.cur.players[id]!.at)).toBeLessThan(0.01);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(gap).toBeGreaterThan(0.8);
    expect(stage.bench.seats.every(t => t.doing === 'sat')).toBe(true);
    if (seed === 45) {
      expect(r.cur.ball).toMatchObject({ kind: 'pass', passer: id });
      expect(sideline).toBeLessThan(10);
    } else expect(r.cur.clock.running).toBe(true);
  });

  it('gets the incoming passer out between both waves of returns before the inbound', () => {
    const { stage, r, jump } = match(115, false, [
      { tick: 2850, side: 'away', call: 'timeout', five: [19, 18, 17, 15, 11] },
    ]);
    jump(3081);
    const id = r.cur.men[18]!.place!;
    expect(r.cur.ball).toMatchObject({ kind: 'pass', passer: id });
    const b = stage.bodies[id]!;
    expect(dist(worldToCourt(b.x, b.ground), r.cur.players[id]!.at)).toBeLessThan(0.01);
    expect(stage.bench.seats.every(t => t.doing === 'sat')).toBe(true);
  });

  it('keeps a sideline inbound clear when the handover lands in the return lane', () => {
    const { stage, r, jump, draw } = match(44, false, 'away-auto');
    jump(11086);
    expect(r.cur.events).toContainEqual(expect.objectContaining({ kind: 'substitution', man: 4 }));
    const id = r.cur.men[4]!.place!;
    const body = stage.bodies[id]!;
    let gap = Infinity;
    while (r.tick < 11132) {
      r.step();
      draw(1, TICK_S);
      const at = worldToCourt(body.x, body.ground);
      for (const t of stage.bench.seats) {
        if (t.doing === 'back') gap = Math.min(gap, dist(at, worldToCourt(t.x, t.ground)));
      }
    }
    expect(r.cur.ball).toMatchObject({ kind: 'pass', passer: id });
    expect(body.atTable).toBe(false);
    expect(dist(worldToCourt(body.x, body.ground), r.cur.players[id]!.at)).toBeLessThan(0.01);
    expect(gap).toBeGreaterThan(0.8);
  });

  it('lets a player already on the sideline step around the other team returning to their seats', () => {
    const { stage, gap } = walk(84, 8425, 8660);
    expect(gap).toBeGreaterThan(0.8);
    expect(stage.bench.seats.filter(t => t.doing !== 'sat').map(t => t.man)).toEqual([]);
  });

  it('lets an injured player walk to the right bench without a foul-out reaction', () => {
    const { r, stage, peak } = walk(4, 1346, 1510, true);
    expect(r.history.filter(e => e.kind === 'substitution')).toMatchObject([{ off: 2, man: 7, detail: 'hurt' }]);
    expect(peak).toBeLessThanOrEqual(HOOPS.move.fastest + 1e-7);
    expect(stage.bench.seats[2]).toMatchObject({ man: 2, doing: 'sat', picture: { anim: 'seat' } });
  });
});

it('threads the two departing players around one another when their paths cross', () => {
  const { stage, r, draw, jump } = match(8);
  jump(5920);
  let nearest = Infinity;
  while (r.tick < 6010) {
    r.step();
    for (const alpha of [0, 0.5]) {
      draw(alpha, TICK_S / 2);
      const off = positions(stage).filter(p => p.job === 'off');
      for (const a of off) for (const b of off) if (a !== b) nearest = Math.min(nearest, dist(a.at, b.at));
    }
  }
  expect(nearest).toBeLessThan(3);
  // Opponents at the whistle can already be shoulder to shoulder (0.8 m).
  expect(nearest).toBeGreaterThanOrEqual(0.8 - 1e-7);
});

it('brings the replacement all the way to his inbound spot before releasing the pass', () => {
  const { stage, r, jump } = match(23);
  jump(11281);
  const s = r.cur;
  expect(s.ball).toMatchObject({ kind: 'held' });
  const p = s.players.find(q => q.man === 4)!;
  const b = stage.bodies[p.id]!;
  expect(dist(worldToCourt(b.x, b.ground), p.at)).toBeLessThan(0.01);
});

it('never runs in place after an early arrival at the table', () => {
  const { stage, jump, r, draw } = match(18);
  jump(11329);
  const feet = positions(stage).find(b => b.man === 14)!.at;
  r.step();
  draw();
  const arrived = positions(stage).find(b => b.man === 14)!;
  expect(dist(feet, arrived.at)).toBeCloseTo(0);
  expect(['idle', 'spent']).toContain(arrived.pose.anim);
});

describe('only the disqualified player reacts', () => {
  it('waits for the actual swap, then glances and drops his shoulders on the walk home', () => {
    const { stage, jump, draw, r } = match(18);
    jump(11279);
    const seen = new Set<string>();
    let moving = 0;
    const beats = new Map<number, unknown>();
    while (r.tick < 11540) {
      r.step();
      draw(0.75, TICK_S * 0.75);
      if (r.tick === 11337) expect(positions(stage).some(p => p.pose.exit)).toBe(false);
      draw(1, TICK_S / 4);
      const off = positions(stage).find(p => p.man === 14)!;
      if (off.pose.exit) {
        expect(r.tick).toBeGreaterThanOrEqual(11337);
        expect(r.tick).toBeLessThan(11363);
        expect(off.job).toBe('back');
        seen.add(off.pose.exit);
        expect(positions(stage).filter(p => p.pose.exit).map(p => p.man)).toEqual([14]);
        const sub = positions(stage).find(p => p.man === 19)!;
        if (sub.at.y < HOOPS.court.width) moving++;
      }
      if ([11336, 11351, 11490].includes(r.tick)) {
        beats.set(r.tick, [off.at, off.job, off.pose.exit]);
      }
    }
    expect([...seen]).toEqual(['glance', 'appeal', 'drop']);
    expect(moving).toBeGreaterThan(0);
    expect(stage.bench.seats[9]).toMatchObject({ man: 14, doing: 'sat', picture: { anim: 'seat' } });
    for (const [tick, expected] of [...beats].reverse()) {
      jump(tick);
      const off = positions(stage).find(p => p.man === 14)!;
      expect([off.at, off.job, off.pose.exit]).toEqual(expected);
    }
  });

  it('starts from the right feet even when two players are already at the table as the whistle sounds', () => {
    const { home, away } = labSides('red', 'blue');
    const sim = new HoopsSim(home, away, 1);
    const st = sim.state;
    st.men[0]!.fouls = HOOPS.foul.out;
    st.men[1]!.legs = 1;
    for (const i of [0, 1]) {
      st.players[i]!.body.pos = { x: HOOPS.court.length / 2 - HOOPS.subs.fromHalf - i * HOOPS.subs.apart, y: HOOPS.court.width };
    }
    const prev = sim.snapshot();
    const stage = new Stage(prev);
    stage.update(prev, prev, 1, 0, true);
    const start = positions(stage);
    st.tick++;
    callSubs(st);
    stepSubs(st);
    const now = sim.snapshot();
    expect(now.events.filter(e => e.kind === 'substitution').map(e => e.detail)).toEqual(['fouled-out', 'legs']);
    stage.update(prev, now, 1, TICK_S, false, now.events);
    const shown = positions(stage);
    for (const a of shown) {
      const from = start.find(p => p.man === a.man)!;
      expect(dist(a.at, from.at)).toBeLessThanOrEqual(HOOPS.move.fastest * TICK_S);
    }
    expect(shown.filter(p => p.pose.exit).map(p => [p.man, p.pose.exit]).sort()).toEqual([[0, 'glance'], [1, 'breath']]);
  });

  it('gives a quiet rest for a four-foul warning or routine change, and no exit with nobody to replace him', () => {
    const undo = applyHoops({ 'foul.out': 5 });
    try {
      for (const why of ['rotation', 'hurt', 'foul-trouble', 'short bench']) {
        const { home, away } = labSides('red', 'blue');
        const sim = new HoopsSim(home, away, 18);
        const st = sim.state;
        const man = st.men[0]!;
        man.fouls = why === 'foul-trouble' ? 4 : why === 'short bench' ? 5 : 0;
        if (why === 'short bench') for (const m of st.men.slice(5, 10)) m.hurt = true;
        if (why === 'hurt') man.hurt = true;
        if (why === 'rotation') man.since = 10_000;
        st.players[0]!.body.pos = { x: HOOPS.court.length / 2 - HOOPS.subs.fromHalf, y: HOOPS.court.width };
        const prev = sim.snapshot();
        st.tick++;
        callSubs(st);
        stepSubs(st);
        const now = sim.snapshot();
        const stage = new Stage(prev);
        stage.update(prev, now, 1, TICK_S, false, now.events);
        const off = positions(stage).find(p => p.man === 0)!;
        const sub = now.events.find(e => e.kind === 'substitution');
        if (why === 'short bench') {
          expect(sub).toBeUndefined();
          expect(off.job).toBe('playing');
          expect(off.pose.exit).toBeUndefined();
        } else {
          expect(sub?.detail).toBe(why);
          expect(off.pose.exit).toBe(why === 'hurt' ? undefined : 'breath');
          const label = exchangeLabel(sub!, now)!.text;
          expect(label).not.toContain('FOULED OUT');
          expect(label.includes('HURT')).toBe(why === 'hurt');
        }
      }
    } finally {
      undo();
    }
  });

  it('keeps the label factual and the seat still with reduced motion and a long name', () => {
    const { stage, r, jump } = match(18);
    stage.bench.reducedMotion = true;
    jump(11337);
    const s = structuredClone(r.cur);
    const swap = s.events.find(e => e.kind === 'substitution')!;
    s.men[14]!.name = 'Wesden-Wesden-Wesden-Wesden';
    s.players[swap.player!]!.name = 'Fenrett-Fenrett-Fenrett-Fenrett';
    expect(exchangeLabel(swap, s)).toMatchObject({ text: '#24 FOULED OUT · #36 ON', anchor: 14 });
    expect(positions(stage).some(p => p.pose.exit)).toBe(false);
    jump(11540);
    expect(stage.bench.seats[9]).toMatchObject({ man: 14, doing: 'sat', picture: { anim: 'seat', frame: 2 } });
  });

  it('keeps the exhausted pose separate from the glance and carries the same feet', () => {
    const { stage } = match(18);
    const look = stage.men[14]!.look;
    const keys = new Set<string>();
    for (const view of ['front', 'side', 'back'] as const) for (const left of [false, true]) {
      const walk = { anim: 'trudge', frame: 4, view, left, ball: false, moving: false } as const;
      const base = hooperPose(look, walk);
      for (const exit of ['breath', 'glance', 'appeal', 'drop'] as const) {
        const p = { ...walk, exit };
        keys.add(pictureKey(p));
        const pose = hooperPose(look, p);
        expect(pose.near).toEqual(base.near);
        expect(pose.far).toEqual(base.far);
        if (exit === 'drop') expect(pose.neck[1]).toBeGreaterThan(base.neck[1]);
        if (exit === 'appeal') expect(headView(p)).not.toBe(view);
      }
    }
    expect(keys.size).toBe(24);
  });
});
