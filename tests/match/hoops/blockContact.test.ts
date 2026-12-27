import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { ANIM, readMoments } from '../../../src/match/hoops/view/anim';
import { hooperAnchors } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { holding } from '../../../src/match/hoops/view/art/hooper/picture';
import { HOOPER_SCALE, Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');

describe('blocked shot contact', () => {
  it.each([
    [1, 7935, 'away'], [3, 1399, 'home'], [11, 5736, 'home'], [6, 10863, 'home'],
    // A tall defender in front of the ball can need a low, folded reach.
    [32, 4890, 'away'], [16, 505, 'home'], [30, 993, 'home'],
    // The release can also fall outside his sprite at the opposite angle.
    [63, 2305, 'home'], [116, 4861, 'away'], [46, 5773, 'home'],
  ] as const)('seed %i tick %i meets the release with one open hand', (seed, tick, side) => {
    const sim = new HoopsSim(home, away, seed);
    // Include the lob pass so the receiver is in the air before the block.
    while (sim.state.tick < tick - 30) sim.step();
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const history = [...prev.events];
    const directions = new Set<boolean>();
    let last = { x: 0, y: 0 };
    let touches = 0;
    while (prev.tick < tick + 7) {
      sim.step();
      const cur = sim.snapshot();
      history.push(...cur.events);
      readMoments(history, cur.tick, stage.moments, cur.men);
      for (let k = 0; k < 3; k++) {
        stage.update(prev, cur, k / 3, 1 / 60, false);
        const { ball, bodies, moments: m } = stage;
        const elapsed = (stage.ctx.time - tick) * TICK_S;
        expect(bodies.filter(b => holding(b.picture)).length + Number(ball.loose)).toBe(1);
        const hands = bodies.filter(b => b.picture.swat);
        if (elapsed < 0 || elapsed > ANIM.blockHit + 0.09) expect(hands).toHaveLength(0);
        if (elapsed >= 0 && elapsed < 0.3) directions.add(bodies[m.blockPlayer]!.picture.left);
        const y = ball.ground - ball.height;
        if (Math.abs(elapsed - ANIM.blockHit) < 1 / 60) {
          touches++;
          const b = bodies[m.blockPlayer]!;
          expect(hands).toEqual([b]);
          expect(b.hooper.strip.side).toBe(side);
          expect(holding(b.picture)).toBe(false);
          expect(pictureKey(b.picture)).not.toBe(pictureKey({ ...b.picture, swat: undefined }));
          expect(ball.by).toBe(elapsed < ANIM.blockHit ? m.blockOn : -1);
          const hand = hooperAnchors(b.hooper.look, b.picture).farHand;
          // Project onto the actual open fingers. A nearby wrist pointing
          // away from the ball is not a touch. The ball radius is 3.5 px.
          const aim = hooperPose(b.hooper.look, b.picture).farArm.aim * Math.PI / 180;
          const dx = Math.cos(aim) * (b.picture.left ? -1 : 1);
          const dy = Math.sin(aim);
          const x = ball.x - b.x - hand.x * HOOPER_SCALE;
          const h = y - b.ground + b.up - hand.y * HOOPER_SCALE;
          const along = Math.max(0, Math.min(5, x * dx + h * dy));
          expect(Math.hypot(x - along * dx, h - along * dy)).toBeLessThan(3.5);
          expect(Math.hypot(last.x - ball.x, last.y - y)).toBeLessThan(3);
        }
        last = { x: ball.x, y };
      }
      prev = cur;
    }
    expect(touches).toBe(2);
    expect(directions.size).toBe(1);
  });
});
