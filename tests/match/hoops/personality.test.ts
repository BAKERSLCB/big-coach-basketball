import { describe, expect, it } from 'vitest';
import { drawDrillPlayer, drillPlayerAppearance } from '../../../src/art/drillPlayer';
import { motionFor, sheetFigure } from '../../../src/art/playerFigure';
import { PixelBuffer } from '../../../src/art/pixel';
import { TICK_S } from '../../../src/match/core/engine';
import { labSides } from '../../../src/match/hoops/sheets';
import { HoopsSim } from '../../../src/match/hoops/sim';
import type { HoopsEvent, HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { ANIM, blockContact, readMoments } from '../../../src/match/hoops/view/anim';
import { FRAME_H, FRAME_W, hooperHead, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { clubLook, hooperMen } from '../../../src/match/hoops/view/art/hooper/cast';
import { HooperFrames, pictureKey, type Worn } from '../../../src/match/hoops/view/art/hooper/frames';
import { FRAMES, VIEWS, type HooperPicture } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { Stage } from '../../../src/match/hoops/view/stage';

const { home, away } = labSides('red', 'blue');
const open = () => new HoopsSim(home, away, 7).snapshot();
const cast = hooperMen(open().men);
const styles = ['steady', 'showman', 'quiet', 'enforcer', 'veteran', 'young', 'hothead', 'leader'] as const;
const model = (reaction: typeof styles[number]) => ({
  ...cast[2]!, look: { ...cast[2]!.look, motion: { ...motionFor('red/2'), reaction } },
});
const still: HooperPicture = { anim: 'idle', view: 'front', frame: 0, left: false, moving: false, ball: false };
const picture = (kind: 'score' | 'setback', beat = 3, tired = false): HooperPicture =>
  ({ ...still, anim: kind === 'score' ? 'celebrate' : 'idle', response: { kind, beat, tired } });

describe('one player, one way of reacting', () => {
  it('keeps a signature through changes of role, shirt, kit and club, off the bench and in the drill', () => {
    const entry = { name: 'Forward', id: 'one', position: 'SF' as const, appearanceKey: 'red/2' };
    const first = sheetFigure(entry)!;
    expect(first.motion.reaction).toBe('showman');
    const moved = sheetFigure({ ...entry, id: 'next', position: 'C', heightCm: 206 }, 'blue/8')!;
    expect(clubLook(moved, 44).motion?.reaction).toBe(first.motion.reaction);
    expect(drillPlayerAppearance(entry.id, entry).motion?.reaction).toBe(first.motion.reaction);
    expect(cast[2]!.look.motion?.reaction).toBe(first.motion.reaction);
    expect(new Set(cast.map(h => h.look.motion?.reaction))).toEqual(new Set(styles));
    expect(motionFor().reaction).toBe('steady');
    expect(motionFor('').reaction).toBe('steady');
    expect(sheetFigure({ name: 'Rival', position: 'PG' }, 'red/8')!.motion.reaction)
      .toBe(sheetFigure({ name: 'Rival', position: 'PF' }, 'blue/7')!.motion.reaction);
  });

  it('uses the same signature in the shooting cage only after the shot and keeps the release anchor', () => {
    const kit = cast[2]!.strip.kit;
    const drawings = new Set<string>();
    for (const style of styles) {
      const h = model(style);
      expect(drawDrillPlayer(h.look, kit, 'shoot', 3).anchor).toEqual(drawDrillPlayer(model('steady').look, kit, 'shoot', 3).anchor);
      const { anchor, pixels } = drawDrillPlayer(h.look, kit, 'respond', 3);
      expect(anchor).toBeUndefined();
      drawings.add(pixels.data.join(','));
    }
    expect(drawings.size).toBe(styles.length);
  });

  for (const view of VIEWS) for (const left of [false, true]) {
    it(view + (left ? ' left' : ' right') + ' distinguishes shoulders, eyes, tired effort and both outcomes on one face', () => {
      const success = new Set<string>(), setback = new Set<string>();
      const frames = new HooperFrames();
      const pixels = new PixelBuffer(FRAME_W, FRAME_H);
      for (const style of styles) {
        const h = model(style);
        const poses = (['score', 'setback'] as const).map(kind => {
          const p = { ...picture(kind), view, left };
          const tired = { ...picture(kind, 3, true), view, left };
          const q = hooperPose(h.look, p);
          const resting = hooperPose(h.look, tired);
          expect(resting.neck[1]).toBeGreaterThan(q.neck[1]);
          expect(pictureKey(p)).not.toBe(pictureKey(tired));
          for (const pic of [p, tired, p]) {
            frames.read(h, pic, pixels);
            const paint = paintHooper(h, pic);
            expect(pixels.data.every((v, i) => v === paint.data[i])).toBe(true);
          }
          (kind === 'score' ? success : setback).add(JSON.stringify([q.neck, q.nearArm.wrist, q.farArm.wrist, q.headAngle]));
          return { pose: q, head: hooperHead(h, p, q).data };
        });
        expect(poses[0]!.pose.neck).not.toEqual(poses[1]!.pose.neck);
        if (view !== 'back') {
          // Rows above the eyes, then below the nose. A changed mouth alone is not enough.
          for (const [from, to] of [[24, 34], [47, 55]] as const) {
            expect(poses[0]!.head.slice(from * 240, to * 240).some((v, i) => poses[1]!.head[from * 240 + i] !== v)).toBe(true);
          }
        }
      }
      expect([success.size, setback.size]).toEqual([styles.length, styles.length]);
    });
  }

  it('clears the cheek on a long follow-through, takes a single bow and loosens the fists after a setback', () => {
    const high = hooperPose(model('showman').look, { ...picture('score', 5), view: 'side' });
    expect(high.farArm.wrist[0] - high.neck[0]).toBeGreaterThan(37);
    expect(high.farArm.wrist[1] - high.neck[1]).toBeLessThan(-23);
    const nods = Array.from({ length: 8 }, (_, i) => hooperPose(model('quiet').look, picture('score', i)).headAngle);
    expect(nods.filter((angle, i) => angle > nods[i - 1]! && angle > nods[i + 1]!)).toHaveLength(1);
    const hothead = model('hothead').look;
    expect(hooperPose(hothead, picture('setback', 2)).nearArm.hand).toBe('fist');
    expect(hooperPose(hothead, picture('setback', 5)).nearArm.hand).toBe('open');
  });

  it('turns the wrist towards the basket without mirroring the face away from the shirt', () => {
    // Red #53 on the way back in seed 11, tick 2661. Compare the actual drawing,
    // holding the pose (including the expression) fixed and removing the hand cue.
    const h = cast[2]!;
    for (const view of VIEWS) for (const left of [true, false]) {
      const run: HooperPicture = { ...still, anim: 'run', view, frame: 3, left };
      const p: HooperPicture = { ...run, response: { kind: 'score', beat: 4, tired: false, hand: 'near' } };
      const pose = hooperPose(h.look, p);
      const facing = paintHooper(h, run, { pose });
      expect(paintHooper(h, p).data.every((v, i) => v === facing.data[i])).toBe(true);
      expect(pose.nearArm.wrist[0]).toBeLessThan(pose.neck[0] - 30);
      expect(pose.nearArm.wrist[1]).toBeLessThan(pose.neck[1] - 23);
      if (view === 'side') {
        // Keep the trailing shoulder on the shirt and let the elbow drop
        // before the wrist folds all the way back into the running arm.
        expect(pose.nearArm.shoulder[1]).toBeGreaterThan(pose.neck[1] + 4);
        const lower = hooperPose(h.look, { ...p, response: { ...p.response!, beat: 5 } });
        expect(lower.nearArm.wrist[1]).toBeGreaterThan(pose.nearArm.wrist[1]);
        expect(lower.nearArm.wrist[1]).toBeLessThan(lower.neck[1]);
      }
    }
  });

  it('folds the shooting arm outside the cheek as the hand comes down', () => {
    const { look } = cast[2]!;
    for (const view of VIEWS) for (const near of [false, true]) {
      const run: HooperPicture = { ...still, anim: 'run', view, frame: 6, left: near };
      const pose = hooperPose(look, { ...run, response: { kind: 'score', beat: 6, tired: false, ...(near && { hand: 'near' }) } });
      const arm = near ? pose.nearArm : pose.farArm;
      expect((arm.wrist[0] - pose.neck[0]) * (near ? -1 : 1)).toBeGreaterThan(30);
      expect(arm.elbow[1]).toBeGreaterThan(arm.wrist[1]);
      expect(arm.wrist[1]).toBeGreaterThan(pose.neck[1]);
    }
  });

  it('keeps the spare arm swinging on the return run whichever wrist holds the follow-through', () => {
    const { look } = cast[2]!;
    for (const anim of ['run', 'trudge'] as const) for (const near of [false, true]) {
      const spare = near ? 'farArm' : 'nearArm';
      for (let frame = 0; frame < FRAMES[anim]; frame++) {
        const run: HooperPicture = { ...still, anim, view: 'side', frame, left: near };
        const rest = hooperPose(look, run)[spare];
        const arm = hooperPose(look, { ...run, response: { kind: 'score', beat: 4, tired: anim === 'trudge', ...(near && { hand: 'near' }) } })[spare];
        for (const joint of ['elbow', 'wrist'] as const) for (const axis of [0, 1] as const) {
          expect(arm[joint][axis] - arm.shoulder[axis]).toBeCloseTo(rest[joint][axis] - rest.shoulder[axis]);
        }
      }
    }
  });

  it('lets the hands and shoulders react over the existing stride and finish on the original pose', () => {
    for (const style of styles) for (const kind of ['score', 'setback'] as const) {
      const h = model(style);
      for (const anim of ['run', 'trudge'] as const) {
        const running = { ...still, anim, frame: 4 };
        const base = hooperPose(h.look, running);
        const sample = (beat: number) => hooperPose(h.look, { ...running, response: { beat, kind, tired: anim === 'trudge' } });
        expect(sample(3).near).toEqual(base.near);
        expect(sample(3).far).toEqual(base.far);
        expect(sample(3).neck).not.toEqual(base.neck);
        expect(sample(7)).toEqual(base);
      }
    }
  });

  it('never takes over a live task, even if a picture still has a gesture', () => {
    const look = model('young').look;
    const live: HooperPicture[] = [
      { ...still, anim: 'defend', moving: true }, { ...still, anim: 'contest', challenge: 'close' },
      { ...still, anim: 'run', recovery: 4 }, { ...still, anim: 'run', weight: { move: 'board', beat: 2 } },
      { ...still, anim: 'receive' }, { ...still, anim: 'rebound' }, { ...still, anim: 'hold', ball: true },
      { ...still, anim: 'dunkHang', grip: { from: 'dunkOne', frame: 4, step: 3 } },
    ];
    for (const p of live) expect(hooperPose(look, { ...p, response: picture('score').response })).toEqual(hooperPose(look, p));
  });

  it('retires the gesture even when all three new frames have been spent', () => {
    const frames = new HooperFrames();
    const h = model('leader');
    const on: Worn = { shown: '', man: null, ball: false, waited: 0 };
    frames.begin(false);
    for (let i = 1; i <= 3; ++i) expect(frames.next(on, h, picture('score', i))).toBeTruthy();
    expect(frames.next(on, h, { ...still, anim: 'defend' })).toBeTruthy();
  });
});

function draw(stage: Stage, s: HoopsSnapshot, events: HoopsEvent[], time: number, jumped = true): void {
  const prev = { ...s, tick: Math.floor(time) };
  const cur = { ...s, tick: prev.tick + 1 };
  readMoments(events, cur.tick, stage.moments, s.men, stage.dunks);
  stage.update(prev, cur, time - prev.tick, jumped ? 0 : TICK_S, jumped, events);
}

describe('the picture on court', () => {
  const make: HoopsEvent = { kind: 'make', tick: 20, player: 2, man: 2, side: 'home', assist: 3, assistMan: 3, points: 3, text: '' };
  const scored = (): HoopsSnapshot => ({
    ...open(), phase: 'inbound', offence: 'away', ball: { kind: 'held', by: 6, dribbling: false },
  });

  it('waits for the basket, separates the passer and the scorer, and clears a reused picture on a substitution, inbound or backwards seek', () => {
    const s = scored(), stage = new Stage(s);
    const player = stage.bodies[2]!.picture, mate = stage.bodies[3]!.picture;
    draw(stage, s, [make], 19.95);
    expect(player.response).toBeUndefined();
    draw(stage, s, [make], 27);
    expect(player.response).toMatchObject({ kind: 'score', tired: false });
    expect(mate.response?.kind).toBe('support');
    const original = player.response;
    s.players[2]!.man = 8;
    draw(stage, s, [make], 28);
    expect(player.response).toBeUndefined();
    s.players[2]!.man = 2;
    draw(stage, s, [make], 27);
    expect(player.response).toEqual(original);
    s.ball = { kind: 'held', by: 2, dribbling: false };
    draw(stage, s, [make], 28);
    expect(player.response).toBeUndefined();
    s.phase = 'half-court';
    draw(stage, s, [make], 29);
    expect(mate.response).toBeUndefined();
    draw(stage, s, [make], 19);
    expect(stage.bodies.every(b => !b.picture.response)).toBe(true);
  });

  it('holds one reduced-motion result, using actual legs, and clears the reserve when sent to the table', () => {
    const s = scored(), stage = new Stage(s, undefined, undefined, true);
    s.men[2]!.legs = s.men[5]!.legs = ANIM.tired - 1;
    const keys = (t: number) => {
      draw(stage, s, [make], t);
      return [stage.bodies[2]!.picture, stage.bench.seats[0]!.picture].map(p => {
        expect(p.response?.tired).toBe(true);
        return pictureKey(p);
      });
    };
    expect(keys(21)).toEqual(keys(32));
    s.changes = [{ player: 2, on: 5, at: { x: 11, y: 15 } }];
    draw(stage, s, [make], 33);
    expect(stage.bench.seats[0]!.picture.response).toBeUndefined();
    expect(stage.bodies[2]!.picture.response).toBeUndefined();
  });

  it('keeps the same reserve on the bench and on the floor after he sets up a teammate', () => {
    const sim = new HoopsSim(home, away, 14);
    const events: HoopsEvent[] = [];
    const stage = new Stage(sim.snapshot());
    const reserve = stage.men[15]!;
    expect(stage.bench.seats[5]!.man).toBe(15);
    expect(reserve.look.motion?.reaction).toBe('enforcer');
    while (sim.tick < 5625) {
      sim.step();
      events.push(...sim.snapshot().events);
    }
    const s = sim.snapshot();
    draw(stage, s, events, sim.tick);
    const body = stage.bodies[s.men[15]!.place!]!;
    expect(body.hooper).toBe(reserve);
    expect(body.picture.response?.kind).toBe('support');
    expect(stage.bench.seats.every(q => q.man !== 15)).toBe(true);
    expect(stage.bodies[8]!.picture.response?.kind).toBe('score');
    expect(stage.bodies[8]!.hooper.look.motion?.reaction).toBe('quiet');
  });

  it('uses the actual teammate and next matchup when signalling, including a switch of hands', () => {
    const s = scored();
    s.players[2]!.at = { x: 14, y: 8 };
    s.players[2]!.heading = { x: 1, y: 0 };
    s.players[3]!.at = { x: 9, y: 8 };
    s.players[5]!.at = { x: 8, y: 8 };
    s.players[7]!.at = { x: 21, y: 8 };
    const hands = (style: 'enforcer' | 'leader') => {
      const stage = new Stage(s, m => m.id === 2 ? model(style).look : null);
      draw(stage, s, [make], 29);
      const b = stage.bodies[2]!;
      const q = hooperPose(b.hooper.look, b.picture);
      return [q.nearArm.hand, q.farArm.hand];
    };
    expect(hands('enforcer')[0]).toBe('open');
    expect(hands('leader')[1]).toBe('point');
    s.matchUps.home = { guards: [2, 1, 0, 3, 4] };
    expect(hands('leader')[0]).toBe('point');
    s.players[3]!.man = 8;
    expect(hands('enforcer')[0]).not.toBe('open');
  });

  it('keeps the showman’s shooting hand up on a long flight, without giving away the result', () => {
    const s = open();
    s.phase = 'shot';
    s.offence = 'home';
    s.players[2]!.at = { x: 19, y: 3 };
    s.players[2]!.heading = { x: -1, y: 0 };
    for (const form of ['standard', 'high', 'snap'] as const) {
      const look = { ...model('showman').look, shotForm: form };
      const stage = new Stage(s, m => m.id === 2 ? look : null);
      const flights = [true, false].map(made => {
        s.ball = { kind: 'shot', shooter: 2, made, from: { x: 19, y: 3 }, to: { x: 26, y: 7 },
          t0: 20, ticks: 20, zone: 'three', points: 3, assist: null, fast: false };
        const neutral = new Stage(s, m => m.id === 2 ? { ...look, motion: motionFor() } : null);
        draw(stage, s, [], 35);
        draw(neutral, s, [], 35);
        expect(stage.ball).toEqual(neutral.ball);
        const p = stage.bodies[2]!.picture;
        expect(p.response).toBeUndefined();
        expect(p.ball).toBe(false);
        const pose = hooperPose(look, p);
        expect(pose.nearArm.wrist[1]).toBeLessThan(pose.neck[1] - 27);
        return { pose, ball: { ...stage.ball } };
      });
      expect(flights[0]).toEqual(flights[1]);
    }
  });

  it('limits a crashing forward to a facial reaction while he runs, leaving the board to his teammate', () => {
    const s = open(), stage = new Stage(s);
    const miss: HoopsEvent = { kind: 'miss', tick: 20, player: 3, man: 3, side: 'home', text: '' };
    s.phase = 'rebound';
    s.players[3]!.job = 'crash';
    s.ball = { kind: 'loose', chaser: 2, t0: 20, ticks: 14, fromLift: 3, from: { x: 26, y: 7 }, to: { x: 24, y: 8 } };
    const prev = { ...s, tick: 24 };
    const cur = { ...s, tick: 25, players: s.players.map(p => p.id === 3 ? { ...p, at: { ...p.at, x: p.at.x + 0.25 } } : p) };
    readMoments([miss], 25, stage.moments);
    stage.update(prev, cur, 1, 0, true, [miss]);
    const { picture: p, hooper: h } = stage.bodies[3]!;
    expect(p.anim).toBe('run');
    const actual = hooperPose(h.look, p);
    expect(actual.brows).toBe('knit');
    expect({ ...actual, brows: undefined, mouth: undefined }).toEqual(hooperPose(h.look, { ...p, response: undefined }));
    expect(stage.bodies[2]!.picture.response).toBeUndefined();
  });

  it('responds only to the actual miss and hands the picture straight back to play', () => {
    const s = open(), stage = new Stage(s);
    const miss: HoopsEvent = { kind: 'miss', tick: 20, player: 2, man: 2, side: 'home', text: '' };
    s.phase = 'rebound';
    s.players[2]!.job = 'get-back';
    s.ball = { kind: 'loose', chaser: 7, t0: 20, ticks: 14, fromLift: 3, from: { x: 26, y: 7 }, to: { x: 24, y: 8 } };
    const p = stage.bodies[2]!.picture;
    draw(stage, s, [miss], 19.99);
    expect(p.response).toBeUndefined();
    draw(stage, s, [miss], 25);
    expect(p.response?.kind).toBe('setback');
    s.players[2]!.man = 7;
    draw(stage, s, [miss], 26);
    expect(p.response).toBeUndefined();
    s.players[2]!.man = 2;
    s.ball.chaser = 2;
    draw(stage, s, [miss], 27);
    expect(p.response).toBeUndefined();
    s.phase = 'half-court';
    s.offence = 'away';
    s.ball = { kind: 'held', by: 7, dribbling: false };
    draw(stage, s, [miss], 28);
    expect(p.response).toBeUndefined();
  });

  it.each([[3, 1530, 1, false], [1972, 11628, 7, true]] as const)(
    'gives the blocked shooter his own response on landing, then clears the recovery, seed %i', (seed, tick, shooter, tired) => {
      const sim = new HoopsSim(home, away, seed);
      const events: HoopsEvent[] = [];
      let prev = sim.snapshot();
      const stage = new Stage(prev);
      while (sim.tick < tick + 17) {
        sim.step();
        const cur = sim.snapshot();
        events.push(...cur.events);
        if (sim.tick >= tick - 4) {
          readMoments(events, cur.tick, stage.moments, cur.men, stage.dunks);
          stage.update(prev, cur, 1, TICK_S, false, events);
          const p = stage.bodies[shooter]!.picture;
          if (sim.tick < tick + blockContact(cur, tick) / TICK_S) expect(p.response).toBeUndefined();
          if (sim.tick === tick + 10) {
            expect(p.response).toMatchObject({ kind: 'setback', tired });
            const seek = new Stage(cur);
            readMoments(events, cur.tick, seek.moments, cur.men, seek.dunks);
            seek.update(prev, cur, 1, 0, true, events);
            expect(seek.bodies[shooter]!.picture.response).toEqual(p.response);
          }
          if (sim.tick === tick + 17) expect(p.response).toBeUndefined();
        }
        prev = cur;
      }
    });
});
