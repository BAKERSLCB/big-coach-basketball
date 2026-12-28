// A timeout is a request first. Only the actual whistle names the five who will restart.
import { describe, expect, it } from 'vitest';
import { Runner } from '../../../src/match/core/engine';
import { COACH, type CallInput } from '../../../src/match/hoops/calls';
import type { Side } from '../../../src/match/hoops/court';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { labSides } from '../../../src/match/hoops/sheets';
import { hoopsFactory, type HoopsSim } from '../../../src/match/hoops/sim';
import { paintCoach, paintHuddleCoach } from '../../../src/match/hoops/view/art/coach';
import { HOUSE } from '../../../src/match/hoops/view/art/hall';
import { ORIGIN_X, ORIGIN_Y, paintHooper } from '../../../src/match/hoops/view/art/hooper/body';
import { hooperMen } from '../../../src/match/hoops/view/art/hooper/cast';
import { KIT_BASE } from '../../../src/match/hoops/view/art/look';
import { HUDDLE_SIZE, HuddleArt, timeoutHuddle } from '../../../src/match/hoops/view/huddle';

function game(calls: CallInput[], timeouts = COACH.timeouts) {
  const { home, away } = labSides('red', 'blue');
  const players = home.players.map((p, i) => i ? p : { ...p, legs: 52 });
  return new Runner(hoopsFactory({ ...home, players, calls: { ...COACH, timeouts } }, { ...away, calls: COACH }, calls), 7);
}
const picture = (r: ReturnType<typeof game>, side: Side = 'home', calm = false) =>
  timeoutHuddle(r.cur, r.history, side, (r.current as HoopsSim).state.asked[side], calm);

