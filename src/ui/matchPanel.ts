// src/ui/matchPanel.ts — what a coach has over a club match (#291). While it plays there are only two
// things on the court: Coach, bottom left, for his calls, and pause, speed and Skip, bottom right.
// The rest is on a sheet from the right that is only there when the match is not playing:
// at a quarter break his five and the plan, and when he pauses, how he watches it and the way out.
// The plan is set at the tip, at the breaks and in a timeout. Thin: the scene owns the match.
import { DEFENCES, DEFENCE_BLURB, DEFENCE_NAMES, OFFENCES, OFFENCE_BLURB, OFFENCE_NAMES, type Practised, type Sharpness, type TeamTactics } from '../match/club/plans';
import { WatchBar } from '../match/hoops/highlights/bar';
import type { ManView } from '../match/hoops/snapshot';
import { CallSheet, type CallHost } from '../match/hoops/view/callSheet';
import type { HoopsLayout } from '../match/hoops/view/layout';
import { slowMotion } from '../match/hoops/view/moment';
import { setBackLayer } from './back';
import { shownSharp } from '../data/practice';
import { button, el, mount } from './dom';

export const CLUB_SPEEDS = [1, 2, 4, 8] as const;
export type ClubSpeed = (typeof CLUB_SPEEDS)[number];

/** Under this much in his legs a man is tired: his name and his bar change. */
const TIRED = 35;

export interface MatchPanelHooks {
  toggle(): void;
  speed(s: ClubSpeed): void;
  /** The coach's side's new plan, from the next possession. */
  plan(t: TeamTactics): void;
  /** Stop the match while the sheet is open. What comes back sends it on again, if it was going. */
  hold(): () => void;
  /** Straight to the result. */
  skip(): void;
  saveAndExit(): void;
  mute(): void;
}

export interface MatchPanelView {
  playing: boolean;
  /** The last play is still being called over the court: the sheet at a break waits for it. */
  calling?: boolean;
  /** What play does now. */
  go: 'Play' | 'Play on' | 'Result';
  speed: number;
  muted: boolean;
  tactics: TeamTactics;
  /** Full time: nothing is left to do here. */
  finished: boolean;
  /** The scouting card is up, with its own buttons. */
  scouting: boolean;
  /** The coach's ten. */
  men: readonly ManView[];
}

type Watching = ConstructorParameters<typeof WatchBar>[0];

/** Skip takes two taps, since the match counts: the second this soon, ms. */
const SURE_MS = 3000;

export class MatchPanel {
  private readonly root: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly scrim: HTMLElement;
  private readonly sheet: HTMLElement;
  private readonly rest: HTMLElement;
  private readonly page: HTMLElement;
  private readonly pause: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly skip: HTMLButtonElement;
  private readonly other: HTMLButtonElement;
  private readonly on: HTMLButtonElement;
  private readonly plans: { offence: HTMLButtonElement; defence: HTMLButtonElement }[] = [];
  private readonly sound: HTMLButtonElement;
  private readonly paused: readonly HTMLElement[];
  private readonly five: HTMLElement;
  private readonly calls: CallSheet;
  private readonly watchBar: WatchBar;
  private last = '';
  private tactics: TeamTactics;
  private now: number = CLUB_SPEEDS[0];
  /** At a quarter break, where the sheet with his five and the plan is up. */
  private atBreak = false;
  private away = false;
  private sure: ReturnType<typeof setTimeout> | undefined;
  /** Puts the open page away. Null with none open. */
  private shut: (() => void) | null = null;

