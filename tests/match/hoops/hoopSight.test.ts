import { describe, expect, it } from 'vitest';
import { paintHoop, rimOffset } from '../../../src/match/hoops/view/art/hoop';
import { hoopOpacity } from '../../../src/match/hoops/view/hoopSight';

for (const dir of [1, -1] as const) {
  const near = dir > 0;
  const [support, board, back, front] = paintHoop(dir);
  describe(`foreground hardware at the ${near ? 'near' : 'far'} basket`, () => {
    it('softens the glass, frame and boom only where each part gets in the way', () => {
      // Sample the actual painting. The boom slopes differently at each end.
      const glass = hoopOpacity(board, 9.5, 24.5);
      const frame = hoopOpacity(board, 4.5, 24.5);
      const boom = near ? hoopOpacity(support, 10.5, 6.5) : hoopOpacity(support, 34.5, 18.5);
      for (const alpha of [glass, frame, boom]) {
        expect(alpha).toBeGreaterThan(0);
        expect(alpha).toBeLessThan(0.5);
      }
      // Empty corners inside the same textures and a ball clear of both.
      expect(hoopOpacity(board, 4, 4)).toBe(1);
      expect(hoopOpacity(support, near ? 9 : 34, 35)).toBe(1);
      expect(hoopOpacity(board, -100, -100)).toBe(1);
      expect(hoopOpacity(support, support.ax, support.ay + rimOffset())).toBe(1);
    });

    it('fades smoothly across the pole including the hand just beyond the ball', () => {
      const poleX = near ? 27 : 17;
      const at = (offset: number) => hoopOpacity(support, poleX + offset, 35);
      let previous = at(0);
      for (let step = 1; step <= 40; step++) {
        const next = at(step / 4);
        expect(next).toBeGreaterThanOrEqual(previous);
        expect(next - previous).toBeLessThan(0.06);
        previous = next;
      }
      expect(at(0)).toBeLessThan(0.5);
      expect(at(7.5)).toBeLessThan(1);
      expect(at(10)).toBe(1);
    });

    it('keeps both rim arcs and the net solid as the ball drops through', () => {
      for (const part of [back, front]) {
        for (let drop = -4; drop <= 12; drop++) {
          expect(hoopOpacity(part, part.ax, part.ay + rimOffset() + drop)).toBe(1);
        }
      }
    });
  });
}
