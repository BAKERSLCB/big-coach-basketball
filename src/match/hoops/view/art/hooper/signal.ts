import { sum } from '../../../../../labs/art/chibi/ink';
import type { HooperPicture, Signal, View } from './picture';
import type { Arm, Pose } from './poses';

/** Only a three-quarter view can glance across the shirt. A profile
 * turns one step towards or away from the camera instead. */
export function mirroredGlance(view: View, signal?: Signal): boolean {
  return view !== 'side' && !!signal?.near;
}

/** The legs still face their direction of travel. Glance over a shoulder instead of
 * turning the head all the way round when the handler is behind the runner. */
export function headView(p: HooperPicture): View {
  if (p.exit === 'glance' || p.exit === 'appeal') return p.view === 'side' ? 'front' : 'side';
  const s = p.signal;
  if (!s || mirroredGlance(p.view, s)) return p.view;
  if (s.near && s.gaze === 'side') return 'front';
  return p.view !== 'side' && s.gaze !== 'side' && p.view !== s.gaze ? 'side' : s.gaze;
}

// Elbow from shoulder, wrist from elbow, then fingers from horizontal. The arm
// unfolds outside the cheek. In profile the shoulder starts further in.
type Reach = readonly [number, number, number, number, number];
function reach(s: Signal, side: boolean): Reach {
  if (s.kind === 'warn' || s.kind === 'debut') {
    const angle = s.pitch ?? 0;
    const upper = (angle < -30 ? angle + 32 : angle + 16) * Math.PI / 180;
    const lower = (angle < -30 ? angle : angle - 17) * Math.PI / 180;
    return [20 * Math.cos(upper), 20 * Math.sin(upper), 18 * Math.cos(lower), 18 * Math.sin(lower), angle];
  }
  if (s.kind === 'credit') return side ? [18, 10, 15, -12, 0] : [16, 11, 10, -16, 0];
  if (s.beat === 2) return [18, 2, side ? 13 : 8, side ? -13 : -16, -63];
  if (s.kind === 'cut') return [20, -6, 13, -14, -32];
  return side ? [15, -16, 9, -17, -78] : [12, -17, 7, -18, -82];
}

/** Check, lift, show, lower. Both original shoes and the free arm keep their beat. */
export function signalPose(base: Pose, s: Signal, view: View): Pose {
  const sign = s.near ? -1 : 1;
  const reply = s.kind === 'credit' || s.kind === 'debut';
  const point = s.kind === 'warn' || s.kind === 'debut';
  const nod = reply && s.beat === 3;
  const pose: Pose = {
    ...base,
    headAngle: (mirroredGlance(view, s) ? -1 : 1) * (nod ? 12 : s.beat === 0 ? -4 : -9),
    headLift: base.headLift + (nod ? 4 : -1),
    mouth: reply ? 'smile' : 'parted',
  };
  if (s.beat === 0) return pose;
  const arm = s.near ? 'nearArm' : 'farArm';
  const high = s.kind === 'call' && s.beat === 3;
  const load = s.kind === 'cut' && s.beat === 3;
  const shoulder = sum(base[arm].shoulder, sign * (high ? 6 : 2), high ? -7 : load ? -3 : 0);
  const wind: Reach = point ? [12, 15, 13, -12, s.pitch ?? 0] : [12, 15, 18, -4, -17];
  const [x, y, dx, dy, aim] = s.beat === 1 ? wind : reach(s, view === 'side');
  const elbow = sum(shoulder, sign * x, y);
  const hand: Arm['hand'] = point ? 'point' : reply ? s.beat === 1 ? 'fist' : 'thumb' : 'open';
  pose[arm] = {
    shoulder, elbow, wrist: sum(elbow, sign * dx, dy),
    hand, aim: s.near ? 180 - aim : aim, layer: 'over',
  };
  return pose;
}
