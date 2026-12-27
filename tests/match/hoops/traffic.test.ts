import { describe, expect, it } from 'vitest';
import { FRAME_H, FRAME_W, hooperAnchors, ORIGIN_X, ORIGIN_Y, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperTeam } from '../../../src/match/hoops/view/art/hooper/cast';
import { clearTraffic } from '../../../src/match/hoops/view/traffic';

const frame = () => new Uint8ClampedArray(4 * FRAME_W * FRAME_H);
const alpha = (x: number, y: number) => (y * FRAME_W + x) * 4 + 3;

describe('a foreground player crossing the basketball', () => {
  it.each(['home', 'away'] as const)('softens the %s contest at the chest then the hand, starting fresh each time', (side) => {
    const player = hooperTeam([{ name: 'Pat', num: 9, pos: 'C', side }])[0]!;
    const picture = { anim: 'contest', frame: 3, view: 'front', left: side === 'away', moving: false, ball: false } as const;
    const source = paintHooper(player, picture).data;
    const original = source.slice();
    const dest = frame();
    const { chest, nearHand } = hooperAnchors(player.look, picture);
    const centre = alpha(Math.floor(ORIGIN_X + chest.x), Math.floor(ORIGIN_Y + chest.y));
    expect(source[centre]).toBe(255);
    expect(clearTraffic(source, dest, ORIGIN_X + chest.x, ORIGIN_Y + chest.y)).toBe(true);
    expect(dest[centre]).toBeGreaterThan(0);
    expect(dest[centre]).toBeLessThan(50);
    expect(clearTraffic(source, dest, ORIGIN_X + nearHand.x, ORIGIN_Y + nearHand.y)).toBe(true);
    expect(dest[centre]).toBe(255);
    expect(source.every((value, i) => value === original[i])).toBe(true);
    expect(dest.every((value, i) => value === source[i] || (i % 4 === 3 && value < source[i]))).toBe(true);
  });

  it('ignores transparent padding and a player touching only the feathered margin', () => {
    const source = frame();
    const dest = frame().fill(13);
    source[alpha(30, 30)] = 255;
    expect(clearTraffic(source, dest, 21.5, 30.5)).toBe(false);
    expect(clearTraffic(source, dest, 24.5, 24.5)).toBe(false);
    expect(clearTraffic(source, dest, -100, 30)).toBe(false);
    expect(dest.every(value => value === 13)).toBe(true);
  });

  it('eases in as a fingertip brushes the outline, even on a fractional step', () => {
    const source = frame();
    const dest = frame();
    const tip = alpha(30, 30);
    source[tip] = 255;
    expect(clearTraffic(source, dest, 22.5, 30.5)).toBe(false);
    expect(clearTraffic(source, dest, 22.75, 30.5)).toBe(true);
    expect(dest[tip]).toBeGreaterThan(200);
    expect(dest[tip]).toBeLessThan(255);
    expect(clearTraffic(source, dest, 24.5, 30.5)).toBe(true);
    expect(dest[tip]).toBeLessThan(50);
  });

  it('reveals the ball across its face, feathering out over the fingers', () => {
    const source = frame().fill(255);
    const dest = frame();
    expect(clearTraffic(source, dest, 30.5, 30.5)).toBe(true);
    const opacity = (r: number) => dest[alpha(30 + r, 30)];
    expect(opacity(7)).toBeLessThan(50);
    expect(opacity(8)).toBeGreaterThan(opacity(7));
    expect(opacity(10)).toBeGreaterThan(opacity(8));
    expect(opacity(12)).toBeGreaterThan(opacity(10));
    expect(opacity(12)).toBeLessThan(255);
    expect(opacity(14)).toBe(255);
  });

  it('clips at all four frame edges without wrapping into the next row', () => {
    const source = frame().fill(255);
    const dest = frame();
    for (const x of [-1, FRAME_W + 1]) {
      for (const y of [-1, FRAME_H + 1]) {
        expect(clearTraffic(source, dest, x, y)).toBe(true);
        const col = x < 0 ? 0 : FRAME_W - 1;
        const row = y < 0 ? 0 : FRAME_H - 1;
        expect(dest[alpha(col, row)]).toBeLessThan(50);
        expect(dest[alpha(FRAME_W - 1 - col, row)]).toBe(255);
        expect(dest[alpha(col, FRAME_H - 1 - row)]).toBe(255);
      }
    }
  });
});
