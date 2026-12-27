import { describe, expect, it } from 'vitest';
import { FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y } from '../../../src/match/hoops/view/art/hooper/body';
import { carriedCentre, throughPlayer } from '../../../src/match/hoops/view/ballSight';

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
