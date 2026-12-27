import { describe, expect, it } from 'vitest';
import { FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y } from '../../../src/match/hoops/view/art/hooper/body';
import { carriedCentre, throughPlayer } from '../../../src/match/hoops/view/ballSight';
import { popupTick, reboundReplaces } from '../../../src/match/hoops/view/popups';
import { popupClearOf } from '../../../src/match/hoops/view/layout';

const source = new Uint8ClampedArray(4 * FRAME_W * FRAME_H).fill(255);
const scratch = new Uint8ClampedArray(source.length);
const spot = { x: 0, y: 0, depth: 0 };
const sprite = { x: 49.5, y: 82.25, rotation: 0, depth: 94.006 };

describe('drawn ball sightline', () => {
  it('uses the real grip and sorted depth of a held frame', () => {
    carriedCentre(spot, sprite, { x: 15, y: -44 });
    expect(spot).toEqual({ x: 57, y: 60.25, depth: sprite.depth });
    expect(throughPlayer(spot, sprite, source, scratch)).toBe(false);
    expect(throughPlayer(spot, { ...sprite, depth: 94.005 }, source, scratch)).toBe(false);
    expect(throughPlayer(spot, { ...sprite, depth: 94.007 }, source, scratch)).toBe(true);
  });
  it.each([0, -0.4, 0.24, Math.PI / 2])('undoes actual rotation %f before softening foreground pixels', rotation => {
    const player = { ...sprite, rotation };
    const grip = { x: 10.5, y: -40.5 };
    carriedCentre(spot, player, grip);
    const x = ORIGIN_X + 10, y = ORIGIN_Y - 41;
    expect(throughPlayer(spot, { ...player, depth: 97 }, source, scratch)).toBe(true);
    expect(scratch[4 * (y * FRAME_W + x) + 3]).toBeLessThan(64);
    expect(scratch[4 * (y * FRAME_W + x - 20) + 3]).toBe(255);
    expect(throughPlayer({ ...spot, x: spot.x + 240 }, { ...player, depth: 97 }, source, scratch)).toBe(false);
  });
});

it('keeps a reaching hand on the near edge without hiding the whole ball', () => {
  const ball = { x: sprite.x, y: sprite.y - 20, depth: sprite.depth - 1 };
  const hands = { nearHand: { x: 32, y: -32 }, farHand: { x: -10, y: -40 } };
  const at = (x: number) => scratch[4 * ((ORIGIN_Y - 40) * FRAME_W + ORIGIN_X + x) + 3];
  expect(throughPlayer(ball, sprite, source, scratch, hands)).toBe(true);
  expect(at(0)).toBeLessThan(64);
  expect(at(-5)).toBe(255);
  expect(at(5)).toBeLessThan(64);
});

describe('a call over the basket', () => {
  const window = { x: 0, y: 0, w: 260, h: 150 };
  it('moves the label clear of both the live ball and the rim on either side', () => {
    for (const x of [35, 225]) for (const rimY of [10, 65, 100]) {
      const rim = { x: x - 10, y: rimY, w: 20, h: 28 };
      for (let y = 1; y < 150; y += 3) {
        const at = popupClearOf(window, rim, x, y, 112, 18, { x, y });
        expect(Math.abs(at.y - y)).toBeGreaterThanOrEqual(16);
        expect(at.y + 9 <= rim.y || at.y - 9 >= rim.y + rim.h).toBe(true);
        expect(at.y).toBeGreaterThanOrEqual(9);
        expect(at.y).toBeLessThanOrEqual(141);
      }
    }
  });
  it('leaves a clear call in place', () => {
    const at = popupClearOf(window, { x: 100, y: 45, w: 20, h: 28 }, 160, 26, 112, 18, { x: 60, y: 26 });
    expect(at).toEqual({ x: 160, y: 26 });
  });
});

it('hands the call to the rebounder only when the preceding block or miss overlaps', () => {
  const board = { x: 120, y: 72, displayWidth: 95, displayHeight: 15 };
  const old = { x: 147, y: 68, displayWidth: 120, displayHeight: 18 };
  expect(reboundReplaces('block', old, board)).toBe(true);
  expect(reboundReplaces('miss', old, board)).toBe(true);
  expect(reboundReplaces('foul', old, board)).toBe(false);
  expect(reboundReplaces('block', { ...old, y: 56 }, board)).toBe(false);
  expect(reboundReplaces('miss', { ...old, x: 228 }, board)).toBe(false);
});

it('waits for visible contact and the actual pickup before replacing a block with a rebound', () => {
  // A club lob at 4590. The runner already knows the board when drawing 4601.
  expect(popupTick({ kind: 'block', tick: 4590 }, 2.4)).toBeCloseTo(4593.4);
  expect(popupTick({ kind: 'rebound', tick: 4602 }, 2.4)).toBe(4602);
});
