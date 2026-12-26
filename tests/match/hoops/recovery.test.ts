import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { Stage } from '../../../src/match/hoops/view/stage';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';

describe('caught on the wrong foot', () => {
  it('plants alternating shoes and continues the pursuit through paused ticks', () => {
    const { home, away } = labSides('red', 'blue');
    const sim = new HoopsSim(home, away, 10);
    for (let i = 0; i < 3847; i++) sim.step();
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const steps = new Set<number>();
    const planted: number[][] = [];
    for (let tick = 3848; tick <= 3857; tick++) {
      sim.step();
      const s = sim.snapshot();
      stage.update(prev, s, 1, 0, true);
      prev = s;
      const b = stage.bodies[5]!;
      if (tick < 3849) continue;
      expect(s.recovery?.defender).toBe(5);
      if (tick >= 3854) {
        expect(b.picture.anim).toBe('run');
        steps.add(b.picture.frame);
      } else {
        const pose = hooperPose(b.hooper.look, b.picture);
        const leg = tick <= 3850 ? pose.near : pose.far;
        planted.push([b.x + leg.ankle[0] / 4, b.ground + leg.ankle[1] / 4]);
      }
    }
    for (const i of [0, 2]) {
      const [x, y] = planted[i]!;
      const [u, v] = planted[i + 1]!;
      expect(Math.hypot(x - u, y - v)).toBeLessThan(1);
    }
    expect(steps.size).toBeGreaterThan(1);
  });

  it('only reacts once the driver has beaten his own defender, even through a seek', () => {
    const { home, away } = labSides('red', 'blue');
    const sim = new HoopsSim(home, away, 7);
    let prev = sim.snapshot();
    const stage = new Stage(prev);
    const chasing = () => stage.bodies.filter(b => b.picture.recovery !== undefined);
    let drives = 0;
    while (!sim.finished && drives < 4) {
      sim.step();
      const s = sim.snapshot();
      const drive = s.events.find(e => e.kind === 'drive');
      if (drive) {
        expect(!!s.recovery).toBe(drive.detail === 'blow-by');
        if (s.recovery) {
          drives++;
          stage.update(prev, s, 0.99, 0, true);
          expect(chasing()).toHaveLength(0);
          stage.update(s, s, 1, 0, true);
          const body = stage.bodies[s.recovery.defender]!;
          expect(chasing()).toEqual([body]);
          expect(body.picture.recovery).toBe(0);
          expect(body.picture.ball).toBe(false);
          expect(s.players[s.recovery.defender]!.job).toBe('guard');
          expect(s.players[s.recovery.defender]!.side).not.toBe(drive.side);
          const { recovery, ...plain } = body.picture;
          expect(pictureKey(body.picture)).not.toBe(pictureKey(plain));
          expect(hooperPose(body.hooper.look, body.picture)).not.toEqual(hooperPose(body.hooper.look, plain));
          // At a quarter second the fresh player is sprinting. On tired legs
          // he is still turning. Neither steals the ball or changes the outcome.
          const r = { ...s.recovery, start: s.tick - 5, speed: 3 };
          const man = s.players[r.defender]!.man;
          for (const legs of [95, 45]) {
            const frame = { ...s, recovery: r, men: s.men.map((m, j) => j === man ? { ...m, legs } : m) };
            stage.update(frame, frame, 1, 0, true);
            expect(body.picture.anim).toBe(legs === 95 ? 'run' : 'defend');
            expect(body.picture.recovery).toBe(legs === 95 ? 3 : 2);
            if (legs === 95) {
              const { recovery, ...running } = body.picture;
              const pose = hooperPose(body.hooper.look, body.picture);
              const ordinary = hooperPose(body.hooper.look, running);
              expect(pose.near).toEqual(ordinary.near);
              expect(pose.far).toEqual(ordinary.far);
              expect(pose.nearArm).not.toEqual(ordinary.nearArm);
            }
          }
          stage.update(prev, prev, 1, 0, true);
          expect(chasing()).toHaveLength(0);
        }
      }
      prev = s;
    }
    expect(drives).toBe(4);
  });
});
