// The restart five at a real timeout. The call sheet can be open or the
// request still waiting for a whistle while play is live. Neither counts.
import { mix } from '../../../art/pixel';
import { PixelBuffer, tools } from '../../../labs/art/chibi/ink';
import { el, mount } from '../../../ui/dom';
import { TICK_S } from '../../core/engine';
import type { Side } from '../court';
import { PLAYS, type PlayId } from '../plays/book';
import type { HoopsEvent, HoopsSnapshot } from '../snapshot';
import { ANIM } from './anim';
import { paintHuddleCoach } from './art/coach';
import { HOUSE, type Venue } from './art/hall';
import { FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y, type Hooper } from './art/hooper/body';
import { hooperMen } from './art/hooper/cast';
import { HooperFrames } from './art/hooper/frames';
import { FRAMES, type HooperPicture } from './art/hooper/picture';
import { CHALK, INK, KIT_BASE } from './art/look';
import { TICKER_H, type HoopsLayout } from './layout';
import { calmDevice } from './moment';

interface Listener {
  id: number;
  joining: boolean;
  x: number;
  y: number;
  picture: HooperPicture;
}

interface Huddle {
  ours: boolean;
  five: Listener[];
  action: string | null;
  point: boolean;
}

// The guards close the circle in the foreground. Leave a gap for the board.
const SPOTS = [[48, 116], [240, 116], [81, 95], [208, 95], [157, 88]] as const;

function gather(slot: number, id: number, joining: boolean, tired: boolean, seconds: number): Listener {
  const [x, y] = SPOTS[slot]!;
  const left = x > 126;
  const step = seconds - (joining ? 0.44 : 0.08) - slot * 0.04;
  const beat = Math.floor(step * 14);
  const moving = beat >= 0 && beat < 6;
  const anim = joining && beat < 0 ? (beat < -2 ? 'seat' : 'lane') : moving ? 'trudge' : tired ? 'spent' : 'idle';
  const frame = moving ? beat : step < 0 ? 0 : Math.floor((step * ANIM.breathe + slot) % FRAMES[anim]);
  const stride = Math.max(0, Math.min(1, step / 0.43));
  return {
    id, joining, x: x + Math.round((left ? 1 : -1) * (1 - stride) * (joining ? 20 : 12)), y: y - Math.round((1 - stride) * 4),
    picture: { view: slot < 2 && !tired ? 'back' : 'front', left, anim, frame, ball: false, moving },
  };
}

/** The user’s own requested play, if still on the board. Never inspect the other coach's plan. */
export function timeoutHuddle(s: HoopsSnapshot, history: readonly HoopsEvent[], side: Side, play: PlayId | null, reduced: boolean): Huddle | null {
  if (s.phase !== 'timeout' || s.clock.running || s.finished || s.exhibition) return null;
  const incoming = new Set<number>();
  let whistle: HoopsEvent | undefined;
  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i]!;
    if (e.tick > s.tick) continue;
    if (e.kind === 'timeout') {
      whistle = e;
      break;
    }
    if (e.kind === 'substitution' && e.side === side && e.man !== undefined) incoming.add(e.man);
  }
  if (!whistle) return null;
  const age = (s.tick - whistle.tick) * TICK_S;
  if (age >= 3.6) return null;
  const seconds = reduced ? 1.4 : age;
  const five: Listener[] = [];
  for (const p of s.players) {
    if (p.side !== side) continue;
    // The match may have refused a pick since the request. Use only
    // accepted changes still at the table, then their actual occupants.
    const change = s.changes.find(c => c.player === p.id);
    const m = s.men[change?.on ?? p.man];
    if (!m || m.side !== side || m.out || m.hurt || five.some(f => f.id === m.id)) return null;
    five.push(gather(p.slot, m.id, !!change || incoming.has(m.id), p.slot < 2 && m.legs < ANIM.tired, seconds));
  }
  if (five.length !== 5) return null;
  const ours = whistle.side === side;
  const action = ours && play ? PLAYS[play].name : null;
  return { ours, five, action, point: !!action && seconds >= 1.1 && seconds < 2.6 };
}

export interface HuddleSource {
  play: PlayId | null;
  /** Club matches use the actual cast and coach from the court. The lab builds both from its sheets. */
  men?: readonly Hooper[];
  venue?: Venue;
}

export const HUDDLE_SIZE = { w: 288, h: 122 };
const { w: WIDTH, h: HEIGHT } = HUDDLE_SIZE;

// A small cutaway of the sideline. Keep the wood, bench and drinks
// together across poses. Only a called player gets up from a chair.
function sideline(side: Side): PixelBuffer {
  const b = new PixelBuffer(WIDTH, HEIGHT);
  const { r, l, f, oval } = tools(b);
  const { jersey, trim } = KIT_BASE[side];
  const cloth = mix(jersey, 0x141a36, 0.58);
  for (let row = 0; row < 9; row++) {
    const y = 64 + 7 * row;
    const x = 5 + Math.abs(6 - row) * 4;
    const wood = mix(0x704441, 0xcc975e, (row * 5 % 7) / 20 + 0.18);
    r(0x392736, x, y, WIDTH - 2 * x, 7);
    r(wood, x, y, WIDTH - 2 * x, 6);
    for (let i = x + 12 + (row * 31 % 60); i < WIDTH - x; i += 88) r(0x694040, i, y, 1, 6);
  }
  r(0xf3cf99, 6, 106, WIDTH - 12, 2);
  r(cloth, 8, 109, WIDTH - 16, 4);
  // Segmented seat cushions, a towel over the rail and a pair of bottles.
  for (let x = 33; x < 255; x += 37) {
    r(INK, x, 44, 35, 25);
    r(cloth, x + 1, 45, 33, 19);
    r(mix(trim, cloth, 0.6), x + 1, 45, 33, 2);
    r(INK, x - 2, 65, 39, 6);
    r(cloth, x - 1, 65, 37, 3);
    for (const leg of [x + 2, x + 29]) l(INK, leg, 71, leg - 3, 79, leg + 1, 79);
  }
  f(0xd0dbdf, 220, 43, 234, 43, 238, 61, 221, 61);
  r(CHALK, 222, 43, 8, 17);
  r(jersey, 221, 56, 16, 2);
  for (const x of [94, 104]) {
    r(0x193455, x, 53, 8, 15);
    r(0x48bfc3, x + 1, 54, 6, 12);
    r(CHALK, x + 2, 55, 1, 8);
    r(0xec6d32, x + 1, 51, 6, 3);
  }
  oval(0x493039, 116, 115, 23, 5);
  return b;
}

