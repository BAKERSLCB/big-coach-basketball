// src/match/club/watching.ts — how the coach watches a club match, from the tip or from where he
// left it. DOM-free. Watch (hoops/highlights/watch.ts) does the watching; this adds what a match that
// counts needs: a choice made before the tip, one way off from it, and no way back once it is over. It
// also stops a full match at each quarter break, as the highlights do: that is where the coach sets his plan.
import type { CallInput, PlanInput } from './plans';
import type { Watch, Watched, WatchMode } from '../hoops/highlights/watch';
import type { HoopsSnapshot } from '../hoops/snapshot';

/** How a match opens until the coach picks another way. */
export const WATCH_FIRST: WatchMode = 'highlights';

/** The same accepted inputs that replay the fixture. A match saved
 * at the scout card can have a decision at tick zero. */
interface Prior {
  resumeAt?: number;
  returning?: true;
  playedOn?: boolean;
  calls?: readonly CallInput[];
  plans?: readonly PlanInput[];
}

/** A quarter has ended on this very tick, with more to play. */
const justEnded = (s: HoopsSnapshot): boolean => s.phase === 'interval' && s.events.some((e) => e.kind === 'quarter-end' && e.tick === s.tick);

export class ClubWatch {
  /** The break a full match is waiting at. */
  private breakAt: number | null = null;
  private playedOnAt: number | null = null;
  /** The tick of the last call on our side: made at a stop, it is the answer to it. A plan is not, since he may still be at the break. */
  private calledAt: number | null = null;
  private readonly fresh: boolean;

  /** `chosen` hears each choice, to keep it. */
  constructor(
    private readonly watch: Watch,
    private readonly on: Watched,
    private want: WatchMode,
    private readonly chosen: (mode: WatchMode) => void,
    prior?: Prior,
  ) {
    this.fresh = !prior?.returning && prior?.resumeAt === undefined;
    // Recut from the last choice on our side, even when saved before
    // the very next step. The runner already has the inputs.
    const at = prior?.resumeAt ?? 0;
    if (prior?.playedOn) this.playedOnAt = at;
    let last: number | null = null;
    for (const input of [...(prior?.calls ?? []), ...(prior?.plans ?? [])]) {
      if (input.side === on.side && input.tick <= at && (last === null || input.tick > last)) last = input.tick;
    }
    for (const c of prior?.calls ?? []) if (c.side === on.side && c.tick === at) this.calledAt = at;
    watch.open(on, last);
  }

  /** The way he wants, though before the tip nothing is being watched yet. */
  get mode(): WatchMode { return this.want; }
  get progress(): string { return this.watch.progress; }
  get off(): boolean { return this.watch.off; }
  get waiting(): Watch['waiting'] {
    const { runner } = this.on;
    return this.watch.waiting ?? (this.want === 'full' && this.breakAt === runner.tick && !runner.playing ? 'break' : null);
  }

  /** After every tick. True as a full match stops at a break. */
  stepped(): boolean {
    const { runner } = this.on;
    if (this.want !== 'full' || this.watch.skipping || !runner.playing || runner.finished || !justEnded(runner.cur)) return false;
    this.breakAt = runner.tick;
    runner.pause();
    return true;
  }

  /** Nothing has been played: the scout report is up, or he has put it away. */
  get atTip(): boolean {
    return this.on.runner.tick === 0 && !this.on.runner.playing;
  }

  /** Only when opening a watched fixture. A saved scout card is already familiar. */
  get introduce(): boolean {
    return this.fresh && this.atTip && this.want !== 'result';
  }

  /** What play does now, on its button. */
  get go(): 'Play' | 'Play on' | 'Result' {
    return this.waiting ? 'Play on' : this.atTip && this.want === 'result' ? 'Result' : 'Play';
  }

  /** The panel's row. Before the tip a tap is only a choice, but for the result, which needs no tip. */
  choose(mode: WatchMode): void {
    if (this.on.runner.finished && mode !== 'result') return;
    const tip = this.atTip;
    // At a quarter break he may still be setting his plan: it is only a choice there too.
    const held = this.waiting === 'break' && mode !== 'result';
    this.want = mode;
    this.chosen(mode);
    if (held) return this.holdBreak();
    if (!tip || mode === 'result') this.start();
  }

  /** Watched the way he wants, and waiting at the break it stands at. */
  private holdBreak(): void {
    const { runner } = this.on;
    if (this.want === 'highlights') this.watch.choose('highlights', 1);
    else {
      this.watch.choose('full');
      this.breakAt = runner.tick;
    }
  }

  /** Straight to the result, this once: the next match is watched as he has it set. */
  skip(): void {
    this.watch.choose('result');
  }

  /** Off it goes, watched the way he wants. */
  start(): void {
    const { runner } = this.on;
    if (runner.finished && this.want !== 'result') return;
    this.watch.choose(this.want);
    if (this.want === 'full') runner.play();
  }

  /** A save between Play on and the next tick has the same clock as
   * the unanswered decision. Only this one tick needs the distinction. */
  get playedOn(): boolean { return this.playedOnAt === this.on.runner.tick; }

  /** The play button. */
  toggle(): void {
    if (this.waiting) this.playedOnAt = this.on.runner.tick;
    if (this.atTip) this.start();
    else this.on.runner.toggle();
  }

  /** On from a call. Made at the tip by a coach who only wants the result, it waits for him to ask for that. */
  playOn(): void {
    if (!this.atTip) this.on.runner.play();
    else if (this.want !== 'result') this.start();
  }

  /** Picked up where he left it, at the stop he left it on. Over, it stays over; part played, it is not finished unseen. */
  resume(): void {
    const { runner } = this.on;
    if (runner.finished) return;
    if (this.want === 'result') this.want = WATCH_FIRST;
    // Watch.stepped now holds the exact tick, even at high speed.
    // Earlier stops have already been answered.
    const answered = this.playedOn || this.calledAt === runner.tick;
    if (this.want === 'highlights') this.watch.choose('highlights', answered ? 0 : 1);
    else if (justEnded(runner.cur) && !answered) this.holdBreak();
    else this.start();
  }
}
