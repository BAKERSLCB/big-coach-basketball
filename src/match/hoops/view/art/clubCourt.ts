// Club ownership on the static arena texture. The painted pixels face the
// camera, twice as wide as high on the floor and sheared 2:1 on the wall.
import { drawText, textWidth } from '../../../../art/match/font';
import type { Canvas3D } from '../../../../art/match/iso3d';
import { mix, noise2, type PixelBuffer } from '../../../../art/pixel';
import { HOOPS } from '../../knobs';
import { courtToWorld, TILES_PER_M } from '../layout';
import type { Crest, CourtIdentity } from './crest';
import type { HallLevel } from './hall';
import { CHALK, INK } from './look';

const BRASS = 0xe8bb69;

/** The chalk outside this stamp still comes from the court's actual radius. */
export function centreMark(cv: Canvas3D, level: HallLevel, crest: Crest, mark: PixelBuffer): void {
  const { length, width, centreCircle } = HOOPS.court;
  const mid = cv.at(length / 2 * TILES_PER_M, width / 2 * TILES_PER_M);
  const r = courtToWorld(centreCircle * Math.SQRT2, 0).x;
  const pad = Math.ceil(r);
  const band = mix(crest.jersey, INK, 0.37);
  const field = level === 2 ? mix(crest.jersey, CHALK, 0.74) : mix(crest.jersey, INK, level === 3 ? 0.58 : 0.24);
  for (let y = -pad; y < pad; y++) for (let x = -pad; x < pad; x++) {
    const radius = Math.hypot(x + 0.5, 2 * y + 1) / r;
    if (radius > 0.93) continue;
    const i = Math.round(mid.x) + x, j = Math.round(mid.y) + y;
    const pixel = mark.get(Math.floor(x / 2) + mark.w / 2, y + mark.h / 2);
    if (level === 0) {
      // Retain the grain and a few flecks worn off the hand-painted stamp.
      if (pixel.alpha) cv.buf.set(i, j, pixel.color, noise2(i, j, 52) < 0.06 ? 0.51 : 0.85);
      continue;
    }
    // A borrowed gym floor, satin varnish at the Centre, brass in the Arena.
    const edge = level === 3 ? BRASS : crest.trim;
    const inlay = radius > 0.85 ? band : radius > 0.78 ? edge : field;
    const shine = level === 2 && (x + y + 45) % 21 < 5;
    const c = pixel.alpha ? pixel.color : shine ? mix(inlay, CHALK, 0.35) : inlay;
    cv.buf.set(i, j, c, level === 1 ? 0.86 : 0.94);
  }
}

type Plot = (x: number, y: number, colour: number) => void;

/** One notched cloth on a hanging rod. Negative space to the left of the
 * title run stays clear for future retired shirts, even at capacity. */
function banner(cv: Canvas3D, wall: number, x: number, top: number, crest: Crest, height: number): Plot {
  const p = cv.at(x * TILES_PER_M, wall * TILES_PER_M, top);
  const plot: Plot = (u, v, c) => cv.buf.set(Math.round(p.x) + u, Math.round(p.y) + Math.floor(u / 2) + v, c);
  const fabric = mix(crest.jersey, INK, 0.72);
  // Two hanger loops and a pin through either end of the rod.
  for (const x of [1, 22]) {
    for (let y = -3; y < 0; y++) plot(x, y, 0x96724e);
    plot(x, -3, BRASS);
  }
  for (let u = -2; u < 26; u++) {
    plot(u, 0, u === -2 || u === 25 ? CHALK : BRASS);
    plot(u, 1, INK);
    if (u < 0 || u >= 24) continue;
    const seam = Math.min(u, 23 - u);
    const bottom = height - Math.floor(seam / 3);
    const fold = seam < 4 ? mix(fabric, INK, 0.3) : fabric;
    for (let v = 2; v < bottom; v++) {
      plot(u, v, seam === 0 || v === 2 || v === bottom - 1 ? crest.trim : v === bottom - 3 ? BRASS : fold);
    }
  }
  return plot;
}

function label(plot: Plot, text: string, v: number, ink: number): void {
  const start = Math.floor((24 - textWidth(text)) / 2);
  drawText(text, (u, y) => plot(start + u, v + y, ink));
}

const WALL_LIMIT = 4;
/** Enough space above the original Shed sign, the Gym clock, the canteen
 * and the back row. The Arena's lamp rail runs directly above the rod. */
export function clubWall(cv: Canvas3D, level: HallLevel, wall: number, identity: CourtIdentity, mark: PixelBuffer): void {
  const { home, titles } = identity;
  const top = [80, 86, 84, 72][level]!;
  // The newest win nearest the basket, most often in camera. Leave
  // the first ten metres of the long wall available for retired shirts.
  const latest = [24, 23, 22, 20.5][level]!;
  if (level === 1 || level === 3) {
    const plot = level === 1 ? banner(cv, wall, 25.6, 64, home, 38) : banner(cv, wall, 23.1, top, home, 27);
    for (let y = 0; y < mark.h; y++) for (let x = 0; x < mark.w; x++) {
      const pixel = mark.get(x, y);
      if (pixel.alpha) plot(x + 3, y + (level === 1 ? 7 : 4), pixel.color);
    }
  }
  const count = Math.min(titles.length, WALL_LIMIT);
  for (let i = 0; i < count; i++) {
    const title = titles[i]!;
    const plot = banner(cv, wall, latest - i * 2.5, top, home, 22);
    const words = title.name.trim().toUpperCase().split(/\s+/);
    const abbreviation = words.length === 1 ? words[0]!.slice(0, 3) : words.slice(0, 4).map(w => w[0]).join('');
    label(plot, abbreviation, 4, BRASS);
    label(plot, title.season < 10000 ? `S${title.season}` : 'WIN', 10, CHALK);
  }
  if (titles.length > count) {
    const plot = banner(cv, wall, latest - count * 2.5, top, home, 22);
    label(plot, 'MORE', 4, BRASS);
    label(plot, titles.length - count > 99999 ? 'WINS' : String(titles.length - count), 10, CHALK);
  }
}
