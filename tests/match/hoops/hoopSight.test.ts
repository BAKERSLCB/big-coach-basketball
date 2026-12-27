import { describe, expect, it } from 'vitest';
import { paintHoop, rimOffset } from '../../../src/match/hoops/view/art/hoop';
import { hoopOpacity, softenHoop } from '../../../src/match/hoops/view/hoopSight';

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

    it('leaves the rest of the glass and support untouched and never erodes the source', () => {
      for (const part of [board, support]) {
        const { data, w } = part.buf, original = data.slice(), out = data.slice();
        const x = part === board ? 9.5 : near ? 27 : 17;
        const y = part === board ? 24.5 : 35;
        expect(softenHoop(part, x, y, out)).toBe(true);
        let changed = 0;
        for (let i = 0; i < out.length; i++) {
          if (out[i] === original[i]) continue;
          expect(i % 4).toBe(3);
          const pixel = Math.floor(i / 4);
          expect(Math.hypot(pixel % w + 0.5 - x, Math.floor(pixel / w) + 0.5 - y)).toBeLessThan(12);
          changed++;
        }
        expect(changed).toBeGreaterThan(10);
        expect(data).toEqual(original);
      }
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
