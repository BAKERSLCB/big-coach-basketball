// src/ui/matchPanel.ts — the coach's panel beside a club match (#291). It shows what he needs all the
// time: play, speed, his five with their legs and fouls, what they run, and Make a call. The
// rest is one tap away on a page of its own over the panel, and the match waits while it is open:
// the offences, the defences, and the options (how to watch, sound, slow motion, the way out).
// Thin: the scene owns the match.
import { DEFENCES, DEFENCE_BLURB, DEFENCE_NAMES, OFFENCES, OFFENCE_BLURB, OFFENCE_NAMES, type TeamTactics } from '../match/club/plans';
import { WatchBar } from '../match/hoops/highlights/bar';
import type { ManView } from '../match/hoops/snapshot';
import { CallSheet, type CallHost } from '../match/hoops/view/callSheet';
import type { HoopsLayout } from '../match/hoops/view/layout';
import { slowMotion } from '../match/hoops/view/moment';
import { setBackLayer } from './back';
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
  /** Stop the match while a page is open. What comes back sends it on again, if it was going. */
  hold(): () => void;
  saveAndExit(): void;
  mute(): void;
}

export interface MatchPanelView {
  playing: boolean;
  /** What play does now. */
  go: 'Play' | 'Play on' | 'Result';
  speed: number;
  muted: boolean;
  tactics: TeamTactics;
  /** The coach's ten. */
  men: readonly ManView[];
}

type Watching = ConstructorParameters<typeof WatchBar>[0];

/** The word by the five on how he is watching: nothing in a full match, where the panel is the whole story. */
export function watchWord(w: Pick<Watching, 'mode' | 'progress' | 'waiting'>): string {
  if (w.waiting) return w.waiting === 'run' ? 'Stop the run?' : 'Your call?';
  return w.mode !== 'highlights' ? '' : w.progress ? `Clip ${w.progress}` : 'Highlights';
}

export class MatchPanel {
  private readonly root: HTMLElement;
  private readonly main: HTMLElement;
  private readonly page: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly offence: HTMLButtonElement;
  private readonly defence: HTMLButtonElement;
  private readonly sound: HTMLButtonElement;
  private readonly options: readonly HTMLElement[];
  private readonly five: HTMLElement;
  private readonly word: HTMLElement;
  private readonly calls: CallSheet;
  private readonly watchBar: WatchBar;
  private last = '';
  private tactics: TeamTactics;
  private now: number = CLUB_SPEEDS[0];
  /** Puts the open page away. Null with none open. */
  private shut: (() => void) | null = null;