describe('the timeout huddle', () => {
  it('ignores a request, a live call, a quarter break and any whistle it cannot verify', () => {
    const r = game([{ tick: 0, side: 'home', call: 'timeout', play: 'feed' }]);
    r.step();
    expect(r.cur.calls.home?.asked).toBeTruthy();
    expect(picture(r)).toBeNull();
    r.skipUntil(s => s.phase === 'timeout');
    expect(timeoutHuddle(r.cur, [], 'home', null, false)).toBeNull();
    r.skipUntil(s => s.phase === 'inbound');
    expect(picture(r)).toBeNull();
    r.skipUntil(s => s.phase === 'interval');
    expect(picture(r)).toBeNull();
    const calls: CallInput[] = [{ tick: 0, side: 'home', call: 'timeout' }];
    const live = game(calls, 0);
    live.step();
    expect(live.cur.calls.home).toMatchObject({ timeouts: 0, asked: null });
    expect(picture(live)).toBeNull();
    live.skipUntil(s => s.clock.running && s.clock.game <= 8 && s.offence === 'home');
    calls.push({ tick: live.tick, side: 'home', call: 'hold' });
    live.step();
    expect(live.cur.calls.home?.active?.call).toBe('hold');
    expect(picture(live)).toBeNull();
  });

  it('takes a changed five from accepted moves through the handover and shows the same five at the inbound', () => {
    const r = game([{ tick: 0, side: 'home', call: 'timeout', five: [0, 6, 3, 2, 9], play: 'highscreen' }]);
    r.skipUntil(s => s.phase === 'timeout');
    const start = r.tick;
    const first = picture(r)!;
    expect(first.five.map(m => m.id)).toEqual([0, 6, 3, 2, 9]);
    expect(first.five.filter(m => m.joining).map(m => m.id)).toEqual([6, 9]);
    expect(first.five[1]?.picture.anim).toBe('seat');
    const still = picture(r, 'home', true)!;
    r.seek(start + 28);
    const gathered = picture(r)!;
    expect(gathered.five[1]?.picture.anim).toBe('idle');
    expect(gathered.five[0]?.picture.anim).toBe('spent');
    expect(gathered.five[0]?.x).toBeGreaterThan(first.five[0]!.x);
    expect(gathered.action).toBe('Up High');
    expect(gathered.point).toBe(true);
    expect(picture(r, 'home', true)).toEqual(still);
    expect(still.five[1]?.picture.anim).toBe('idle');
    r.seek(start + 71);
    expect(picture(r)).toBeTruthy();
    r.seek(start + 72);
    expect(r.cur.phase).toBe('timeout');
    expect(picture(r)).toBeNull();
    r.skipUntil(s => s.phase !== 'timeout');
    expect(r.cur.players.slice(0, 5).map(p => p.man)).toEqual(first.five.map(m => m.id));
    expect(picture(r)).toBeNull();
  });

  it('keeps the coach on our bench when they call it, without their hand signal or play', () => {
    const r = game([{ tick: 0, side: 'away', call: 'timeout', play: 'backdoor', five: [15, 16, 17, 18, 19] }]);
    r.skipUntil(s => s.phase === 'timeout');
    r.seek(r.tick + 28);
    const ours = picture(r)!;
    expect(ours.five.every(m => m.id < 10)).toBe(true);
    expect(ours).toMatchObject({ ours: false, action: null, point: false });
    expect(timeoutHuddle(r.cur, r.history, 'home', 'feed', false)).toEqual(ours);
    const away = picture(r, 'away')!;
    expect(away.five.map(m => m.id)).toEqual([15, 16, 17, 18, 19]);
    expect(away).toMatchObject({ ours: true, point: true });
  });

  it('never promotes a rejected pick or guesses when a restart place is unfilled', () => {
    const r = game([{ tick: 0, side: 'home', call: 'timeout', five: [5, 6, 7, 3, 4] }]);
    const st = (r.current as HoopsSim).state;
    st.men[5]!.hurt = true;
    st.men[6]!.fouls = HOOPS.foul.out;
    r.skipUntil(s => s.phase === 'timeout');
    const accepted = picture(r)!;
    expect(accepted.five.map(m => m.id)).toEqual([0, 1, 7, 3, 4]);
    expect(accepted).toMatchObject({ action: null, point: false });
    r.cur.men[7]!.hurt = true;
    expect(picture(r)).toBeNull();
  });

  it('takes the actual replacements for an injured starter and one who has fouled out', () => {
    const r = game([{ tick: 0, side: 'home', call: 'timeout' }]);
    const st = (r.current as HoopsSim).state;
    st.men[0]!.hurt = true;
    st.men[1]!.fouls = HOOPS.foul.out;
    r.skipUntil(s => s.phase === 'timeout');
    const ids = picture(r)!.five.map(m => m.id);
    expect(new Set(ids).size).toBe(5);
    expect(ids.every(id => id > 1 && !r.cur.men[id]!.out && !r.cur.men[id]!.hurt)).toBe(true);
    r.skipUntil(s => s.phase !== 'timeout');
    expect(r.cur.players.slice(0, 5).map(p => p.man)).toEqual(ids);
  });

  it('forgets the first change and play when the next timeout is theirs', () => {
    const r = game([
      { tick: 0, side: 'home', call: 'timeout', play: 'feed', five: [0, 6, 2, 3, 4] },
      { tick: 90, side: 'away', call: 'timeout', play: 'backdoor' },
    ]);
    r.skipUntil(s => s.phase === 'timeout');
    const first = picture(r)!;
    expect(first.action).toBe('Feed the Big Fella');
    expect(first.five[1]?.joining).toBe(true);
    r.skipUntil(s => s.events.some(e => e.kind === 'timeout' && e.side === 'away'));
    const second = picture(r)!;
    expect(second).toMatchObject({ ours: false, action: null, point: false });
    expect(second.five.find(f => f.id === 6)?.joining).toBe(false);
  });

  it('reconstructs the same picture on a seek and never changes a call, clock or event', () => {
    const calls: CallInput[] = [{ tick: 0, side: 'home', call: 'timeout', five: [5, 1, 2, 3, 4] }];
    const r = game(calls);
    r.skipUntil(s => s.phase === 'timeout');
    const at = r.tick + 20;
    r.seek(at);
    const frame = picture(r);
    expect(frame).toBeTruthy();
    const joined = game(calls);
    joined.skipUntil(s => s.tick === at);
    expect(picture(joined)).toEqual(frame);
    const before = structuredClone(r.cur);
    for (let i = 0; i < 3; i++) picture(r);
    expect(r.cur).toEqual(before);
    while (r.cur.phase === 'timeout') {
      r.step();
      picture(r);
    }
    joined.skipUntil(s => s.phase === 'inbound');
    expect(r.cur).toEqual(joined.cur);
    expect(r.history).toEqual(joined.history);
    expect(r.history.filter(e => e.kind === 'timeout')).toHaveLength(1);
  });
});

