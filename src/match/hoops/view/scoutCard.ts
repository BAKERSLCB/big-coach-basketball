// src/match/hoops/view/scoutCard.ts — the scout report before the tip (insight/scout.ts), in
// words, on a card over the court window. It is there while the match waits at the tip and
// gone once it is played, stepped, sought into or skipped. The words come from a pure
// model, so they are tested without a browser. The home side is the coach's.
import { button, el, mount } from '../../../ui/dom';
import type { AreaKey, HeightGap, ScoutReport } from '../insight/scout';
import type { HoopsPlayerSheet, Position } from '../sheets';
import { DEFENCE_NAMES, OFFENCE_NAMES, type Offence } from '../tactics';
import type { StartingFive } from './startingFive';
import { TOUCH_PX, type HoopsLayout } from './layout';

export interface ScoutLine {
  label: string;
  /** Who or what, with its numbers. */
  fact: string;
  /** What to make of it. */
  so: string;
}

export const POS: Readonly<Record<Position, string>> = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'centre' };
const AREA: Readonly<Record<AreaKey, { name: string; ours: string; theirs: string }>> = {
  speed: { name: 'Speed', ours: 'We should get past them a little more often', theirs: 'They will get past us a little more often. Get help to the ring' },
  inside: { name: 'Strength inside', ours: 'Good for the odd extra rebound', theirs: 'They will nick the odd extra rebound. Box out' },
};

/** What to make of each offence. */
const PLAN_SO: Readonly<Record<Offence, string>> = {
  inside: 'They want it near the ring. Crowd the paint',
  balanced: 'A bit of everything. No tricks, no clues',
  perimeter: 'They live on threes. Get out to the shooters',
  gun: 'They run off every miss. Get back',
  motion: 'They pass until someone nods off. Stay awake',
};

const who = (p: HoopsPlayerSheet): string => `#${p.num} ${p.name}`;

function heightLine(g: HeightGap): ScoutLine {
  const [tall, short] = g.taller === 'us' ? [g.us, g.them] : [g.them, g.us];
  return { label: g.taller === 'us' ? 'Our height' : 'Their height', fact: `${who(tall)}, ${POS[tall.pos]}: ${tall.heightCm} cm v ${short.heightCm} cm (+${g.cm})`, so: g.taller === 'us' ? 'Good for the odd extra basket or rebound' : 'He will nick the odd extra basket or rebound' };
}

export const scoutLines = (r: ScoutReport): ScoutLine[] => [...filmLines(r), ...matchupLines(r)];

/** What a side can see for itself: height, speed and strength. */
export function matchupLines(r: ScoutReport): ScoutLine[] {
  const area = (side: 'ours' | 'theirs', label: string): ScoutLine[] => {
    const e = r[side];
    return e ? [{ label, fact: `${AREA[e.key].name}: ${Math.round(e.us)} v ${Math.round(e.them)}`, so: AREA[e.key][side] }] : [];
  };
  const areas = [...area('ours', 'We are better at'), ...area('theirs', 'They are better at')];
  return [
    r.height ? heightLine(r.height) : { label: 'Height', fact: 'Nobody has much on his opposite number', so: 'No free lunches up there' },
    ...(areas.length ? areas : [{ label: 'The rest', fact: 'Little in it for speed or strength', so: 'Could go either way' }]),
  ];
}

/** What the Film Room shows: who scores, how they play and what they do when behind. */
export function filmLines(r: ScoutReport): ScoutLine[] {
  return [
    ...(r.scorer ? [{ label: 'Main man', fact: `${who(r.scorer)}, ${POS[r.scorer.pos]}: Shooting ${r.scorer.stats.shooting}`, so: 'Has the ball most and scores more. Make him work' }] : []),
    ...(r.shooter ? [{ label: 'Stay close to', fact: `${who(r.shooter)}, ${POS[r.shooter.pos]}: Shooting ${r.shooter.stats.shooting}`, so: 'Leave him open and you will hear about it' }] : []),
    ...(r.plan ? [{ label: 'How they play', fact: `${OFFENCE_NAMES[r.plan.offence]} with the ball, ${DEFENCE_NAMES[r.plan.defence]} without it`, so: PLAN_SO[r.plan.offence] }] : []),
    ...(r.turns ? [{ label: `Down ${r.turns.by} or more at a break`, fact: `${OFFENCE_NAMES[r.turns.offence]} with the ball, ${DEFENCE_NAMES[r.turns.defence]} without it`, so: 'That is what is coming if you get well ahead' }] : []),
    ...(r.behind ? [{ label: 'Late, when they are behind', fact: `Threes in the last ${r.behind.threeFrom} seconds, fouls in the last ${r.behind.foulFrom}`, so: `Guard the line, and get the ball to ${who(r.behind.atLine)}: your best at the free-throw line` }] : []),
  ];
}

const STYLE_ID = 'hoops-scout-styles';

