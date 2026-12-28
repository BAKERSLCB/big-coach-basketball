// #226. Run from the built after checkout, with BEFORE and AFTER pointing at the two dist directories.
// Only a new synthetic club is used. Output contains pictures, timing data and outcome digests, never a save.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const load = file => import(pathToFileURL(path.resolve(file)));
const { chromium, webkit } = await load('node_modules/playwright-core/index.mjs');
const { startPreview } = await load('scripts/lib/previewServer.mjs');
const out = path.resolve(process.env.PROOF_OUT ?? '../results');
const builds = { before: process.env.BEFORE ?? '../before/dist', after: process.env.AFTER ?? 'dist' };
const port = Number(process.env.PROOF_PORT ?? 52816);
const fixedTime = 1798436750619;
const urls = {}, servers = [];
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const save = (name, data) => fs.writeFile(path.join(out, name), JSON.stringify(data, null, 2) + '\n');
const tap = (p, selector) => p.locator(selector).first().tap();
const ready = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
const options = (width, height, calm) => ({
  viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  reducedMotion: calm ? 'reduce' : 'no-preference', serviceWorkers: 'block',
});
const shot = (p, file) => p.screenshot({ path: path.join(out, file + '.png') });
const output = { fixedTime, versions: {}, pairs: [], checks: [], clips: [] };
const timelines = {};
await fs.mkdir(out, { recursive: true });

async function newClub(browser) {
  const page = await browser.newPage(options(844, 390, false));
  try {
    // Date.now seeds the new career. Subsequent pages use normal playback clocks.
    await page.clock.setFixedTime(new Date(fixedTime));
    await page.goto(urls.before);
    await tap(page, '[data-nrl-next]');
    await tap(page, '[data-nrl-start]');
    await page.locator('[data-expansion-work]').waitFor();
    const state = await page.evaluate(() => window.__nrlState());
    assert.equal(state.week, 1);
    state.settings.muted = true;
    return state;
  } finally { await page.close(); }
}

