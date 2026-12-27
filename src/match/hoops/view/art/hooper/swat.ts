// Drawing texels, before the left-facing reflection. The wrist sits just outside
// the ball and the open fingers (20 texels long) brush its surface.
import type { Arm, Pose } from './poses';

const RAD = Math.PI / 180;
const PALM = 19;

/** Degrees from vertical and how far the elbow folds in, in drawing texels. */
export interface Swat {
  angle: number;
  bend: number;
}

const length = (a: Arm): number => Math.hypot(a.wrist[0] - a.shoulder[0], a.wrist[1] - a.shoulder[1]);

/** Quantise both joints so moving a fraction of a pixel doesn't cost a new painting. */
export function swatTarget(arm: Arm, x: number, y: number, width: number): { swat: Swat; x: number; y: number } {
  const [sx, sy] = arm.shoulder;
  const full = length(arm) + PALM;
  // On the near side of the rim, perspective can put the release level
  // with his shoulder. Fold the elbow and reach across at that height.
  const side = Math.min(x - sx, width - sx - 10);
  const above = Math.max(0, sy - y);
  const bend = Math.min(56, Math.max(0, 8 * Math.round((full - Math.hypot(side, above)) / 8)));
  const reach = full - bend;
  // Keep the wrist above the shoulder and fingertips inside the frame.
  const turn = Math.atan2(x - sx, above) / RAD;
  // A low release can be on either side of the shoulder, including across
  // the chest. Limit the hand by the edge it is actually reaching towards.
  const edge = turn < 0 ? sx : width - sx;
  const room = Math.asin(Math.min(1, (edge - 9) / reach)) / RAD;
  const limit = Math.min(72, 6 * Math.floor(room / 6));
  const angle = Math.max(-limit, Math.min(limit, 6 * Math.round(turn / 6)));
  return { swat: { angle, bend }, x: sx + Math.sin(angle * RAD) * reach, y: sy - Math.cos(angle * RAD) * reach };
}

/** The two halves of a contest arm are equal. Keep their lengths as the elbow folds out. */
export function swatPose(pose: Pose, { angle, bend }: Swat): Pose {
  const arm = pose.farArm;
  const [x, y] = arm.shoulder;
  const hand = length(arm) - bend;
  const half = Math.hypot(arm.elbow[0] - x, arm.elbow[1] - y);
  const out = Math.sqrt(Math.max(0, half * half - hand * hand / 4));
  const s = Math.sin(angle * RAD), c = Math.cos(angle * RAD);
  return { ...pose, farArm: {
    ...arm, hand: 'open', layer: 'top', aim: angle - 90,
    elbow: [x + s * hand / 2 + c * out, y - c * hand / 2 + s * out],
    wrist: [x + s * hand, y - c * hand],
  } };
}
