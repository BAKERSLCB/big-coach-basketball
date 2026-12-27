// Run after npm run build with node scripts/hoops-camera.mjs. The lab's Canvas
// renderer must draw the whole steal call inside the moving camera (#216).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { HOST, requireFreePort, startPreview } from './lib/previewServer.mjs';

const port = Number(process.env.E2E_PORT ?? 4198);
const local = '/opt/pw-browsers/chromium';
await requireFreePort(port);
const { server, ready } = startPreview({ dist: 'dist', port });
let browser;
try {
  await ready;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? (existsSync(local) ? local : undefined),
    args: ['--disable-webgl'],
  });
  const page = await browser.newPage({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await page.goto(`http://${HOST}:${port}/#hooplab?seed=7&home=red&away=blue&tick=2093`);
  await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === 2093);
  // Match and All-Star use different scenes but the same texture manager.
  // The Shed has too few fans for signs. Coming back must rebuild both.
  const signs = await page.evaluate(async () => {
    const { game, ctrl } = window.__hooplab;
    const lab = game.scene.getScene('HoopLab');
    const other = new lab.constructor('OtherCourt');
    game.scene.add('OtherCourt', other, false);
    async function swap(from, to, venue) {
      game.scene.stop(from);
      game.scene.start(to, { controller: ctrl, venue, onLayout: () => {} });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return game.scene.getScene(to).reactions.map(r => r.image.texture.key);
    }
    const arena = { level: 3, fill: 0.97, neutral: true };
    const first = await swap('HoopLab', 'OtherCourt', arena);
    const shed = await swap('OtherCourt', 'HoopLab', { level: 0, fill: 0.06 });
    const back = await swap('HoopLab', 'OtherCourt', arena);
    return { first, shed, back };
  });
  assert.equal(signs.first.filter(key => key.includes('sign-')).length, 2);
  assert.equal(signs.shed.some(key => key.includes('sign-')), false);
  assert.deepEqual(signs.back, signs.first);
  await page.reload();
  await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === 2093);
  const bounds = await page.evaluate(() => {
    const { game, ctrl } = window.__hooplab;
    const scene = game.scene.getScene('HoopLab');
    ctrl.play();
    for (let i = 0; i < 100 && ctrl.runner.tick < 2118; i++) scene.update(i * 1000 / 60, 1000 / 60);
    ctrl.pause();
    const call = scene.popups.find(p => p.text.text === 'STEAL! #42 Ashley')?.text;
    if (!call) throw new Error('Missing steal call');
    // Phaser Canvas draws the texture using its source resolution. displayWidth
    // alone can fit while the last letters actually land behind the controls.
    const { zoom, scrollX, width } = scene.cameras.main;
    const left = (call.x - scrollX - call.displayOriginX * call.scaleX) * zoom;
    const right = left + call.frame.cutWidth / call.frame.source.resolution * call.scaleX * zoom;
    return { tick: ctrl.runner.tick, left, right, width };
  });
  assert.equal(bounds.tick, 2118);
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width, JSON.stringify(bounds));
  console.log('Steal call fits', bounds);

  // Replay a real block and check the lab's public calls against the picture
  // clock, including a small landscape counter and the next pickup.
  await page.goto(`http://${HOST}:${port}/?broadcast#hooplab?seed=9&home=red&away=blue`);
  await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
  const observed = await page.evaluate(async () => {
    await document.fonts.ready;
    const { game, ctrl } = window.__hooplab;
    const scene = game.scene.getScene('HoopLab');
    const r = ctrl.runner;
    game.loop.sleep();
    let t = performance.now();
    const frame = () => game.step(t += 1000 / 60, 1000 / 60);
    frame();
    document.querySelector('[data-watch=highlights]').click();
    const events = [];
    for (let n = 0; n < 780 && r.tick < 173; n++) {
      frame();
      const time = scene.stage.ctx.time;
      const feed = document.querySelector('.hl-new')?.textContent;
      const words = document.querySelector('.ht-strip')?.textContent;
      const label = scene.popups.filter(p => p.text.visible).map(p => p.text.text).join();
      if (time > 154) events.push({ time, feed, words, label });
    }
    const buttons = [...document.querySelectorAll('.hl-panel [data-watch]')].map(b => {
      const range = document.createRange();
      range.selectNodeContents(b);
      const text = range.getBoundingClientRect();
      const rect = b.getBoundingClientRect();
      return { name: b.textContent, fits: text.left >= rect.left - 0.5 && text.right <= rect.right + 0.5 && text.height <= rect.height };
    });
    return { events, buttons };
  });
  assert.equal(observed.buttons.length, 3);
  assert.ok(observed.buttons.every(b => b.fits), JSON.stringify(observed.buttons));
  const first = (key, words) => observed.events.find(e => words.test(e[key]))?.time;
  for (const time of [first('feed', /blocks/i), first('label', /BLOCK!/)]) {
    assert.ok(time >= 160.4 && time < 161.4, JSON.stringify(observed.events));
  }
  assert.ok(first('label', /REBOUND/) >= 169);
  console.log('Block precedes the call and the counter fits', observed.buttons);
  // At 4× a 1.4 second label could outlast the entire break. The last
  // touch must still be called, then cleared for the next period.
  await page.goto('about:blank');
  await page.goto(`http://${HOST}:${port}/#hooplab?seed=1972&home=red&away=blue&tick=11429`);
  await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === 11429);
  const overtime = await page.evaluate(() => {
    const { game, ctrl } = window.__hooplab;
    const scene = game.scene.getScene('HoopLab');
    game.loop.sleep();
    ctrl.runner.setSpeed(4);
    ctrl.play();
    let clock = performance.now();
    const calls = [];
    for (let n = 0; n < 150 && ctrl.runner.tick < 11515; n++) {
      if (!ctrl.runner.playing) ctrl.play();
      game.step(clock += 1000 / 60, 1000 / 60);
      if (scene.popups.some(p => p.text.visible && p.text.text.includes('BLOCK!'))) calls.push(scene.stage.ctx.time);
    }
    return { first: calls[0], last: calls.at(-1), tick: ctrl.runner.tick };
  });
  assert.ok(overtime.tick >= 11515 && overtime.first >= 11447 && overtime.first < 11449 && overtime.last < 11508, JSON.stringify(overtime));
  console.log('Horn call ends before overtime', overtime);
  // A paused seek paints the whole tick. Play must not take the first
  // fraction back to the previous shot or repeat an aria-live call.
  for (const [seed, tick] of [[7, 110], [9, 161]]) {
    await page.goto('about:blank');
    await page.goto(`http://${HOST}:${port}/#hooplab?seed=${seed}&home=red&away=blue&tick=${tick}`);
    await page.waitForFunction(at => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === at, tick);
    const frames = await page.evaluate(() => {
      const { game } = window.__hooplab;
      const scene = game.scene.getScene('HoopLab');
      game.loop.sleep();
      let now = performance.now();
      const next = () => {
        game.step(now += 1000 / 60, 1000 / 60);
        return {
          time: scene.stage.ctx.time,
          score: [...document.querySelectorAll('.hb-score')].map(el => el.textContent).join('-'),
          call: document.querySelector('.hl-new')?.textContent,
          ticker: document.querySelector('.ht-strip')?.textContent,
        };
      };
      const before = next();
      document.querySelector('button[title="Play or pause"]').click();
      return [before, next(), next(), next(), next(), next()];
    });
    const [before] = frames;
    assert.equal(before.time, tick);
    if (seed === 7) assert.equal(before.score, '2-0');
    assert.ok(before.call && before.ticker);
    assert.ok(frames.at(-1).time > tick);
    for (const frame of frames) {
      assert.ok(frame.time >= tick, JSON.stringify(frames));
      if (frame.time < tick + 1) assert.deepEqual({ ...frame, time: tick }, before);
    }
    console.log('Resume keeps the visible play', seed, tick, before.call);
  }
  // A 16 ms browser frame straddles the half-time bucket. At fast speed
  // several ticks may be due, but the decision belongs on 5826 itself.
  for (const speed of [1, 4]) {
    await page.goto('about:blank');
    await page.goto(`http://${HOST}:${port}/#hooplab?seed=53&home=red&away=blue&tick=5811`);
    await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === 5811);
    const decision = await page.evaluate(speed => {
      const { game, ctrl } = window.__hooplab;
      const r = ctrl.runner;
      game.loop.sleep();
      let now = performance.now();
      const step = () => game.step(now += 16, 16);
      r.setSpeed(speed);
      document.querySelector('[data-watch=highlights]').click();
      for (let i = 0; i < 200 && r.playing; i++) step();
      const read = () => ({
        tick: r.tick,
        shown: game.scene.getScene('HoopLab').stage.ctx.time,
        score: [...document.querySelectorAll('.hb-score')].map(el => el.textContent).join('-'),
        playing: r.playing,
      });
      const stopped = read();
      step();
      const held = read();
      document.querySelector('button[title="Play or pause"]').click();
      step();
      return { stopped, held, resumed: read() };
    }, speed);
    assert.deepEqual(decision.stopped, { tick: 5826, shown: 5826, score: '14-18', playing: false });
    assert.deepEqual(decision.held, decision.stopped);
    assert.ok(decision.resumed.shown >= 5826 && decision.resumed.playing);
    console.log('Half-time bucket is visible at the decision', speed, decision.held.score);
  }
  // Let it fly. After a break we may receive first, or wait for the other
  // side's trip. Watch both makes and the miss through the actual rebound.
  for (const test of [
    { seed: 3, start: 2460, stop: 2466, outcome: 2832, score: '10-6', name: 'Ashley' },
    { seed: 19, start: 8720, stop: 8732, outcome: 9117, score: '26-33', name: 'Molford' },
    { seed: 19, start: 8720, stop: 8732, timeout: 8752, outcome: 9284, score: '26-33', name: 'Molford' },
    { seed: 18, start: 7960, stop: 7971, outcome: 8417, score: '21-22', name: 'Fenmore' },
  ]) {
    await page.goto('about:blank');
    await page.goto(`http://${HOST}:${port}/#hooplab?seed=${test.seed}&home=red&away=blue&tick=${test.start}`);
    await page.waitForFunction(tick => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === tick, test.start);
    const lastCall = await page.evaluate(({ outcome, score, name, timeout }) => {
      const { game, ctrl } = window.__hooplab;
      const r = ctrl.runner;
      const scene = game.scene.getScene('HoopLab');
      game.loop.sleep();
      let now = performance.now();
      const step = () => game.step(now += 1000 / 60, 1000 / 60);
      step();
      document.querySelector('[data-watch=highlights]').click();
      for (let i = 0; i < 300 && r.playing; i++) step();
      step();
      const stop = r.tick;
      document.querySelector('[data-calls]').click();
      document.querySelector('[data-call=three]').click();
      if (timeout) {
        for (let i = 0; i < 150 && r.playing && r.tick < timeout; i++) step();
        if (r.tick !== timeout) throw Error('Cut before timeout at ' + timeout);
        document.querySelector('[data-calls]').click();
        document.querySelector('[data-call=timeout]').click();
        document.querySelector('[data-timeout-go]').click();
      }
      let shown = 0;
      for (let i = 0; i < 2400 && r.playing && r.tick < outcome + 168; i++) {
        step();
        const { time } = scene.stage.ctx;
        if (time < outcome || time >= outcome + 168) continue;
        if ([...document.querySelectorAll('.hb-score')].map(el => el.textContent).join('-') === score
          && scene.popups.some(p => p.text.visible && p.text.alpha > 0 && p.text.text.includes(name))) shown++;
      }
      return { stop, shown, next: r.tick };
    }, test);
    console.log('Let it fly stays for the result', test.name, lastCall);
    assert.equal(lastCall.stop, test.stop);
    assert.ok(lastCall.shown >= 24 && lastCall.next >= test.outcome + 168, JSON.stringify(lastCall));
  }

  // Check the painted bounds, including the tilted shadow and and-one line.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('about:blank');
  await page.goto(`http://${HOST}:${port}/#hooplab?seed=53&home=red&away=blue`);
  await page.waitForFunction(() => window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
  const captions = await page.evaluate(() => {
    const { game, ctrl } = window.__hooplab;
    const r = ctrl.runner;
    const scene = game.scene.getScene('HoopLab');
    game.loop.sleep();
    let now = performance.now(), checked = 0, margin = Infinity;
    const step = () => game.step(now += 16, 16);
    step();
    r.setSpeed(4);
    document.querySelector('[data-watch=highlights]').click();
    for (let i = 0; i < 2000 && r.tick < 743; i++) {
      step();
      const bar = document.querySelector('.ht-strip');
      if (bar.hidden) continue;
      const top = bar.getBoundingClientRect().top;
      const camera = scene.cameras.main;
      const word = scene.fx.word;
      const labels = scene.popups.map(p => p.text);
      if (word) labels.push(word.who, word.back);
      for (const label of labels) {
        if (!label.visible || label.alpha <= 0) continue;
        const box = label.getBounds();
        const bottom = (camera.y + (box.bottom - camera.scrollY) * camera.zoom) / scene.layout.density;
        margin = Math.min(margin, top - bottom);
        checked++;
      }
    }
    return { checked, margin };
  });
  console.log('Captions clear the commentary strip', captions);
  assert.ok(captions.checked > 0 && captions.margin >= -0.5, JSON.stringify(captions));

  // The exact same lob must be suspenseful in flight at normal speed,
  // and quiet when motion is reduced or the viewer is skimming the match.
  async function watchFinish(seed, from, make, speed, reduced, switchTo = null) {
    await page.goto('about:blank');
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await page.goto(`http://${HOST}:${port}/#hooplab?seed=${seed}&home=red&away=blue&tick=${from}`);
    await page.waitForFunction(t => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === t, from);
    return page.evaluate(({ make, speed, switchTo }) => {
      const { game, ctrl } = window.__hooplab;
      game.loop.sleep();
      const scene = game.scene.getScene('HoopLab');
      const r = ctrl.runner;
      let t = performance.now();
      const frame = () => game.step(t += 1000 / 60, 1000 / 60);
      r.setSpeed(speed);
      ctrl.play();
      const calls = [];
      let last = '', zoom = 0, pace = 1, sparks = 0, early = false, changed = false;
      for (let i = 0; i < 600 && r.tick < make + 26; i++) {
        frame();
        const { bodies, show } = scene.stage;
        if (show) {
          const { hooper, picture } = bodies[show.who];
          if (picture.anim.startsWith('dunk') && scene.bodies[show.who].shown !== scene.frames.key(hooper, picture)) {
            throw Error('A late grip at ' + scene.stage.ctx.time);
          }
        }
        const visible = scene.popups.filter(p => p.text.visible).map(p => p.text.text);
        if (scene.fx.word?.text.alpha > 0) visible.push(scene.fx.word.text.text);
        if (switchTo && !changed && scene.fx.word && scene.fx.word.text.alpha === 0) {
          // Impact has begun but the big word is still waiting for the wrist.
          if (switchTo === 'fast') r.setSpeed(4);
          else document.querySelector('[aria-label="Slow motion"]').click();
          changed = true;
        }
        if (visible.length > 1) throw Error('Two headlines ' + visible.join(' / '));
        const word = visible[0] ?? '';
        if (word && word !== last) calls.push([scene.stage.ctx.time, word]);
        last = word;
        zoom = Math.max(zoom, scene.fx.lean);
        pace = Math.min(pace, scene.how.pace);
        sparks = Math.max(sparks, scene.fx.bits.length);
        if (scene.stage.ctx.time < make && (scene.fx.bits.length || scene.fx.word)) early = true;
      }
      if (r.tick < make + 26) throw Error('Stalled before the inbound');
      ctrl.seek(80);
      frame();
      if (scene.fx.word || scene.fx.lean || scene.fx.bits.length || scene.how.pace !== 1) throw Error('Lingering impact after seek');
      if (switchTo === 'off' && changed) document.querySelector('[aria-label="Slow motion"]').click();
      return { calls: calls.filter(([tick]) => tick >= make), early, zoom, pace, sparks, changed };
    }, { make, speed, switchTo });
  }
  const routine = await watchFinish(1, 88, 106, 1, false);
  assert.ok(!routine.early && !routine.zoom && !routine.sparks && routine.pace === 1, JSON.stringify(routine));
  assert.match(routine.calls[0]?.[1] ?? '', /\+2$/);
  await watchFinish(3, 6891, 6919, 1, false);
  await watchFinish(115, 5870, 5899, 1, false);
  const lead = await watchFinish(18, 11730, 11754, 1, false);
  assert.ok(!lead.early && lead.zoom > 0 && lead.pace < 1 && lead.sparks > 0, JSON.stringify(lead));
  assert.deepEqual(lead.calls.map(([, word]) => word), ['ALLEY-OOP!']);
  for (const [speed, calm] of [[4, false], [1, true]]) {
    const quiet = await watchFinish(18, 11730, 11754, speed, calm);
    assert.ok(!quiet.early && !quiet.zoom && !quiet.sparks && quiet.pace === 1, JSON.stringify(quiet));
    assert.match(quiet.calls[0]?.[1] ?? '', /\+2$/);
  }
  for (const mode of ['fast', 'off']) {
    const changed = await watchFinish(18, 11730, 11754, 1, false, mode);
    assert.ok(changed.changed && !changed.early, JSON.stringify(changed));
    assert.equal(changed.calls.length, 1, JSON.stringify(changed));
    assert.match(changed.calls[0][1], /#31 Stoden \+2$/);
  }
  console.log('Routine dunk, lead lob, speed change, slow motion and reduced motion passed');
} finally {
  await browser?.close();
  process.kill(-server.pid, 'SIGTERM');
}
