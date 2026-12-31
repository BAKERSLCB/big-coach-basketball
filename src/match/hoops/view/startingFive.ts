// Before the tip, introduce the coach's five on the scout card. Every name
// and shirt is visible from the first frame. Only the gestures take turns.
import { button, el } from '../../../ui/dom';
import type { Side } from '../court';
import type { Position } from '../sheets';
import { FRAME_H, FRAME_W, paintHooper, type Hooper } from './art/hooper/body';
import { pictureKey } from './art/hooper/frames';
import type { HooperPicture } from './art/hooper/picture';
import { calmDevice } from './moment';
import { POS } from './scoutCard';
import './startingFive.css';

interface Starter {
  name: string;
  fullName: string;
  pos: Position;
  num: number;
  captain: boolean;
  hooper: Hooper;
}
export type OpeningFives = Record<Side, { name: string; players: Starter[] }>;

const TURN_MS = 600;
const STEP_MS = 50;

type Gesture = 'ball' | 'call' | 'credit' | 'nod' | 'swagger' | 'celebrate';
type Introduced = Starter & { gesture: Gesture };

/** Give each man his preferred greeting where possible. Don't line up
 * four identical salutes when everyone has the same action style. */
export function introducePlayers(players: readonly Starter[]): Introduced[] {
  const preferred = { power: 'swagger', spring: 'celebrate', spark: 'credit', standard: 'nod' } as const;
  const free = new Set<Gesture>(['credit', 'nod', 'swagger', 'celebrate']);
  return players.map(p => {
    if (p.pos === 'PG') return { ...p, gesture: 'ball' };
    if (p.captain) return { ...p, gesture: 'call' };
    const first = preferred[p.hooper.look.motion?.action ?? 'standard'];
    const gesture = free.has(first) ? first : free.values().next().value!;
    free.delete(gesture);
    return { ...p, gesture };
  });
}

/** A single bounce at point, a raised hand, a nod, a thumbs up or a
 * chest tap into a flex. Infinity is the still for reduced motion. */
export function introPose(p: Introduced, ms: number): HooperPicture {
  const pose: HooperPicture = {
    anim: 'idle', frame: 0, view: 'front', left: p.pos === 'PF' || p.pos === 'C', moving: false, ball: false,
  };
  if (p.gesture === 'ball') {
    const frame = Math.floor(ms / STEP_MS);
    if (frame < 0 || frame >= 12) return { ...pose, anim: 'hold', ball: true };
    return { ...pose, anim: 'dribble', ball: true, frame, ...(frame < 3 && { entry: 0 }) };
  }
  if (ms < 0) return pose;
  const beat = Math.min(3, Math.floor(ms / 120));
  if (p.gesture === 'call' || p.gesture === 'credit') {
    pose.signal = { kind: p.gesture, beat, near: false, gaze: 'front' };
  } else {
    pose.anim = p.gesture;
    pose.frame = p.gesture === 'swagger' ? [2, 3, 1, 0][beat]!
      : p.gesture === 'nod' ? [0, 1, 1, 2][beat]! : Math.min(7, Math.floor(ms / 75));
  }
  return pose;
}

function player(p: Introduced) {
  const canvas = el('canvas', { attrs: { 'aria-hidden': 'true' } });
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const label = `#${p.num} ${p.fullName}, ${POS[p.pos]}${p.captain ? ', captain' : ''}`;
  const shirt = el('div', { class: 'hf-shirt' }, el('b', { text: `#${p.num}` }), p.pos);
  const root = el('div', { class: 'hf-man', attrs: { role: 'listitem', 'aria-label': label, title: label } },
    el('div', { class: 'hf-pose' }, canvas),
    el('bdi', { text: p.name }), shirt);
  if (p.captain) shirt.append(el('span', { class: 'hf-captain', text: 'CAP' }));
  const ctx = canvas.getContext('2d');
  const image = ctx?.createImageData(FRAME_W, FRAME_H);
  let last = NaN, drawn = '';
  return { root, show(ms: number) {
    // Each still and each step of the gesture is drawn only once.
    const step = Math.max(-1, Math.min(TURN_MS / STEP_MS, Math.floor(ms / STEP_MS)));
    if (step === last) return;
    last = step;
    root.toggleAttribute('data-called', ms >= 0 && ms < TURN_MS);
    if (!ctx || !image) return;
    const pose = introPose(p, ms);
    const key = pictureKey(pose);
    if (key === drawn) return;
    drawn = key;
    image.data.set(paintHooper(p.hooper, pose).data);
    ctx.putImageData(image, 0, 0);
  } };
}

export class StartingFive {
  private readonly title = el('div', { class: 'hf-heading', attrs: { 'aria-live': 'polite' } });
  private readonly swap = button('', () => this.show(this.side === 'home' ? 'away' : 'home', true), { class: 'hl-btn' });
  private readonly row = el('div', { class: 'hf-row', attrs: { role: 'list' } });
  readonly root = el('section', { class: 'hf-five', attrs: { 'data-starting-five': '', 'aria-label': 'Starting five' } },
    el('div', { class: 'hf-top' }, this.title, this.swap), this.row);
  private players: ReturnType<typeof player>[] = [];
  private readonly change?: HTMLElement;
  private side: Side;
  private started: number | null = null;

  constructor(private readonly teams: OpeningFives, private readonly mine: Side, lineupNotice?: string) {
    this.side = mine;
    this.swap.setAttribute('data-switch-five', '');
    if (lineupNotice) {
      this.change = el('div', { class: 'hf-change', text: lineupNotice });
      this.root.append(this.change);
    }
    this.show(mine, calmDevice());
  }

  /** Which match it is, beside whose five it is. */
  name(match: HTMLElement): void {
    this.swap.parentNode!.insertBefore(match, this.swap);
  }

  private show(side: Side, still: boolean): void {
    this.side = side;
    if (this.change) this.change.hidden = side !== this.mine;
    this.root.style.setProperty('--hf-kit', `var(--hoops-${side})`);
    const team = this.teams[side];
    const other = this.teams[side === 'home' ? 'away' : 'home'];
    this.title.replaceChildren(el('span', { text: `Starting five · ${side}` }), el('bdi', { text: team.name }));
    const target = this.mine === side ? 'Their five' : 'Our five';
    this.swap.textContent = `⇄ ${target}`;
    this.swap.setAttribute('aria-label', `${target} — show ${other.name}`);
    this.row.setAttribute('aria-label', `${team.name}, ${side} starters`);
    this.players = introducePlayers(team.players).map(player);
    this.row.replaceChildren(...this.players.map(p => p.root));
    this.started = still ? -Infinity : performance.now();
    this.sync();
  }

  /** Runs only while this scout card is visible. No timers to outlive a skip. */
  sync(): void {
    if (this.started === null) return;
    const elapsed = performance.now() - this.started;
    this.players.forEach((p, i) => p.show(elapsed - i * TURN_MS));
    if (elapsed >= this.players.length * TURN_MS) this.started = null;
  }
}
