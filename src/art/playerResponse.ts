// Shared by the match and the shooting cage. Offsets are from the collar and
// shoulders in the large figure's drawing texels. The drill scales them down.
import type { Brows, Mouth } from './playerExpression';
import type { ReactionStyle } from './playerFigure';

export interface PlayerResponse {
  kind: 'score' | 'support' | 'setback';
  /** One pass through eight beats. The last goes back to his actual job. */
  beat: number;
  tired: boolean;
  /** A forward crashing the boards keeps both arms ready. */
  faceOnly?: boolean;
  /** Reach left in the unmirrored picture, or keep it personal without a teammate. */
  hand?: 'near' | 'self';
}

type Hand = readonly [x: number, y: number, shape: 'open' | 'fist' | 'point' | 'guard', aim: number];
interface Gesture {
  lean: number;
  drop: number;
  tilt: number;
  chin: number;
  near: Hand;
  far: Hand;
  eyes: Brows;
  mouth: Mouth;
}

// Feet, playing time and the player’s existing skills stay with the underlying action.
const gestures: Record<ReactionStyle, { good: Gesture; bad: Gesture }> = {
  steady: {
    good: { lean: -2, drop: -2, tilt: -4, chin: -6, near: [-9, 29, 'fist', 90], far: [14, 18, 'fist', 35], eyes: 'lift', mouth: 'smile' },
    bad: { lean: 3, drop: 4, tilt: 3, chin: 8, near: [-10, 31, 'guard', 99], far: [10, 30, 'guard', 72], eyes: 'wince', mouth: 'closed' },
  },
  showman: {
    good: { lean: -5, drop: -5, tilt: -12, chin: -12, near: [-29, 14, 'open', 160], far: [20, -35, 'guard', 40], eyes: 'lift', mouth: 'smirk' },
    bad: { lean: -8, drop: -2, tilt: 8, chin: -16, near: [-34, -4, 'open', -121], far: [35, -2, 'open', -60], eyes: 'wince', mouth: 'parted' },
  },
  quiet: {
    good: { lean: 5, drop: 4, tilt: 0, chin: 18, near: [-4, 32, 'guard', 90], far: [5, 32, 'guard', 90], eyes: 'level', mouth: 'smirk' },
    bad: { lean: 1, drop: 0, tilt: -3, chin: -5, near: [-9, 33, 'fist', 80], far: [6, 30, 'fist', 83], eyes: 'knit', mouth: 'closed' },
  },
  enforcer: {
    good: { lean: -3, drop: -3, tilt: -4, chin: -9, near: [21, 10, 'fist', -25], far: [35, -6, 'open', -84], eyes: 'level', mouth: 'smile' },
    bad: { lean: 7, drop: 3, tilt: -9, chin: 5, near: [-15, 20, 'fist', 100], far: [30, -4, 'open', -93], eyes: 'knit', mouth: 'closed' },
  },
  veteran: {
    good: { lean: -4, drop: -1, tilt: 0, chin: -4, near: [-35, 13, 'guard', 170], far: [35, 13, 'guard', 10], eyes: 'level', mouth: 'smile' },
    bad: { lean: 3, drop: 5, tilt: 5, chin: 6, near: [-30, 20, 'guard', 155], far: [35, 8, 'guard', 5], eyes: 'wince', mouth: 'closed' },
  },
  young: {
    good: { lean: -6, drop: -8, tilt: 8, chin: -11, near: [-22, -31, 'open', -115], far: [22, -29, 'open', -65], eyes: 'lift', mouth: 'smile' },
    bad: { lean: 7, drop: 7, tilt: -6, chin: 11, near: [-20, 13, 'fist', -25], far: [16, -15, 'fist', -95], eyes: 'wince', mouth: 'parted' },
  },
  hothead: {
    good: { lean: 7, drop: 2, tilt: 11, chin: -13, near: [-18, -17, 'fist', -80], far: [19, 7, 'fist', -80], eyes: 'lift', mouth: 'parted' },
    bad: { lean: 8, drop: 6, tilt: -10, chin: 16, near: [-21, 28, 'fist', 114], far: [26, 25, 'fist', 64], eyes: 'knit', mouth: 'closed' },
  },
  leader: {
    good: { lean: 7, drop: -3, tilt: -9, chin: -7, near: [-12, 24, 'guard', 88], far: [38, -12, 'point', -17], eyes: 'lift', mouth: 'parted' },
    bad: { lean: 9, drop: 4, tilt: 7, chin: 7, near: [16, 7, 'fist', -42], far: [39, 6, 'point', 10], eyes: 'knit', mouth: 'closed' },
  },
};

export function gestureFor(style: ReactionStyle = 'steady', { kind, beat, tired, hand: direction }: PlayerResponse) {
  const bad = kind === 'setback';
  const g = bad ? gestures[style].bad : gestures[style].good;
  // A long folded wrist, a single nod or a quick second bounce.
  const envelope = style === 'showman' && !bad ? [0.55, 0.9, 1, 1, 1, 1, 0.5, 0]
    : style === 'quiet' ? [0.1, 0.4, 0.85, 1, 0.6, 0.15, 0, 0]
    : style === 'young' && !tired ? [0.2, 0.75, 1, 0.85, 0.4, 0.85, 0.45, 0]
    : [0.15, 0.5, 0.85, 1, 1, 0.75, 0.35, 0];
  const strength = envelope[beat] ?? 0;
  const release = style === 'hothead' && bad && beat >= 4;
  // A veteran presses both palms down. The frustrated player releases
  // clenched fists as he exhales. Keep a shorter reach on tired legs.
  const press = style === 'veteran' ? [0, -8, -9, 0, 6, 8, 6, 0][beat] ?? 0 : 0;
  const reverse = direction === 'near';
  const hand = ([x, y, shape, aim]: Hand): Hand => [
    x * (reverse ? -1 : 1) * (tired ? 0.8 : 1), tired ? (y + press) * 0.65 + 10 : y + press,
    release ? 'open' : shape, reverse ? 180 - aim : aim,
  ];
  // An assist and a cheer from the bench cannot borrow the shooter's follow-through.
  const far: Hand = direction === 'self' ? [13, 28, 'fist', 70]
    : kind === 'support' && style === 'showman' ? [30, -22, 'open', -55] : g.far;
  return {
    ...g, strength, lean: g.lean + (tired ? 4 : 0), drop: g.drop + (tired ? 7 : 0),
    chin: (g.chin + (tired ? 6 : 0)) * (reverse ? -1 : 1), tilt: reverse ? -g.tilt : g.tilt,
    near: hand(reverse ? far : g.near), far: hand(reverse ? g.near : far),
    eyes: tired ? 'heavy' as const : release ? 'level' as const : g.eyes,
    mouth: release || (tired && bad) ? 'parted' as const : g.mouth,
  };
}
