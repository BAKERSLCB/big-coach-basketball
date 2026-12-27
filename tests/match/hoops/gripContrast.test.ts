import { describe, expect, it } from 'vitest';
import { luminance } from '../../../src/art/match/kit';
import { ink } from '../../../src/labs/art/chibi/ink';
import { BALL_CELL, BALL_TURNS, hooperAnchors, ORIGIN_X, ORIGIN_Y, paintBasketball, paintHooper, stripFor } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperLook } from '../../../src/match/hoops/view/art/hooper/cast';
import { GATHERED, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';

const look = hooperLook({ side: 'home', num: 23, name: 'Pat', rosterKey: 'grip', pos: 'SG' });
const skins = [0xf3c9a0, 0xd59a68, 0xb97a4e, 0x8a5636, 0x6d4334];

describe('basketball visibility at sprite resolution', () => {
  it('keeps a dark outline and some lit leather in each quadrant throughout a turn, within the original footprint', () => {
    const strip = paintBasketball();
    for (let i = 0; i < BALL_TURNS; i++) {
      const bright = [0, 0, 0, 0];
      let solid = 0, outline = 0;
      for (let y = 0; y < BALL_CELL; y++) for (let x = 0; x < BALL_CELL; x++) {
        const { alpha, color } = strip.get(i * BALL_CELL + x, y);
        if (!alpha) continue;
        solid++;
        const dx = x + 0.5 - BALL_CELL / 2, dy = y + 0.5 - BALL_CELL / 2;
        if (color === ink) outline++;
        if (Math.hypot(dx, dy) >= 5.6 && luminance(color) > 166) bright[(dx < 0 ? 1 : 0) + (dy < 0 ? 2 : 0)]++;
      }
      expect(solid).toBe(200);
      expect(outline).toBeGreaterThan(40);
      expect(Math.min(...bright), `turn ${i}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('keeps the fingers across the leather on a catch or hold, without losing the ball behind a bent arm', () => {
    for (const skin of skins) for (const jersey of [0xf4f1ec, 0x162441, 0xd96020]) for (const view of VIEWS) {
      const h = { look: { ...look, skin }, number: 23, strip: stripFor('home', { jersey, shorts: jersey, trim: 0x363440 }) };
      for (const [anim, frame] of [['hold', 0], ['rebound', GATHERED.rebound!], ['dunkMill', 0], ['dunkOne', 0]] as const) {
        const p: HooperPicture = { anim, frame, view, moving: false, left: view === 'back', ball: true };
        const sprite = paintHooper(h, p);
        const empty = paintHooper(h, { ...p, ball: false });
        const centre = hooperAnchors(h.look, p).ball;
        let leather = 0, fingers = 0;
        for (let y = -7; y < 7; y++) for (let x = -7; x < 7; x++) {
          const u = Math.round(ORIGIN_X + centre.x) + x, v = Math.round(ORIGIN_Y + centre.y) + y;
          const { color, alpha } = sprite.get(u, v);
          if ([0xb84d18, 0xe8761f, 0xfb9a3c].includes(color)) leather++;
          if (Math.hypot(x + 0.5, y + 0.5) < 6 && alpha && color !== ink && color === empty.get(u, v).color) fingers++;
        }
        const label = `${skin} ${jersey} ${anim} ${view}`;
        expect(leather, label).toBeGreaterThan(30);
        if (anim === 'hold' || anim === 'rebound') expect(fingers, label).toBeGreaterThan(5);
      }
    }
  });
});