  constructor(first: TeamTactics, private readonly hooks: MatchPanelHooks, coach: CallHost, private readonly watch: Watching,
    /** How sharp practice has made his side at each plan (#290), so a change has a price he can see. */
    private readonly sharp?: Sharpness) {
    ensureStyles();
    this.tactics = first;
    this.calls = new CallSheet(coach, 'nrl-mp-coach', false, (b, m) => {
      b.replaceChildren(el('span', { text: 'Coach' }), el('b', { text: m.on ?? `${m.all} call${m.all === 1 ? '' : 's'}` }));
      b.setAttribute('aria-label', m.on ? `Coach: ${m.on}` : `Make a call: ${m.left}`);
    });
    this.pause = button('', () => {
      // Waiting on a run, or never started: this is play. Otherwise the match stops and the sheet says what else there is.
      if (this.pause.hasAttribute('data-stop')) this.open('Paused', this.paused, this.pause);
      else hooks.toggle();
    }, { class: 'nrl-mp-play' });
    // One button for the four speeds: a tap is the next one up, and round again.
    this.speed = button('', () => hooks.speed(this.nextSpeed()), { class: 'nrl-mp-speed' });
    this.skip = button('Skip ▸▸', () => {
      const ask = this.sure === undefined;
      this.unsure();
      if (ask) {
        this.skip.textContent = 'Sure?';
        this.skip.setAttribute('aria-label', 'Tap again to skip to the result');
        this.sure = setTimeout(() => this.unsure(), SURE_MS);
      } else hooks.skip();
    });
    this.skip.setAttribute('data-match-skip', '');
    this.unsure();
    // Standing still for another reason than pause, he still gets to the options.
    this.other = button('⋯', () => this.open('Match options', this.paused, this.other), {});
    this.other.setAttribute('aria-label', 'Match options');
    this.hud = el('div', { class: 'nrl-mp-hud' }, this.calls.button,
      el('div', { class: 'nrl-mp-controls', attrs: { role: 'group', 'aria-label': 'Match controls' } }, this.pause, this.speed, this.skip, this.other));

    this.five = el('div', { class: 'nrl-mp-five' });
    this.on = button('▶ Play on', () => hooks.toggle(), { class: 'nrl-btn-primary' });
    const more = button('⋯', () => this.open('Match options', this.paused, more), { class: 'nrl-mp-x' });
    more.setAttribute('aria-label', 'Match options');
    more.setAttribute('data-match-options', '');
    this.rest = el('div', { class: 'nrl-mp-rest' },
      el('div', { class: 'nrl-mp-head' }, el('strong', { text: 'Your five' }), more),
      this.five, this.tiles(), this.on);

    this.sound = button('', () => hooks.mute(), { class: 'nrl-mp-switch' });
    // Big moments slowed: a choice of this device, so the panel keeps it itself. Settings has it too.
    const slow = button('', () => {
      slowMotion.toggle();
      flip(slow, 'Slow motion', slowMotion.on);
    }, { class: 'nrl-mp-switch' });
    flip(slow, 'Slow motion', slowMotion.on);
    slow.disabled = slowMotion.barred;
    // A choice of how to watch is the end of the options: he goes back to the match with it.
    this.watchBar = new WatchBar({
      get mode() { return watch.mode; },
      get progress() { return ''; },
      get off() { return watch.off; },
      get waiting() { return null; },
      choose: (mode) => { this.shut?.(); watch.choose(mode); },
    }, { cls: 'nrl-mp-watch', sure: true });
    const exit = button('Save and exit', () => hooks.saveAndExit(), { class: 'nrl-mp-exit' });
    exit.setAttribute('data-match-exit', '');
    this.paused = [this.sound, slow, el('span', { class: 'nrl-mp-label', text: 'How to watch' }), this.watchBar.root, exit,
      button('▶ Back to the match', () => this.shut?.(), { class: 'nrl-btn-primary' })];

    this.page = el('div', { class: 'nrl-mp-page', attrs: { role: 'dialog' } });
    this.page.hidden = true;
    this.page.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.shut?.();
    });
    this.sheet = el('div', { class: 'nrl-mp-sheet' }, this.rest, this.page);
    // Over the court while a page is open: a tap on it goes back, and nothing under it can send the match on.
    this.scrim = el('div', { class: 'nrl-mp-scrim', attrs: { 'aria-hidden': 'true' }, onClick: () => this.shut?.() });
    this.scrim.hidden = this.sheet.hidden = true;
    this.root = el('div', { class: 'nrl-mp', attrs: { 'data-match-panel': '' } }, this.hud, this.scrim, this.sheet);
    mount(this.root);
  }

  /** The offence and the defence he runs; a tap on one shows the others. For the sheet at a break, and the card before the tip. */
  tiles(): HTMLElement {
    const offence = button('', () => this.pick('Offence', offence, OFFENCES, OFFENCE_NAMES, OFFENCE_BLURB, this.tactics.offence, (id) => ({ ...this.tactics, offence: id })), { class: 'nrl-mp-plan' });
    const defence = button('', () => this.pick('Defence', defence, DEFENCES, DEFENCE_NAMES, DEFENCE_BLURB, this.tactics.defence, (id) => ({ ...this.tactics, defence: id })), { class: 'nrl-mp-plan' });
    offence.setAttribute('data-plan', 'offence');
    defence.setAttribute('data-plan', 'defence');
    this.plans.push({ offence, defence });
    this.showPlans();
    return el('div', { class: 'nrl-mp-tiles' }, offence, defence);
  }

  /** ` · 60`, or nothing for a side that does not practise. */
  private sharpAt(id: Practised): string {
    return this.sharp ? ` · ${shownSharp(this.sharp[id] ?? 0)}` : '';
  }

  private showPlans(): void {
    const runs = (b: HTMLElement, end: string, name: string, id: Practised): void => {
      b.replaceChildren(el('small', { text: `${end}${this.sharpAt(id)}` }), el('b', { text: name }));
      b.setAttribute('aria-label', `${end}: ${name}${this.sharpAt(id)}. Change it`);
    };
    for (const p of this.plans) {
      runs(p.offence, 'Offence', OFFENCE_NAMES[this.tactics.offence], this.tactics.offence);
      runs(p.defence, 'Defence', DEFENCE_NAMES[this.tactics.defence], this.tactics.defence);
    }
  }

  private nextSpeed(): ClubSpeed {
    return CLUB_SPEEDS[(CLUB_SPEEDS.indexOf(this.now as ClubSpeed) + 1) % CLUB_SPEEDS.length]!;
  }

  private unsure(): void {
    clearTimeout(this.sure);
    this.sure = undefined;
    this.skip.textContent = 'Skip ▸▸';
    this.skip.setAttribute('aria-label', 'Skip to the result');
  }

  /** What of it is on screen. */
  private show(): void {
    const page = this.shut !== null;
    this.page.hidden = this.scrim.hidden = !page;
    this.rest.hidden = page;
    this.sheet.hidden = !page && !this.atBreak;
    this.hud.hidden = this.away;
    // The sheet lies over the controls at a break; Coach stays.
    this.hud.toggleAttribute('data-break', this.atBreak);
  }

  /** A page on the sheet, opened by `from`. The match waits for it. */
  private open(title: string, body: readonly HTMLElement[], from: HTMLElement): void {
    if (this.shut) return;
    const goOn = this.hooks.hold();
    const back = button('✕', () => this.shut?.(), { class: 'nrl-mp-x' });
    back.setAttribute('aria-label', 'Back to the match');
    back.setAttribute('data-match-back', '');
    this.page.replaceChildren(el('div', { class: 'nrl-mp-head' }, el('strong', { text: title }), back), ...body);
    this.page.setAttribute('aria-label', title);
    const offBack = setBackLayer(this.page, () => this.shut?.());
    this.shut = () => {
      this.shut = null;
      offBack();
      this.show();
      goOn();
      from.focus({ preventScroll: true });
    };
    this.show();
    this.sheet.scrollTop = 0;
    back.focus({ preventScroll: true });
  }

  /** The offences or the defences, each with what it does. A tap picks it and goes back. */
  private pick<K extends Practised>(title: string, from: HTMLElement, ids: readonly K[], names: Readonly<Record<K, string>>, blurbs: Readonly<Record<K, string>>, on: K, plan: (id: K) => TeamTactics): void {
    this.open(title, ids.map((id) => {
      const b = button('', () => {
        this.hooks.plan(plan(id));
        this.shut?.();
      }, { class: 'nrl-mp-pick' });
      b.append(el('b', { text: `${names[id]}${this.sharpAt(id)}` }), el('small', { text: blurbs[id] }));
      b.setAttribute('aria-pressed', String(id === on));
      b.setAttribute('data-pick', id);
      return b;
    }), from);
  }

  place(l: HoopsLayout): void {
    const s = this.sheet.style;
    s.left = `${l.panel.x}px`;
    s.top = `${l.panel.y}px`;
    s.width = `${l.panel.w}px`;
    s.height = `${l.panel.h}px`;
    this.calls.place(l);
  }

  sync(v: MatchPanelView, through: number): void {
    this.calls.sync(through);
    this.watchBar.sync();
    const { waiting } = this.watch;
    const floor = v.men.filter((m) => m.place !== null).sort((a, b) => a.place! - b.place!)
      .map((m) => ({ name: m.name, num: m.num, pos: m.pos, fouls: m.fouls, trouble: m.trouble, legs: Math.round(m.legs / 5) * 5 }));
    const calling = waiting === 'break' && v.calling === true;
    const key = JSON.stringify([v.playing, calling, v.go, v.speed, v.muted, v.tactics, v.finished, v.scouting, floor, waiting]);
    if (key === this.last) return;
    this.last = key;
    this.tactics = v.tactics;
    this.now = v.speed;
    this.atBreak = waiting === 'break' && !calling;
    this.away = v.finished || v.scouting;
    this.show();
    // While a page holds the match it still says pause: that is what he comes back to.
    // So it does while the last play is called, or a tap meant to pause would skip the break.
    const stop = v.playing || calling || this.shut !== null;
    this.pause.toggleAttribute('data-stop', stop);
    this.other.hidden = stop;
    this.pause.textContent = stop ? '❚❚' : v.go === 'Play' ? '▶' : `▶ ${v.go}`;
    this.pause.setAttribute('aria-label', stop ? 'Pause' : v.go === 'Result' ? 'See the result' : v.go);
    this.pause.toggleAttribute('data-waiting', waiting === 'run');
    this.on.toggleAttribute('data-waiting', this.atBreak);
    this.speed.textContent = `${v.speed}×`;
    this.speed.setAttribute('aria-label', `Speed ${v.speed}. Tap for ${this.nextSpeed()}`);
    flip(this.sound, 'Sound', !v.muted);
    this.showPlans();
    this.five.replaceChildren(...floor.map((m) => {
      const bar = el('i');
      bar.style.width = `${m.legs}%`;
      const fouls = `${m.fouls} foul${m.fouls === 1 ? '' : 's'}${m.trouble ? ', in foul trouble' : ''}`;
      return el('div', { class: 'nrl-mp-man', ...(m.legs < TIRED ? { attrs: { 'data-tired': '' } } : {}) },
        el('span', { class: 'nrl-mp-num', text: String(m.num), attrs: { title: m.pos } }), el('bdi', { text: m.name || m.pos }),
        // Only once he has one, so a clean five is only names and legs.
        el('span', { class: 'nrl-mp-fouls', text: m.fouls ? fouls.split(',')[0]! : '', attrs: { ...(m.fouls ? { role: 'img', 'aria-label': fouls, title: fouls } : {}), ...(m.trouble ? { 'data-trouble': '' } : {}) } }),
        el('span', { class: 'nrl-mp-legs', attrs: { title: `Legs ${m.legs}%`, 'aria-label': `Legs ${m.legs}%`, role: 'img' } }, bar));
    }));
  }

  destroy(): void {
    // The match is over or left: nothing to send on.
    this.shut = null;
    clearTimeout(this.sure);
    this.watchBar.destroy();
    this.calls.destroy();
    this.root.remove();
  }
}

