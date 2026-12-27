// A saved fixture already has the coach's inputs. Recreate the same edit
// with a new runner, as the club does after Save and exit or a page close.
import { describe, expect, it } from 'vitest';
import { Runner } from '../../../src/match/core/engine';
import { clubFactory } from '../../../src/match/club/match';
import type { CallInput, PlanInput } from '../../../src/match/club/plans';
import { ClubWatch } from '../../../src/match/club/watching';
import { COACH } from '../../../src/match/hoops/calls';
import type { Side } from '../../../src/match/hoops/court';
import { labMatch } from '../../../src/match/hoops/lab/controller';
import { recordMatch } from '../../../src/match/hoops/highlights/record';
import { Watch, type WatchMode } from '../../../src/match/hoops/highlights/watch';

const sides = labMatch('red', 'blue');
const fixture = { ...sides, away: { ...sides.away, calls: COACH }, men: [] };
const press: CallInput = { side: 'home', tick: 2466, call: 'press' };
const plan: PlanInput = { side: 'away', tick: 2466, tactics: { offence: 'inside', defence: 'zone' } };
type Inputs = { calls?: readonly CallInput[]; plans?: readonly PlanInput[] };

function match(seed: number, side: Side, inputs: Inputs) {
  const factory = clubFactory(fixture, inputs.plans, inputs.calls);
  const record = recordMatch(factory, seed);
  return (at: number, mode: WatchMode = 'highlights', continuous = false) => {
    const runner = new Runner(factory, seed);
    const watch = new Watch();
    const club = new ClubWatch(watch, { runner, record: () => record, side }, mode, () => {},
      continuous ? undefined : { ...inputs, resumeAt: at });
    runner.seek(at);
    if (continuous) {
      watch.choose('highlights', 1);
      expect(club.waiting).toBe('break');
      watch.called();
      club.playOn();
      watch.frame();
    } else if (at > 0) club.resume();
    const step = (): void => { runner.update(50); watch.frame(); };
    return { club, runner, step };
  };
}

describe('the coached play after a return', () => {
  it.each([
    ['a home press', 'home', { calls: [press] }, 2865],
    ['an away plan', 'away', { plans: [plan] }, 2791],
  ] as const)('keeps the rest of %s exactly once', (_name, side, inputs, outcome) => {
    const start = match(3, side, inputs);
    const control = start(2466, 'highlights', true);
    for (let n = 0; n < outcome + 32 - 2466; n++) control.step();
    expect(control.runner.tick).toBeGreaterThan(outcome + 32);
    const exits = [2466, 2486, 2541, outcome - 1, outcome + 1];
    const saved = JSON.stringify(inputs);
    // The resumed match starts at the saved tick even inside the old
    // two-second stop tolerance. It never reopens the answered break.
    for (const at of exits) {
      const { runner, club, step } = start(at);
      expect([runner.tick, club.waiting, runner.playing], String(at)).toEqual([at, null, true]);
      while (runner.tick < outcome + 31) {
        const previous = runner.tick;
        step();
        expect(runner.tick).toBe(previous + 1);
      }
      step();
      expect(runner.tick).toBeGreaterThan(outcome + 32);
      expect(runner.tick).toBe(control.runner.tick);
      expect(runner.history).toEqual(control.runner.history);
    }
    const back = start(outcome - 1);
    for (let n = 0; n < 33; n++) back.step();
    expect(back.runner.tick).toBe(control.runner.tick);
    expect(back.runner.history).toEqual(control.runner.history);
    expect(back.runner.cur).toEqual(control.runner.cur);
    control.runner.seek(Infinity);
    back.runner.seek(Infinity);
    expect(back.runner.cur).toEqual(control.runner.cur);
    expect(back.runner.history).toEqual(control.runner.history);
    expect(JSON.stringify(inputs)).toBe(saved);
    expect(start(outcome + 40).runner.tick).toBeGreaterThan(outcome + 40);
  }, 30000);

  it('retains a mid-quarter plan in Full then Highlights, including when calls are absent', () => {
    const start = match(7, 'home', { plans: [{ ...plan, side: 'home', tick: 569 }] });
    const { runner, club, step } = start(640, 'full');
    runner.setSpeed(4);
    club.choose('highlights');
    expect(runner.tick).toBe(640);
    step();
    expect(runner.tick).toBe(644);
    expect(runner.speed).toBe(4);
  });

  it('keeps the scout card and the first trip for a choice at tick zero', () => {
    const start = match(3, 'home', { plans: [{ ...plan, side: 'home', tick: 0 }] });
    const { runner, club, step } = start(0);
    expect(club.atTip).toBe(true);
    club.start();
    expect(runner.tick).toBe(0);
    for (let n = 1; n <= 20; n++) {
      step();
      expect(runner.tick).toBe(n);
    }
  });

  it('leaves an unanswered break alone, with an earlier choice or no inputs at all', () => {
    for (const inputs of [{}, { plans: [{ ...plan, side: 'home' as const, tick: 2465 }] }]) {
      const start = match(3, 'home', inputs);
      const { runner, club } = start(2466);
      expect([runner.tick, club.waiting, runner.playing]).toEqual([2466, 'break', false]);
    }
  });

  it('ignores unrelated or future inputs', () => {
    const start = match(3, 'home', {
      calls: [{ ...press, side: 'away' }, { ...press, tick: 2600 }],
    });
    const { runner, club } = start(2466);
    expect([runner.tick, club.waiting, runner.playing]).toEqual([2466, 'break', false]);
  });
});