export class HuddleArt {
  private readonly coach;
  private readonly floor;
  private readonly frames = new HooperFrames({ frames: 64, heads: 12, bytes: 256 * 1024 });
  private readonly player = new PixelBuffer(FRAME_W, FRAME_H);
  private readonly strip = new PixelBuffer(WIDTH, HEIGHT);
  private last = '';

  constructor(side: Side, private readonly men: readonly Hooper[], venue: Venue) {
    this.coach = paintHuddleCoach(side, venue);
    this.floor = sideline(side);
  }

  /** Null if the canvas already shows this pose, including the reduced-motion still. */
  paint({ five, point }: Huddle): PixelBuffer | null {
    const key = JSON.stringify([five, point]);
    if (this.last === key) return null;
    this.last = key;
    const b = this.strip;
    b.data.set(this.floor.data);
    const { oval, r, l } = tools(b);
    for (const [i, m] of five.entries()) {
      if (m.joining) {
        const [x, y] = SPOTS[i]!;
        const seat = x + (m.picture.left ? 20 : -20);
        for (const k of [seat - 10, seat + 10]) l(INK, k, y - 19, k - 3, y - 4, k, y - 4);
        r(INK, seat - 13, y - 23, 26, 6);
        r(0x446083, seat - 12, y - 22, 24, 3);
      }
      oval(0x4f3034, m.x, m.y, 21, 5);
      oval(INK, m.x, m.y, 14, 3);
    }
    const draw = (f: Listener) => {
      this.frames.read(this.men[f.id]!, f.picture, this.player);
      b.blit(this.player, f.x - ORIGIN_X, f.y - ORIGIN_Y);
    };
    draw(five[4]!);
    draw(five[2]!);
    draw(five[3]!);
    b.blit(point ? this.coach.point : this.coach.hold, 80, 41);
    draw(five[0]!);
    draw(five[1]!);
    return b;
  }
}

export class TimeoutHuddle {
  private readonly canvas = el('canvas', { attrs: { width: String(WIDTH), height: String(HEIGHT) } });
  private readonly caption = el('span');
  private readonly root = el('div', { class: 'cs-huddle', attrs: { 'data-timeout-huddle': '', role: 'img' } }, this.canvas, this.caption);
  private readonly reduced = calmDevice();
  private last: HoopsSnapshot | null = null;
  private art?: HuddleArt;
  private image?: ImageData;

  constructor(private readonly side: Side, private readonly source: () => HuddleSource) {
    this.root.hidden = true;
    mount(this.root);
  }

  place({ court }: HoopsLayout): void {
    const { x, y, w, h } = court;
    const s = this.root.style;
    s.left = x + 'px';
    s.width = w + 'px';
    s.top = (y + h - TICKER_H) + 'px';
    const size = Math.max(0, Math.min(w - 12, 420, ((h - TICKER_H) * 0.6 - 26) * WIDTH / HEIGHT));
    s.visibility = size < 220 ? 'hidden' : 'visible';
    this.canvas.style.width = size + 'px';
  }

  sync(s: HoopsSnapshot, history: readonly HoopsEvent[]): void {
    if (s === this.last) return;
    this.last = s;
    if (s.phase !== 'timeout') {
      if (!this.root.hidden) this.root.hidden = true;
      return;
    }
    const src = this.source();
    const huddle = timeoutHuddle(s, history, this.side, src.play, this.reduced);
    if (!huddle) {
      if (!this.root.hidden) this.root.hidden = true;
      return;
    }
    this.art ??= new HuddleArt(this.side, src.men ?? hooperMen(s.men), src.venue ?? HOUSE);
    const { five, action, ours } = huddle;
    const on = five.filter(f => f.joining).map(f => '#' + s.men[f.id]!.num);
    const caption = [ours ? 'Your timeout' : 'Their timeout', ours ? action : 'Your five', on.length ? on.join(' ') + ' on' : null].filter(Boolean).join('  ·  ');
    const label = caption + '. Back on court with ' + five.map(f => '#' + s.men[f.id]!.num + ' ' + s.men[f.id]!.name).join(', ');
    if (this.root.getAttribute('aria-label') !== label) {
      this.caption.textContent = caption;
      this.root.setAttribute('aria-label', label);
    }
    const frame = this.art.paint(huddle);
    if (frame) {
      this.image ??= new ImageData(WIDTH, HEIGHT);
      this.image.data.set(frame.data);
      this.canvas.getContext('2d')?.putImageData(this.image, 0, 0);
    }
    if (this.root.hidden) this.root.hidden = false;
  }

  destroy(): void {
    this.root.remove();
  }
}