describe('the coach’s board', () => {
  it('keeps the bench coach’s face and kit while the marker comes up', () => {
    const venue = { ...HOUSE, coaches: { home: { key: 'shed', press: false }, away: { key: 'away', press: true } } };
    const { hold, point } = paintHuddleCoach('home', venue);
    const bench = paintCoach('home', venue).buf;
    const head = (p: typeof hold) => p.data.slice(0, 30 * p.w * 4);
    expect(head(hold)).toEqual(head(point));
    for (let y = 4; y < 22; y++) for (let x = 20; x < 48; x++) expect(hold.get(x, y)).toEqual(bench.get(x, y));
    expect(hold.data).not.toEqual(point.data);
    expect(hold.data).not.toEqual(paintHuddleCoach('away', venue).hold.data);
  });
});

it('keeps every player in frame from the first seat to the last breath, including a whole bench change', () => {
  const r = game([{ tick: 0, side: 'home', call: 'timeout', five: [5, 6, 7, 8, 9] }]);
  r.skipUntil(s => s.phase === 'timeout');
  const cast = hooperMen(r.cur.men);
  for (const h of cast) h.look = { ...h.look, head: 'flatTop', stature: 6, build: 'stocky' };
  for (let i = 0; i < 26; i++) {
    const huddle = picture(r)!;
    for (const f of huddle.five) {
      const sprite = paintHooper(cast[f.id]!, f.picture);
      let outside = 0;
      for (let i = 3; i < sprite.data.length; i += 4) {
        if (sprite.data[i]! < 10) continue;
        const x = f.x + Math.floor(i / 4) % sprite.w - ORIGIN_X, y = f.y + Math.floor(i / 4 / sprite.w) - ORIGIN_Y;
        if (x < 0 || x >= HUDDLE_SIZE.w || y < 0 || y >= HUDDLE_SIZE.h) outside++;
      }
      expect(outside, 'tick ' + r.tick + ', player ' + f.id).toBe(0);
    }
    r.step();
  }
});

it('paints the club kit on the sideline and keeps a still picture without repainting', () => {
  const r = game([{ tick: 0, side: 'home', call: 'timeout', play: 'feed' }]);
  r.skipUntil(s => s.phase === 'timeout');
  const art = new HuddleArt('home', hooperMen(r.cur.men), HOUSE);
  const held = picture(r, 'home', true)!;
  const strip = art.paint(held)!;
  expect(strip.get(142, 119).alpha).toBeGreaterThan(0);
  expect(strip.get(0, 0).alpha).toBe(0);
  const torso = held.five[3]!;
  let shirt = 0;
  for (let y = torso.y - 42; y < torso.y - 20; y++)
    for (let x = torso.x - 15; x < torso.x + 15; x++) if (strip.get(x, y).color === KIT_BASE.home.jersey) shirt++;
  expect(shirt).toBeGreaterThan(10);
  r.step();
  expect(art.paint(picture(r, 'home', true)!)).toBeNull();
  expect(art.paint(picture(r)!)).toBeTruthy();
});
