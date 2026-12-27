import { describe, expect, it } from 'vitest';
import { hooperAnchors, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperTeam } from '../../../src/match/hoops/view/art/hooper/cast';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { FRAMES, VIEWS, type Challenge, type HooperPicture, type View } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';

const players = hooperTeam([
  { name: 'Guard', side: 'home', num: 5, pos: 'PG', heightCm: 186 },
  { name: 'Centre', side: 'away', num: 13, pos: 'C', heightCm: 207 },
]);
const challenges: Challenge[] = ['chase', 'rim', 'close'];
const picture = (view: View, challenge: Challenge, frame: number): HooperPicture =>
  ({ anim: 'contest', view, challenge, frame, left: false, moving: false, ball: false });

describe('shot challenges', () => {
  it('keeps each approach distinct in the store and leaves unrelated actions alone', () => {
    const p = picture('side', 'chase', 3);
    const keys = [...challenges, undefined].map(challenge => pictureKey({ ...p, challenge }));
    expect(new Set(keys).size).toBe(4);
    expect(pictureKey({ ...p, anim: 'run' })).toBe(pictureKey({ ...p, anim: 'run', challenge: undefined }));
  });

  it('loads the knees, leads with the same hand, follows through and absorbs the landing', () => {
    for (const { look } of players) for (const view of VIEWS) for (const challenge of challenges) {
      const pose = (frame: number) => hooperPose(look, picture(view, challenge, frame));
      expect(pose(1).hip[1]).toBeGreaterThan(pose(0).hip[1]);
      expect(pose(2).hip[1]).toBeLessThan(pose(1).hip[1]);
      const peak = pose(3);
      expect(peak.farArm.wrist[1]).toBeLessThan(peak.neck[1] - 48);
      expect(peak.farArm.wrist[1]).toBeLessThan(pose(2).farArm.wrist[1]);
      expect(peak.farArm.wrist[1]).toBeLessThan(pose(4).farArm.wrist[1]);
      expect(pose(5).hip[1]).toBeGreaterThan(pose(4).hip[1]);
      const p = picture(view, challenge, 3);
      const hand = hooperAnchors(look, p).farHand;
      expect(hand.x).toBeGreaterThan(0);
      expect(hooperAnchors(look, { ...p, left: true }).farHand).toEqual({ x: -hand.x, y: hand.y });
    }
  });

  it('separates a running sweep, two-handed wall and checked high hand at the apex', () => {
    for (const { look } of players) for (const view of VIEWS) {
      const apex = (kind: Challenge) => hooperPose(look, picture(view, kind, 3));
      const chase = apex('chase'), rim = apex('rim'), close = apex('close');
      expect(chase.neck[0] - chase.hip[0]).toBeGreaterThan(10);
      expect(chase.farArm.wrist[0]).toBeGreaterThan(close.farArm.wrist[0] + 16);
      expect(chase.near.ankle[0]).toBeLessThan(rim.near.ankle[0] - 10);
      expect(Math.abs(rim.neck[0] - rim.hip[0])).toBeLessThan(4);
      expect(rim.nearArm.wrist[1]).toBeLessThan(rim.neck[1] - 48);
      expect(close.nearArm.wrist[1]).toBeGreaterThan(close.neck[1]);
      expect(close.neck[0]).toBeLessThanOrEqual(close.hip[0]);
    }
  });

  it('keeps fingertips and trailing shoes inside every painted cell', () => {
    for (const h of players) for (const view of VIEWS) for (const challenge of challenges) {
      for (let frame = 0; frame < FRAMES.contest; frame++) {
        const p = picture(view, challenge, frame);
        const { data, w, h: height } = paintHooper(h, p);
        const ink = (x: number, y: number) => data[4 * (y * w + x) + 3];
        const border = Array.from({ length: w }, (_, x) => ink(x, 0) || ink(x, height - 1))
          .concat(Array.from({ length: height }, (_, y) => ink(0, y) || ink(w - 1, y)));
        expect(border.some(Boolean), pictureKey(p)).toBe(false);
      }
    }
  });
});
