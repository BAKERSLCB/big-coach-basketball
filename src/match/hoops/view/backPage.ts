// src/match/hoops/view/backPage.ts — a page of newsprint: the Monday back page as it is drawn
// on the lab's full-time card and in the club's match report. The words are words/report.ts's.
import { el } from '../../../ui/dom';
import type { CourtIdentity } from './art/crest';
import { crestEl } from './crestEl';

/** The report as it is read: a headline and a few sentences. */
export interface Printed {
  headline: string;
  story: readonly string[];
  /** The masthead, when it is not the back page. */
  mast?: string;
  /** Verified by the club at tip-off and matched against the final box. */
  firsts?: readonly string[];
}

export const backPageEl = (page: Printed, identity?: CourtIdentity): HTMLElement =>
  el(
    'article',
    { class: 'hr-page' },
    el('div', { class: 'hr-mast' },
      ...(identity ? [crestEl(identity, 'home')] : []),
      el('span', { text: page.mast ?? 'The Monday Back Page' }),
      ...(identity ? [crestEl(identity, 'away')] : [])),
    el('h3', { class: 'hr-head', text: page.headline }),
    ...(page.firsts?.length ? [el('aside', { class: 'hr-firsts' },
      el('strong', { text: page.firsts.length > 1 ? 'First career baskets' : 'First career basket' }),
      ...page.firsts.map(text => el('p', { text })),
    )] : []),
    ...page.story.map((text) => el('p', { text })),
    ...(identity?.titles.length && !identity.neutral ? [
      el('details', { class: 'hr-titles' },
        el('summary', { text: `${identity.home.name} · ${identity.titles.length} title${identity.titles.length === 1 ? '' : 's'}` }),
        el('ul', {}, ...identity.titles.map(t => el('li', { text: `Season ${t.season} · ${t.name}` })))),
    ] : []),
  );

export const BACK_PAGE_CSS = `
.hr-page { margin-top: 4px; padding: 8px 12px 10px; border-radius: 3px; background: #f3ead6; color: #1d1a22; }
.hr-mast { display: flex; align-items: center; justify-content: center; gap: 8px; padding-bottom: 3px; border-bottom: 3px double #1d1a22; font: 700 12px/1.3 Georgia, serif; text-align: center; }
.hr-mast .hoops-crest { width: 24px; height: 24px; image-rendering: pixelated; }
.hr-titles { font: 14px/1.4 Georgia, serif; overflow-wrap: anywhere; }
.hr-titles summary { box-sizing: border-box; min-height: 44px; padding: 12px 0; cursor: pointer; font-weight: bold; border-top: 1px solid #796951; }
.hr-titles ul { padding-left: 16px; margin: 0; line-height: 1.2; }
.hr-page .hr-head { margin: 6px 0 4px; color: #1d1a22; font: 900 25px/1.05 'Arial Black', Impact, sans-serif; letter-spacing: -0.02em; text-transform: uppercase; overflow-wrap: anywhere; }
.hr-page p { margin: 4px 0 0; font: 14px/1.4 Georgia, serif; }
.hr-page > p:nth-of-type(1) { font-weight: 700; }
.hr-firsts { margin: 6px 0; padding: 3px 0 5px 8px; border-left: 3px solid #8a2b14; overflow-wrap: anywhere; }
.hr-firsts strong { color: #8a2b14; font: 900 12px/1.3 'Arial Black', sans-serif; letter-spacing: .05em; text-transform: uppercase; }
.hr-firsts p { margin: 2px 0 0; }`;
