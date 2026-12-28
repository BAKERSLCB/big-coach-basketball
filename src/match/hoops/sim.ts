// src/match/hoops/sim.ts — the basketball match as a MatchSim for the shared engine:
// one tick runs the clocks, steps the current phase (phases/) and moves every body, and
// the snapshot is a plain-data copy. Deterministic: every roll comes from the one Rng made from the seed.
import { TICK_S, type MatchSim } from '../core/engine';
import { dist, len, type Vec } from '../core/vec';
import { makeRng } from '../../utils/rng';
import { attackDir, otherSide, type Side } from './court';
import { lastPeriod, makeClocks, runClocks } from './clock';
import { ballPlace } from './ball';
import { moveBodies } from './positions';
import { makeMen, makePlayers, markOf, type HoopsState, type Man } from './state';
import { stepFatigue } from './fatigue';
import { drawInjuries, stepInjuries, stopsForHurt } from './injuries';
import { makeCall, makeCalls, stepCalls, type CallInput } from './calls';
import { fouledOut, inTrouble, stepSubs } from './rotation';
import type { HoopsTeamSheet } from './sheets';
import type { ClockView, DriveApproach, HoopsSnapshot, ManView } from './snapshot';
import { startTip, stepInterval, stepTip, endQuarter } from './phases/quarter';
import { stepTimeout, takesTimeout } from './phases/timeout';
import { stepInbound } from './phases/inbound';
import { stepBringUp } from './phases/bringUp';
import { stepFastBreak } from './phases/fastBreak';
import { stepHalfCourt } from './phases/halfCourt';
import { stepShot } from './phases/shot';
import { ShotChallenges } from './shotChallenges';
import { stepRebound } from './phases/rebound';
import { stepLoose } from './phases/loose';
import { stepFreeThrows } from './phases/freeThrows';
import { inPenalty } from './phases/foul';
import { violation } from './phases/turnover';
import { judgePlay } from './plays/run';
import { playView } from './plays/show';

export class HoopsSim implements MatchSim<HoopsSnapshot> {
  readonly state: HoopsState;
  // A tipper can release the ball to a different chaser. Kept for replays too.
  private tipper: number | undefined;
  // Keep the line of the incoming miss for the brace after possession changes.
  private reboundLine: Vec | undefined;
  private delayedRebound: HoopsSnapshot['delayedRebound'];
  // Presentation history only. A seek can skip building all the early snapshots
  // of a miss. Keep the chaser's steps, including the direction he took off in.
  private readonly reboundApproach: Vec[] = [];
  private readonly challenges = new ShotChallenges();
  private driveApproach: DriveApproach | undefined;
  private impact: HoopsSnapshot['impact'];
  private looseReach: HoopsSnapshot['looseReach'];
  private goAhead: HoopsSnapshot['goAhead'];

  /** `calls` are the coach's, in the order he made them. It is read live, so one can be added as the match is played. */
  constructor(home: HoopsTeamSheet, away: HoopsTeamSheet, seed: number, private readonly calls: readonly CallInput[] = []) {
    const teams: Record<Side, HoopsTeamSheet> = { home, away };
    const men = makeMen(teams);
    this.state = {
      tick: 0,
      rng: makeRng(seed),
      teams,
      players: makePlayers(men),
      men,
      subs: [],
      ball: { kind: 'held', by: 0, dribbling: false },
      offence: 'home',
      score: { home: 0, away: 0 },
      periods: { home: [0], away: [0] },
      clock: makeClocks(),
      swap: null,
      plan: { home: { offence: home.offence, defence: home.defence }, away: { offence: away.offence, defence: away.defence } },
      matchUps: { home: home.matchUps ?? null, away: away.matchUps ?? null },
      rotation: { home: home.rotation, away: away.rotation },
      play: null,
      asked: { home: null, away: null },
      shownPlays: { home: {}, away: {} },
      minutes: { home: home.minutes ?? null, away: away.minutes ?? null },
      calls: { home: makeCalls(home.calls), away: makeCalls(away.calls) },
      run: { side: null, points: 0 },
      points: men.map(() => 0),
      picked: { home: null, away: null },
      pressAt: 0,
      pressed: false,
      cameUp: false,
      tipWinner: 'home',
      possession: 0,
      tripAt: null,
      phase: { kind: 'over', start: 0 },
      teamFouls: { home: 0, away: 0 },
      events: [],
      finished: false,
      passes: 0,
      drove: false,
      fast: false,
      caught: null,
    };
    drawInjuries(men, seed);
    startTip(this.state);
  }

