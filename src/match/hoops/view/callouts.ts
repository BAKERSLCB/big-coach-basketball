// src/match/hoops/view/callouts.ts — the words over the court, in the page's own type instead of
// the pixel canvas, so their edges are clean at any zoom. Two sizes: a big word across the court for
// what changes a match (THREE!, BLOCK!, a dunk's own word), about one every half minute, with whose it
// was on a strip under it; and a tag over a player for the rest: yellow for points and a steal, dark for
// everything else.
// Orange under a big word is good news for the coach, blue is not. The words themselves are
// popups.ts's; the scene says where and for how long. What a word is worth is pure.
import { el, mount } from '../../../ui/dom';
import type { Side } from '../court';
import type { HoopsEvent, HoopsPlayerView } from '../snapshot';
import type { Rect } from './layout';
import { dunkLine } from './popups';

export type Tone = 'hot' | 'cold' | 'gold' | 'plain';
export interface Word {
  text: string;
  /** Whose it was. */
  sub: string;
  tone: 'hot' | 'cold';
  /** The ball is still being played under it: said smaller. */
  live: boolean;
}

/** The big word an event earns, or null. `mine`: the coach's side; with nobody coaching, good news for whoever did it. `dunk`: what this one is called. */
export function wordFor(e: HoopsEvent, players: readonly HoopsPlayerView[], mine: Side | null = null, dunk?: string): Word | null {
  const p = e.player === undefined ? undefined : players[e.player];
  if (!p || e.free || e.call !== undefined) return null;
  const who = `#${p.num} ${p.name}`;
  const word = (text: string, good: boolean, live = false): Word => ({ text, sub: who, tone: mine === null || (e.side === mine) === good ? 'hot' : 'cold', live });
  switch (e.kind) {
    case 'make':
      if (dunk) return { ...word(dunk, true), sub: dunkLine(p.num, p.name, e.fouled === true) };
      return e.fouled ? word('And one!', true) : e.points === 3 ? word('Three!', true) : null;
    case 'block': return word('Block!', true, true);
    case 'foul-out': return word('Fouled out!', false);
    case 'turnover': return e.detail === 'shot-clock' ? word('Shot clock!', false) : null;
    default: return null;
  }
}

/** The window's corner on the page, and CSS px to a world px. */
export interface Page { x: number; y: number; px: number }
/** A point or a rectangle in the world, in CSS px on the page. */
export const onPage = (page: Page, win: Point, r: Point & Partial<Rect>): Rect =>
  ({ x: page.x + (r.x - win.x) * page.px, y: page.y + (r.y - win.y) * page.px, w: (r.w ?? 0) * page.px, h: (r.h ?? 0) * page.px });

interface Point { x: number; y: number }
/** The middle of a big word on the page, and how much smaller it is said to fit there. */
export interface Spot extends Point { scale: number }

/** CSS px, and shares of the court window. */
export const WORD = {
  /** Clear of the ball's middle by this much, and of the ring, the window's sides, its top and its foot by these. */
  ball: 16,
  ring: 8,
  side: 8,
  top: 4,
  foot: 10,
  /** The court's own buttons are along the foot of a whole-screen court. */
  buttons: 64,
  /** The widest a word is, of the window's width: a longer one goes on two lines, and is lettered smaller if that won't do. */
  widest: 0.54,
  /** The sizes it is tried at beside the ring before it goes to the foot of the court. At the least of them the name is still 12 px. */
  scales: [1, 0.87, 0.75],
} as const;

/** Where a big word of `w` × `h` goes in the court window `win`: the top middle, over the stands; beside the ring or the ball when
 * that is up there, a little smaller if it must be; or, when it won't go there at any size, the foot of the court, `foot` off
 * the bottom, or under the ring. Once up (`now`) it stays put unless the ball comes to it. */
export function wordSpot(win: Rect, ring: Rect, ball: Point, w: number, h: number, foot: number, now: Spot | null = null): Spot {
  const leather = { x: ball.x - WORD.ball, y: ball.y - WORD.ball, w: 2 * WORD.ball, h: 2 * WORD.ball };
  const over = (p: Spot, r: Rect): boolean => Math.abs(p.x - r.x - r.w / 2) < (w * p.scale + r.w) / 2 && Math.abs(p.y - r.y - r.h / 2) < (h * p.scale + r.h) / 2;
  if (now && !over(now, leather)) return now;
  const middle = win.x + win.w / 2;
  const [top, bottom] = [win.y + WORD.top, win.y + win.h - foot];
  for (const row of ['top', 'foot', 'under'] as const) for (const scale of WORD.scales) {
    const [hw, hh] = [(w * scale) / 2, (h * scale) / 2];
    const y = row === 'top' ? top + hh : row === 'foot' ? bottom - hh : ring.y + ring.h + WORD.ring + hh;
    if (y - hh < top - 0.5 || y + hh > bottom + 0.5) continue;
    const xs = [middle, ...[ring, leather].flatMap((r) => [Math.max(middle, r.x + r.w + WORD.ring + hw), Math.min(middle, r.x - WORD.ring - hw)])];
    const x = xs.find((v) => v - hw >= win.x + WORD.side - 0.5 && v + hw <= win.x + win.w - WORD.side + 0.5 && !over({ x: v, y, scale }, ring) && !over({ x: v, y, scale }, leather));
    if (x !== undefined) return { x, y, scale };
  }
  return now ?? { x: middle, y: top + h / 2, scale: 1 };
}