/** A switch: what it is, and On or Off in words. */
function flip(b: HTMLElement, name: string, on: boolean): void {
  b.replaceChildren(el('span', { text: name }), el('b', { text: on ? 'On' : 'Off' }));
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', name);
}

const STYLE_ID = 'nrl-match-panel-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.nrl-mp { font-family: var(--nrl-f-body); color: var(--nrl-text); }
.nrl-mp [hidden] { display: none !important; }
.nrl-mp-hud { position: fixed; z-index: 30; left: calc(8px + var(--nrl-safe-l)); right: calc(8px + var(--nrl-safe-r)); bottom: max(10px, var(--nrl-safe-b)); display: flex; align-items: center; justify-content: space-between; pointer-events: none; }
.nrl-btn.nrl-mp-coach { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 6px 7px 6px 14px; border-radius: 10px; background: var(--nrl-accent); color: var(--nrl-on-accent); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4); }
.nrl-mp-coach b { min-width: 4.2em; padding: 9px 10px; border-radius: 7px; background: var(--nrl-navy); color: var(--nrl-accent); font-size: 0.75rem; text-align: center; }
.nrl-mp-controls { display: flex; align-items: center; margin-left: auto; padding: 4px; border-radius: 13px; background: rgba(8, 12, 24, 0.9); box-shadow: inset 0 0 0 1px var(--nrl-line), 0 2px 10px rgba(0, 0, 0, 0.4); }
.nrl-mp-hud[data-break] .nrl-mp-controls { visibility: hidden; }
.nrl-mp-controls > .nrl-btn { min-width: 46px; padding: 0 10px; border-radius: 9px; background: transparent; }
.nrl-mp-controls > .nrl-btn.nrl-mp-speed { background: var(--nrl-button); }
.nrl-mp-controls > .nrl-btn[data-match-skip] { min-width: 5.4em; }
.nrl-mp-controls > .nrl-btn.nrl-mp-play[data-waiting] { margin-right: 4px; background: var(--nrl-accent); color: var(--nrl-on-accent); }
/* Over the scouting card (32), so a page opened from it is on top. */
.nrl-mp-scrim { position: fixed; inset: 0; z-index: 33; pointer-events: auto; background: rgba(5, 8, 18, 0.45); }
.nrl-mp-sheet {
  position: fixed; box-sizing: border-box; z-index: 33; pointer-events: auto; overflow-y: auto; overscroll-behavior: contain;
  display: flex; padding: calc(10px + var(--nrl-safe-t)) calc(12px + var(--nrl-safe-r)) 10px 12px;
  /* A border and not padding, so a button being scrolled past never sits under the home bar. */
  border: 0 solid var(--nrl-navy); border-bottom-width: var(--nrl-safe-b);
  background: var(--nrl-navy); box-shadow: -8px 0 24px rgba(0, 0, 0, 0.4);
}
.nrl-mp-rest, .nrl-mp-page { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.nrl-mp-page { gap: 6px; }
.nrl-mp-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.nrl-mp-head strong { font-size: 1.125rem; }
.nrl-btn.nrl-mp-x { background: transparent; font-size: 1.125rem; }
.nrl-mp-label { margin-top: 4px; font-size: 0.8125rem; font-weight: 600; color: var(--nrl-muted); }
.nrl-mp-five { flex: 1 0 auto; display: flex; flex-direction: column; justify-content: space-evenly; }
.nrl-mp-man { display: grid; grid-template-columns: 1.5em minmax(0, 1fr) auto 64px; align-items: center; gap: 9px; min-height: 24px; font-size: 0.9375rem; }
.nrl-mp-man bdi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nrl-mp-num { font-size: 0.875rem; text-align: right; color: var(--nrl-muted); font-variant-numeric: tabular-nums; }
.nrl-mp-fouls { font-size: 0.75rem; color: var(--nrl-muted); }
.nrl-mp-fouls[data-trouble] { padding: 1px 5px; border-radius: 5px; font-weight: 700; background: var(--nrl-neg); color: var(--nrl-navy); }
.nrl-mp-legs { height: 7px; border-radius: 4px; overflow: hidden; background: var(--nrl-line); }
.nrl-mp-legs > i { display: block; height: 100%; background: var(--nrl-pos); }
.nrl-mp-man[data-tired] .nrl-mp-legs > i { background: var(--nrl-neg); }
.nrl-mp-man[data-tired] bdi { color: var(--nrl-neg); }
.nrl-mp-tiles { display: flex; gap: 6px; }
.nrl-btn.nrl-mp-plan { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; min-height: 48px; padding: 4px 11px; text-transform: none; letter-spacing: 0; }
.nrl-mp-plan small { font-family: var(--nrl-f-body); font-size: 0.75rem; font-weight: 400; color: var(--nrl-muted); }
.nrl-mp-plan b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: 0.9375rem; }
.nrl-btn.nrl-mp-pick { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; height: auto; padding: 5px 11px; text-align: left; text-transform: none; letter-spacing: 0; white-space: normal; }
.nrl-mp-pick b { font-size: 0.875rem; }
.nrl-mp-pick small { font-family: var(--nrl-f-body); font-size: 0.75rem; font-weight: 400; line-height: 1.2; }
.nrl-btn.nrl-mp-pick[aria-pressed="true"], .nrl-btn.nrl-mp-watch[aria-pressed="true"] { background: var(--nrl-accent); color: var(--nrl-on-accent); }
.nrl-btn.nrl-mp-switch { display: flex; align-items: center; justify-content: space-between; text-transform: none; letter-spacing: 0; }
.nrl-mp-switch[aria-pressed="false"] b { color: var(--nrl-muted); }
.nrl-mp-page .hl-row { display: flex; gap: 6px; }
.nrl-btn.nrl-mp-watch { flex: 1 1 0; padding: 2px; font-size: 0.8125rem; letter-spacing: 0; text-transform: none; white-space: normal; }
.nrl-btn.nrl-mp-exit { margin-top: auto; }
@media (prefers-reduced-motion: no-preference) {
  .nrl-mp-sheet { animation: nrl-mp-in var(--nrl-dur-sheet) var(--nrl-ease-out); }
  @keyframes nrl-mp-in { from { transform: translateX(calc(var(--nrl-rise) * 2)); opacity: 0; } }
}
`;
  document.head.appendChild(style);
}
