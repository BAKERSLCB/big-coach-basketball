import { afterEach, describe, expect, it, vi } from 'vitest';
import { COURTSIDE_SIGNS } from '../../../src/data/sponsors';
import { RIVAL_CLUB_IDS } from '../../../src/data/rivalClubs';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { courtToTexel, paintArena } from '../../../src/match/hoops/view/art/arena';
import { clubCrest, paintCrest, type CourtIdentity } from '../../../src/match/hoops/view/art/crest';
import { CHALK, dressSides } from '../../../src/match/hoops/view/art/look';
import { backPageEl } from '../../../src/match/hoops/view/backPage';
import { Scoreboard } from '../../../src/match/hoops/view/scoreboard';
import { CLUBS } from '../../../src/match/hoops/words/clubs';
import { stubDocument } from '../../ui/stubDom';

const colours = ['#3f3162', '#f9c342'] as const;
const home = clubCrest('player', 'Glass House Mountains Rebels', colours);
const away = clubCrest('blowflies', 'Burnie Blowflies', colours);
const titles = Array.from({ length: 14 }, (_, i) => ({ season: 14 - i, name: i < 12 ? 'Premier League' : 'Championship' }));
const identity: CourtIdentity = { home, away, titles };
const signs = Object.values(COURTSIDE_SIGNS).slice(0, 8);
const fingerprint = (id: string) => Buffer.from(paintCrest(clubCrest(id, 'Same name', colours)).data).toString('hex');
const levels = [0, 1, 2, 3] as const;

describe('home floor, score strip and paper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    dressSides();
  });

  it('gives all 24 clubs a different silhouette in the same inks, and a plain fallback', () => {
    const rivals = Object.values(RIVAL_CLUB_IDS);
    expect(new Set(rivals)).toEqual(new Set(CLUBS.map(c => c.id)));
    const ids = [...rivals, 'player', 'plain'];
    expect(new Set(ids.map(fingerprint))).toHaveLength(25);
    const silhouettes = ids.map(id => {
      const buf = paintCrest(clubCrest(id, id, colours));
      const inks = new Set<number>();
      for (let x = 0; x < buf.w; x++) for (let y = 0; y < buf.h; y++) inks.add(buf.get(x, y).color);
      expect(inks.has(home.jersey) && inks.has(home.trim), id).toBe(true);
      return buf.data.filter((_, i) => i % 4 === 3).join('');
    });
    expect(new Set(silhouettes)).toHaveLength(25);
    expect(fingerprint('unknown')).toBe(fingerprint('plain'));
    expect(clubCrest(undefined, 'Unknown').motif).toBe('plain');
    expect(clubCrest('unknown', 'Unknown', colours).motif).toBe('plain');
    expect(clubCrest('constructor', 'Unknown', colours).motif).toBe('plain');
    expect(clubCrest('player', 'Missing kit', ['bad', '#fff']).motif).toBe('plain');
  });

  it('paints each host at centre, leaving the centre circle intact at all four halls', () => {
    const { length, width, centreCircle } = HOOPS.court;
    for (const level of levels) {
      const ours = paintArena({ level, fill: 1, identity });
      const theirs = paintArena({ level, fill: 1, identity: { home: away, away: home, titles } });
      const mid = courtToTexel(ours.map, length / 2, width / 2);
      let changed = 0;
      for (let i = -16; i < 16; i++) for (let j = -8; j < 8; j++) {
        if (ours.buf.get(mid.i + i, mid.j + j).color !== theirs.buf.get(mid.i + i, mid.j + j).color) changed++;
      }
      expect(changed, String(level)).toBeGreaterThan(90);
      for (let k = 0; k < 16; k++) {
        const theta = k * Math.PI / 8;
        const { i, j } = courtToTexel(ours.map, length / 2 + centreCircle * Math.cos(theta), width / 2 + centreCircle * Math.sin(theta));
        expect([-1, 0, 1].some(dx => [-1, 0, 1].some(dy => ours.buf.get(i + dx, j + dy).color === CHALK))).toBe(true);
      }
    }
  });

  it('hangs real dated banners only, clear of every paid sign and the original sign', () => {
    for (const level of levels) {
      const pixels = (count: number, paid: readonly string[] = signs) =>
        paintArena({ level, fill: 1, signs: paid, identity: { ...identity, titles: titles.slice(0, count) } }).buf;
      const empty = pixels(0), one = pixels(1), full = pixels(14), noCopy = pixels(14, signs.map(() => ''));
      let first = 0, more = 0;
      for (let y = 0; y < full.h; y++) for (let x = 0; x < full.w; x++) {
        const a = empty.get(x, y).color, b = one.get(x, y).color, c = full.get(x, y).color;
        if (a !== b) first++;
        if (c !== b) more++;
        if (c !== a && (a === 0x9d3f2c || c !== noCopy.get(x, y).color)) throw Error('Covered lettering');
      }
      expect(first, String(level)).toBeGreaterThan(100);
      expect(more, String(level)).toBeGreaterThan(100);
    }
  });

  it('shows four dated wins and the number beyond them without filling the remaining wall', () => {
    const wall = (rows: CourtIdentity['titles']) =>
      Buffer.from(paintArena({ level: 3, fill: 1, identity: { home, away, titles: rows } }).buf.data);
    const all = wall(titles);
    const changed = (index: number) => wall(titles.map((t, i) => i === index ? { ...t, season: 100 } : t));
    expect(changed(0).equals(all)).toBe(false);
    expect(changed(3).equals(all)).toBe(false);
    expect(changed(4).equals(all)).toBe(true);
    expect(wall(titles.slice(0, -1)).equals(all)).toBe(false);
  });

  it('a neutral venue claims neither team, even if passed a previous home identity', () => {
    const mixed = { level: 3 as const, fill: 1, neutral: true as const };
    const noHost = Buffer.from(paintArena(mixed).buf.data);
    const ours = paintArena({ ...mixed, identity, cups: 1 });
    const same = paintArena({ level: 3, fill: 1, identity: { ...identity, neutral: true } });
    expect(Buffer.from(ours.buf.data).equals(noHost)).toBe(true);
    expect(Buffer.from(same.buf.data).equals(noHost)).toBe(true);
  });

  it('prints both current names, matching motifs, and all dates in folded detail', () => {
    stubDocument();
    const board = new Scoreboard(identity);
    const page = backPageEl({ headline: 'Level', story: ['What a finish.'] }, identity);
    for (const parent of [document.body, page]) {
      const badges = Array.from(parent.querySelectorAll('[data-crest]'));
      expect(badges.map(el => el.getAttribute('data-crest'))).toEqual(['player', 'blowflies']);
      expect(badges[0]!.getAttribute('aria-label')).toContain(home.name);
      expect(badges[1]!.getAttribute('aria-label')).toContain(away.name);
    }
    const archive = page.querySelector('details')!;
    expect(archive.hasAttribute('open')).toBe(false);
    expect(archive.textContent).toContain('Season 14 · Premier League');
    expect(archive.textContent).toContain('Season 1 · Championship');
    expect(backPageEl({ headline: 'A draw', story: [] }, { ...identity, titles: [] }).querySelector('details')).toBeNull();
    const neutral = backPageEl({ headline: 'Final', story: [] }, { ...identity, neutral: true });
    expect(neutral.querySelector('details')).toBeNull();
    expect(neutral.querySelector('[data-crest]')!.getAttribute('aria-label')).toBe(`${home.name} crest`);
    board.destroy();
  });
});
