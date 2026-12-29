import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { pictureKey } from '../../../src/match/hoops/view/art/hooper/frames';
import { type HooperPicture, VIEWS } from '../../../src/match/hoops/view/art/hooper/picture';
import { CENTRE, hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { headView } from '../../../src/match/hoops/view/art/hooper/signal';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');

// Run the clock through the transition. A series of static seeks misses one-frame reversals.
function watch(seed: number, first: number, last: number, slot: number, { bench = false, sides = { home, away }, lead = 12 } = {}) {
  const r = new Runner(hoopsFactory(sides.home, sides.away), seed);
  const stage = new Stage(r.cur);
  r.onStep = () => stage.offBall.read(r.prev, r.cur, r.history);
  const seen = [];
  r.seek(first - lead);
  while (r.tick <= last) {
    r.step();
    readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
    for (let step = 0; step < 3; step++) {
      stage.update(r.prev, r.cur, step / 3, TICK_S / 3, false, r.history);
      if (r.prev.tick < first) continue;
      const { picture, hooper } = stage.bodies[slot]!;
      const seat = stage.bench.seats[slot]!;
      const actor = bench ? stage.men[seat.man]! : hooper;
      const p = { ...(bench ? seat.picture : picture) };
      const pose = hooperPose(actor.look, p);
      const facing = p.view + (p.left ? '<' : '>');
      const x = (pose.neck[0] - CENTRE) * (p.left ? -1 : 1);
      const grip = stage.ball.x - stage.bodies[slot]!.x;
      const height = stage.ball.height - stage.bodies[slot]!.up;
      seen.push({ p, x, facing, number: actor.number, pose, grip, height });
    }
  }
  return seen;
}

describe('upper body through a turn', () => {
  it.each([[2, 6828, 7, 16], [12, 5094, 3, 31]])('turns through the front when called off in seed %i', (seed, tick, slot, number) => {
    const walk = watch(seed, tick - 1, tick + 4, slot);
    expect(walk.every(s => s.number === number && (s.p.anim === 'run' || s.p.anim === 'trudge'))).toBe(true);
    expect([...new Set(walk.map(s => s.facing))]).toEqual(['side>', 'front>', 'front<', 'side<']);
    expect(walk.some(s => s.p.pivot)).toBe(true);
    expect(walk[walk.length - 1]!.p.pivot).toBeUndefined();
  });

  it('keeps a short check behind another substitute from dropping both hands to the knees', () => {
    const check = watch(7, 10367, 10371, 7, { lead: 55 });
    expect(check.every(s => s.number === 52 && s.p.anim === 'trudge' && s.p.view === 'front')).toBe(true);
    // Hold the planted foot until the gap opens.
    expect(check[3]!.p.frame).toBe(check[6]!.p.frame);
    expect(check[9]!.p.frame).not.toBe(check[6]!.p.frame);
    const blocked = watch(4, 5295, 5300, 7, { lead: 55 });
    expect(blocked.slice(0, 9).every(s => s.p.anim === 'spent')).toBe(true);
    expect(blocked[12]!.p.anim).toBe('trudge');
  });

  it('finishes the last step up to the table before standing still', () => {
    const walk = watch(13, 7776, 7780, 1, { lead: 55 });
    expect(walk.slice(0, 9).every(s => s.number === 45 && s.p.anim === 'run')).toBe(true);
    expect(walk.slice(9).every(s => s.p.anim === 'idle')).toBe(true);
  });

  it('keeps the tired arm swing through a short step on the way to the lane', () => {
    const front = watch(18, 10741, 10763, 3);
    expect(front.slice(0, 9).every(s => s.number === 31 && s.p.anim === 'trudge' && s.p.view === 'front')).toBe(true);
    expect(front[front.length - 1]!.p.anim).toBe('lane');
    const back = watch(1, 4974, 4978, 7);
    expect(back.every(s => s.number === 52 && s.p.anim === 'trudge')).toBe(true);
  });

  it('finishes the return to the shooter before resting the hands on the hips', () => {
    const pass = watch(1, 2695, 2700, 2, { sides: labSides('big-prawns', 'blowflies') });
    expect(pass.every(s => s.number === 15 && s.p.anim === 'pass')).toBe(true);
    expect(pass[0]!.p.ball).toBe(true);
    expect(pass[pass.length - 1]!.p.ball).toBe(false);
  });

  it.each([[12, 9779, 8], [19, 11696, 2]])('runs through the short shuffle at the lane in seed %i', (seed, tick, slot) => {
    const jog = watch(seed, tick - 1, tick + 2, slot);
    expect(jog.every(s => s.p.anim === 'run')).toBe(true);
  });

  it('centres each stride without changing the planted shoes or the arm pump, even on tired legs', () => {
    const players = new Stage(new Runner(hoopsFactory(home, away), 5).cur).men;
    for (const { look } of players) for (const view of ['front', 'back'] as const) {
      for (const anim of ['run', 'trudge'] as const) for (let frame = 0; frame < 12; frame++) {
        const p = { anim, view, left: false, frame, ball: false, moving: true };
        const turn = { ...p, pivot: true };
        expect(pictureKey(turn)).not.toBe(pictureKey(p));
        const a = hooperPose(look, p), b = hooperPose(look, turn);
        expect(b.neck[0]).toBeCloseTo(b.hip[0]);
        expect(b.near.ankle).toEqual(a.near.ankle);
        expect(b.far.ankle).toEqual(a.far.ankle);
        for (const side of ['nearArm', 'farArm'] as const) {
          for (const joint of ['shoulder', 'elbow', 'wrist'] as const) {
            expect(b[side][joint][0] - a[side][joint][0]).toBeCloseTo(b.neck[0] - a.neck[0]);
            expect(b[side][joint][1]).toBe(a[side][joint][1]);
          }
        }
      }
    }
  });

  it('brings the driving runner upright before changing shoulders across the front', () => {
    const steps = watch(5, 108, 115, 0);
    expect(steps[0]!.number).toBe(42);
    expect(steps.some(s => s.facing === 'front>')).toBe(true);
    expect(steps[steps.length - 1]!.p.left).toBe(true);
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1]!, b = steps[i]!;
      if (a.p.anim === 'run' && b.p.anim === 'run' && a.p.view === 'front' && b.p.view === 'front') {
        // Under half a head width, even when the shirt number turns.
        expect(Math.abs(b.x - a.x)).toBeLessThan(30);
      }
    }
  });

  it('holds the planted assister through the one-tick change of assignments', () => {
    const steps = watch(2, 1238, 1241, 0);
    expect(steps.some(s => s.p.response?.kind === 'support')).toBe(true);
    expect(new Set(steps.map(s => s.facing))).toEqual(new Set(['back<']));
  });

  it('clears the intermediate turn on a seek, even to the same stride', () => {
    const r = new Runner(hoopsFactory(home, away), 5);
    const stage = new Stage(r.cur);
    r.seek(100);
    while (r.tick <= 110) {
      r.step();
      readMoments(r.history, r.tick, stage.moments, r.cur.men, stage.dunks);
      stage.update(r.prev, r.cur, 0, TICK_S, false, r.history);
    }
    const b = stage.bodies[0]!;
    expect(b.picture.pivot).toBe(true);
    stage.update(r.prev, r.cur, 0, 0, true, r.history);
    expect(b.picture.pivot).toBeUndefined();
    expect(b.picture).toMatchObject(b.facing);
  });

  it('keeps the boxing-out player looking the same way through a brief change of speed', () => {
    const steps = watch(1, 616, 619, 4);
    expect(steps[0]!.p.seal).toBe('set');
    expect(steps[steps.length - 1]!.p.seal).toBe('brace');
    expect(new Set(steps.map(s => s.facing))).toEqual(new Set(['side<']));
  });

  it('keeps the catch shoulder on a brief bounce and the first grip before a post-up', () => {
    const bounce = watch(7, 7365, 7367, 5);
    expect(bounce.some(s => s.p.anim === 'dribble')).toBe(true);
    expect(bounce.every(s => s.p.ball && s.facing === 'back<')).toBe(true);
    const post = watch(13, 11195, 11199, 4);
    expect(post.some(s => s.p.anim === 'hold')).toBe(true);
    expect(post.every(s => s.p.ball && s.facing === 'side<')).toBe(true);
  });

  it.each([[2, 9915, 5], [12, 402, 1]])('brings a catch through the middle before squaring up at %i/%i', (seed, tick, slot) => {
    const turn = watch(seed, tick, tick + 3, slot);
    expect(turn[0]!.p.anim).toBe('receive');
    expect(turn[turn.length - 1]!.p.anim).toBe('hold');
    expect(turn[0]!.p.left).not.toBe(turn[turn.length - 1]!.p.left);
    for (let i = 1; i < turn.length; i++) {
      expect(Math.abs(turn[i]!.grip - turn[i - 1]!.grip)).toBeLessThan(11);
    }
  });

  it('brings a low gather through the chest as the shoulders change sides', () => {
    const step = watch(2, 4693, 4697, 5);
    expect(step.every(s => s.p.anim === 'hold' && s.p.ball)).toBe(true);
    expect(step[0]!.p.left).not.toBe(step[step.length - 1]!.p.left);
    for (let i = 1; i < step.length; i++) {
      expect(Math.abs(step[i]!.grip - step[i - 1]!.grip)).toBeLessThan(11);
    }
  });

  it.each([
    [4, 5265, 8, false], [17, 5371, 8, false], [20, 7645, 8, false],
    [11, 529, 5, true], [22, 7881, 5, false],
  ] as const)(
    'keeps the ball with the shooter through the last breath and the gather at %i/%i', (seed, tick, slot, club) => {
      const sides = club ? labSides('big-prawns', 'blowflies') : { home, away };
      const shot = watch(seed, tick - 1, tick + 1, slot, { sides });
      expect(shot[0]!.p.anim).toBe('hold');
      expect(shot[3]!.p.anim).toBe('jumpShot');
      for (let i = 1; i < shot.length; i++) {
        expect(Math.abs(shot[i]!.grip - shot[i - 1]!.grip)).toBeLessThan(11);
      }
    });

  it.each([[17, 11586, 9], [6, 5358, 8]])('gathers a board into the next shot at %i/%i', (seed, tick, slot) => {
    const shot = watch(seed, tick - 1, tick + 1, slot);
    expect(shot[0]!.p.anim).toBe('rebound');
    expect(shot[3]!.p.anim).toBe('jumpShot');
    for (let i = 1; i < shot.length; i++) {
      expect(Math.abs(shot[i]!.grip - shot[i - 1]!.grip)).toBeLessThan(11);
    }
  });

  it('brings a protected bounce up from the floor before a front-on pull-up', () => {
    const shot = watch(8, 576, 578, 4, { lead: 60 });
    expect(shot[2]!.p.anim).toBe('dribble');
    expect(shot[3]!.p.anim).toBe('jumpShot');
    expect(shot[2]!.height).toBeLessThan(5);
    for (let i = 3; i < shot.length; i++) {
      expect(Math.abs(shot[i]!.height - shot[i - 1]!.height)).toBeLessThan(9);
    }
  });

  it('keeps the outside elbow below the shoulder through the front-on dunk gather', () => {
    const gather = watch(11, 5013, 5016, 8);
    expect(gather[0]!.p.anim).toBe('hold');
    expect(gather[3]!.p).toMatchObject({ anim: 'dunk', frame: 0, view: 'front' });
    for (const { p, pose } of gather) {
      const drop = pose.farArm.elbow[1] - pose.farArm.shoulder[1];
      if (p.anim === 'dunk' && p.frame === 1) expect(drop).toBeLessThan(10);
      else expect(drop).toBeGreaterThan(10);
    }
  });

  it('lifts a low post bounce into the pass instead of jumping straight to chest height', () => {
    const pass = watch(1, 10869, 10871, 4, { lead: 60 });
    expect(pass[2]!.p).toMatchObject({ anim: 'dribble', handle: 'shield' });
    expect(pass[2]!.height).toBeLessThan(7);
    expect(pass[3]!.p).toMatchObject({ anim: 'pass', left: true });
    for (let i = 3; i < pass.length; i++) {
      expect(Math.abs(pass[i]!.height - pass[i - 1]!.height)).toBeLessThan(9);
    }
  });

  it('keeps the receiving guard open to the court as an inbound crosses him', () => {
    const entry = watch(6, 7021, 7027, 5);
    expect(entry.some(s => s.p.anim === 'dribble')).toBe(true);
    expect(entry.every(s => s.facing === 'back<')).toBe(true);
    expect(entry.filter(s => s.p.ball).length).toBe(12);
  });

  it('keeps the running shoulder through a two-step gather into an outlet', () => {
    const outlet = watch(20, 11053, 11058, 0);
    expect(outlet.some(s => s.p.anim === 'hold')).toBe(true);
    expect(outlet.every(s => s.facing === 'back>')).toBe(true);
  });

  it('plants into a moving screen before rolling instead of flashing the back of the shirt', () => {
    const screen = watch(5, 8524, 8528, 4);
    expect(screen.some(s => s.p.anim === 'brace' && s.p.view === 'side')).toBe(true);
    expect(screen.some(s => s.p.anim === 'roll')).toBe(true);
    expect(screen.some(s => s.p.view === 'back')).toBe(false);
  });

  it('squares to the rim on the last step so the return and the first bounce share a grip', () => {
    const walk = watch(4, 5500, 5509, 4, { sides: labSides('big-prawns', 'blowflies') });
    expect(walk[0]!.number).toBe(45);
    expect(walk[0]!.facing).toBe('back<');
    expect(walk.some(s => s.p.view === 'side' && !s.p.ball)).toBe(true);
    expect(walk.filter(s => s.p.ball).every(s => s.facing === 'front>')).toBe(true);
  });

  it('stays square once planted even if a last small step crosses the running threshold', () => {
    const set = watch(10, 4180, 4185, 6);
    expect(set.every(s => s.facing === 'back<')).toBe(true);
  });

  it('plants for a late brace without a full reversal just before meeting the rebound', () => {
    const late = watch(6, 7539, 7543, 9);
    expect(late.some(s => s.p.seal === 'brace')).toBe(true);
    expect(late.some(s => s.p.anim === 'rebound')).toBe(true);
    expect(late.some(s => s.facing === 'front<')).toBe(false);
  });

  it('keeps the glance on the roller as a warning arm lowers', () => {
    const steps = watch(2, 4432, 4437, 7);
    expect(steps.every(s => s.p.signal?.kind === 'warn')).toBe(true);
    expect(new Set(steps.map(s => headView(s.p))).size).toBe(1);
  });

  it('follows the path to the table through a sidestep and a pause', () => {
    const walking = watch(4, 7689, 7694, 6, { bench: true });
    expect(walking.every(s => s.number === 44)).toBe(true);
    expect(walking.every(s => s.p.left)).toBe(true);
    const returning = watch(5, 5633, 5636, 4, { bench: true });
    expect(returning.every(s => s.number === 19 && s.p.exit === 'breath')).toBe(true);
    expect(new Set(returning.map(s => s.facing))).toEqual(new Set(['front<']));
  });

  it('keeps a substitute facing down the lane through the last short steps', () => {
    const waiting = watch(1, 4948, 4953, 1, { bench: true });
    expect(waiting.every(s => s.number === 45 && s.p.view === 'back')).toBe(true);
    const returning = watch(2, 3688, 3692, 0);
    expect(returning.every(s => s.number === 5 && s.p.anim === 'run')).toBe(true);
    expect(new Set(returning.map(s => s.facing)).size).toBe(1);
  });

  it('raises and lowers both palms in stages when Wesden fouls out', () => {
    const exit = watch(18, 11345, 11360, 9, { bench: true });
    expect(exit.every(s => s.number === 24)).toBe(true);
    expect(new Set(exit.map(s => s.p.exit))).toEqual(new Set(['glance', 'appeal', 'drop']));
    for (let i = 1; i < exit.length; i++) {
      const a = exit[i - 1]!.pose, b = exit[i]!.pose;
      expect(Math.abs(b.headAngle - a.headAngle)).toBeLessThan(13);
      for (const side of ['nearArm', 'farArm'] as const) {
        const u = a[side].wrist, v = b[side].wrist;
        expect(Math.hypot(u[0] - v[0], u[1] - v[1])).toBeLessThan(25);
      }
    }
  });

  it('keeps the far fist outside the elbow through both halves of the chest tap', () => {
    const look = new Stage(new Runner(hoopsFactory(home, away), 1).cur).men[1]!.look;
    expect(look.motion?.action).toBe('power');
    for (const view of VIEWS) for (let frame = 0; frame < 8; frame++) {
      const { farArm } = hooperPose(look, { anim: 'celebrate', view, frame, left: false, ball: false, moving: false });
      expect(farArm.wrist[0] - farArm.elbow[0]).toBeGreaterThan(10);
    }
  });

  it('keeps the compact shooting elbow beside the temple as the wrist folds forward', () => {
    const look = new Stage(new Runner(hoopsFactory(home, away), 1).cur).men[1]!.look;
    expect(look.shotForm).toBe('snap');
    for (const view of ['front', 'side'] as const) for (const left of [false, true]) {
      let last = -Infinity;
      for (const frame of [5, 6, 7]) {
        const { neck, nearArm: arm } = hooperPose(look, { anim: 'jumpShot', view, frame, left, ball: false, moving: false });
        expect(arm.elbow[0] - neck[0]).toBeLessThan(view === 'front' ? -21 : -14);
        expect(arm.wrist[0] - neck[0]).toBeGreaterThan(last);
        expect(arm.wrist[1] - neck[1]).toBeLessThan(-38);
        expect(Math.hypot(arm.elbow[0] - arm.wrist[0], arm.elbow[1] - arm.wrist[1])).toBeLessThan(43);
        last = arm.wrist[0] - neck[0];
      }
    }
  });

  it('can still see the upper arm next to the head in profile', () => {
    const h = new Stage(new Runner(hoopsFactory(home, away), 1).cur).men[1]!;
    for (const frame of [4, 5, 6, 7]) {
      const p: HooperPicture = { anim: 'jumpShot', frame, view: 'side', left: false, moving: false, ball: frame < 5 };
      const pose = hooperPose(h.look, p);
      const arm = pose.nearArm;
      const x = Math.round((arm.shoulder[0] + arm.elbow[0]) / 4);
      const y = Math.round((arm.shoulder[1] + arm.elbow[1]) / 4);
      const actual = paintHooper(h, p, { pose });
      const behind = paintHooper(h, p, { pose: { ...pose, nearArm: { ...arm, layer: 'behind' } } });
      // If the hair covers both, painting the upper arm in front makes no difference.
      let visible = 0;
      for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) {
        const pos = (j * actual.w + i) * 4;
        if (actual.data[pos] !== behind.data[pos]) visible++;
      }
      expect(visible, 'frame ' + frame).toBeGreaterThan(10);
    }
  });

  it('returns a low fist to a running arm without flipping the elbow while the wrist barely moves', () => {
    const look = new Stage(new Runner(hoopsFactory(home, away), 2).cur).men[11]!.look;
    expect(look.motion?.reaction).toBe('steady');
    for (const view of VIEWS) for (const left of [true, false]) for (let frame = 0; frame < 12; frame++) {
      const pose = (beat: number) => {
        const p: HooperPicture = { anim: 'run', frame, view, left, moving: true, ball: false,
          response: { kind: 'score', tired: false, beat } };
        return hooperPose(look, p);
      };
      for (const side of ['nearArm', 'farArm'] as const) {
        const a = pose(5)[side], b = pose(6)[side];
        const travel = (key: 'wrist' | 'elbow') => Math.hypot(
          b[key][0] - b.shoulder[0] - (a[key][0] - a.shoulder[0]),
          b[key][1] - b.shoulder[1] - (a[key][1] - a.shoulder[1]));
        if (travel('wrist') < 11) expect(travel('elbow')).toBeLessThan(18);
      }
    }
  });
});
