// Use the actual image transform. This includes the snapped floor point, tilt
// and lift of a player, or the top-of-window correction on a loose shot.
import { ORIGIN_X, ORIGIN_Y, type Anchors } from './art/hooper/body';
import { HOOPER_SCALE } from './stage';
import { clearTraffic } from './traffic';

interface Point { x: number; y: number }
interface Sight extends Point { depth: number }
interface PlayerImage extends Sight { rotation: number }

export function carriedCentre(out: Sight, player: PlayerImage, grip: Point): void {
  const c = Math.cos(player.rotation), s = Math.sin(player.rotation);
  out.x = player.x + (c * grip.x - s * grip.y) * HOOPER_SCALE;
  out.y = player.y + (s * grip.x + c * grip.y) * HOOPER_SCALE;
  out.depth = player.depth;
}

/** Only a sprite painted later can obscure the ball. Its own carrier keeps
 * the artist's original order of hands, ball and body. */
export function throughPlayer(ball: Sight, player: PlayerImage, source: Uint8ClampedArray, scratch: Uint8ClampedArray,
  hands?: Pick<Anchors, 'nearHand' | 'farHand'>): boolean {
  if (player.depth <= ball.depth) return false;
  const dx = (ball.x - player.x) / HOOPER_SCALE;
  const dy = (ball.y - player.y) / HOOPER_SCALE;
  const c = Math.cos(player.rotation), s = Math.sin(player.rotation);
  const x = c * dx + s * dy, y = -s * dx + c * dy;
  let hx = 0, hy = 0;
  if (hands) {
    const a = hands.nearHand, b = hands.farHand;
    const near = Math.hypot(a.x - x, a.y - y), far = Math.hypot(b.x - x, b.y - y);
    // In frame texels the fingers reach ten and the ball radius is seven.
    const d = Math.min(near, far);
    if (d > 0 && d < 17) {
      const wrist = near < far ? a : b;
      const weight = Math.min(1, (17 - d) / 4) / Math.max(2, d);
      hx = (wrist.x - x) * weight;
      hy = (wrist.y - y) * weight;
    }
  }
  return clearTraffic(source, scratch, ORIGIN_X + x, ORIGIN_Y + y, hx, hy);
}
