// The week's money note goes when the match starts: the tap that skips its count can be the one that tips off.
import { afterEach, expect, it, vi } from 'vitest';
import { bus } from '../../src/core/events';
import { setState } from '../../src/core/state';
import type { ResourceStrip } from '../../src/ui/resourceStrip';
import { createWeekStart } from '../../src/ui/weekStart';
import { createLegacyGame } from '../helpers/legacyGame';
import { stubDocument, type StubNode } from './stubDom';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

for (const event of ['match:started', 'allStar:started'] as const) it(`clears it on ${event}`, () => {
  vi.useFakeTimers();
  stubDocument();
  vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('innerWidth', 844);
  vi.stubGlobal('innerHeight', 390);
  setState(createLegacyGame('Test', 5));
  const held: boolean[] = [];
  const strip = { stage: () => {}, finish: () => {}, slots: { cash: document.createElement('span') } } as unknown as ResourceStrip;
  createWeekStart(strip, () => {}, hold => held.push(hold))({ title: 'Week 3', net: 4200, payments: [], levelUps: [] });
  const body = document.body as unknown as StubNode;
  expect(body.querySelector('[data-week-start]')!.textContent).toContain('+$4,200 net');
  (bus.emit as (name: string, payload: unknown) => void)(event, {});
  expect(body.querySelector('[data-week-start]')).toBeNull();
  expect(body.classList.contains('nrl-week-start-focus')).toBe(false);
  expect(held).toEqual([true, false]);
  // Nothing left listening for the next one.
  (bus.emit as (name: string, payload: unknown) => void)(event, {});
  expect(held).toEqual([true, false]);
});
