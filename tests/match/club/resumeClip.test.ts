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
  return (at: number, mode: WatchMode = 'highlights', continuous = false, playedOn?: boolean) => {
    const runner = new Runner(factory, seed);
    const watch = new Watch();
    const club = new ClubWatch(watch, { runner, record: () => record, side }, mode, () => {},
      continuous ? undefined : { ...inputs, resumeAt: at, ...(playedOn ? { playedOn } : {}) });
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
      // A plan set at the break does not answer it: Play on does. A call plays on by itself.
      const planned = at === 2466 && 'plans' in inputs;
      if (planned) expect(start(at).club.waiting).toBe('break');
      const { runner, club, step } = start(at, 'highlights', false, planned || undefined);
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

  it('holds a real break in the middle of a coached play only until Play on', () => {
    const start = match(3, 'home', { calls: [{ ...press, tick: 2465 }] });
    const held = start(2466);
    expect(held.club.waiting).toBe('break');
    held.club.toggle();
    expect(held.club.playedOn).toBe(true);
    // A save between the tap and the next frame still has the break tick.
    const now = start(2466, 'highlights', false, held.club.playedOn);
    expect([now.runner.tick, now.club.waiting, now.runner.playing]).toEqual([2466, null, true]);
    for (let i = 0; i < 8; i++) held.step();
    expect(held.club.playedOn).toBe(false);
    expect(held.runner.tick).toBe(2474);
    const after = start(2474);
    expect([after.runner.tick, after.club.waiting, after.runner.playing]).toEqual([2474, null, true]);
  });

  it('does not show the previous decision after even one step past a break', () => {
    const start = match(3, 'home', { plans: [{ ...plan, side: 'home', tick: 2465 }] });
    const after = start(2467);
    expect([after.runner.tick, after.club.waiting, after.runner.playing]).toEqual([2467, null, true]);
  });

  it('counts the completed trip in the budget so a later block stays in the reel', () => {
    const start = match(6, 'home', { calls: [{ ...press, tick: 2609 }] });
    const control = start(2609, 'highlights', true);
    for (let i = 0; i < 1800 && control.runner.tick < 4397; i++) {
      if (control.club.waiting) control.club.toggle();
      control.step();
    }
    expect(control.runner.tick).toBe(4397);
    const back = start(4397);
    expect(back.runner.tick).toBe(4397);
    for (let i = 0; i < 44; i++) {
      control.step();
      back.step();
      expect(back.runner.tick).toBe(control.runner.tick);
    }
    expect(back.runner.history.some(e => e.kind === 'block' && e.tick === 4439)).toBe(true);
    expect(back.runner.history).toEqual(control.runner.history);
  }, 30000);

  it('ignores unrelated or future inputs', () => {
    const start = match(3, 'home', {
      calls: [{ ...press, side: 'away' }, { ...press, tick: 2600 }],
    });
    const { runner, club } = start(2466);
    expect([runner.tick, club.waiting, runner.playing]).toEqual([2466, 'break', false]);
  });
});
