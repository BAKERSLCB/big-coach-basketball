import { describe, expect, it } from 'vitest';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { ANIM } from '../../../src/match/hoops/view/anim';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { hooperLook } from '../../../src/match/hoops/view/art/hooper/cast';
import { FRAMES, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { guardSlide } from '../../../src/match/hoops/view/guardSlide';
import { headingToScreen } from '../../../src/match/hoops/view/layout';
import { Stage } from '../../../src/match/hoops/view/stage';

const model = hooperLook({ name: 'Guard', num: 3, side: 'home', pos: 'PG', heightCm: 186 });
const pic: HooperPicture = { anim: 'defend', frame: 0, view: 'front', left: false, moving: true, ball: false };

describe('containing a guard', () => {
  it('opens with the correct shoe facing either way and plants the other through the whole half step', () => {
    for (const left of [false, true]) for (const tired of [false, true]) {
      // Include travel across the court, into depth and in between cached headings.
      for (const angle of [0, 0.18, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 4, -Math.PI / 2]) {
        const x = Math.cos(angle) * ANIM.shuffleM;
        const y = Math.sin(angle) * ANIM.shuffleM;
        const travel = headingToScreen(x, y);
        const slide = guardSlide(x, y, left, tired, true);
        const mirror = left ? -1 : 1;
        const positive = Math.abs(travel.x) < 0.001 ? travel.y < 0 : travel.x * mirror > 0;
        const first = positive ? 'far' : 'near';
        const second = positive ? 'near' : 'far';
        for (const view of VIEWS) {
          const pose = (frame: number) => hooperPose(model, { ...pic, frame, view, left, slide });
          const half = FRAMES.defend / 2;
          for (const [start, planted] of [[0, second], [half, first]] as const) {
            const origin = pose(start)[planted].ankle;
            for (let i = 1; i <= half; i++) {
              const q = pose(i + start);
              expect(q.far.ankle[0] - q.near.ankle[0]).toBeGreaterThan(30);
              const at = q[planted].ankle;
              const dx = mirror * (at[0] - origin[0]) / 4 + travel.x * i / FRAMES.defend;
              const dy = (at[1] - origin[1]) / 4 + travel.y * i / FRAMES.defend;
              expect(Math.hypot(dx, dy)).toBeLessThan(1);
            }
          }
        }
      }
    }
  });

  it('keeps the glide wide and level, loads the drive, and lets tired hands drop without shifting contact', () => {
    for (const view of VIEWS) {
      const pose = (stride: 'glide' | 'drive', tired = false, frame = 4) =>
        hooperPose({ ...model, motion: { ...model.motion!, stride } },
          { ...pic, frame, view, slide: guardSlide(1, -1, false, tired, true) });
      const glide = pose('glide');
      const drive = pose('drive');
      const tired = pose('drive', true);
      expect(glide.hip[1]).toBeLessThan(drive.hip[1]);
      expect(glide.farArm.wrist[0]).toBeGreaterThan(drive.farArm.wrist[0]);
      expect(tired.farArm.wrist[1]).toBeGreaterThan(drive.farArm.wrist[1] + 20);
      expect(tired.hip[1]).toBe(pose('drive', true, 5).hip[1]);
      expect(drive.hip[1]).toBeGreaterThan(pose('drive', false, 5).hip[1]);
      for (const leg of ['near', 'far'] as const) {
        expect(glide[leg].ankle).toEqual(drive[leg].ankle);
        expect(tired[leg].ankle).toEqual(drive[leg].ankle);
      }
      for (const q of [glide, drive, tired]) for (const a of [q.nearArm, q.farArm]) {
        expect(Math.hypot(a.elbow[0] - a.shoulder[0], a.elbow[1] - a.shoulder[1])).toBeLessThan(22);
        expect(a.elbow[1]).toBeGreaterThan(a.shoulder[1]);
      }
    }
    const key = (x: number, tired: boolean) => pictureKey({ ...pic, slide: guardSlide(x, 0, false, tired, true) });
    expect(new Set([key(1, false), key(-1, false), key(1, true), pictureKey(pic)]).size).toBe(4);
  });

  it('tracks a stepped replay by displacement even with a contrary heading, and rests only after stopping', () => {
    const sides = labSides('red', 'blue');
    const sim = new HoopsSim(sides.home, sides.away, 7);
    while (sim.snapshot().phase !== 'half-court') sim.step();
    const prev = structuredClone(sim.snapshot());
    const guard = prev.players.find(p => p.side !== prev.offence)!;
    guard.job = 'guard';
    guard.heading = { x: -1, y: 0 };
    const man = prev.men[guard.man]!;
    const stage = new Stage(prev);
    const body = stage.bodies[guard.id]!;
    const advance = (metres: number) => {
      const cur = structuredClone(prev);
      cur.tick++;
      cur.players[guard.id]!.at.x += metres;
      const before = structuredClone(cur);
      stage.update(prev, cur, 1, 0, true);
      expect(cur).toEqual(before);
      Object.assign(prev, cur);
      return body.picture;
    };
    man.legs = ANIM.tired;
    const step = ANIM.shuffleM / FRAMES.defend;
    for (let i = 0; i < FRAMES.defend; i++) {
      const f = advance(step);
      expect(f).toMatchObject({ anim: 'defend', moving: true, frame: i, slide: { tired: false } });
      expect(f.slide!.dx * (f.left ? -1 : 1)).toBeGreaterThan(0);
    }
    // A cut back takes the airborne shoe back out, instead of swapping feet.
    expect(advance(-step).frame).toBe(2);
    prev.men[guard.man]!.legs--;
    expect(advance(0.1 * TICK_S)).toMatchObject({ anim: 'defend', moving: true, slide: { tired: true } });
    expect(advance(0)).toMatchObject({ anim: 'spent', moving: false, slide: undefined });
    expect(advance(4 * TICK_S)).toMatchObject({ anim: 'trudge', slide: undefined });
    prev.players[guard.id]!.job = 'box-out';
    expect(advance(step)).toMatchObject({ anim: 'defend', slide: undefined });
  });
});