  get tick(): number {
    return this.state.tick;
  }
  get finished(): boolean {
    return this.state.finished;
  }

  private ballAt(): Vec {
    const st = this.state;
    return ballPlace(st.ball, st.tick, (id) => st.players[id]!.body).at;
  }

  step(): void {
    const st = this.state;
    if (st.finished) return;
    const before = st.ball;
    st.events = [];
    for (const c of this.calls) if (c.tick === st.tick) makeCall(st, c);
    st.tick++;
    const buzzer = runClocks(st);
    // A shot already in the air plays out; the shot's phase ends the quarter when it comes down.
    if (buzzer === 'quarter' && st.ball.kind !== 'shot') endQuarter(st);
    else if (buzzer === 'shot') this.shotClockOut();
    else if (!stopsForHurt(st) && !takesTimeout(st)) this.stepPhase(this.ballAt());
    judgePlay(st);
    // Keep the pair before a substitution or their first step towards the sideline.
    if (st.events.length) {
      this.trackWhistle(st);
      // Rebuilt by a seek even when no snapshots are drawn. Only a make
      // that took its side from level or behind to ahead replaces the mark.
      const made = lastPeriod(st.clock) && st.events.find(e => e.kind === 'make');
      if (made && made.points) {
        const margin = st.score[made.side] - st.score[otherSide(made.side)];
        if (margin > 0 && margin <= made.points) this.goAhead = { tick: made.tick, game: st.clock.game * TICK_S };
      }
    }
    stepSubs(st);
    moveBodies(st);
    stepFatigue(st);
    stepInjuries(st);
    stepCalls(st);
    const b = st.ball;
    if (this.impact && !(b.kind === 'shot' && b.fouled) &&
        !(b.kind === 'loose' && (st.phase.kind === 'inbound' || st.phase.kind === 'free-throws'))) this.impact = undefined;
    if (this.looseReach || st.phase.kind === 'loose') this.trackPickup(st);
    if (st.phase.kind !== 'loose') this.tipper = undefined;
    else if (before.kind === 'pass' && before.fate === 'deflected') this.tipper = before.by ?? undefined;
    if (b.kind !== 'held') {
      this.reboundLine = undefined;
      this.delayedRebound = undefined;
    } else if (before.kind === 'loose' && st.events.some(e => e.kind === 'rebound' && e.player === b.by)) {
      this.reboundLine = { x: before.from.x - before.to.x, y: before.from.y - before.to.y };
      const delay = st.tick - before.t0 - before.ticks;
      if (delay > 0) {
        // Snapshot evidence only. Even a seek past the award needs to
        // know who chased the ball and how much time was left at landing.
        this.delayedRebound = { t0: before.t0, chaser: before.chaser, to: before.to, ticks: before.ticks, spare: st.clock.game + delay };
      }
    }
    if (st.phase.kind === 'rebound' && b.kind === 'loose') {
      if (b.t0 === st.tick) this.reboundApproach.length = 0;
      if (st.tick - b.t0 < b.ticks) {
        const at = st.players[b.chaser]!.body.pos;
        this.reboundApproach.push({ ...at });
      }
    } else if (!this.delayedRebound) this.reboundApproach.length = 0;
    this.challenges.track(st);
    // The drawing needs the initial space even when a seek skips the first step.
    // Record it only after the drive has been revealed. Never read it back into play.
    const drive = st.phase.kind === 'half-court' && st.phase.drive;
    if (!drive || drive.revealAt > st.tick || b.kind !== 'held') this.driveApproach = undefined;
    else if (drive.revealAt === st.tick && drive.outcome === 'blow-by') {
      const p = st.players[b.by]!;
      const marker = markOf(st, p);
      let room = Infinity;
      for (const q of st.players) if (q.side !== p.side && q !== marker) room = Math.min(room, dist(p.body.pos, q.body.pos));
      this.driveApproach = { man: p.man.id, at: p.body.pos, mark: marker.body.pos, room };
    }
  }

