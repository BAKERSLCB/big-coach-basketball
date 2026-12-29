import { describe, expect, it } from 'vitest';
import { Runner, TICK_S } from '../../../src/match/core/engine';
import { Watch } from '../../../src/match/hoops/highlights/watch';
import { recordMatch } from '../../../src/match/hoops/highlights/record';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory } from '../../../src/match/hoops/sim';
import type { HoopsSnapshot } from '../../../src/match/hoops/snapshot';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { PixelBuffer } from '../../../src/art/pixel';
import { FRAME_H, FRAME_W, hooperAnchors, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { HooperFrames, pictureKey, type Worn } from '../../../src/match/hoops/view/art/hooper/frames';
import { VIEWS, type HooperPicture, type Signal } from '../../../src/match/hoops/view/art/hooper/picture';
import { hooperPose } from '../../../src/match/hoops/view/art/hooper/poses';
import { headView } from '../../../src/match/hoops/view/art/hooper/signal';
import { worldToCourt } from '../../../src/match/hoops/view/layout';
import { OffBall } from '../../../src/match/hoops/view/offBall';
import { Stage } from '../../../src/match/hoops/view/stage';

function lab(seed: number, from: number, offBall = new OffBall()) {
  const { home, away } = labSides('red', 'blue');
  const r = new Runner<HoopsSnapshot>(hoopsFactory(home, away), seed);
  r.onStep = () => offBall.read(r.prev, r.cur);
  r.seek(from);
  const stage = new Stage(r.cur, undefined, offBall);
  readMoments(r.history, r.tick, stage.moments, r.cur.men);
  stage.update(r.prev, r.cur, 1, 0, true, r.history);
  const show = (alpha = 1) => {
    readMoments(r.history, r.tick, stage.moments, r.cur.men);
    stage.update(r.prev, r.cur, alpha, TICK_S, false, r.history);
  };
  const at = (tick: number) => {
    while (r.tick < tick) {
      r.step();
      show();
    }
    return r.cur;
  };
  const picture = (id: number) => stage.bodies[id]!.picture;
  const signals = () => stage.bodies.flatMap((b, i) => b.picture.signal ? [[i, b.picture.signal.kind]] : []);
  const interrupt = (change: (s: HoopsSnapshot) => void) => {
    const next = structuredClone(r.cur);
    next.tick++;
    next.events = [];
    change(next);
    stage.update(r.cur, next, 1, TICK_S, false, r.history);
  };
  return { stage, r, at, show, picture, signals, interrupt };
}

describe('the other nine', () => {
  it('gives an occupied shoulder or crossover arm priority over the optional signal', () => {
    const { stage, at, picture } = lab(7, 650);
    at(668);
    const p = picture(1);
    expect(p.signal?.kind).toBe('call');
    p.signal = undefined;
    p.weight = { move: 'brace', beat: 1 };
    const signal = () => stage.offBall.show(stage.ctx.snap, stage.ctx.time, stage.bodies, stage.ball, false);
    signal();
    expect(p.signal).toBeUndefined();
    p.weight = undefined;
    p.flair = 'bite';
    signal();
    expect(p.signal).toBeUndefined();
    p.flair = undefined;
    signal();
    expect(picture(1).signal?.kind).toBe('call');
  });

  it('shows an early target beside a real screen, then yields to the actual pass and catch', () => {
    const { at, picture, signals, r, show } = lab(7, 650);
    at(663);
    expect(signals()).toEqual([]);
    at(664);
    expect(picture(4).anim).toBe('brace');
    expect(picture(5).anim).toBe('drop');
    at(668);
    expect(picture(4).anim).toBe('roll');
    expect(signals()).toEqual([[1, 'call']]);
    at(672);
    r.step();
    show(0.99); // The runner already knows about the pass. The picture does not.
    expect(picture(1).signal?.kind).toBe('call');
    show();
    expect(r.cur.ball).toMatchObject({ kind: 'pass', receiver: 3 });
    expect(signals()).toEqual([]);
    at(683);
    expect(picture(3).anim).toBe('receive');
    at(702);
    expect(picture(1).anim).toBe('receive');
    expect(signals()).toEqual([]);
  });

  it.each([
    [4, 6724, 2, 'call', 6729, 6747],
    [5, 720, 8, 'cut', 723, 733],
  ] as const)('hands an answered request to the real catch at either end (seed %i)', (seed, ask, id, kind, pass, caught) => {
    const { at, picture, signals } = lab(seed, ask - 10);
    at(ask);
    expect(picture(id).signal?.kind).toBe(kind);
    expect(at(pass).ball).toMatchObject({ kind: 'pass', receiver: id });
    expect(signals()).toEqual([]);
    expect(at(caught).caught?.at).toBe(caught);
    expect(picture(id).anim).toBe('receive');
    expect(signals()).toEqual([]);
  });

  it('lets the whole break and miss go by without a signal', () => {
    const { at, signals } = lab(7, 474);
    for (let t = 475; t < 584; ++t) {
      const s = at(t);
      expect(s.possession).toBe(4);
      if (t === 564) expect(s.events[0]?.kind).toBe('miss');
      expect(signals()).toEqual([]);
    }
  });

  it('keeps a real cutter running and lets an ignored hand drop', () => {
    const { at, picture, signals } = lab(1, 200);
    expect(at(215).players[1]!.job).toBe('cut');
    expect(picture(1)).toMatchObject({ anim: 'run', signal: { kind: 'cut' } });
    expect(at(218).ball).toMatchObject({ kind: 'pass', receiver: 2 });
    expect(signals()).toEqual([]);
    at(285); // Another man cuts on the same possession.
    expect(signals()).toEqual([]);
  });

  it.each([[2252, 'switch'], [5339, 'hedge']] as const)('warns only after the choice at %i and leaves both assigned defenders alone', (tick, choice) => {
    const { at, picture, stage } = lab(1, tick - 20);
    const sc = at(tick).screen!;
    expect(sc.choice).toBe(choice);
    const warners = () => stage.bodies.flatMap((b, i) => b.picture.signal?.kind === 'warn' ? [i] : []);
    expect(warners()).toEqual([]);
    expect(at(tick + 5).players[sc.by]!.job).toBe('cut');
    expect(picture(sc.by).anim).toBe('roll');
    expect(picture(sc.onBig).anim).toBe(choice);
    expect(picture(sc.onBall).signal).toBeUndefined();
    expect(picture(sc.onBig).signal).toBeUndefined();
    expect(warners()).toHaveLength(1);
    expect(picture(warners()[0]!)).toMatchObject({ anim: 'defend', moving: false });
  });

  it('lets a short cut or a screen under pressure pass without a flash', () => {
    const { at, signals } = lab(1, 45);
    expect(at(54).players[8]!.job).toBe('cut');
    expect(signals()).toEqual([]);
    expect(at(56).ball.kind).toBe('pass');
    expect(at(1072).screen?.choice).toBe('over');
    expect(signals()).toEqual([]);
  });

  it('rechecks space when a cutter has taken the first steps', () => {
    const { at, signals } = lab(7, 7366);
    for (let t = 7367; t <= 7373; t++) {
      const s = at(t);
      if (t === 7370) expect(s.players[9]!.job).toBe('cut');
      expect(signals()).toEqual([]);
    }
  });

  it('lets the high hand rise and fall before a different pass', () => {
    const { at, picture, signals } = lab(1, 2251);
    const beats: number[] = [];
    for (let tick = 2252; tick <= 2266; ++tick) {
      at(tick);
      expect(signals().length).toBeLessThanOrEqual(2);
      const beat = picture(2).signal?.beat;
      if (beat !== undefined && beats[beats.length - 1] !== beat) beats.push(beat);
    }
    expect(beats).toEqual([0, 1, 2, 3, 2, 1, 0]);
    expect(signals()).toEqual([]);
    expect(at(2267).ball).toMatchObject({ kind: 'pass', receiver: 4 });
  });

  it('keeps a warning on the same side until it drops', () => {
    const { at, stage } = lab(1, 5338);
    const hands = new Set<boolean>();
    for (let t = 5339; t <= 5354; ++t) {
      at(t);
      for (const { picture: p } of stage.bodies) {
        if (p.signal?.kind === 'warn') hands.add(p.signal.near !== p.left);
      }
    }
    expect([...hands]).toEqual([true]); // The roller starts on his left and crosses in front.
  });

  it('never resumes a signal when the ball passes in front of the teammate', () => {
    const { at, show, r, signals } = lab(2, 651);
    let shown = false, starts = 0;
    at(654);
    while (r.tick < 670) {
      r.step();
      for (const f of [1 / 3, 2 / 3, 1]) {
        show(f);
        const now = !!signals().length;
        if (now && !shown) ++starts;
        shown = now;
      }
    }
    expect(starts).toBe(1);
  });

  it('uses a spare guard with a clear pointing lane on a crowded switch', () => {
    const { at, stage } = lab(1, 2251);
    const sc = at(2258).screen!;
    const roller = stage.bodies[sc.by]!;
    const caller = stage.bodies.find(b => b.picture.signal?.kind === 'warn')!;
    expect(Math.abs(roller.x - caller.x)).toBeGreaterThan(32);
    expect(caller.picture.signal?.near !== caller.picture.left).toBe(roller.x < caller.x);
  });

  it('points at the actual first scorer and lets go for a stoppage', () => {
    const { at, signals, picture, interrupt, stage } = lab(1, 620, new OffBall(e => e.tick === 631));
    at(631);
    expect(signals()).toEqual([]);
    at(636);  // Still crowded. Wait until a teammate has a clear arm.
    expect(signals()).toEqual([]);
    at(643);
    expect(signals()).toHaveLength(1);
    const who = signals()[0]![0] as number;
    const p = picture(who);
    expect(p.signal?.kind).toBe('debut');
    expect(who).not.toBe(6);
    expect(at(643).players[who]!.side).toBe(at(643).players[6]!.side);
    // The passer and scorer must keep their own reactions, even when
    // turning to run back. Only the third player adds a point.
    const ordinary = lab(1, 620);
    ordinary.at(643);
    expect(picture(5)).toEqual(ordinary.picture(5));
    expect(picture(6)).toEqual(ordinary.picture(6));
    const pose = hooperPose(stage.bodies[who]!.hooper.look, p);
    expect(pose[p.signal!.near ? 'nearArm' : 'farArm'].hand).toBe('point');
    interrupt(s => { s.clock.running = false; });
    expect(signals()).toEqual([]);
  });

  it('drops the point before it crosses a face behind the reaching arm', () => {
    const { at, signals, stage, interrupt } = lab(1, 620, new OffBall(e => e.tick === 631));
    at(643);
    const who = signals()[0]![0] as number;
    const dir = Math.sign(stage.bodies[6]!.x - stage.bodies[who]!.x);
    interrupt(s => {
      const p = s.players[who]!.at;
      const d = worldToCourt(18 * dir, -9);
      s.players[1]!.at = { x: p.x + d.x, y: p.y + d.y };
    });
    expect(signals()).toEqual([]);
  });

  it('a third teammate acknowledges the actual feed only after the basket', () => {
    const { at, picture, signals } = lab(1, 620);
    at(630);
    expect(signals()).toEqual([]);
    expect(at(631).events[0]).toMatchObject({ kind: 'make', player: 6, assist: 5 });
    at(635);
    expect(picture(5).anim).toBe('celebrate');
    expect(picture(6).anim).toBe('celebrate');
    expect(signals()).toHaveLength(1);
    expect(signals()[0]![1]).toBe('credit');
  });
});

describe('priority', () => {
  it.each<[string, (s: HoopsSnapshot) => void]>([
    ['a whistle', s => { s.clock.running = false; }],
    ['a substitution', s => { s.changes.push({ player: 1, on: 6, at: s.players[1]!.at }); }],
    ['a new assignment', s => { s.players[1]!.job = 'post'; }],
    ['a different screen', s => { s.screen!.start++; }],
    ['a broken set', s => { s.events.push({ tick: s.tick, kind: 'play', side: s.offence, detail: 'covered', text: '' }); }],
    ['a defender arriving', s => { s.players[6]!.at = s.players[1]!.at; }],
  ])('drops a raised hand immediately on %s', (_, change) => {
    const { picture, interrupt } = lab(7, 668);
    expect(picture(1).signal?.kind).toBe('call');
    interrupt(change);
    expect(picture(1).signal).toBeUndefined();
  });

  it('leaves a new closeout to the feet and both arms', () => {
    const { stage, interrupt } = lab(1, 2258);
    const i = stage.bodies.findIndex(b => b.picture.signal?.kind === 'warn');
    interrupt(s => { s.players[i]!.at.x += 0.1; });
    expect(stage.bodies[i]!.picture.moving).toBe(true);
    expect(stage.bodies[i]!.picture.signal).toBeUndefined();
  });

  it('skips a target when there is no room to show which hand is free', () => {
    const { picture, stage } = lab(1, 9229);
    const ball = stage.ctx.snap.ball;
    expect(ball.kind).toBe('held');
    if (ball.kind !== 'held') return;
    expect(Math.abs(stage.bodies[4]!.x - stage.bodies[ball.by]!.x)).toBeLessThan(10);
    expect(picture(4).signal).toBeUndefined();
  });

  it('clears the hand as soon as another player crosses in front of it', () => {
    const { at, picture } = lab(13, 4582);
    expect(picture(8).signal?.kind).toBe('cut');
    at(4589);
    expect(picture(8).signal).toBeUndefined();
  });

  it('leaves room for the wind-up beside a moving opponent', () => {
    const { picture, stage } = lab(2, 1241);
    expect(stage.bodies[6]!.ground).toBeGreaterThan(stage.bodies[1]!.ground);
    expect(picture(1).signal).toBeUndefined();
  });

  it('declines to point through a teammate in the foreground', () => {
    const { picture, stage } = lab(7, 3058);
    expect(stage.bodies[9]!.ground).toBeGreaterThan(stage.bodies[8]!.ground);
    expect(picture(8).signal).toBeUndefined();
  });

  it('keeps the warning arm free when the roller has stopped cutting', () => {
    const { signals, interrupt } = lab(1, 5345);
    expect(signals()).toEqual([[1, 'call'], [6, 'warn']]);
    interrupt(s => { s.players[s.screen!.by]!.job = 'space'; });
    expect(signals()).toEqual([[1, 'call']]);
  });

  it('never thanks the replacement in the same place as the passer', () => {
    const { signals, interrupt } = lab(1, 2654);
    expect(signals()).toEqual([[5, 'credit']]);
    interrupt(s => {
      s.men[s.players[6]!.man]!.place = null;
      s.players[6]!.man = 16;
      s.men[16]!.place = 6;
    });
    expect(signals()).toEqual([]);
  });
});

describe('in the picture', () => {
  const model = lab(1, 0).stage.men[1]!;
  const base: HooperPicture = { anim: 'run', frame: 2, left: false, moving: false, view: 'front', ball: false };
  const call: Signal = { kind: 'call', beat: 3, near: false, gaze: 'side' };
  it('glances one view towards a target behind the runner without looking straight backwards', () => {
    for (const view of VIEWS) for (const left of [true, false]) for (const gaze of VIEWS) {
      const signal = { ...call, kind: 'cut' as const, near: true, gaze };
      const p = { ...base, view, left, signal };
      if (view !== 'side') {
        expect(headView(p)).toBe(view);
        continue;
      }
      const glance = gaze === 'back' ? 'back' : 'front';
      const pose = hooperPose(model.look, p);
      const facing = paintHooper(model, { ...p, signal: { ...signal, near: false, gaze: glance } }, { pose });
      expect(paintHooper(model, p).data.every((v, i) => v === facing.data[i])).toBe(true);
    }
  });

  it('keeps the feet and spare hand, glances across and lifts the hand on the correct side', () => {
    for (const view of VIEWS) for (const left of [true, false]) for (const near of [true, false]) {
      for (const kind of ['call', 'cut', 'warn', 'credit', 'debut'] as const) {
        const anim = kind === 'warn' ? 'defend' : kind === 'call' ? 'idle' : 'run';
        const rest = { ...base, anim, view, left } as HooperPicture;
        const pic = { ...rest, signal: { ...call, kind, near } };
        const a = hooperPose(model.look, rest), b = hooperPose(model.look, pic);
        expect(b.near).toEqual(a.near);
        expect(b.far).toEqual(a.far);
        const spare = near ? 'farArm' : 'nearArm';
        expect(b[spare]).toEqual(a[spare]);
        const hand = near ? b.nearArm : b.farArm;
        const pt = hooperAnchors(model.look, pic)[near ? 'nearHand' : 'farHand'];
        expect(pt.x * (left === near ? 1 : -1)).toBeGreaterThan(4);
        expect(hand.hand).toBe(kind === 'warn' || kind === 'debut' ? 'point' : kind === 'credit' ? 'thumb' : 'open');
        expect(Math.hypot(hand.elbow[0] - hand.shoulder[0], hand.elbow[1] - hand.shoulder[1])).toBeLessThan(22);
        expect(Math.hypot(hand.wrist[0] - hand.elbow[0], hand.wrist[1] - hand.elbow[1])).toBeLessThan(20);
        if (kind === 'call' || kind === 'cut') {
          expect(hand.wrist[1]).toBeLessThan(b.neck[1] - 8);
          expect(Math.abs(hand.wrist[0] - b.neck[0])).toBeGreaterThan(31);
        }
        expect(b.headAngle).not.toBe(a.headAngle);
      }
    }
  });

  it('separates the high target, running hand and thumbs-up from the cheek', () => {
    for (const view of VIEWS) for (const near of [true, false]) {
      const hand = (kind: Signal['kind']) => {
        const pose = hooperPose(model.look, { ...base, view, signal: { ...call, kind, near } });
        const arm = near ? pose.nearArm : pose.farArm;
        return { x: Math.abs(arm.wrist[0] - pose.neck[0]), y: arm.wrist[1] - pose.neck[1] };
      };
      const target = hand('call'), cut = hand('cut'), thanks = hand('credit');
      expect(target.y).toBeLessThan(-25);
      expect(cut.y - target.y).toBeGreaterThan(11);
      expect(Math.min(target.x, cut.x, thanks.x)).toBeGreaterThan(34);
      expect(thanks.y).toBeGreaterThan(0);
    }
  });

  it('keeps the pointing elbow outside the singlet and aims the index finger at every angle', () => {
    for (const view of VIEWS) for (const near of [true, false]) {
      for (const pitch of [-60, -30, 0, 30, 60]) for (const beat of [1, 2, 3]) {
        const signal: Signal = { ...call, kind: 'warn', near, pitch, beat };
        const pose = hooperPose(model.look, { ...base, anim: 'defend', view, signal });
        const arm = near ? pose.nearArm : pose.farArm;
        expect((arm.elbow[0] - arm.shoulder[0]) * (near ? -1 : 1)).toBeGreaterThan(4);
        expect(arm.aim).toBe(near ? 180 - pitch : pitch);
        if (pitch < 0) expect(Math.abs(arm.wrist[0] - pose.neck[0])).toBeGreaterThan(34);
      }
    }
  });

  it('keys every pose, gaze and pointing side and draws the same pixels from the store', () => {
    const frames = new HooperFrames(), out = new PixelBuffer(FRAME_W, FRAME_H);
    const keys = new Set([pictureKey(base)]);
    const point: Signal = { ...call, kind: 'warn', pitch: -30 };
    const variants: Signal[] = [
      call, { ...call, near: true }, { ...call, beat: 1 }, { ...call, gaze: 'back' },
      { ...call, kind: 'credit' }, { ...call, kind: 'cut' }, point, { ...point, pitch: 30 },
    ];
    for (const signal of variants) {
      const pic = { ...base, signal };
      const key = pictureKey(pic);
      expect(keys.has(key)).toBe(false);
      keys.add(key);
      frames.read(model, pic, out);
      const paint = paintHooper(model, pic).data;
      expect(out.data.every((value, i) => value === paint[i])).toBe(true);
    }
  });

  it('retires an optional hand even if the usual paint budget has run out', () => {
    const frames = new HooperFrames();
    const worn: Worn = { shown: '', man: null, ball: false, waited: 0 };
    frames.next(worn, model, { ...base, signal: call });
    frames.begin(false);
    for (let i = 0; i < 4; ++i) frames.next({ ...worn, man: null }, model, { ...base, frame: i });
    const incoming = { ...base, anim: 'receive' as const };
    expect(frames.next(worn, model, incoming)).toBe(frames.key(model, incoming));
  });
});

describe('tick history', () => {
  it('keeps the same events, final clock, possessions and bench after Highlights and Result', () => {
    const { home, away } = labSides('red', 'blue');
    const factory = hoopsFactory(home, away);
    const full = new Runner(factory, 7);
    full.skipUntil(s => s.finished);
    const r = new Runner(factory, 7);
    const stage = new Stage(r.cur);
    const watch = new Watch();
    r.onStep = () => stage.offBall.read(r.prev, r.cur);
    watch.open({ runner: r, record: () => recordMatch(factory, 7) });
    for (const mode of ['highlights', 'result'] as const) {
      watch.choose(mode);
      while (!r.finished) {
        r.update(50);
        watch.frame();
      }
      stage.update(r.prev, r.cur, 1, 0, true, r.history);
      expect(stage.bodies.every(b => !b.picture.signal)).toBe(true);
      expect(r.history).toEqual(full.history);
      expect(r.cur).toEqual(full.cur);
      watch.choose('full');
      expect(r.tick).toBe(0);
    }
  });

  it('rebuilds the same signal when starting the view after a seek, a skip or a restart', () => {
    const { home, away } = labSides('red', 'blue');
    const r = new Runner<HoopsSnapshot>(hoopsFactory(home, away), 1);
    const offBall = new OffBall();
    r.onStep = () => offBall.read(r.prev, r.cur);
    const view = (calm: boolean) => {
      const stage = new Stage(r.cur, undefined, offBall, calm);
      readMoments(r.history, r.tick, stage.moments, r.cur.men);
      stage.update(r.prev, r.cur, 1, 0, true, r.history);
      return stage.bodies.map(b => b.picture.signal);
    };
    r.skipUntil(s => s.tick === 215);
    const expected = view(false);
    expect(expected[1]).toMatchObject({ kind: 'cut', beat: 3 });
    // Reduced motion holds the same silhouette throughout the gesture.
    expect(view(true)[1]).toEqual(expected[1]);
    r.seek(2300);
    r.seek(215);
    expect(view(false)).toEqual(expected);
    r.reseed(7);
    r.seek(668);
    expect(view(false)[1]?.kind).toBe('call');
    const peak = view(false)[1]!.beat;
    r.seek(664);
    expect(view(false)[1]!.beat).toBe(0);
    expect(view(true)[1]!.beat).toBe(peak);
    r.seek(0);
    expect(view(false).every(x => !x)).toBe(true);
  });
});
