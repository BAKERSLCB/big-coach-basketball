// src/ui/screens/practice.ts — TRAINING ▸ Practice (#290, docs/specs/basketball-practice.md): how sharp the team
// is at every offence, defence and set play, and the one thing it works on each week. A tap is saved at once and
// stands until he changes it. The marked ones are in the game plan.
import { bus } from '../../core/events';
import { save } from '../../core/save';
import { getState } from '../../core/state';
import { shownSharp, sharpWord } from '../../data/practice';
import { DEFENCE_BLURB, DEFENCES, OFFENCE_BLURB, OFFENCES, PLAY_IDS, PLAYS, SHARPEST, type Practised } from '../../match/club/plans';
import { afterPractice, clubPlan, nextPractice, practiceGain, practiceOf, practisedName, setPractice, type PracticePick } from '../../systems/practice';
import { STAFF } from '../../systems/staff';
import { button, el, openScreen, screenHead } from '../dom';
import { trainingTabs } from '../dockTabs';

const GROUPS: readonly { name: string; ids: readonly Practised[] }[] = [
  { name: 'Offence', ids: OFFENCES }, { name: 'Defence', ids: DEFENCES }, { name: 'Set plays', ids: PLAY_IDS },
];
const LINES = { ...OFFENCE_BLURB, ...DEFENCE_BLURB, ...Object.fromEntries(PLAY_IDS.map((id) => [id, PLAYS[id].line])) } as Record<Practised, string>;

/** "46 · Getting there", or the word alone for something they have never run. */
export const sharpText = (sharp: number): string => (shownSharp(sharp) > 0 ? `${shownSharp(sharp)} · ${sharpWord(sharp)}` : sharpWord(sharp));

export function openPracticeScreen(): HTMLElement {
  ensurePracticeStyles();
  const pick = (to: PracticePick): void => {
    if (setPractice(to)) save(getState());
    else bus.emit('ui:notify', { text: 'Finish the match first. Then pick what they practise.', kind: 'info' });
  };
  const auto = button('Work through the game plan', () => pick('plan'), { class: 'nrl-practice-auto' });
  auto.setAttribute('data-practice', 'plan');
  const tiles = new Map<Practised, { b: HTMLButtonElement; name: HTMLElement; how: HTMLElement; fill: HTMLElement }>();
  const groups = GROUPS.map(({ name, ids }) => el('section', { class: 'nrl-practice-group', attrs: { 'aria-label': name } },
    el('h3', { class: 'nrl-practice-label', text: name }),
    el('div', { class: 'nrl-practice-tiles' }, ...ids.map((id) => {
      const b = button('', () => pick(id));
      const title = el('span', { class: 'nrl-practice-name' }), how = el('small'), fill = el('i');
      b.append(title, how, el('span', { class: 'nrl-practice-bar', attrs: { 'aria-hidden': 'true' } }, fill));
      b.setAttribute('data-practice', id);
      b.title = LINES[id];
      tiles.set(id, { b, name: title, how, fill });
      return b;
    }))));
  const week = el('p', { class: 'nrl-practice-week', attrs: { role: 'status', 'data-practice-week': '' } });
  const screen = el('div', { class: 'nrl-screen nrl-practice', attrs: { 'data-practice-screen': '' } },
    screenHead('', { lead: [trainingTabs('practice')] }),
    el('div', { class: 'nrl-practice-body' },
      el('div', { class: 'nrl-practice-top' }, auto, week), ...groups,
      el('p', { class: 'nrl-practice-note', text: 'One thing a week, free, before the match. A sharp offence gets better looks, a sharp defence gives up worse ones and a sharp set play makes a better shot. ★ is in your game plan. Your rivals practise too.' })));
  const render = (): void => {
    const s = getState();
    const { pick: picked, sharp } = practiceOf(s);
    const next = nextPractice(s);
    const plan = clubPlan(s);
    auto.setAttribute('aria-pressed', String(picked === 'plan'));
    for (const [id, t] of tiles) {
      const now = sharp[id] ?? 0;
      t.name.textContent = `${practisedName(id)}${plan.includes(id) ? ' ★' : ''}`;
      t.how.textContent = sharpText(now);
      t.fill.style.width = `${shownSharp(now) / SHARPEST * 100}%`;
      t.b.setAttribute('aria-pressed', String(picked === id));
      t.b.classList.toggle('nrl-practice-next', id === next);
    }
    const had = shownSharp(sharp[next] ?? 0), to = shownSharp(afterPractice(sharp, next, practiceGain(s))[next] ?? 0);
    const coach = s.staff.find((m) => m.role === 'practiceCoach');
    week.replaceChildren(el('b', { text: `Next up: ${practisedName(next)}, ` }),
      `${had === to ? `kept at ${to}` : `${had} to ${to}`}. Everything else fades a little. ${coach ? `${coach.name}, your ${STAFF.practiceCoach.title}, has them sharper a quarter faster. ` : ''}${picked === 'plan' ? 'They take whatever in the plan is least sharp.' : LINES[next]}`);
  };
  render();
  const off = bus.on('state:changed', () => { if (screen.isConnected) render(); });
  return openScreen(screen, off, 'practice');
}

const STYLE_ID = 'nrl-practice-styles';
function ensurePracticeStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.nrl-practice-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 8px; padding: 4px 4px 8px; }
.nrl-practice-top { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.nrl-practice-week { flex: 1 1 240px; margin: 0; font-size: 0.875rem; color: var(--nrl-text); }
.nrl-practice-group { display: flex; flex-direction: column; gap: 4px; flex: 0 0 auto; }
.nrl-practice-label { margin: 0; font-family: var(--nrl-f-num); font-size: 0.6875rem; font-weight: 400; letter-spacing: 0.1em; text-transform: uppercase; color: var(--nrl-muted); }
.nrl-practice-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 120px), 1fr)); gap: 6px; }
.nrl-practice .nrl-practice-tiles > .nrl-btn { display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 2px; min-width: 0; min-height: 56px; padding: 6px 8px; text-align: left; text-transform: none; letter-spacing: 0.02em; line-height: 1.15; }
.nrl-practice-name { font-size: 0.875rem; overflow-wrap: anywhere; }
.nrl-practice-tiles small { font-size: 0.75rem; font-weight: 400; letter-spacing: 0; font-family: var(--nrl-f-body); font-variant-numeric: tabular-nums; opacity: 0.85; }
.nrl-practice-bar { height: 4px; border-radius: 2px; background: color-mix(in srgb, currentColor 22%, transparent); overflow: hidden; }
.nrl-practice-bar > i { display: block; height: 100%; background: currentColor; }
.nrl-practice .nrl-btn.nrl-practice-next { box-shadow: inset 0 0 0 2px var(--nrl-accent); }
.nrl-practice .nrl-btn[aria-pressed='true'] { background: var(--nrl-accent); color: var(--nrl-on-accent); }
.nrl-practice .nrl-practice-auto { min-height: 44px; }
.nrl-practice-note { margin: 0; font-size: 0.75rem; color: var(--nrl-text-2); }
`;
  document.head.appendChild(style);
}