  /** Drawing facts only. The foul event already names both players. */
  private trackWhistle(st: HoopsState): void {
    const e = st.events.find(e => e.kind === 'foul');
    if (e?.player === undefined || e.to === undefined) return;
    if (e.detail !== 'charge' && e.detail !== 'drive' && e.detail !== 'post' && e.detail !== 'shooting') return;
    const by = st.players[e.player]!, on = st.players[e.to]!;
    this.impact = {
      kind: e.detail, tick: st.tick, by: by.id, on: on.id, byMan: by.man.id, onMan: on.man.id,
      dx: on.body.pos.x - by.body.pos.x, dy: on.body.pos.y - by.body.pos.y,
      ...(e.detail === 'charge' && { plant: { ...on.body.pos } }),
    };
  }

  /** Keep the approach through the pickup, even if the chaser runs past
   * the ball. A seek must see the same shoulder leading as in play. */
  private trackPickup(st: HoopsState): void {
    const b = st.ball;
    if (b.kind !== 'loose' || st.phase.kind !== 'loose') {
      if (b.kind === 'held' && b.by === this.looseReach?.player) this.looseReach.caught ??= st.tick;
      else this.looseReach = undefined;
      return;
    }
    if (b.t0 === st.tick) this.looseReach = undefined;
    if (this.looseReach) return;
    // A straight drop can start at his feet. On a longer chase wait
    // until the ball is coming down and he is within a few strides.
    const early = st.tick - b.t0 < b.ticks / 2;
    if (early && (b.from.x !== b.to.x || b.from.y !== b.to.y)) return;
    const p = st.players[b.chaser]!, gap = dist(b.to, p.body.pos);
    if (gap > (early ? 1.3 : 2.2)) return;
    const dx = b.to.x - p.body.pos.x, dy = b.to.y - p.body.pos.y;
    const closing = (dx * p.body.vel.x + dy * p.body.vel.y) / Math.max(gap, 0.01);
    this.looseReach = { player: p.id, man: p.man.id, start: st.tick, dx, dy, closing };
  }

  /** Still in the offence's hands (or loose, or between them) when the shot clock runs out. */
  private shotClockOut(): void {
    const st = this.state;
    const b = st.ball;
    const last = b.kind === 'held' ? b.by : b.kind === 'pass' ? b.passer : st.phase.kind === 'loose' ? st.phase.passer : st.phase.kind === 'rebound' ? (st.phase.blocked ?? null) : null;
    if (last !== null) violation(st, st.players[last]!, 'shot-clock', this.ballAt());
  }

  private stepPhase(at: Vec): void {
    const st = this.state;
    switch (st.phase.kind) {
      case 'tip':
        return stepTip(st);
      case 'inbound':
        return stepInbound(st, at);
      case 'bring-up':
        return stepBringUp(st, at);
      case 'fast-break':
        return stepFastBreak(st, at);
      case 'half-court':
        return stepHalfCourt(st, at);
      case 'shot': {
        const shot = st.phase;
        stepShot(st, at);
        if (st.tick === shot.releaseAt) this.challenges.release(st, shot);
        return;
      }
      case 'rebound':
        return stepRebound(st);
      case 'loose':
        return stepLoose(st, at);
      case 'free-throws':
        return stepFreeThrows(st);
      case 'interval':
        return stepInterval(st, at);
      case 'timeout':
        return stepTimeout(st);
      case 'over':
        return;
    }
  }

  private clockView(): ClockView {
    const st = this.state;
    const c = st.clock;
    const off = st.phase.kind === 'free-throws' || st.phase.kind === 'tip' || st.phase.kind === 'interval' || st.phase.kind === 'over' || c.game < c.shot;
    return { quarter: c.quarter, quarters: c.quarters, game: c.game * TICK_S, running: c.running, shot: off ? null : c.shot * TICK_S };
  }

  private manView(m: Man): ManView {
    const { quarter, quarters } = this.state.clock;
    return {
      id: m.id,
      side: m.side,
      pos: m.sheet.pos,
      num: m.sheet.num,
      name: m.sheet.name,
      rosterKey: `${this.state.teams[m.side].id}/${m.place}`,
      heightCm: m.sheet.heightCm,
      fouls: m.fouls,
      trouble: inTrouble(m.fouls, quarter, quarters),
      out: fouledOut(m),
      hurt: m.hurt,
      legs: m.legs,
      gas: m.gas,
      played: m.played * TICK_S,
      place: this.state.players.find((p) => p.man === m)?.id ?? null,
    };
  }

