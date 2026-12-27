import { FRAME_H, FRAME_W } from './art/hooper/body';
import { BALL_R } from './art/hooper/kit';

// The painter halves the drawing, leaving a texel of ink around the leather.
const LEATHER = BALL_R / 2;
const EDGE = LEATHER + 1;
const FEATHER = 6;
const OUTER = LEATHER + FEATHER;

/**
 * Soften just the part of a nearer player covering the ball at (x, y) in frame
 * texels from the top left. Leave the separate upload buffer alone on a miss.
 * Start every hit from the cached original so the previous position never shows.
 */
export function clearTraffic(source: Uint8ClampedArray, dest: Uint8ClampedArray, x: number, y: number, handX = 0, handY = 0): boolean {
  const left = Math.max(0, Math.floor(x - EDGE));
  const right = Math.min(FRAME_W, Math.ceil(x + EDGE));
  const top = Math.max(0, Math.floor(y - EDGE));
  const bottom = Math.min(FRAME_H, Math.ceil(y + EDGE));
  if (left >= right || top >= bottom) return false;

  // Let a grazing overlap ease in over two texels instead of flashing the
  // whole margin on at the first point of contact with a arm or fingertip.
  let nearest = EDGE * EDGE;
  for (let row = top; row < bottom; row++) {
    const dy = row + 0.5 - y;
    for (let col = left, i = 4 * (row * FRAME_W + left) + 3; col < right; col++, i += 4) {
      if (!source[i]) continue;
      const dx = col + 0.5 - x;
      nearest = Math.min(nearest, dx * dx + dy * dy);
    }
  }
  if (nearest === EDGE * EDGE) return false;

  // Keep a trace of the foreground even at full overlap. Fade smoothly back
  // to the original alpha just past the hands, leaving every colour intact.
  const strength = 0.88 * Math.min(1, (EDGE - Math.sqrt(nearest)) / 2);
  dest.set(source);
  const start = Math.max(0, Math.floor(x - OUTER));
  const end = Math.min(FRAME_W, Math.ceil(x + OUTER));
  const last = Math.min(FRAME_H, Math.ceil(y + OUTER));
  for (let row = Math.max(0, Math.floor(y - OUTER)); row < last; row++) {
    const dy = row + 0.5 - y;
    for (let col = start, i = 4 * (row * FRAME_W + start) + 3; col < end; col++, i += 4) {
      if (!source[i]) continue;
      const dx = col + 0.5 - x;
      const d2 = dx * dx + dy * dy;
      if (d2 >= OUTER * OUTER) continue;
      // The palm may cover one edge of the ball. Keep that contact, while
      // opening the centre and the opposite edge through any overlapping arm.
      const across = dx * handX + dy * handY;
      const t = Math.max(0, Math.min(1, (OUTER - Math.sqrt(d2)) / FEATHER, (4 - across) / 3));
      dest[i] = source[i] * (1 - strength * t * t * (3 - 2 * t));
    }
  }
  return true;
}
