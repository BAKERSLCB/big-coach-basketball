import { describe, expect, it } from 'vitest';
import { motionFor } from '../../../src/art/playerFigure';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { emptyMoments, lookAt, newPick, pickAnim, readMoments } from '../../../src/match/hoops/view/anim';
import { hooperLook } from '../../../src/match/hoops/view/art/hooper/cast';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { Stage } from '../../../src/match/hoops/view/stage';

const game = () => {
  const { home, away } = labSides('red', 'blue');
  return new HoopsSim(home, away, 7);
};

describe('boxing out', () => {
  it('keeps the wide base planted while the arms open and the hips drop, in all six directions', () => {
    for (const heightCm of [180, 211]) for (const view of VIEWS) for (const left of [false, true]) {
      const look = hooperLook({ side: 'home', pos: 'C', num: 9, name: 'Test', heightCm });
      const pic = (seal?: HooperPicture['seal']): HooperPicture => ({ anim: 'defend', moving: false, frame: 0, view, left, seal, ball: false });
      const normal = hooperPose(look, pic());
      const set = hooperPose(look, pic('set'));
      const brace = hooperPose(look, pic('brace'));
      const turn = hooperPose(look, pic('turn'));
      const power = hooperPose({ ...look, motion: { ...motionFor(), action: 'power' } }, pic('brace'));
      expect(brace.hip[1]).toBeGreaterThan(set.hip[1]);
      expect(power.hip[1]).toBeGreaterThan(brace.hip[1]);
      expect(brace.far.ankle[0] - brace.near.ankle[0]).toBeGreaterThan(normal.far.ankle[0] - normal.near.ankle[0]);
      for (const leg of ['near', 'far'] as const) {
        expect(set[leg].ankle).toEqual(brace[leg].ankle);
        expect(turn[leg].ankle).toEqual(brace[leg].ankle);
      }
      expect(turn.nearArm.hand).toBe('open');
      expect(turn.farArm.hand).toBe('open');
      expect(turn.farArm.wrist[1]).toBeLessThan(brace.farArm.wrist[1]);
      expect(new Set([pic(), pic('set'), pic('brace'), pic('turn')].map(pictureKey)).size).toBe(4);
    }
  });

  it('uses the switched assignment, rejects a distant or inside man and clears the shared pick', () => {
    const sim = game();
    while (sim.state.tick < 561) sim.step();
    sim.state.swap = [3, 4];
    const s = sim.snapshot();
    const p = s.players[3]!;
    expect(p.boxOut?.mark).toBe(9);
    const mark = s.players[9]!;
    mark.at = { ...s.players[8]!.at };
    const ctx = { snap: s, time: s.tick, moments: emptyMoments(), under: -1 };
    const out = newPick();
    const motion = new Stage(s).bodies[3]!.motion;
    const pick = () => pickAnim(3, motion, ctx, out);
    expect(pick().seal).toBe('brace');
    const face = { x: 0, y: 0 };
    expect(lookAt(s, 3, out, face)).toBe(true);
    expect(face).toEqual({ x: p.at.x - mark.at.x, y: p.at.y - mark.at.y });
    mark.at.x += 3;
    expect(pick().seal).toBeUndefined();
    mark.at = { x: p.at.x + face.x, y: p.at.y + face.y };
    expect(pick().seal).toBeUndefined();
    mark.at = { ...s.players[8]!.at };
    mark.job = 'get-back';
    expect(pick().seal).toBeUndefined();
    mark.job = 'crash';
    p.boxOut!.speed = 4;
    expect(pick().seal).toBeUndefined();
  });

  it('yields to the whistle, block and recorded chaser, and looks at the actual carom on release', () => {
    const sim = game();
    while (sim.state.tick < 561) sim.step();
    const shot = sim.snapshot();
    if (shot.ball.kind !== 'shot') throw Error('expected the shot');
    const motion = new Stage(shot).bodies[3]!.motion;
    const moments = emptyMoments();
    const pick = (snap: HoopsSnapshot) => pickAnim(3, motion, { snap, time: snap.tick, moments }, newPick());
    expect(pick(shot).seal).toBe('brace');
    shot.ball.made = true;
    expect(pick(shot).seal).toBe('brace');
    shot.ball.fouled = true;
    expect(pick(shot).seal).toBeUndefined();
    while (sim.state.tick < 569) sim.step();
    const miss = sim.snapshot();
    if (miss.ball.kind !== 'loose') throw Error('expected the miss');
    const face = { x: 0, y: 0 };
    const turn = pick(miss);
    expect(turn.seal).toBe('turn');
    expect(lookAt(miss, 3, turn, face)).toBe(true);
    const { at } = miss.players[3]!;
    expect(face).toEqual({ x: miss.ballAt.x - at.x, y: miss.ballAt.y - at.y });
    moments.blockTick = miss.ball.t0;
    expect(pick(miss).seal).toBeUndefined();
    moments.blockTick = -Infinity;
    miss.ball.chaser = 3;
    expect(pick(miss).seal).toBeUndefined();
    motion.boarding = true;
    expect(pick(miss)).toMatchObject({ anim: 'rebound', seal: undefined });
  });

  it('sets, braces and turns on either end, including fresh seeks into the miss and the floor pickup', () => {
    const sim = game();
    let s = sim.snapshot();
    const live = new Stage(s);
    const history: HoopsSnapshot['events'] = [];
    while (s.tick < 2597) {
      const prev = s;
      sim.step();
      s = sim.snapshot();
      history.push(...s.events);
      if (s.tick < 550 || (s.tick > 596 && s.tick < 2570)) continue;
      readMoments(history, s.tick, live.moments, s.men);
      live.update(prev, s, 1, TICK_S, false);
      const first = s.tick < 600;
      const [start, brace, turn, end, id] = first ? [555, 557, 567, 571, 3] : [2577, 2580, 2593, 2597, 9];
      if (s.tick < start) continue;
      if (s.tick >= end) {
        expect(live.bodies[id]!.picture.seal).toBeUndefined();
        if (s.tick === 584) expect(live.ball.by).toBe(s.events.find(e => e.kind === 'rebound')!.player);
        continue;
      }
      const pic = live.bodies[id]!.picture;
      expect(pic.seal).toBe(s.tick < brace ? 'set' : s.tick < turn ? 'brace' : 'turn');
      expect(holding(pic)).toBe(false);
      expect(live.bodies[id]!.up).toBe(0);
      const seek = new Stage(s);
      readMoments(history, s.tick, seek.moments, s.men);
      seek.update(s, s, 1, 0, true);
      expect(seek.bodies[id]!.picture).toEqual(pic);
      expect(seek.ball.by).toBe(live.ball.by);
    }
  });
});
