// A cue belongs to one visible play. In particular, knowing the result a
// tick early must not affect a shot, a block or the next team's first touch.
import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { blockContact, readMoments } from '../../../src/match/hoops/view/anim';
import { directPlay } from '../../../src/match/hoops/view/moment';
import { REEL, reelFactory, reelItems } from '../../../src/match/hoops/view/show/reel';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const game = hoopsFactory(home, away);
const normal = { pace: 1, focus: 0 };
function draw(r: Runner<HoopsSnapshot>, stage = new Stage(r.cur), alpha = 1, dt = 0) {
  readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
  stage.update(r.prev, r.cur, alpha, dt, dt === 0, r.history);
  return stage;
}

function at(seed: number, tick: number) {
  const r = new Runner(game, seed);
  r.seek(tick);
  return draw(r);
}

describe('one emphasis per real play', () => {
  it.each([[1, 101], [1, 106], [7, 552], [7, 564], [17, 8315], [7, 2107]])(
    'lets an ordinary play run at normal speed, seed %i tick %i', (seed, tick) => {
      expect(directPlay(at(seed, tick), true)).toEqual(normal);
    });

  it.each([
    [1, 947, 'crossover'], [3, 1404, 'block'], [11, 5741, 'block'], [34, 11725, 'block'],
    [32, 11804, 'steal'], [18, 11750, 'lead'], [18, 11754, 'finish'],
    [18, 13413, 'buzzer'], [40, 12439, 'buzzer'], [201, 11491, 'buzzer'],
  ] as const)('selects the same play live and on a seek, seed %i tick %i', (seed, tick, cue) => {
    const r = new Runner(game, seed);
    r.seek(tick - 20);
    const live = new Stage(r.cur);
    while (r.tick < tick) {
      r.step();
      for (let i = 1; i <= 3; i++) draw(r, live, i / 3, TICK_S / 3);
    }
    const cold = draw(r);
    const picked = directPlay(live, true);
    expect(picked.cue).toBe(cue);
    expect(picked.pace).toBeLessThan(1);
    expect(directPlay(cold, true)).toEqual(picked);
    expect(directPlay(live, false)).toEqual(normal);
    const b = cold.ctx.snap.ball;
    if (b.kind === 'shot') {
      b.made = !b.made;
      expect(directPlay(cold, true)).toEqual(picked);
    }
  });

  it('holds the impact until a real lead-changing lob and never declares a winner', () => {
    const v = at(18, 11754);
    expect(v.show?.part).toBe('after');
    expect(v.show?.oop).toBe(true);
    const s = v.ctx.snap;
    expect(directPlay(v, true).cue).toBe('finish');
    s.score.home -= 2;
    expect(directPlay(v, true).cue).not.toBe('finish');
    s.score.home += 7;
    expect(directPlay(v, true).cue).not.toBe('finish');
    // With the exact same throw and a different margin this is still a lob.
    const air = at(18, 11750);
    air.ctx.snap.score.home += 5;
    expect(directPlay(air, true).cue).toBe('lob');
  });

  it('does not emphasise a crossover unless the defender has bitten', () => {
    const v = at(1, 947);
    const q = v.bodies[v.ctx.snap.recovery!.defender]!.picture;
    expect(q.flair).toBe('bite');
    q.flair = undefined;
    expect(directPlay(v, true)).toEqual(normal);
  });

  it.each([[3, 1399, 1411], [11, 5736, 5748]])('waits for the swat and drops it by the pickup, seed %i', (seed, block, next) => {
    const v = at(seed, block);
    const hit = block + blockContact(v.ctx.snap, block) / TICK_S;
    v.ctx.time = hit - 0.001;
    expect(directPlay(v, true)).toEqual(normal);
    v.ctx.time = hit + 0.1;
    expect(directPlay(v, true).cue).toBe('block');
    expect(directPlay(at(seed, next), true)).toEqual(normal);
  });

  it('lets the next whistle take over after a late steal', () => {
    const v = at(32, 11804);
    const s = v.ctx.snap;
    const ended = at(32, 11804);
    ended.ctx.snap.phase = 'over';
    expect(directPlay(ended, true)).toEqual(normal);
    s.score.home = s.score.away + 10;
    expect(directPlay(v, true)).toEqual(normal);
    expect(directPlay(at(32, 11811), true)).toEqual(normal);
  });

  it('preserves every named finish in the reel', () => {
    const items = reelItems('all')!;
    const r = new Runner(reelFactory(home, away, items), 1);
    const stage = new Stage(r.cur);
    const seen: string[] = [];
    while (r.tick < items.length * REEL.every) {
      r.step();
      if (!r.cur.events.some(e => e.kind === 'make')) continue;
      draw(r, stage);
      expect(directPlay(stage, true).cue).toBe('show');
      expect(directPlay(stage, false)).toEqual(normal);
      seen.push(stage.show!.style);
    }
    expect(seen).toEqual(items.map(item => item.style));
  });
});