  constructor(first: TeamTactics, private readonly hooks: MatchPanelHooks, coach: CallHost, private readonly watch: Watching) {
    ensureStyles();
    this.calls = new CallSheet(coach, 'nrl-mp-btn nrl-mp-wide');
    this.tactics = first;
    this.play = button('▶', () => hooks.toggle(), { class: 'nrl-mp-btn nrl-mp-play' });
    // One button for the four speeds: a tap is the next one up, and round again.
    this.speed = button('', () => hooks.speed(this.nextSpeed()), { class: 'nrl-mp-btn' });
    const more = button('⋯', () => this.open('Match options', this.options, more), { class: 'nrl-mp-btn nrl-mp-more' });
    more.setAttribute('aria-label', 'Match options');
    more.setAttribute('data-match-options', '');
    this.word = el('span', { class: 'nrl-mp-word' });
    this.five = el('div', { class: 'nrl-mp-five' });
    this.offence = button('', () => this.pick('Offence', this.offence, OFFENCES, OFFENCE_NAMES, OFFENCE_BLURB, this.tactics.offence, (offence) => ({ ...this.tactics, offence })), { class: 'nrl-mp-btn nrl-mp-plan' });
    this.defence = button('', () => this.pick('Defence', this.defence, DEFENCES, DEFENCE_NAMES, DEFENCE_BLURB, this.tactics.defence, (defence) => ({ ...this.tactics, defence })), { class: 'nrl-mp-btn nrl-mp-plan' });
    this.offence.setAttribute('data-plan', 'offence');
    this.defence.setAttribute('data-plan', 'defence');

    this.sound = button('', () => hooks.mute(), { class: 'nrl-mp-btn nrl-mp-switch' });
    // Big moments slowed: a choice of this device, so the panel keeps it itself.
    const slow = button('', () => {
      slowMotion.toggle();
      flip(slow, 'Slow motion', slowMotion.on);
    }, { class: 'nrl-mp-btn nrl-mp-switch' });
    flip(slow, 'Slow motion', slowMotion.on);
    slow.disabled = slowMotion.barred;
    // A choice of how to watch is the end of the options: he goes back to the match with it.
    this.watchBar = new WatchBar({
      get mode() { return watch.mode; },
      get progress() { return watch.progress; },
      get off() { return watch.off; },
      get waiting() { return watch.waiting; },
      choose: (mode) => { this.shut?.(); watch.choose(mode); },
    }, { cls: 'nrl-mp-btn', sure: true });
    const exit = button('Save and exit', () => hooks.saveAndExit(), { class: 'nrl-mp-btn nrl-mp-wide' });
    exit.setAttribute('data-match-exit', '');
    this.options = [el('span', { class: 'nrl-mp-label', text: 'How to watch' }), this.watchBar.root, this.sound, slow, exit];

    this.main = el('div', { class: 'nrl-mp-main' },
      el('div', { class: 'nrl-mp-row' }, this.play, this.speed, more),
      el('div', { class: 'nrl-mp-floor' }, el('div', { class: 'nrl-mp-head' }, el('span', { class: 'nrl-mp-label', text: 'On the floor' }), this.word), this.five),
      el('div', { class: 'nrl-mp-row' }, this.offence, this.defence),
      el('div', { class: 'nrl-mp-row' }, this.calls.button));
    this.page = el('div', { class: 'nrl-mp-page', attrs: { role: 'dialog' } });
    this.page.hidden = true;
    this.page.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.shut?.();
    });
    this.root = el('div', { class: 'nrl-mp', attrs: { 'data-match-panel': '' } }, this.main, this.page);
    mount(this.root);
  }

  private nextSpeed(): ClubSpeed {
    return CLUB_SPEEDS[(CLUB_SPEEDS.indexOf(this.now as ClubSpeed) + 1) % CLUB_SPEEDS.length]!;
  }

  /** A page over the panel, opened by `from`. The match waits for it. */
  private open(title: string, body: readonly HTMLElement[], from: HTMLElement): void {
    if (this.shut) return;
    const goOn = this.hooks.hold();
    const back = button('✕', () => this.shut?.(), { class: 'nrl-mp-btn nrl-mp-x' });
    back.setAttribute('aria-label', 'Back to the match');
    this.page.replaceChildren(el('div', { class: 'nrl-mp-head' }, el('strong', { text: title }), back), ...body);
    this.page.setAttribute('aria-label', title);
    this.main.hidden = true;
    this.page.hidden = false;
    this.root.scrollTop = 0;
    const offBack = setBackLayer(this.page, () => this.shut?.());
    this.shut = () => {
      this.shut = null;
      offBack();
      this.page.hidden = true;
      this.main.hidden = false;
      goOn();
      from.focus({ preventScroll: true });
    };
    back.focus({ preventScroll: true });
  }

  /** The offences or the defences, each with what it does. A tap picks it and goes back to the match. */
  private pick<K extends string>(title: string, from: HTMLElement, ids: readonly K[], names: Readonly<Record<K, string>>, blurbs: Readonly<Record<K, string>>, on: K, plan: (id: K) => TeamTactics): void {
    this.open(title, ids.map((id) => {
      const b = button('', () => {
        this.hooks.plan(plan(id));
        this.shut?.();
      }, { class: 'nrl-mp-btn nrl-mp-pick' });
      b.append(el('b', { text: names[id] }), el('small', { text: blurbs[id] }));
      b.setAttribute('aria-pressed', String(id === on));
      b.setAttribute('data-pick', id);
      return b;
    }), from);
  }

  place(l: HoopsLayout): void {
    const s = this.root.style;
    s.left = `${l.panel.x}px`;
    s.top = `${l.panel.y}px`;
    s.width = `${l.panel.w}px`;
    s.height = `${l.panel.h}px`;
    s.fontSize = `${l.panelPx}px`;
    this.calls.place(l);
  }

  sync(v: MatchPanelView, through: number): void {
    this.calls.sync(through);
    this.watchBar.sync();
    const floor = v.men.filter((m) => m.place !== null).sort((a, b) => a.place! - b.place!)
      .map((m) => ({ name: m.name, num: m.num, pos: m.pos, fouls: m.fouls, trouble: m.trouble, legs: Math.round(m.legs / 5) * 5 }));
    const word = watchWord(this.watch);
    const key = JSON.stringify([v.playing, v.go, v.speed, v.muted, v.tactics, floor, word]);
    if (key === this.last) return;
    this.last = key;
    this.tactics = v.tactics;
    this.now = v.speed;
    this.play.textContent = v.playing ? '⏸ Pause' : `▶ ${v.go}`;
    this.play.toggleAttribute('data-waiting', v.go === 'Play on');
    this.play.setAttribute('aria-label', v.playing ? 'Pause' : v.go === 'Result' ? 'See the result' : v.go);
    this.speed.textContent = `×${v.speed}`;
    this.speed.setAttribute('aria-label', `Speed ${v.speed}. Tap for ${this.nextSpeed()}`);
    flip(this.sound, 'Sound', !v.muted);
    this.word.textContent = word;
    const runs = (b: HTMLElement, end: string, name: string): void => {
      b.replaceChildren(el('small', { text: end }), el('b', { text: name }));
      b.setAttribute('aria-label', `${end}: ${name}. Change it`);
    };
    runs(this.offence, 'Offence', OFFENCE_NAMES[v.tactics.offence]);
    runs(this.defence, 'Defence', DEFENCE_NAMES[v.tactics.defence]);
    this.five.replaceChildren(...floor.map((m) => {
      const bar = el('i');
      bar.style.width = `${m.legs}%`;
      const fouls = `${m.fouls} foul${m.fouls === 1 ? '' : 's'}${m.trouble ? ', in foul trouble' : ''}`;
      return el('div', { class: 'nrl-mp-man', ...(m.legs < TIRED ? { attrs: { 'data-tired': '' } } : {}) },
        el('span', { class: 'nrl-mp-num', text: String(m.num), attrs: { title: m.pos } }), el('bdi', { text: m.name || m.pos }),
        // Only once he has one, so a clean five is only names and legs.
        el('span', { class: 'nrl-mp-fouls', text: m.fouls ? `F${m.fouls}` : '', attrs: { ...(m.fouls ? { role: 'img', 'aria-label': fouls, title: fouls } : {}), ...(m.trouble ? { 'data-trouble': '' } : {}) } }),
        el('span', { class: 'nrl-mp-legs', attrs: { title: `Legs ${m.legs}%`, 'aria-label': `Legs ${m.legs}%`, role: 'img' } }, bar));
    }));
  }

  destroy(): void {
    // The match is over or left: nothing to send on.
    this.shut = null;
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
.nrl-mp {
  position: fixed; box-sizing: border-box; z-index: 30; pointer-events: auto; overflow-y: auto; overscroll-behavior: contain;
  display: flex; padding: calc(8px + var(--nrl-safe-t)) calc(10px + var(--nrl-safe-r)) 8px 10px;
  /* A border and not padding, so a button being scrolled past never sits under the home bar. */
  border: 0 solid var(--nrl-navy); border-bottom-width: var(--nrl-safe-b);
  background: var(--nrl-navy); color: var(--nrl-text); font-family: var(--nrl-f-body);
}
.nrl-mp-main, .nrl-mp-page { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; }
.nrl-mp-main { gap: 10px; }
.nrl-mp-page { gap: 5px; }
.nrl-mp-main[hidden], .nrl-mp-page[hidden] { display: none; }
.nrl-mp-row { display: flex; gap: 6px; }
.nrl-mp-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.nrl-mp-head strong { font-size: 1.0625rem; }
.nrl-mp-label, .nrl-mp-word { font-size: 0.75rem; font-weight: 600; color: var(--nrl-muted); }
.nrl-mp-word { color: var(--nrl-text); }
.nrl-btn.nrl-mp-btn { flex: 0 0 auto; min-width: 44px; min-height: 44px; height: auto; padding: 2px 8px; border-radius: 9px; font-size: 0.8125rem; touch-action: manipulation; }
.nrl-mp-row > .nrl-btn.nrl-mp-play, .nrl-mp-row > .nrl-btn.nrl-mp-wide { flex: 1 1 0; }
.nrl-btn.nrl-mp-btn.nrl-mp-more, .nrl-btn.nrl-mp-btn.nrl-mp-x { background: transparent; font-size: 1.125rem; }
.nrl-btn.nrl-mp-btn[data-waiting], .nrl-mp .hl-row .nrl-mp-btn[aria-pressed="true"], .nrl-btn.nrl-mp-pick[aria-pressed="true"] { background: var(--nrl-accent); color: var(--nrl-on-accent); }
/* The five take the room there is, so the plan and the call sit at the bottom, under the thumb. */
.nrl-mp-floor { flex: 1 0 auto; display: flex; flex-direction: column; gap: 2px; }
.nrl-mp-five { flex: 1 0 auto; display: flex; flex-direction: column; justify-content: space-evenly; }
.nrl-mp-man { display: grid; grid-template-columns: 1.5em minmax(0, 1fr) auto 44px; align-items: center; gap: 7px; min-height: 22px; font-size: 0.875rem; }
.nrl-mp-man bdi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nrl-mp-num { font-size: 0.8125rem; text-align: right; color: var(--nrl-muted); font-variant-numeric: tabular-nums; }
.nrl-mp-fouls { font-size: 0.75rem; color: var(--nrl-muted); }
.nrl-mp-fouls[data-trouble] { padding: 1px 4px; border-radius: 5px; font-weight: 700; background: var(--nrl-neg); color: var(--nrl-navy); }
.nrl-mp-legs { height: 6px; border-radius: 3px; overflow: hidden; background: var(--nrl-line); }
.nrl-mp-legs > i { display: block; height: 100%; background: var(--nrl-pos); }
.nrl-mp-man[data-tired] .nrl-mp-legs > i { background: var(--nrl-neg); }
.nrl-mp-man[data-tired] bdi { color: var(--nrl-neg); }
.nrl-mp-row > .nrl-btn.nrl-mp-plan { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; min-height: 48px; padding: 4px 9px; text-transform: none; letter-spacing: 0; }
.nrl-mp-plan small { font-family: var(--nrl-f-body); font-size: 0.75rem; font-weight: 400; color: var(--nrl-muted); }
.nrl-mp-plan b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; font-size: 0.875rem; }
.nrl-btn.nrl-mp-pick { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; padding: 5px 9px; text-align: left; text-transform: none; letter-spacing: 0; white-space: normal; }
.nrl-mp-pick b { font-size: 0.875rem; }
.nrl-mp-pick small { font-family: var(--nrl-f-body); font-size: 0.75rem; font-weight: 400; line-height: 1.2; }
.nrl-btn.nrl-mp-switch { display: flex; align-items: center; justify-content: space-between; padding: 2px 12px; text-transform: none; letter-spacing: 0; }
.nrl-mp-switch[aria-pressed="false"] b { color: var(--nrl-muted); }
.nrl-mp .hl-row { display: flex; gap: 5px; }
.nrl-mp .hl-row .nrl-mp-btn { flex: 1 1 0; padding: 2px; font-size: 0.75rem; letter-spacing: 0; text-transform: none; white-space: normal; }
.nrl-mp .hl-row [data-watch='highlights'] { flex-grow: 1.4; }
.nrl-mp-page > [data-match-exit] { margin-top: auto; }
`;
  document.head.appendChild(style);
}