  snapshot(): HoopsSnapshot {
    const st = this.state;
    const place = ballPlace(st.ball, st.tick, (id) => st.players[id]!.body);
    const challenge = this.challenges.view(st);
    const takeoff = this.challenges.takeoff();
    const approach = this.driveApproach;
    const screen = st.phase.kind === 'half-court' && st.phase.screen;
    const big = screen && st.players[screen.by]!;
    const claim = st.phase.kind === 'half-court' && st.phase.post && st.ball.kind === 'held' ? st.ball.by
      : st.phase.kind === 'rebound' && st.phase.blocked === undefined && st.ball.kind === 'loose' ? st.ball.chaser : undefined;
    const drive = st.phase.kind === 'half-court' && st.phase.drive;
    const beaten = drive && st.tick >= drive.revealAt && drive.outcome === 'blow-by' && st.ball.kind === 'held'
      ? markOf(st, st.players[st.ball.by]!) : null;
    return {
      tick: st.tick,
      events: st.events.map((e) => (e.at ? { ...e, at: { ...e.at } } : { ...e })),
      players: st.players.map((p) => ({
        id: p.id,
        side: p.side,
        slot: p.slot,
        pos: p.sheet.pos,
        num: p.sheet.num,
        name: p.sheet.name,
        at: { ...p.body.pos },
        heading: { ...p.body.heading },
        job: p.job,
        ...(p.job === 'box-out' && { boxOut: { mark: markOf(st, p).id, speed: len(p.body.vel) } }),
        fouls: p.man.fouls,
        man: p.man.id,
      })),
      men: st.men.map((m) => this.manView(m)),
      changes: st.subs.map((c) => ({ player: c.player, on: c.on, at: { ...c.at } })),
      ball: structuredClone(st.ball),
      ...(st.ball.kind === 'held' && st.caught && { caught: { ...st.caught } }),
      ...(claim !== undefined && { pressureMark: markOf(st, st.players[claim]!).id }),
      ...(this.impact && { impact: structuredClone(this.impact) }),
      ...(this.looseReach && { looseReach: { ...this.looseReach } }),
      ...(this.tipper !== undefined && { tipper: this.tipper }),
      ...(takeoff && { takeoff }),
      ...(this.reboundLine && { reboundLine: { ...this.reboundLine } }),
      ...(this.delayedRebound && { delayedRebound: { ...this.delayedRebound, to: { ...this.delayedRebound.to } } }),
      ...(this.reboundApproach.length && { reboundApproach: this.reboundApproach.map(at => ({ ...at })) }),
      ...(beaten && drive && { recovery: {
        defender: beaten.id, start: drive.revealAt, speed: len(beaten.body.vel),
        ...(approach && { approach: { ...approach, at: { ...approach.at }, mark: { ...approach.mark } } }),
      } }),
      ballAt: place.at,
      ballLift: place.lift,
      score: { ...st.score },
      ...(st.finished && this.goAhead && { goAhead: { ...this.goAhead } }),
      periods: { home: [...st.periods.home], away: [...st.periods.away] },
      clock: this.clockView(),
      offence: st.offence,
      dir: attackDir(st.offence),
      possession: st.possession,
      play: playView(st),
      ...(challenge !== undefined && { challenge }),
      ...(screen && big && {
        screen: {
          by: screen.by, user: screen.user, start: screen.start, choice: screen.choice,
          onBall: markOf(st, st.players[screen.user]!).id, onBig: markOf(st, big).id,
          speed: len(big.body.vel),
        },
      }),
      phase: st.phase.kind === 'free-throws' ? (st.phase.stage === 'gather' || st.phase.stage === 'flight' ? 'shot' : 'free-throw') : st.phase.kind,
      finished: st.finished,
      teamFouls: { ...st.teamFouls },
      penalty: { home: inPenalty(st, 'home'), away: inPenalty(st, 'away') },
      teams: { home: st.teams.home.name, away: st.teams.away.name },
      matchUps: structuredClone(st.matchUps),
      calls: structuredClone(st.calls),
    };
  }
}

/** The factory the Runner rebuilds from (seek, reseed, a Flag code). */
export function hoopsFactory(home: HoopsTeamSheet, away: HoopsTeamSheet, calls?: readonly CallInput[]): (seed: number) => HoopsSim {
  return (seed) => new HoopsSim(home, away, seed, calls);
}