const STYLE_ID = 'hoops-callout-styles';
let layer: HTMLElement | null = null;

function ensureLayer(): HTMLElement {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  if (!layer?.isConnected) {
    // For eyes only: the commentary says the same things to a screen reader.
    layer = el('div', { class: 'hc-layer', attrs: { 'aria-hidden': 'true' } });
    mount(layer);
  }
  return layer;
}

/** A long call on two lines, as even as its words allow. A single word is left whole. */
export function twoLines(text: string): string[] {
  const words = text.split(' ');
  const cuts = words.slice(1).map((_, k) => [words.slice(0, k + 1).join(' '), words.slice(k + 1).join(' ')]);
  const wide = (lines: string[]): number => Math.max(...lines.map((l) => l.length));
  return cuts.length ? cuts.reduce((a, b) => (wide(b) < wide(a) ? b : a)) : [text];
}

/** One word or tag on the page. It is measured once, as it is made. */
export class Callout {
  private readonly root: HTMLElement;
  readonly w: number;
  readonly h: number;
  visible = true;

  /** `room`: the width of the court window, which a big word is fitted to. `px`: a tag's size. */
  constructor(size: 'big' | 'tag', text: string, tone: Tone, more: { sub?: string; live?: boolean; trim?: string; room?: number; px?: number } = {}) {
    const word = el('strong', {}, text);
    this.root = el('div', { class: `hc-${size}` }, size === 'big' ? el('div', { class: 'hc-in' }, word, el('span', {}, more.sub ?? '')) : el('div', { class: 'hc-in' }, text));
    this.root.setAttribute('data-tone', tone);
    this.root.toggleAttribute('data-live', more.live === true);
    if (more.trim) this.root.style.setProperty('--trim', more.trim);
    if (more.px) this.root.style.fontSize = `${more.px}px`;
    ensureLayer().append(this.root);
    const most = (more.room ?? Infinity) * WORD.widest;
    if (size === 'big' && word.offsetWidth > most) word.replaceChildren(...twoLines(text).flatMap((line, k) => (k ? [' ', el('br'), line] : [line])));
    if (size === 'big' && word.offsetWidth > most) word.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(word).fontSize) * most) / word.offsetWidth)}px`;
    this.w = this.root.offsetWidth;
    this.h = this.root.offsetHeight;
  }

  /** Its middle, CSS px on the page. */
  place(x: number, y: number, alpha = 1, scale = 1): void {
    const s = this.root.style;
    s.transform = `translate(${Math.round(x - this.w / 2)}px, ${Math.round(y - this.h / 2)}px)${scale === 1 ? '' : ` scale(${scale})`}`;
    s.opacity = String(alpha);
  }

  show(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    this.root.hidden = !on;
  }

  destroy(): void {
    this.root.remove();
  }
}

const CSS = `
.hc-layer { position: fixed; inset: 0; z-index: 27; overflow: hidden; pointer-events: none; color: #fff; --hc-ink: #05070d; }
.hc-layer > * { position: absolute; left: 0; top: 0; width: max-content; }
.hc-layer > [hidden] { display: none; }
.hc-big .hc-in { display: flex; flex-direction: column; align-items: center; animation: hc-slam 300ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.hc-big strong { font: 400 clamp(34px, 13vh, 60px)/1 var(--nrl-f-display); text-transform: uppercase; text-align: center; letter-spacing: -0.045em; white-space: nowrap; transform: skew(-9deg) rotate(-3deg); -webkit-text-stroke: 0.15em var(--hc-ink); paint-order: stroke fill; text-shadow: 0 0.075em #ff6b1a, 0 0.13em var(--hc-ink), 0.03em 0.12em var(--hc-ink), -0.03em 0.12em var(--hc-ink); }
.hc-big[data-live] strong { font-size: clamp(28px, 10vh, 46px); }
.hc-big[data-tone='cold'] strong { color: #dfe6f2; text-shadow: 0 0.075em #4a7cb8, 0 0.13em var(--hc-ink), 0.03em 0.12em var(--hc-ink), -0.03em 0.12em var(--hc-ink); }
.hc-big span { margin-top: 8px; padding: 3px 12px 4px; background: var(--hc-ink); border-radius: 5px; border-bottom: 3px solid var(--trim, #ffd23d); font: 600 16px/1.2 var(--nrl-f-label); transform: rotate(-3deg); }
.hc-tag { font-size: 14px; }
.hc-tag .hc-in { padding: 2px 9px 3px; border-radius: 7px; background: #0b1220f2; font: 700 1em/1.3 var(--nrl-f-label); letter-spacing: 0.02em; box-shadow: 0 0 0 2px var(--hc-ink), 0 3px 0 2px var(--hc-ink); animation: hc-pop 220ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.hc-tag[data-tone='gold'] .hc-in { background: #ffd23d; color: #0b1220; }
@keyframes hc-slam { from { opacity: 0; transform: scale(1.7); } 55% { opacity: 1; transform: scale(0.96); } }
@keyframes hc-pop { from { opacity: 0; transform: translateY(10px) scale(0.7); } }
@media (prefers-reduced-motion: reduce) { .hc-layer * { animation: none !important; } }`;