// Drive the tutorial's actual highlighted Play Week control after any layout resets.
async function start(p, measure) {
  const point = await (await p.waitForFunction(() => {
    const rect = document.querySelector('.nrl-tutorial:not([hidden]) .nrl-tutorial-cutout')?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    if (document.elementFromPoint(x, y)?.closest('[data-hud="advance"]')) return { x, y };
  })).jsonValue();
  if (measure) await p.evaluate(() => {
    const frames = [], marks = [];
    const sample = () => {
      const card = document.querySelector('.ht-card:not([hidden])');
      if (card) {
        const now = performance.now();
        frames.push(now);
        const active = [...card.querySelectorAll('.hf-man')].flatMap((node, index) => node.hasAttribute('data-called') ? [index] : []);
        const slot = active.length > 1 ? -2 : (active[0] ?? -1);
        if (marks.at(-1)?.slot !== slot) marks.push({ slot, ms: Math.round(now - frames[0]) });
        if (now - frames[0] >= 3180) {
          const d = frames.slice(1).map((time, i) => time - frames[i]).sort((a, b) => a - b);
          const pct = q => +d[Math.floor((d.length - 1) * q)].toFixed(1);
          window.fiveSample = { marks, intervals: d.length, median: pct(.5), p95: pct(.95), p99: pct(.99), max: pct(1) };
          return;
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await p.touchscreen.tap(point.x, point.y);
  await p.locator('.ht-card:not([hidden]) [data-tip-off]').waitFor();
  assert.equal(await p.locator('.ht-card').count(), 1);
  assert.equal(await p.locator('[data-match-hint]:visible, .nrl-tutorial:not([hidden]):visible').count(), 0);
}

// Resolve the actual rival guard from the untouched first fixture. Reassign any prior owner
// of 42 in the same club, allowing exactly one player with that shirt on each team.
function changedSheet(original, first, emergency) {
  const state = structuredClone(original);
  const { starters } = state.lineup;
  const mine = state.league.clubs.find(c => c.id === state.clubId);
  const rival = state.league.clubs.find(c => c.id === first.rival);
  const shirt = (squad, id) => {
    const player = squad.find(p => p.id === id);
    const old = squad.find(p => p.shirt === 42);
    if (old && old !== player) old.shirt = player.shirt;
    player.shirt = 42;
    return player;
  };
  rival.colors = [...mine.colors];
  shirt(rival.squad, first.theirs[0].id);
  [starters[0], starters[3]] = [starters[3], starters[0]];
  assert.notEqual(starters[0], state.lineup.captain);
  state.lineup.captain = starters[0];
  const captain = shirt(state.squad, starters[0]);
  assert.equal(captain.position, 'PF');
  captain.name = 'Teo McVeryLong-Surname';
  for (const player of state.squad) {
    if (player.id === starters[1] || (emergency && !starters.includes(player.id))) player.injuredWeeks = 3;
  }
  return state;
}

async function inspect(page, visible, own = true) {
  const info = await page.evaluate(own => {
    const scene = window.__nrlGame.scene.getScene('Match');
    const { runner, match, sides, stage } = scene;
    const mine = match.live.planSide, rival = mine === 'home' ? 'away' : 'home';
    const side = own ? mine : rival;
    const positions = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'centre' };
    const players = team => runner.cur.players.filter(p => p.side === team).map(p => {
      const who = runner.cur.men[p.man], art = stage.men[p.man], entry = sides.men[p.man].entry;
      const full = entry?.name ?? who.name;
      const captain = !!entry?.id && match[team].captain === entry.id;
      const label = '#' + who.num + ' ' + full + ', ' + positions[p.pos] + (captain ? ', captain' : '');
      return { id: entry?.id, slot: p.slot, man: p.man, pos: p.pos, name: who.name, shirt: who.num,
        number: art.number, jersey: art.strip.kit.jersey, captain, label };
    });
    const card = document.querySelector('.ht-card:not([hidden])');
    const row = card.querySelector('.hf-row');
    const layout = [...card.querySelectorAll('button')].map(b => {
      const box = b.getBoundingClientRect();
      return { name: b.innerText, width: box.width, height: box.height,
        reachable: b.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) };
    });
    const units = [...card.querySelectorAll('.hf-man')].map(el => {
      const canvas = el.querySelector('canvas'), pose = el.querySelector('.hf-pose').getBoundingClientRect();
      const face = document.elementFromPoint(pose.x + pose.width / 2, pose.y + pose.height * .3);
      const box = canvas.getBoundingClientRect();
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let opaque = 0, clipped = 0;
      for (let y = 0; y < canvas.height; ++y) for (let x = 0; x < canvas.width; ++x) {
        if (pixels[4 * (y * canvas.width + x) + 3] <= 100) continue;
        const px = box.x + (x + .5) * box.width / canvas.width;
        const py = box.y + (y + .5) * box.height / canvas.height;
        ++opaque;
        if (px < pose.left || px > pose.right || py < pose.top || py > pose.bottom) ++clipped;
      }
      const name = el.querySelector('bdi'), shirt = el.querySelector('.hf-shirt');
      return { label: el.getAttribute('aria-label'), name: name.textContent, number: shirt.querySelector('b').textContent,
        pos: shirt.childNodes[1]?.textContent, captain: !!shirt.querySelector('.hf-captain'),
        faceClear: el.contains(face), fits: [el, name, shirt].every(e => e.scrollWidth <= e.clientWidth + 1), opaque, clipped };
    });
    return { opening: { seed: match.live.seed, side: mine, rival: match[rival].clubId, ours: players(mine), theirs: players(rival) },
      tick: runner.tick, layout, units, side, heading: row?.getAttribute('aria-label'), team: match[side].name,
      width: card.clientWidth, contentWidth: card.scrollWidth, report: card.querySelectorAll('.ht-line').length,
      change: card.querySelector('.hf-change:not([hidden])')?.innerText };
  }, own);
  assert.equal(info.tick, 0);
  assert.equal(info.width, info.contentWidth);
  assert.ok(info.report > 0);
  assert.ok(info.layout.every(b => b.reachable && b.height >= 44 && b.width >= 44), JSON.stringify(info.layout));
  for (const five of [info.opening.ours, info.opening.theirs]) {
    assert.equal(five.length, 5);
    assert.ok(five.every((person, i) => person.slot === i && person.number === person.shirt));
  }
  assert.equal(info.units.length, visible ? 5 : 0);
  if (visible) {
    assert.equal(info.heading, info.team + ', ' + info.side + ' starters');
    const starters = own ? info.opening.ours : info.opening.theirs;
    for (const [i, unit] of info.units.entries()) {
      const expected = starters[i];
      assert.equal(unit.name, expected.name);
      assert.equal(unit.number, '#' + expected.shirt);
      assert.equal(unit.pos, expected.pos);
      assert.equal(unit.captain, expected.captain);
      assert.equal(unit.label, expected.label);
      assert.ok(unit.faceClear && unit.fits && unit.opaque > 0 && !unit.clipped, JSON.stringify(unit));
    }
    const aria = await page.locator('[data-starting-five]').ariaSnapshot();
    for (const person of starters) assert.ok(aria.includes(person.label), person.label);
  }
  return info;
}

async function swap(p) {
  await tap(p, '[data-switch-five]');
  // The standard game press briefly shrinks its button. Check the target once released.
  await p.waitForFunction(() => {
    const b = document.querySelector('[data-switch-five]');
    return !b.matches(':active') && b.getBoundingClientRect().height >= b.offsetHeight;
  });
  await ready(p);
}

async function toCourt(p, selector = '[data-tip-off]') {
  const at = Date.now();
  await tap(p, selector);
  await p.locator('.ht-card').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.__nrlGame.scene.getScene('Match').runner.tick > 0);
  assert.equal(await p.locator('[data-starting-five]').count(), 0);
  return Date.now() - at;
}

async function restore(p, live) {
  const tick = await p.evaluate(() => window.__nrlGame.scene.getScene('Match').runner.tick);
  assert.equal(tick > 0, live);
  await tap(p, '[data-match-exit]');
  await p.locator('[data-match-panel]').waitFor({ state: 'detached' });
  await p.reload();
  await tap(p, '[data-nrl-continue-1]');
  await p.locator('[data-match-panel]').waitFor();
  await ready(p);
  const resumed = await p.evaluate(() => {
    const s = window.__nrlGame.scene.getScene('Match');
    return { tick: s.runner.tick, saved: s.match.live.resumeAt ?? 0, seed: s.match.live.seed };
  });
  assert.ok(resumed.saved >= tick && resumed.tick >= resumed.saved);
  assert.equal(await p.locator('[data-starting-five]').count(), 0);
  assert.equal(await p.locator('.ht-card:not([hidden])').count(), live ? 0 : 1);
  return { beforeExit: tick, ...resumed };
}

async function settle(p, mode) {
  if (mode === 'result') await tap(p, '[data-tip-off]');
  else {
    await tap(p, '[data-watch="result"]');
    await tap(p, '[data-watch="result"]');
  }
  await p.locator('[data-back-to-club]').first().waitFor({ timeout: 90000 });
  await p.waitForFunction(() => window.__nrlState().week === 2);
  assert.equal(await p.locator('[data-starting-five]').count(), 0);
  const data = await p.evaluate(() => {
    const { runner } = window.__nrlGame.scene.getScene('Match');
    const { season, week, money, rngSeed, reputation, matchIncome, competitionRewards, squad, league,
      competitions, clubLoop, miniMissions, history } = window.__nrlState();
    return { score: runner.cur.score, tick: runner.tick, events: runner.history,
      career: { season, week, money, rngSeed, reputation, matchIncome, competitionRewards, squad, league,
        competitions, clubLoop, miniMissions, history } };
  });
  const { score, tick, events, career } = data;
  const firstSub = events.find(e => e.kind === 'substitution');
  // Retain a portable event timeline once per fixture, excluding all browser/session data.
  const hash = digest(events);
  const fixture = ['injury', 'emergency'].includes(mode) ? mode : 'opening';
  timelines[fixture] ??= {
    hash, score, events: events.map(({ tick, kind, side, player, man, off, to, points, quarter }) =>
      ({ tick, kind, side, player, man, off, to, points, quarter })),
  };
  assert.equal(timelines[fixture].hash, hash);
  return { score, tick, count: events.length, events: hash, week: career.week, rng: career.rngSeed,
    money: career.money, xp: digest(career.squad.map(p => [p.id, p.xp, p.level, p.career])), progression: digest(career),
    firstSub: firstSub ? { tick: firstSub.tick, side: firstSub.side, on: firstSub.man, off: firstSub.off } : null };
}

async function capture(browser, config, state, tag, key, mode) {
  const { width, height } = config.viewport, reduced = config.reducedMotion === 'reduce';
  const clip = mode === 'clip';
  const context = await browser.newContext({ ...config, ...(clip ? {
    recordVideo: { dir: out, size: { width: width + width % 2, height: height + height % 2 } },
  } : {}) });
  const enhanced = tag === 'after', visible = enhanced && mode !== 'result';
  const file = [key, tag, mode].join('-');
  const p = await context.newPage(), errors = [];
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const trace = { file };
  const frame = async name => {
    await ready(p);
    await shot(p, file + '-' + name);
  };
  try {
    await p.addInitScript(data => {
      const slot = 'hoops-sim-save-slot-1';
      if (!localStorage.getItem(slot)) localStorage.setItem(slot, data);
    }, JSON.stringify(state));
    await p.goto(urls[tag]);
    await tap(p, '[data-nrl-continue-1]');
    await start(p, mode === 'opening');
    if (mode === 'immediate') {
      trace.introAtTap = await p.locator('.hf-man[data-called]').count();
      assert.equal(trace.introAtTap, reduced ? 0 : 1);
      trace.tipMs = await toCourt(p);
      await frame('court');
    } else if (clip) {
      await p.waitForTimeout(840);
      await frame('greeting');
      await p.waitForFunction(() => !document.querySelector('.hf-man[data-called]'));
      await p.waitForTimeout(250);
      await swap(p);
      await p.waitForTimeout(960);
      await swap(p);
      await p.waitForTimeout(660);
      trace.tipMs = await toCourt(p);
      await p.waitForTimeout(2400);
    } else {
      if (mode === 'opening') {
        // Never record video, request canvas pixels or capture screenshots during the timing sample.
        await p.waitForFunction(() => window.fiveSample !== undefined);
        trace.cadence = await p.evaluate(() => window.fiveSample);
        assert.deepEqual(trace.cadence.marks.map(m => m.slot), visible && !reduced ? [0,1,2,3,4,-1] : [-1]);
      }
      const own = await inspect(p, visible);
      trace.lineup = own.opening;
      trace.controls = own.layout;
      trace.labels = own.units.map(u => u.label);
      trace.change = own.change;
      await frame('ours');
      if (mode === 'result') {
        assert.match(await p.locator('[data-tip-off]').innerText(), /see the result/i);
      } else if (mode === 'restore') {
        trace.atTip = await restore(p, false);
        assert.equal(trace.atTip.seed, trace.lineup.seed);
        await frame('tip');
        trace.tipMs = await toCourt(p);
        await p.waitForFunction(() => window.__nrlGame.scene.getScene('Match').runner.tick >= 10);
        trace.inPlay = await restore(p, true);
        assert.equal(trace.inPlay.seed, trace.lineup.seed);
        await frame('live');
      } else {
        const { ours, theirs } = trace.lineup;
        if (mode === 'injury' || mode === 'emergency') {
          assert.ok(ours[0].captain && ours[0].pos === 'PG' && ours[0].name === 'McVeryLong-Surname');
          assert.equal(ours[0].shirt, 42);
          assert.equal(theirs[0].shirt, 42);
          assert.notEqual(ours[0].jersey, theirs[0].jersey);
          assert.ok(ours.every(man => man.id !== state.lineup.starters[1]));
          assert.equal(ours.some(man => man.name === 'Club Volunteer'), mode === 'emergency');
          if (mode === 'injury') {
            assert.ok(state.lineup.bench.includes(ours[1].id));
            if (enhanced) {
              assert.match(trace.change, /fills in at shooting guard/);
              assert.equal(await p.locator('.nrl-toast:visible').count(), 0);
            }
          }
          if (enhanced && reduced) {
            const pixels = async () => digest(await p.locator('.hf-man canvas').evaluateAll(canvas => canvas.map(c => c.toDataURL())));
            const initial = await pixels();
            await p.waitForTimeout(740);
            assert.equal(await pixels(), initial);
            trace.staticPixels = true;
          }
        }
        if (enhanced) {
          await swap(p);
          const opponent = await inspect(p, true, false);
          assert.deepEqual(opponent.opening, own.opening);
          assert.equal(opponent.change, undefined);
          trace.opposition = opponent.units.map(u => u.label);
          await frame('theirs');
          await swap(p);
          const back = await inspect(p, true);
          assert.deepEqual(back.opening, own.opening);
          assert.equal(await p.locator('.hf-man[data-called]').count(), 0);
        }
        if (mode === 'opening') {
          trace.tipMs = await toCourt(p);
          await frame('court');
        } else {
          await p.getByRole('button', { name: enhanced ? 'View court' : 'Skip', exact: true }).tap();
          assert.equal(await p.evaluate(() => window.__nrlGame.scene.getScene('Match').runner.tick), 0);
          assert.equal(await p.locator('[data-starting-five]').count(), 0);
          await frame('paused');
          await p.getByRole('button', { name: 'Play', exact: true }).tap();
          await p.waitForFunction(() => window.__nrlGame.scene.getScene('Match').runner.tick > 0);
        }
      }
    }
    trace.result = await settle(p, mode);
    if (trace.lineup && trace.result.firstSub) {
      const sub = trace.result.firstSub;
      const starters = sub.side === trace.lineup.side ? trace.lineup.ours : trace.lineup.theirs;
      assert.ok(starters.every(m => m.man !== sub.on));
      assert.ok(starters.some(m => m.man === sub.off));
    }
    if (mode === 'restore' || mode === 'result') await frame('settled');
    assert.deepEqual(errors, []);
    return trace;
  } catch (error) {
    console.error('Failure during', file);
    await shot(p, file + '-failed').catch(() => {});
    throw error;
  } finally {
    await context.close();
    if (clip) {
      await p.video().saveAs(path.join(out, 'starting-five.webm'));
      await p.video().delete();
    }
  }
}

async function compare(browser, config, state, key, mode) {
  const before = await capture(browser, config, state, 'before', key, mode);
  const after = await capture(browser, config, state, 'after', key, mode);
  assert.deepEqual(before.lineup, after.lineup);
  assert.deepEqual(before.result, after.result);
  console.log(key, mode, before.lineup.seed, after.result.score, after.result.count, after.result.events.slice(0, 16));
  return { before, after };
}

async function run() {
  let club, first, injury, volunteer;
  const expected = {};
  for (const [i, [label, dist]] of Object.entries(builds).entries()) {
    const { server, ready } = startPreview({ dist: path.resolve(dist), port: port + i });
    servers.push(server);
    await ready;
    urls[label] = 'http://127.0.0.1:' + (port + i) + '/?e2e';
  }
  for (const [engine, launcher] of Object.entries({ chromium, webkit })) {
    const browser = await launcher.launch(engine === 'chromium' ? { args: ['--use-gl=swiftshader'] } : {});
    try {
      output.versions[engine] = browser.version();
      club ??= await newClub(browser);
      for (const [width, height] of [[667,375],[844,390]]) for (const reduced of [false, true]) {
        const key = [engine, width, reduced ? 'reduced' : 'normal'].join('-');
        const config = options(width, height, reduced);
        const opening = await compare(browser, config, club, key, 'opening');
        first ??= opening.before.lineup;
        assert.deepEqual(opening.after.lineup, first);
        injury ??= changedSheet(club, first, false);
        const changed = await compare(browser, config, injury, key, 'injury');
        const immediate = await capture(browser, config, club, 'after', key, 'immediate');
        for (const [name, value] of [['opening', opening.after.result], ['injury', changed.after.result], ['opening', immediate.result]]) {
          expected[name] ??= value;
          assert.deepEqual(value, expected[name]);
        }
        output.pairs.push({ key, opening, injury: changed, immediate });
        if (width === 667 && !reduced) {
          volunteer ??= changedSheet(club, first, true);
          const emergency = await compare(browser, config, volunteer, key, 'emergency');
          const restore = await capture(browser, config, { ...club, settings: { ...club.settings, watch: 'full' } }, 'after', key, 'restore');
          const result = await capture(browser, config, { ...club, settings: { ...club.settings, watch: 'result' } }, 'after', key, 'result');
          assert.deepEqual(restore.result, expected.opening);
          assert.deepEqual(result.result, expected.opening);
          output.checks.push({ key, emergency, restore, result });
          if (engine === 'chromium') {
            const clip = await capture(browser, config, club, 'after', key, 'clip');
            assert.deepEqual(clip.result, expected.opening);
            output.clips.push(clip);
          }
        }
        await save('paired.json', output);
      }
      if (engine === 'webkit') {
        assert.equal(Object.keys(timelines).length, 3);
        await save('events.json', timelines);
        await gallery(browser);
      }
    } finally { await browser.close(); }
  }
}

try { await run(); }
finally { for (const s of servers) try { process.kill(-s.pid, 'SIGTERM'); } catch {} }

async function gallery(browser) {
  assert.equal(output.pairs.length, 8);
  assert.equal(output.checks.length, 2);
  assert.equal(output.clips.length, 1);
  const files = new Set(await fs.readdir(out));
  const frame = (trace, scene) => trace.file + '-' + scene + '.png';
  const label = key => key.replace('chromium', 'Chromium').replace('webkit', 'WebKit')
    .replace('-667-', ' · 667 × 375 · ').replace('-844-', ' · 844 × 390 · ');
  const heading = (text, filename) => {
    assert.ok(files.has(filename), filename);
    return '<figure><figcaption>' + text + '</figcaption><a href="' + filename + '"><img alt="' + text +
      '" loading="lazy" src="' + filename + '"></a></figure>';
  };
  const pair = (a, b) => '<div class="pair">' + heading(...a) + heading(...b) + '</div>';
  const compare = (p, shot) => pair(['Before', frame(p.before, shot)], ['After', frame(p.after, shot)]);
  const versus = p => pair(['Our five', frame(p.after, 'ours')], ['Their five', frame(p.after, 'theirs')]);
  const style = 'body{margin:0;padding:24px;background:#091121;color:#edf2ff;font:16px/1.45 system-ui,sans-serif}' +
    'main{max-width:1740px;margin:auto}h1{margin:0;font-size:38px}h2{border-top:1px solid #34496a;margin:42px 0 10px;padding-top:16px}' +
    'h3{margin-bottom:4px}figure{margin:0;min-width:0}figcaption{font-size:14px;letter-spacing:.07em;text-transform:uppercase;color:#ffbf75;font-weight:700;padding:5px 0}' +
    'p{max-width:95ch}img,video{display:block;width:100%;height:auto}video{max-width:900px;margin-top:16px}' +
    'a,summary{color:#ffcc79}summary{cursor:pointer;margin:16px 0}table{border-collapse:collapse;font-variant-numeric:tabular-nums}' +
    'td,th{padding:7px 14px;border-bottom:1px solid #34496a;text-align:left;white-space:nowrap}.scroll{overflow:auto}' +
    '.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}small{color:#c1cde2}' +
    '@media(max-width:800px){.pair{grid-template-columns:1fr}body{padding:12px}h1{font-size:26px}}';
  const intro = output.pairs[0], match = intro.opening.after.result;
  const start = pair(['Before · scout report', frame(intro.opening.before, 'ours')],
    ['After · during the introduction', frame(output.clips[0], 'greeting')]);
  const changed = versus(intro.injury);
  // Two directly shareable PNGs, composed from the unscaled screenshots. No system image tools needed.
  for (const [name, markup] of [['starting-five', start], ['replacement', changed]]) {
    const p = await browser.newPage({ viewport: { width: 1398, height: 460 }, deviceScaleFactor: 1 });
    try {
      let body = markup;
      for (const [, file] of markup.matchAll(/src="([^"]+\.png)"/g)) {
        const data = await fs.readFile(path.join(out, file));
        body = body.replace('src="' + file + '"', 'src="data:image/png;base64,' + data.toString('base64') + '"');
      }
      await p.setContent('<!doctype html><meta charset="UTF-8"><style>' + style + '</style>' + body.replaceAll('loading="lazy"', ''));
      await p.evaluate(async () => Promise.all([...document.images].map(img => img.decode())));
      await p.locator('.pair').screenshot({ path: path.join(out, name + '.png') });
    } finally { await p.close(); }
  }

  let rows = '', gallery = '';
  for (const { key, opening, injury, immediate } of output.pairs) {
    const before = opening.before.cadence, after = opening.after.cadence;
    const pairMs = field => '<td>' + before[field] + ' → ' + after[field] + '</td>';
    rows += '<tr><td><a href="#' + key + '">' + label(key) + '</a></td>' + pairMs('median') + pairMs('p95') + pairMs('max') +
      '<td>' + (after.marks.at(-1).ms || 'Static') + '</td><td>' + immediate.tipMs + '</td></tr>';
    gallery += '<section id="' + key + '"><h2>' + label(key) + '</h2>' + compare(opening, 'ours') +
      '<h3>Two clubs, one scout card</h3>' + versus(opening) +
      '<h3>Injured guard and a new captain</h3>' + compare(injury, 'ours') +
      '<h3>Both point guards wear 42</h3>' + versus(injury) +
      '<details><summary>Check the opening court and immediate start</summary><h3>View court keeps the clock paused</h3>' +
      compare(injury, 'paused') + '<h3>Tip off</h3>' + compare(opening, 'court') +
      pair(['Start immediately', frame(immediate, 'court')], ['Start after inspecting both teams', frame(opening.after, 'court')]) +
      '</details><a href="#summary">Back to results</a></section>';
  }
  for (const { key, emergency, restore, result } of output.checks) {
    gallery += '<section><h2>Emergency cover and returning to play · ' + label(key) + '</h2>' +
      compare(emergency, 'ours') + '<h3>Save and exit, then reload</h3>' +
      pair(['Saved at the tip', frame(restore, 'tip')], ['Saved during play', frame(restore, 'live')]) +
      '<h3>Result only</h3>' + pair(['No introduction', frame(result, 'ours')], ['Full time', frame(result, 'settled')]) +
      '<p>Both restored starts and Result only match the original ' + match.count + ' events and the same Week ' + match.week + ' progression.</p></section>';
  }
  assert.ok(files.has('starting-five.webm'));
  assert.ok((await fs.stat(path.join(out, 'starting-five.webm'))).size > 0);
  const score = x => x.score.home + '–' + x.score.away + ' over ' + x.count + ' events';
  const page = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Starting five · #226</title><style>' + style + '</style><main id="summary"><h1>Starting five · #226</h1>' +
    '<p>First fixture, seed ' + intro.opening.after.lineup.seed + '. Both builds finish ' + match.score.home + '–' + match.score.away + ' with ' +
    match.count + ' identical events. The starting ten, XP, money, rewards, standings and random state match for all eight pairs.</p>' +
    '<p>With a new captain and an injured guard, both builds finish ' + score(intro.injury.after.result) +
    '. With a volunteer on court, both finish ' + score(output.checks[0].emergency.after.result) + '.</p>' +
    '<p><a href="starting-five.png">Before and after</a> · <a href="replacement.png">Injury and clash kit</a> · <a href="starting-five.webm">Short clip</a> · ' +
    '<a href="paired.json">Fixtures, timing and outcome checks</a> · <a href="events.json">Event timelines</a></p>' +
    '<video muted controls playsinline preload="none" poster="' + frame(output.clips[0], 'greeting') + '" src="starting-five.webm"></video>' +
    '<h2>First card, same inputs</h2><p>Milliseconds before → after. Frame intervals cover the first 3.18 seconds on the scout card without recording. ' +
    'Immediate start measures a separate tap through to the first advancing game frame. It includes browser automation overhead.</p>' +
    '<div class="scroll"><table><thead><tr><th>Browser and motion</th><th>Median</th><th>95th percentile</th><th>Slowest</th><th>Introduction</th>' +
    '<th>Immediate start</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<p><small>Playwright touch viewports on desktop. Physical devices and assistive technology still need checking. ' +
    'Fixed clock for club creation only. The injury case moves a power forward to point guard and makes him captain. ' +
    'The emergency case also removes all fit reserves. A later bench player stays out of the introduction.</small></p>' + gallery + '</main></html>';
  await fs.writeFile(path.join(out, 'index.html'), page);
  console.log('Verified eight paired layouts, two restore paths per browser, immediate starts, injury cover and the short clip.');
}
