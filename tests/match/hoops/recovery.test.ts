import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { Stage } from '../../../src/match/hoops/view/stage';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';

describe('caught on the wrong foot', () => {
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
          stage.update(prev, prev, 1, 0, true);
          expect(chasing()).toHaveLength(0);
        }
      }
      prev = s;
    }
    expect(drives).toBe(4);
  });
});
