import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperMen } from '../../../src/match/hoops/view/art/hooper/cast';
import { holding, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose, type Arm, type Pose } from '../../../src/match/hoops/view/art/hooper/poses';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const man = hooperMen(new HoopsSim(home, away, 11).snapshot().men)[0]!;
const arms = ['nearArm', 'farArm'] as const;
const moved = (a: Arm, b: Arm, joint: 'elbow' | 'wrist') => Math.hypot(
  (b[joint][0] - b.shoulder[0]) - (a[joint][0] - a.shoulder[0]),
  (b[joint][1] - b.shoulder[1]) - (a[joint][1] - a.shoulder[1]),
);

// Keep the lead-in and inter-tick pictures. A seek alone misses a turn inherited from the last stride.
function live(seed: number, id: number, tick: number) {
  const game = new HoopsSim(home, away, seed);
  while (game.tick < tick - 40) game.step();
  let prev = game.snapshot();
  const stage = new Stage(prev);
  const history: HoopsEvent[] = [];
  const frames = [];
  while (prev.tick <= tick + 2) {
    game.step();
    const cur = game.snapshot();
    history.push(...cur.events);
    readMoments(history, cur.tick, stage.moments, cur.men);
    for (const part of [0, 1, 2]) {
      stage.update(prev, cur, part / 3, 1 / 60, !part && prev.tick === tick - 40, history);
      const b = stage.bodies[id]!;
      if (prev.tick < tick - 2) continue;
      const owners = stage.bodies.filter(body => holding(body.picture)).length + Number(stage.ball.loose);
      frames.push({ ...b.picture, t: prev.tick + part / 3, owners, x: stage.ball.x, by: stage.ball.by,
        gripX: stage.ball.x - b.x, gripY: stage.ball.height - b.up });
    }
    prev = cur;
  }
  return frames;
}

