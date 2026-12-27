import type { HoopPart } from './art/hoop';

// World pixels from the ball centre. Its painted radius is about four, with
// another two for the fingers on a catch. Keep some of the hardware visible.
const REACH = 6;
const MIN_OPACITY = 0.28;

/** For a part in front of the ball, given its centre relative to the image's top left. */
export function hoopOpacity(part: HoopPart, x: number, y: number): number {
  if (part.name !== 'board' && part.name !== 'stanchion') return 1;
  const { w, h, data } = part.buf;
  if (x <= -REACH || y <= -REACH || x >= w + REACH || y >= h + REACH) return 1;

  // Distance to the nearest painted pixel's square, including translucent glass.
  // Keep the fractional centre so crossing a pixel boundary cannot flash the frame.
  const x0 = Math.max(0, Math.floor(x - REACH));
  const x1 = Math.min(w, Math.ceil(x + REACH));
  const y0 = Math.max(0, Math.floor(y - REACH));
  const y1 = Math.min(h, Math.ceil(y + REACH));
  let nearestSq = REACH * REACH;
  for (let j = y0; j < y1; j++) {
    const dy = Math.max(j - y, y - j - 1, 0);
    for (let i = x0; i < x1; i++) {
      if (!data[4 * (j * w + i) + 3]) continue;
      const dx = Math.max(i - x, x - i - 1, 0);
      nearestSq = Math.min(nearestSq, dx * dx + dy * dy);
      if (nearestSq === 0) return MIN_OPACITY;
    }
  }
  const t = Math.sqrt(nearestSq) / REACH;
  return MIN_OPACITY + (1 - MIN_OPACITY) * t * t * (3 - 2 * t);
}
