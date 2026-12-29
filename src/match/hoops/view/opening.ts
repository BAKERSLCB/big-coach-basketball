import type { HoopsSnapshot } from '../snapshot';

/** The tip is the only non-setup pass during the first bring-up. */
export function openingTap(s: Pick<HoopsSnapshot, 'possession' | 'phase' | 'ball'>): boolean {
  return s.possession === 1 && s.phase === 'bring-up' && s.ball.kind === 'pass' && !s.ball.setup;
}

/** The guard has secured the tap and has yet to take his first bounce. */
export function openingCatch(s: HoopsSnapshot): boolean {
  const b = s.ball;
  return b.kind === 'held' && !b.dribbling && s.possession === 1 && s.phase === 'bring-up' && s.players[b.by]!.job === 'receive';
}

/** Spend the first sixth of the pass on the fingertips. The follow-through,
 * descent and flight share the remaining time and end at the catch. */
export function tipTime(u: number): number {
  const contact = 1 / 6;
  return Math.max(0, (u - contact) / (1 - contact));
}