export class ScoutCard {
  private readonly root = el('div', { class: 'ht-card', attrs: { role: 'dialog', 'aria-label': 'Scout report' } });
  private readonly go: HTMLButtonElement;
  private readonly skip = button('Skip', () => {
    this.closed = true;
    this.root.hidden = true;
    this.removeFive();
  }, { class: 'hl-btn' });
  private closed = false;
  private five?: StartingFive;
  private bill?: HTMLElement;

  /** `match` is false for the dunk reel, which has no tip to wait for. */
  constructor(them: string, report: ScoutReport, tipOff: () => void, match = true) {
    ensureStyles();
    this.closed = !match;
    this.root.hidden = true;
    this.go = button('Tip off', tipOff, { class: 'hl-btn' });
    this.go.setAttribute('data-tip-off', '');
    this.root.append(
      el('div', { class: 'ht-title', text: `Scout report: ${them}` }),
      ...scoutLines(report).map((l) => el('div', { class: 'ht-line' }, el('span', { class: 'ht-label', text: l.label }), ' ', el('b', { text: l.fact }), el('span', { class: 'ht-so', text: l.so }))),
      el('div', { class: 'ht-buttons' }, this.go, this.skip),
    );
    mount(this.root);
  }

  /** Which match it is, at the top: a line for a round, a gold strip for one with a title on it. */
  occasion(o: { when: string; what: string; final: boolean }): void {
    this.bill = el('div', { class: 'ht-bill', attrs: { 'data-occasion': o.final ? 'final' : 'round' } },
      ...(o.when ? [el('span', { text: o.when })] : []), el('b', { text: o.what }));
    this.root.prepend(this.bill);
  }

  /** The club adds its dressed starters once the court is ready. */
  introduce(five: StartingFive): void {
    this.five = five;
    this.root.classList.add('ht-teams');
    this.go.classList.add('nrl-btn-primary');
    this.skip.textContent = 'View court';
    // A round fits beside the club's name, so the report under it loses no room.
    if (this.bill?.getAttribute('data-occasion') === 'final') this.bill.after(five.root);
    else {
      this.root.prepend(five.root);
      if (this.bill) five.name(this.bill);
    }
  }

  /** What he can still change before the tip, beside the buttons. */
  plan(tiles: HTMLElement): void {
    this.go.parentElement!.prepend(tiles);
    this.root.classList.add('ht-wide');
  }

  private removeFive(): void {
    this.five?.root.remove();
    delete this.five;
  }

  /** It is on screen. */
  get up(): boolean {
    return !this.root.hidden;
  }

  /** What its button says it does. */
  label(go: string): void {
    if (this.go.textContent !== go) this.go.textContent = go;
  }

  /** Over the court window, never past its edges. */
  place(l: HoopsLayout): void {
    const s = this.root.style;
    const w = Math.min(l.court.w - 12, l.full ? 640 : 440);
    s.left = `${l.court.x + (l.court.w - w) / 2}px`;
    s.top = `${l.court.y + 4}px`;
    s.width = `${w}px`;
    s.maxHeight = `${l.court.h - 8}px`;
    s.fontSize = `${l.panelPx}px`;
  }

  sync(r: { tick: number; playing: boolean }): void {
    if (r.playing) this.closed = true;
    const hidden = this.closed || r.tick > 0;
    if (hidden !== this.root.hidden) this.root.hidden = hidden;
    if (!this.five) return;
    if (hidden) this.removeFive();
    else this.five.sync();
  }

  destroy(): void {
    this.root.remove();
  }
}

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.ht-card {
  position: fixed; box-sizing: border-box; z-index: 32; pointer-events: auto; overflow-y: auto; overscroll-behavior: contain;
  padding: 8px 12px; border-radius: 10px; background: rgba(13, 18, 34, 0.95); color: #fff; font-family: sans-serif; line-height: 1.3;
}
.ht-card[hidden] { display: none; }
.ht-title { font-size: 1.25em; font-weight: 700; text-align: center; }
.ht-bill { display: flex; justify-content: center; align-items: baseline; flex-wrap: wrap; gap: 0 8px; margin-bottom: 4px; font: 700 12px/1.25 var(--nrl-f-label); letter-spacing: 0.06em; text-transform: uppercase; color: #c9d1ea; }
.ht-bill b { color: #fff; }
.ht-bill[data-occasion='final'] { margin: -8px -12px 6px; padding: 4px 12px; font-size: 15px; background: #ffe14d; color: #0d1222; }
.ht-bill[data-occasion='final'] b { color: inherit; }
.ht-line { display: flex; flex-direction: column; margin-top: 4px; padding-top: 3px; border-top: 1px solid #26304f; }
.ht-label { color: #ffe14d; font-size: 0.93em; }
.ht-so { color: #c9d1ea; }
.ht-wide .ht-buttons > * { flex: 1 1 0; min-width: 0; }
.ht-buttons { display: flex; justify-content: center; gap: 8px; margin: 6px -12px -8px; padding: 4px 12px 8px; position: sticky; bottom: -8px; background: #0d1222; }
.ht-card .hl-btn { font: inherit; font-weight: 700; min-height: ${TOUCH_PX}px; min-width: ${TOUCH_PX}px; padding: 2px 14px; border-radius: 9px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }`;
  document.head.appendChild(style);
}
