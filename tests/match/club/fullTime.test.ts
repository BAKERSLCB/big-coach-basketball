// The full-time card waits for the bench to reach a late winner, and for nothing else.
import { expect, it } from 'vitest';
import { FULL_TIME_MS, fullTimeBeat } from '../../../src/match/club/fullTime';
import { BENCH } from '../../../src/match/hoops/view/bench';
import { rushPose } from '../../../src/match/hoops/view/ending';

it('leaves a late winner a moment with the bench once the last of them is there', () => {
  // The last off the bench, by the stagger the rush gives them.
  const last = { man: 1, x: 0, ground: 0, dx: 90, dy: 60, distance: 6, delay: .08 + .045 * (BENCH.seats - 1), left: false };
  let there = 0;
  while (rushPose(last, there).picture.anim !== 'celebrate') there += .05;
  expect(there * 1000).toBeLessThan(FULL_TIME_MS);
  expect(fullTimeBeat(true) - there * 1000).toBeGreaterThan(1500);
  expect(fullTimeBeat(false)).toBe(1600);
});
