import { ANIM } from './anim';
import type { Slide } from './art/hooper/picture';
import { headingToScreen } from './layout';

// Sixteen headings keep contact drift to about one world pixel without caching a
// different picture for every fraction of a degree. Four drawing texels per world px.
const directions = 16;
const slice = 2 * Math.PI / directions;
const set: Slide = { dx: 0, dy: 0, tired: false };
const steps = [false, true].map(tired => Array.from({ length: directions }, (_, i): Slide => {
  const v = headingToScreen(ANIM.shuffleM * Math.cos(i * slice), ANIM.shuffleM * Math.sin(i * slice));
  return { dx: Math.round(4 * v.x), dy: Math.round(4 * v.y), tired };
}));

/** Travel comes from this tick's court displacement. The face independently tracks the ball. */
export function guardSlide(x: number, y: number, left: boolean, tired: boolean, moving: boolean): Slide {
  if (!moving || (!x && !y)) return set;
  // Exchanging court axes reflects screen x while preserving depth.
  const angle = left ? Math.atan2(x, y) : Math.atan2(y, x);
  return steps[tired ? 1 : 0]![(Math.round(angle / slice) + directions) % directions]!;
}
