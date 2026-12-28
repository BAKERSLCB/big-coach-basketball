// tests/match/hoops/hall.test.ts — the four home courts a club match is played in: a picture and
// a crowd for each level, a fuller house for a bigger gate, and the lab playing in the Arena.
import { describe, expect, it } from 'vitest';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { CROWD_BASE, CROWD_FW, POSE_LIFT } from '../../../src/art/match/crowd';
import { drawText, textWidth } from '../../../src/art/match/font';
import { COURTSIDE_SIGNS } from '../../../src/data/sponsors';
import { arenaMap, arenaSeats, FAR_SIGNS, farStrip, paintArena, SIGN_PX } from '../../../src/match/hoops/view/art/arena';
import { crowd, paintCourtside } from '../../../src/match/hoops/view/art/crowd';
import { HOUSE } from '../../../src/match/hoops/view/art/hall';
import { cameraTarget, courtToWorld, hoopsLayout, TICKER_H, worldToCourt } from '../../../src/match/hoops/view/layout';
import { lamp, spotlight } from '../../../src/match/hoops/view/lights';

const LEVELS = [0, 1, 2, 3] as const;
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer)) === 0;

describe('the four home courts', () => {
  const arts = LEVELS.map((level) => paintArena({ level, fill: 0.5 }));

  it('are four different pictures of one size, the lab playing in the biggest', () => {
    for (const a of arts) expect(a.map).toEqual(arenaMap());
    for (const a of LEVELS) for (const b of LEVELS) if (a < b) expect(same(arts[a]!.buf.data, arts[b]!.buf.data)).toBe(false);
    expect(same(paintArena().buf.data, arts[3]!.buf.data)).toBe(true);
    expect(HOUSE.level).toBe(3);
  });

  it('distinguishes each level in the sideline visible at half court, even without a crowd', () => {
    const at = courtToWorld(HOOPS.court.length * 0.7, -1);
    const colours = arts.map(({ map, buf }) => buf.get(Math.floor(at.x - map.x), Math.floor(at.y - map.y)).color);
    expect(new Set(colours).size).toBe(4);
  });

  it('queues real supporters at the Leisure Centre, with room for each face and no people baked into the floor', () => {
    for (const level of LEVELS) {
      const venue = { level, fill: 1 };
      const fans = crowd(venue);
      const queue = fans.filter(f => f.atCounter);
      expect(fans).toHaveLength([23, 47, 145, 287][level]!);
      expect(queue).toHaveLength(level === 2 ? 5 : 0);
      expect(same(paintArena(venue).buf.data, paintArena({ level, fill: 0 }).buf.data)).toBe(true);
      if (level !== 2) continue;
      const sparse = crowd({ level, fill: 0.17 });
      expect(queue.filter(q => sparse.some(f => f.r === q.r))).toHaveLength(1);
      for (const [i, fan] of queue.entries()) {
        expect(fan.view).toBe('back');
        if (i) expect(fan.x - queue[i - 1]!.x).toBeGreaterThanOrEqual(CROWD_FW);
        // Even at the low edge of a back, leave the front sponsor hoarding clear.
        expect(worldToCourt(fan.x - CROWD_FW / 2, fan.y + 1).y).toBeLessThan(-3.3);
      }
    }
  });

  it('gives each near supporter a seat back, visible even when the gate is closed', () => {
    for (const level of [2, 3] as const) {
      const { buf, map } = arts[level]!;
      const terraces = arenaSeats({ level, fill: 1 }).filter(f => f.view === 'back' && !f.atCounter);
      for (const seat of terraces) {
        const swatch = new Set<number>();
        for (let dy = -6; dy <= 2; dy++) swatch.add(buf.get(seat.x - map.x, seat.y + dy - map.y).color);
        expect(swatch.size, `seat at ${seat.x}, ${seat.y}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('puts every sponsor on in full, even under the Arena lights', () => {
    const signs = Object.values(COURTSIDE_SIGNS);
    for (const level of LEVELS) {
      const lit = paintArena({ level, fill: 1, signs });
      const blank = paintArena({ level, fill: 1, signs: signs.map(() => '') });
      let shown = 0;
      for (let i = 0; i < lit.buf.data.length; i += 4) {
        if (lit.buf.data[i] !== blank.buf.data[i] || lit.buf.data[i + 1] !== blank.buf.data[i + 1] || lit.buf.data[i + 2] !== blank.buf.data[i + 2]) shown++;
      }
      let letters = 0;
      for (const sign of signs) drawText(sign, () => letters++);
      expect(shown).toEqual(letters);
    }
  });

  it('marks both keys differently at playing zoom, even under the same two shirts', () => {
    for (const x of [3, HOOPS.court.length - 3]) {
      const p = courtToWorld(x, HOOPS.court.width / 2 - 1.3);
      const finishes = arts.map(({ map, buf }) => buf.get(p.x - map.x, p.y - map.y).color);
      expect(new Set(finishes).size).toBe(4);
    }
  });

  it('shows the entire Shed message in each hall during the same passage at 1x', () => {
    const { home, away } = labSides('red', 'blue');
    const match = new HoopsSim(home, away, 7);
    const layout = hoopsLayout({ w: 667, h: 375 });
    const { w, h } = layout.view;
    const shots: { x: number; y: number }[] = [];
    for (let tick = 1; tick <= 774; tick++) {
      match.step();
      if (tick >= 475) shots.push(cameraTarget(layout, match.snapshot()));
    }
    for (const level of LEVELS) {
      const { map, buf } = arts[level]!;
      const ink: { x: number; y: number }[] = [];
      for (let j = 0; j < buf.h; j++) for (let i = 0; i < buf.w; i++) {
        if (buf.get(i, j).color === 0x9d3f2c) ink.push({ x: map.x + i, y: map.y + j });
      }
      expect(ink.length).toBeGreaterThan(100);
      const visible = shots.some(c => ink.every(p => Math.abs(p.x - c.x) < w / 2 && p.y > c.y - h / 2 && p.y < c.y + h / 2 - TICKER_H / layout.artPx));
      expect(visible, `level ${level}`).toBe(true);
    }
  });

  it('puts the old lettering above the back row even during a full-house cheer', () => {
    for (const level of LEVELS) {
      const venue = { level, fill: 1, signs: Object.values(COURTSIDE_SIGNS) };
      const { buf, map } = paintArena(venue);
      const fans = crowd(venue);
      const high = CROWD_BASE + Math.max(...Object.values(POSE_LIFT));
      const check = (x: number, y: number) => {
        if (buf.get(x - map.x, y - map.y).color === 0x9d3f2c) throw new Error(`Covered letter in level ${level} at ${x}, ${y}`);
      };
      for (const f of fans) {
        for (let y = f.y - high; y <= f.y; y++) {
          for (let x = f.x - CROWD_FW / 2; x < f.x + CROWD_FW / 2; x++) check(x, y);
        }
      }
      for (const prop of paintCourtside(venue, fans).filter(c => c.stand)) {
        for (const pose of prop.poses!) for (let y = 0; y < pose.h; y++) for (let x = 0; x < pose.w; x++) {
          if (pose.get(x, y).alpha) check(x + prop.x, y + prop.y);
        }
      }
    }
  });

  it('keeps the original sign intact when the hall changes or sponsors buy the boards', () => {
    const letterPixels = (data: Uint8ClampedArray): number => {
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 0x9d && data[i + 1] === 0x3f && data[i + 2] === 0x2c) count++;
      }
      return count;
    };
    const shed = letterPixels(arts[0]!.buf.data);
    expect(shed).toBeGreaterThan(100);
    for (const level of LEVELS) {
      const { buf } = paintArena({ level, fill: 1, signs: Object.values(COURTSIDE_SIGNS).slice(0, 8), cups: 3 });
      expect(letterPixels(buf.data)).toEqual(shed);
    }
  });

  it('have room for every far sign whole', () => {
    expect(FAR_SIGNS * SIGN_PX).toBeLessThanOrEqual(farStrip());
    for (const text of Object.values(COURTSIDE_SIGNS)) expect(textWidth(text), text).toBeLessThan(SIGN_PX - 4);
  });

  it('put up the signs that are paid for, however few or many, off the floor', () => {
    const eight = Array.from({ length: 8 }, (_, i) => `SIGN ${i + 1}`);
    for (const level of LEVELS) for (const signs of [eight.slice(0, 1), eight]) {
      const { map, buf } = paintArena({ level, fill: 0.5, signs });
      expect(map).toEqual(arenaMap());
      expect(same(buf.data, arts[level]!.buf.data)).toBe(false);
      const mid = courtToWorld(HOOPS.court.length / 2, 3);
      expect(buf.get(Math.floor(mid.x - map.x), Math.floor(mid.y - map.y))).toEqual(arts[level]!.buf.get(Math.floor(mid.x - map.x), Math.floor(mid.y - map.y)));
    }
  });

  it('stand the cups won in the far corner, three at most, off the floor', () => {
    for (const level of LEVELS) {
      const cups = [1, 2, 3, 4].map((n) => paintArena({ level, fill: 0.5, cups: n }));
      expect(same(cups[0]!.buf.data, arts[level]!.buf.data)).toBe(false);
      expect(same(cups[1]!.buf.data, cups[2]!.buf.data)).toBe(false);
      expect(same(cups[2]!.buf.data, cups[3]!.buf.data)).toBe(true);
      const { map, buf } = cups[2]!;
      for (const [x, y] of [[0, 0], [2, 0], [0, 2]] as const) {
        const w = courtToWorld(x, y);
        expect(buf.get(Math.floor(w.x - map.x), Math.floor(w.y - map.y))).toEqual(arts[level]!.buf.get(Math.floor(w.x - map.x), Math.floor(w.y - map.y)));
      }
    }
  });

  it('keep the same court: a floor under every corner of it and the lines where they were', () => {
    const { length, width } = HOOPS.court;
    for (const { map, buf } of arts) {
      for (const [x, y] of [[0, 0], [length, 0], [0, width], [length, width], [length / 2, 3]] as const) {
        const w = courtToWorld(x, y);
        const p = buf.get(Math.floor(w.x - map.x), Math.floor(w.y - map.y));
        expect(p.alpha).toBe(255);
        expect((p.color >> 16) & 255, `line at ${x}, ${y}`).toBeGreaterThan(200);
      }
    }
  });

  it('seat more people at every level, off the court and inside the picture', () => {
    const { length, width } = HOOPS.court;
    const map = arenaMap();
    let last = 0;
    for (const level of LEVELS) {
      const seats = arenaSeats({ level, fill: 0.9 });
      expect(seats.length).toBeGreaterThan(last * 1.5);
      last = seats.length;
      for (const s of seats) {
        expect(s.x >= map.x && s.x <= map.x + map.w && s.y >= map.y && s.y <= map.y + map.h).toBe(true);
        const f = worldToCourt(s.x, s.y);
        expect(f.x < 0 || f.y < 0 || f.x > length || f.y > width).toBe(true);
      }
    }
  });

  it('fill by the gate: a bigger crowd is the same people and more, and a closed gate is empty', () => {
    for (const level of LEVELS) {
      expect(crowd({ level, fill: 0 })).toEqual([]);
      const few = crowd({ level, fill: 0.3 });
      const many = crowd({ level, fill: 0.8 });
      expect(many.length).toBeGreaterThan(few.length * 1.5);
      expect(many).toEqual(expect.arrayContaining(few));
    }
    expect(crowd()).toEqual(crowd(HOUSE));
  });
});

describe('the lights', () => {
  it('spotlights before the tip, house lights soon after, wherever a seek lands', () => {
    expect(spotlight(0)).toBe(1);
    expect(spotlight(1e4)).toBe(0);
    let last = 1;
    for (let t = 0; t < 60; t++) {
      expect(spotlight(t)).toBeLessThanOrEqual(last);
      last = spotlight(t);
    }
  });

  it('the lamp dips at most twice in any second, and never with reduced motion', () => {
    for (let from = 0; from < 15_000; from += 100) {
      let dips = 0;
      for (let ms = from; ms < from + 1000; ms += 10) if (lamp(ms, false) < 1 && lamp(ms - 10, false) === 1) dips++;
      expect(dips).toBeLessThanOrEqual(2);
    }
    for (let ms = 0; ms < 15_000; ms += 50) expect(lamp(ms, true)).toBe(1);
  });
});