describe('offensive movement through the catch, release and landing', () => {
  it.each([[5, 1, 8939], [11, 6, 11500]] as const)('faces the outgoing pass from the wind-up, seed %i player %i tick %i', (seed, id, tick) => {
    const frames = live(seed, id, tick);
    const release = frames.find(f => f.t === tick)!;
    const dx = frames.find(f => f.t === tick + 2)!.x - release.x;
    expect(Math.abs(dx)).toBeGreaterThan(5);
    expect(release.frame).toBe(3);
    for (const f of frames) {
      expect(f.owners).toBe(1);
      expect(f.by).toBe(f.t < tick ? id : -1);
      expect(f).toMatchObject({ anim: 'pass', left: dx < 0, view: release.view });
    }
  });

  it.each([373, 7011])('gathers across the body before a short opposite-side pass, seed 5 tick %i', tick => {
    const frames = live(5, 5, tick).filter(f => f.t >= tick - 0.5 && f.by === 5);
    expect(frames[0]!.left).toBe(true);
    expect(frames[1]).toMatchObject({ anim: 'pass', left: false });
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!, b = frames[i]!;
      expect(Math.hypot(b.gripX - a.gripX, b.gripY - a.gripY)).toBeLessThan(12);
    }
  });

  it.each([['dribble', 1124, 3], ['rebound', 269, 8]] as const)('cushions a %s into the first hold at tick %i', (anim, tick, id) => {
    const frames = live(5, id, tick);
    const before = frames.filter(f => f.t < tick).pop()!;
    const after = frames.find(f => f.t === tick)!;
    expect(before.anim).toBe(anim);
    expect(after).toMatchObject({ anim: 'hold', ball: true, owners: 1 });
    expect(Math.hypot(after.gripX - before.gripX, after.gripY - before.gripY)).toBeLessThan(12);
  });

  it('meets the pass with both hands and finishes cushioning it before the quick return', () => {
    const frames = live(11, 2, 5595);
    expect(frames[0]).toMatchObject({ anim: 'receive', frame: 3 });
    for (const f of frames.filter(f => f.t < 5596)) {
      expect(f).toMatchObject({ anim: 'receive', view: frames[0]!.view, left: frames[0]!.left, ball: true, owners: 1 });
    }
    expect(frames.find(f => f.t === 5596)).toMatchObject({ anim: 'pass', frame: 1, ball: true });
  });

  it('keeps the elbow on the same side through a small tuck and the breathing grip', () => {
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const view of VIEWS) {
      const look = { ...man.look, build };
      for (const [anim, first] of [['receive', 5], ['hold', 0]] as const) {
        const at = (frame: number) => hooperPose(look, { anim, view, left: false, ball: true, moving: false, frame });
        const a = at(first), b = at(first + 1);
        for (const arm of arms) {
          const wrist = moved(a[arm], b[arm], 'wrist');
          expect(moved(a[arm], b[arm], 'elbow'), [build, view, anim, arm].join('/')).toBeLessThan(wrist + 5);
        }
      }
    }
  });

  it('brings the elbow down with a secured rebound before settling into a hold', () => {
    for (const h of hooperMen(new HoopsSim(home, away, 1).snapshot().men)) for (const view of VIEWS) {
      const p = { view, left: true, moving: false, ball: true };
      const landed = hooperPose(h.look, { ...p, anim: 'rebound', frame: 6 });
      const hold = hooperPose(h.look, { ...p, anim: 'hold', frame: 2 });
      expect(moved(landed.farArm, hold.farArm, 'elbow'), [h.number, view].join('/')).toBeLessThan(15);
    }
  });

  it.each(['low', 'scoop'] as const)('reaches a %s pickup without stretching the upper arm down past the wrist', kind => {
    for (const build of ['lean', 'athletic', 'stocky'] as const) for (const view of VIEWS) {
      const start = { view, left: false, ball: true };
      const before = hooperPose({ ...man.look, build }, { ...start, anim: 'dribble', frame: 7, moving: true,
        handle: kind === 'scoop' ? 'off' : undefined });
      const after = hooperPose({ ...man.look, build }, { ...start, anim: 'hold', frame: 2, moving: false,
        ...(kind === 'scoop' ? { handle: 'scoop' } : { entry: 1 }) });
      for (const arm of arms) {
        const { shoulder, elbow, wrist } = after[arm];
        const label = [build, view, arm].join('/');
        expect(Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]), label).toBeLessThan(29);
        expect(Math.hypot(elbow[0] - wrist[0], elbow[1] - wrist[1]), label).toBeGreaterThan(9);
        if (view === 'front' && arm === (kind === 'scoop' ? 'nearArm' : 'farArm')) {
          expect(moved(before[arm], after[arm], 'elbow'), label).toBeLessThan(15);
        }
      }
    }
  });

  it('keeps a bent forearm over the protected bounce as the other hand closes on it', () => {
    for (const build of ['lean', 'athletic', 'stocky'] as const) {
      const look = { ...man.look, build };
      const p = { view: 'front' as const, left: false, ball: true };
      const hold = hooperPose(look, { ...p, anim: 'hold', frame: 2, moving: false });
      for (let frame = 0; frame < 12; ++frame) {
        const { farArm } = hooperPose(look, { ...p, anim: 'dribble', handle: 'shield', frame, moving: true });
        const { elbow, wrist } = farArm;
        expect(Math.hypot(elbow[0] - wrist[0], elbow[1] - wrist[1]), [build, frame].join('/')).toBeGreaterThan(9);
        if (frame === 11) expect(moved(farArm, hold.farArm, 'elbow')).toBeLessThan(15);
      }
    }
  });

  it('keeps the lead elbow out when a shot starts with the ball already at the chest', () => {
    const look = { ...man.look, build: 'stocky' as const, stature: 1 };
    const p = { anim: 'jumpShot' as const, frame: 0, view: 'front' as const, left: false, ball: true, moving: false };
    const start = hooperPose(look, { ...p, handle: 'scoop', entry: -1 });
    const gather = hooperPose(look, { ...p, handle: 'centre', entry: -0.5 });
    expect(moved(start.nearArm, gather.nearArm, 'elbow')).toBeLessThan(15);
  });

  it('brings the same grip into the screen, Red #42 in seed 1 at tick 4543', () => {
    const hold = hooperPose(man.look, { anim: 'hold', frame: 2, view: 'front', left: false, moving: false, ball: true });
    const protect = hooperPose(man.look, { anim: 'protect', frame: 6, view: 'front', left: false, moving: false, ball: true });
    for (const arm of arms) {
      expect(moved(hold[arm], protect[arm], 'elbow')).toBeLessThan(moved(hold[arm], protect[arm], 'wrist') + 5);
    }
  });

  it('pivots over the bounce without changing the hand on screen, seed 5 #5 at tick 9556', () => {
    const frames = live(5, 0, 9556);
    const before = frames.filter(f => f.t < 9556).pop()!;
    const after = frames.find(f => f.t === 9556)!;
    const look = hooperMen(new HoopsSim(home, away, 5).snapshot().men)[5]!.look;
    const a = hooperPose(look, before), b = hooperPose(look, after);
    expect(before).toMatchObject({ anim: 'dribble', view: 'front', left: true });
    expect(after).toMatchObject({ anim: 'dribble', view: 'front', left: false, handle: 'off' });
    expect(a.farArm.hand).toBe('palm');
    expect(b.nearArm.hand).toBe('palm');
    expect(Math.abs(after.x - before.x)).toBeLessThan(4);
    // The front head's centre is four texels to the right of the collar before the mirror.
    expect(Math.abs(a.neck[0] + b.neck[0] + 8 - 224)).toBeLessThan(20);
  });

  it('keeps the eyes visible under the rising ball and during the follow-through', () => {
    for (const shotForm of ['standard', 'snap', 'high'] as const) {
      const h = { ...man, look: { ...man.look, shotForm } };
      for (const anim of ['jumpShot', 'layup'] as const) for (const view of ['front', 'side'] as const) {
        if (anim === 'layup' && shotForm !== 'standard') continue;
        for (let frame = 1; frame < 8; ++frame) {
          const p: HooperPicture = { anim, view, frame, left: false, moving: false, ball: frame < 5 };
          const pose = hooperPose(h.look, p);
          // Count only pixels that change with a blink. Paint the same head with the hands
          // below it in the layer order to get the unobstructed eye area for this frame.
          const eyes = (q: Pose, ball: boolean) => {
            const draw = (blink: boolean) => paintHooper(h, { ...p, ball }, { pose: q, blink }).data;
            const open = draw(false), closed = draw(true);
            let n = 0;
            for (let i = 0; i < open.length; i += 4) if (open[i] !== closed[i] || open[i + 1] !== closed[i + 1] || open[i + 2] !== closed[i + 2]) n++;
            return n;
          };
          const clear = eyes({ ...pose, nearArm: { ...pose.nearArm, layer: 'over' }, farArm: { ...pose.farArm, layer: 'over' } }, false);
          expect(eyes(pose, p.ball), [anim, shotForm, view, frame].join('/')).toBeGreaterThan(0.85 * clear);
        }
      }
    }
  });

  it('keeps a visible bend through the front gather and the runner’s half-frames', () => {
    for (const h of hooperMen(new HoopsSim(home, away, 5).snapshot().men)) {
      for (const [anim, flair, frame] of [
        ['layup', undefined, 1], ['pass', undefined, 1], ['jumpShot', undefined, 1], ['jumpShot', undefined, 2],
        ['layup', 'scoop', 1], ['layup', 'scoop', 2], ['jumpShot', 'floater', 1],
      ] as const) {
        const pose = hooperPose(h.look, { anim, flair, frame, rising: !!flair, view: 'front', left: false, moving: false, ball: true });
        for (const arm of arms) {
          const { shoulder, elbow, wrist } = pose[arm];
          for (const end of [shoulder, wrist]) {
            expect(Math.hypot(end[0] - elbow[0], end[1] - elbow[1]), [h.number, anim, flair, frame, arm].join('/')).toBeGreaterThan(9);
          }
        }
      }
    }
  });

  it('relaxes the arms over the descent instead of snapping into a shrug on landing', () => {
    for (const view of VIEWS) for (const anim of ['jumpShot', 'layup'] as const) {
      const at = (frame: number) => hooperPose(man.look, { anim, view, frame, left: false, moving: false, ball: false });
      for (const frame of [5, 6]) for (const arm of arms) {
        const a = at(frame)[arm], b = at(frame + 1)[arm];
        expect(moved(a, b, 'wrist'), [anim, view, frame, arm].join('/')).toBeLessThan(50);
        expect(moved(a, b, 'elbow')).toBeLessThan(36);
      }
    }
  });

  it('takes a step-back or runner up the front of the shirt in the rear view', () => {
    for (const flair of ['stepBack', 'scoop', 'floater'] as const) for (let frame = 0; frame < 5; frame++) {
      const anim = flair === 'scoop' ? 'layup' : 'jumpShot';
      const p: HooperPicture = { anim, view: 'back', left: false, moving: false, ball: true, frame, flair };
      const pose = hooperPose(man.look, p);
      for (const arm of arms) expect(pose[arm].layer, [flair, frame, arm].join('/')).toBe('behind');
    }
  });

  it('keeps both hands behind the jersey during the rear pickup', () => {
    const leather = new Set([0x7c2f16, 0xb84d18, 0xe8761f, 0xfb9a3c, 0xffcf8a]);
    for (const anim of ['hold', 'pass', 'jumpShot', 'layup'] as const) for (const handle of ['scoop', 'centre'] as const) {
      const p: HooperPicture = { anim, handle, frame: 0, view: 'back', left: false, moving: false, ball: true };
      const pose = hooperPose(man.look, p);
      for (const arm of arms) expect(pose[arm].layer).toBe('behind');
      const sprite = paintHooper(man, p);
      let visible = 0;
      for (let y = -7; y < 7; y++) for (let x = -7; x < 7; x++) {
        const at = sprite.get(Math.round(pose.ball[0] / 2) + x, Math.round(pose.ball[1] / 2) + y);
        if (at.alpha && leather.has(at.color)) ++visible;
      }
      expect(visible).toBeGreaterThan(30);
    }
  });
});
