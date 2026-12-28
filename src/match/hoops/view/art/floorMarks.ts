// Floor finishes and scuffs go on the cached texture before the court lines.
// The moving shadows and rings below are separate textures tinted by the scene.
import { PixelBuffer, mix, noise2, shade } from '../../../../art/pixel';
import { HOOPS } from '../../knobs';
import type { HallLevel } from './hall';

/** The run-off is often the only bit of the building in a phone shot.
 * Use the same pattern round both baselines and both sidelines. */
export function apron(level: HallLevel, x: number, y: number, base: number): number {
  const { length, width } = HOOPS.court;
  const end = Math.max(-x, x - length);
  const side = Math.max(-y, y - width);
  const out = Math.max(end, side);
  const along = (side > end ? x : y) + 12;
  const offset = Math.abs(out - 1.12);
  if (level === 0) {
    // The worn yellow & black safety tape breaks where sheets of lino meet.
    const seam = along % 3;
    const old = mix(base, 0x52463f, 0.69);
    if (seam < 0.1 || Math.abs(out - 2.2) < 0.06) return shade(old, 0.69);
    if (offset < 0.34 && along % 6 < 2.26) {
      const paint = (seam + out) % 0.8 < 0.4 ? 0xd4a650 : 0x443a34;
      return mix(old, paint, noise2(Math.floor(along * 7), Math.floor(out * 8), 78) < 0.22 ? 0.23 : 0.58);
    }
    return old;
  }
  if (level === 1) {
    // A green ribbon in the school's colours. Three gold pinstripes.
    if (out < 0.3 || Math.abs(out - 1.93) < 0.09) return 0xdcb25a;
    const stripe = along % 4;
    if (offset < 0.51 && stripe < 1.5 && stripe % 0.5 < 0.25) return stripe < 0.5 ? 0xe2b653 : 0x86ab7e;
    return mix(base, out < 2 ? 0x215647 : 0x133e38, 0.89);
  }
  if (level === 2) {
    // A strip of small rubber tiles. Double woven arrows on a teal track.
    if (out < 0.4) return 0x83d5c4;
    if (out > 1.9) return (Math.floor(out * 3) + Math.floor(along * 3)) % 2 ? 0x184d56 : 0x286d73;
    const stripe = (along + offset) % 3;
    if (offset < 0.56 && stripe < 1.17) return stripe < 0.42 ? 0x73c1ac : stripe > 0.68 ? 0x409992 : 0x135b62;
    return mix(base, 0x135b62, 0.95);
  }
  // Polished brass inlay down each edge. The facets catch the fixed lights.
  const glint = Math.abs(along % 6 - 3);
  if (out < 0.31 || Math.abs(out - 1.96) < 0.09) return glint < 0.8 ? 0xffde8f : 0xbc8942;
  const facet = Math.max(Math.abs(along % 3 - 1.5), offset);
  if (facet < 0.54) return facet < 0.27 ? 0x28355e : out < 1.12 ? 0xc59d5f : 0x816043;
  return mix(0x101a3a, 0x45527e, Math.max(0, 1 - glint * 0.54) * 0.58);
}

/** One or two rubber streaks left by a pivot. Fixed under the line paint. */
function heel(i: number, j: number, c: number, strength: number): number {
  const a = Math.floor(j / 11);
  const b = Math.floor((i + a * 11) / 19);
  const mark = noise2(a, b, 51);
  if (mark < 0.52) return c;
  const u = i + a * 11 - b * 19 - 9;
  if (Math.abs(u) > 2 + Math.floor(mark * 4)) return c;
  const v = j - a * 11 - Math.round(4 + (mark < 0.8 ? u : -u) / 3 + u * u * 0.06);
  return v === 0 || (mark > 0.8 && v === 2) ? mix(c, 0x463330, strength) : c;
}

/** Timber before the last coat of varnish. Keep a hint of use as the club moves up. */
export function finishFloor(level: HallLevel, x: number, y: number, i: number, j: number, colour: number): number {
  const { length, width, keyWidth, freeThrowLine } = HOOPS.court;
  const depth = Math.min(x, length - x);
  const across = Math.abs(y - width / 2);
  const c = depth < freeThrowLine + 1 && across < keyWidth * 0.7 && level < 3
    ? heel(i, j, colour, level === 0 ? 0.37 : level === 1 ? 0.21 : 0.1) : colour;
  if (level === 0) return c;
  if (level === 1) {
    // Banks of tall panes reflected in fresh varnish, interrupted by the mullions.
    const pane = (x + y * 0.34) % 3.6;
    if (pane > 2.25 || pane % 0.75 < 0.1 || (y + x * 0.15) % 4 < 0.24) return c;
    return mix(c, 0xfff6d7, 0.21 * (1 - y / width) + 0.09);
  }
  if (level === 2) return mix(c, 0xfff0cb, 0.22);
  // The pool from a pair of overhead banks grazes the lacquer at either end.
  const light = Math.max(0, 1 - ((depth - 3) / 5) ** 2 - (across / 6) ** 2);
  return mix(c, 0xffefd7, 0.14 * light);
}

/** A soft ground shadow: a dark ellipse, denser at its middle. White, so the scene can tint it. */
export function paintShadow(w: number, h: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / (w / 2);
      const dy = (y + 0.5 - h / 2) / (h / 2);
      const d = dx * dx + dy * dy;
      if (d <= 1) b.set(x, y, 0x000000, d < 0.45 ? 0.42 : 0.26);
    }
  }
  return b;
}

/** A ring on the floor round a player's feet, `thick` px wide. White, so the scene tints it. */
export function paintRing(w: number, h: number, thick: number): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / (w / 2);
      const dy = (y + 0.5 - h / 2) / (h / 2);
      const outer = dx * dx + dy * dy;
      const ix = (x + 0.5 - w / 2) / (w / 2 - thick);
      const iy = (y + 0.5 - h / 2) / (h / 2 - thick * 0.6);
      if (outer <= 1 && ix * ix + iy * iy > 1) b.set(x, y, 0xffffff);
    }
  }
  return b;
}
