// #223. Run from the after checkout with both builds ready.
// Red v Blue only. No club saves, credentials or external URLs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const load = file => import(pathToFileURL(path.resolve(file)));
const { chromium, webkit } = await load('node_modules/playwright-core/index.mjs');
const { startPreview } = await load('scripts/lib/previewServer.mjs');
const out = path.resolve(process.env.PROOF_OUT ?? '../results');
const builds = { before: process.env.BEFORE ?? '../before/dist', after: process.env.AFTER ?? 'dist' };
const port = Number(process.env.PROOF_PORT ?? 52802);
const urls = {}, servers = [];
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const save = (name, data) => fs.writeFile(path.join(out, name), data);
const fileOf = (name, data) => save(name, Buffer.from(data.split(',')[1], 'base64'));
const samples = [
  { seed: 5, form: 'snap', first: 1106, repeat: 1169, shirt: 31 },
  { seed: 6, form: 'high', first: 162, repeat: 225, shirt: 32 },
  { seed: 7, form: 'standard', first: 1924, shirt: 42 },
];
const output = { versions: {}, pairs: [], checks: [], clips: [] };
await fs.mkdir(out, { recursive: true });

async function visit(browser, version, width, height, reduced, sample, label) {
  const { seed, form, first, repeat, shirt } = sample;
  const p = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block',
  });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  try {
    const clip = !reduced && !!repeat;
    const start = first - 4;
    const url = urls[version] + '?broadcast#hooplab?seed=' + seed + '&home=red&away=blue&tick=' + start;
    await p.goto(url);
    await p.waitForFunction(t => window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick === t, start);
    await p.evaluate(async ({ first, repeat, clip }) => {
      await document.fonts.ready;
      const { game, ctrl } = window.__hooplab;
      const scene = game.scene.getScene('HoopLab'), r = ctrl.runner;
      game.loop.sleep();
      let now = performance.now(), n = 0, who = -1, lastLook = -2;
      const frame = () => game.step(now += 1000 / 60, 1000 / 60);
      const trace = [], frames = [], ms = [], looks = [], releases = [];
      let peak, rendered, passed = false;
      const check = condition => { if (!condition) throw new Error('Unexpected free throw at ' + r.tick); };
      function advance(limit) {
        for (let tries = 0; tries < 500 && scene.stage.ctx.time < limit; tries++) {
          const a = performance.now();
          frame();
          const cost = performance.now() - a;
          const stage = scene.stage, s = stage.ctx.snap, ball = s.ball;
          const shooter = s.phase === 'free-throw' && ball.kind === 'held' && ball.dribbling ? ball.by : -1;
          if (shooter >= 0) {
            if (who < 0) who = shooter;
            check(who === shooter && stage.ball.by === shooter && !stage.ball.loose);
          }
          const active = stage.bodies.flatMap((body, i) => body.picture.atLine ? [i] : []);
          if (active.length) {
            check(active.length === 1 && active[0] === shooter && shooter >= 0);
            // The return passer can still be walking back to his place. Compare every lane pose in the trace.
            if (lastLook !== n - 1) looks.push([s.tick, s.tick]);
            lastLook = n;
            looks.at(-1)[1] = s.tick;
          }
          if (ball.kind === 'pass' && s.phase === 'free-throw') passed = true;
          if (ball.kind === 'shot' && ball.points === 1 && releases.at(-1) !== ball.t0) releases.push(ball.t0);
          if (s.phase === 'shot' && ball.kind === 'held') check(!active.length && stage.ball.by === ball.by && !stage.ball.loose);
          const bodies = stage.bodies.map(({ picture: b }) =>
            [b.anim, b.frame, b.left, b.view, b.handle, b.moving, b.ball, b.grip, b.entry, b.weight]);
          trace.push([stage.ctx.time, s.phase, ball.kind, stage.ball.by, stage.ball.x, stage.ball.ground, stage.ball.height, bodies]);
          if (s.tick >= first) ms.push(cost);
          if (!peak && shooter >= 0) {
            const { picture, hooper } = stage.bodies[shooter];
            if (picture.frame === 6) {
              const body = scene.bodies[shooter];
              check(body.shown === scene.frames.key(hooper, picture));
              const camera = scene.cameras.main;
              const pos = camera.matrix.transformPoint(body.sprite.x - camera.scrollX, body.sprite.y - camera.scrollY);
              const rect = game.canvas.getBoundingClientRect();
              // Take our sample in the same task as the renderer. A page screenshot
              // can show an earlier surface while WebKit is compositing this frame.
              rendered = game.canvas.toDataURL('image/png');
              peak = { tick: s.tick, form: hooper.look.shotForm, shirt: hooper.number, slot: shooter,
                player: s.players[shooter].man, view: picture.view, zoom: camera.zoom, head: [Math.round(pos.x), Math.round(pos.y - 24 * camera.zoom)],
                lane: stage.bodies.filter(b => b.picture.anim === 'lane').length, origin: [rect.x, rect.y], look: !!picture.atLine, calm: stage.calm };
            }
          }
          if (clip && n % 3 === 0 && stage.ctx.time <= first + 31) frames.push(game.canvas.toDataURL('image/jpeg', 0.99));
          n++;
          if (limit === first + 14 && peak) break;
        }
      }
      frame();
      ctrl.play();
      advance(first + 14);
      check(peak);
      window.proof = { ctrl, frame, r, scene, first, repeat, peak, frames, rendered,
        finish() {
          advance((repeat ?? first) + 30);
          return { trace: JSON.stringify(trace), ms, looks, releases, passed, events: r.history, frames };
        },
      };
    }, { first, repeat, clip });
    const [peak, source] = await p.evaluate(() => [window.proof.peak, window.proof.rendered]);
    assert(source.startsWith('data:image/png;base64,') && source.length > 5000, 'empty court');
    const still = Buffer.from(source.split(',')[1], 'base64');
    await save(label + '-' + version + '-court.png', still);
    assert.deepEqual([peak.shirt, peak.form, peak.calm, peak.look], [shirt, form, reduced, !reduced && version === 'after']);
    await p.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    await p.screenshot({ path: path.join(out, label + '-' + version + '.png') });
    const { trace, ms, looks, releases, passed, events, frames } = await p.evaluate(() => window.proof.finish());
    assert.equal(looks.length, peak.look ? (repeat ? 2 : 1) : 0);
    assert.equal(releases.length, repeat ? 2 : 1);
    if (repeat) assert(passed);
    for (const [i, [start, end]] of looks.entries()) {
      const expected = i === 0 ? first : repeat;
      assert(start >= expected && end < expected + 18 && end > start + 8);
    }
    const result = { label, version, peak, looks, releases, passed,
      trace: hash(trace), events: hash(events), frameCount: ms.length, ms };
    if (form === 'high' && width === 667) {
      const paths = await p.evaluate(() => {
        const { r, scene, frame, ctrl, first, peak } = window.proof;
        const active = () => scene.stage.bodies.some(b => b.picture.atLine);
        function seek(tick) { ctrl.pause(); ctrl.seek(tick); frame(); if (active()) throw Error('Stale look on seek'); }
        seek(first + 23);
        seek(first - 4);
        r.setSpeed(4);
        ctrl.play();
        let accelerated = false;
        for (let i = 0; i < 36; i++) {
          frame();
          if (active()) {
            accelerated = true;
            if (!scene.stage.bodies[peak.slot].picture.atLine) throw Error('Wrong shooter after seek');
          }
        }
        seek(first + 6);
        ctrl.play();
        for (let i = 0; i < 3; i++) frame();
        document.querySelector('[data-watch=highlights]').click();
        const from = r.tick;
        for (let i = 0; i < 80; i++) {
          frame();
          const snap = scene.stage.ctx.snap;
          if (active() && (snap.phase !== 'free-throw' || snap.ball.kind !== 'held' || !snap.ball.dribbling)) throw Error('Look after cut');
        }
        const through = r.tick;
        document.querySelector('[data-watch=result]').click();
        frame();
        if (active() || !r.finished) throw Error('Result only did not finish cleanly');
        const record = ctrl.record();
        return { accelerated, from, through, end: r.tick, score: r.cur.score, calls: ctrl.made(), history: r.history, record: record.events };
      });
      const { history, record, accelerated, ...check } = paths;
      assert.equal(accelerated, peak.look);
      assert.equal(hash(history), hash(record));
      assert(check.through > check.from);
      result.check = { ...check, fullMatch: hash(history) };
    }
    assert.deepEqual(errors, []);
    return { result, still, frames };
  } finally { await p.close(); }
}

// Encode the two synchronized court crops at game speed using Playwright's bundled FFmpeg.
async function video(name, jpegs) {
  const manifest = JSON.parse(await fs.readFile('node_modules/playwright-core/browsers.json', 'utf8'));
  const revision = manifest.browsers.find(b => b.name === 'ffmpeg').revision;
  const mac = process.platform === 'darwin';
  const home = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), mac ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright');
  const executable = path.join(home, 'ffmpeg-' + revision, mac ? 'ffmpeg-mac' : 'ffmpeg-linux');
  const input = Buffer.concat(jpegs.map(uri => Buffer.from(uri.split(',')[1], 'base64')));
  const result = spawnSync(executable, ['-v', 'error', '-f', 'image2pipe', '-framerate', '20', '-vcodec', 'mjpeg',
    '-i', 'pipe:0', '-threads', '2', '-c:v', 'libvpx', '-pix_fmt', 'yuv420p', '-deadline', 'realtime', '-cpu-used', '4',
    '-b:v', '1800k', '-crf', '12', '-y', path.join(out, name)], { input });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, String(result.stderr));
  output.clips.push({ file: name, frames: jpegs.length, fps: 20 });
}

async function compare(browser, label, before, after) {
  const { result: b } = before, { result: a } = after;
  for (const key of ['trace', 'events', 'releases', 'passed', 'check', 'frameCount']) {
    assert.deepEqual(a[key], b[key], label + ' ' + key);
  }
  assert.deepEqual({ ...a.peak, look: false }, b.peak);
  const p = await browser.newPage();
  try {
    const shots = [before, after].map(v => ['data:image/png;base64,' + v.still.toString('base64'), ...v.frames]);
    const pair = await p.evaluate(async ({ shots, peak }) => {
      const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
      canvas.width = 864;
      canvas.height = 320;
      c.imageSmoothingEnabled = false;
      const frames = [];
      const scale = peak.zoom > 1 ? 2 : 3;
      let changed = 0;
      const read = src => new Promise((resolve, reject) => {
        const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src;
      });
      for (let i = 0; i < shots[0].length; i++) {
        c.fillStyle = '#192239'; c.fillRect(0, 0, 864, 320);
        for (let j = 0; j < 2; j++) {
          const im = await read(shots[j][i]);
          const [x, y] = peak.head;
          const w = 426 / scale, h = 282 / scale;
          c.drawImage(im, x - Math.round(w / 2), y - Math.round(h * 0.45), w, h, j * 432 + 3, 34, 426, 282);
          c.fillStyle = '#ffffff'; c.font = 'bold 16px sans-serif';
          c.fillText((j === 0 ? 'Before' : 'After') + '    #' + peak.shirt + '    ' + peak.form, j * 432 + 16, 23);
        }
        if (!i) {
          const left = c.getImageData(3, 34, 426, 282).data, right = c.getImageData(435, 34, 426, 282).data;
          for (let j = 0; j < left.length; j += 4) {
            if (left[j] !== right[j] || left[j+1] !== right[j+1] || left[j+2] !== right[j+2]) changed++;
          }
        }
        frames.push(i ? canvas.toDataURL('image/jpeg', 0.98) : canvas.toDataURL('image/png'));
      }
      return { still: frames.shift(), frames, changed: changed / (scale * scale) };
    }, { shots, peak: a.peak });
    await fileOf(label + '-pair.png', pair.still);
    if (!pair.changed && !a.peak.calm) console.log('Empty comparison', label, before.result.peak, after.result.peak, before.still.length, after.still.length);
    assert.equal(pair.changed > 0, !a.peak.calm, label + ' changed pixels in court crop ' + pair.changed);
    if (pair.frames.length) {
      assert(new Set(pair.frames).size > 12, 'frozen clip');
      await video(label + '.webm', pair.frames);
    }
    output.pairs.push({ label, peak: a.peak, looks: a.looks, passes: a.passed, releases: a.releases, changed: pair.changed,
      trace: a.trace, events: a.events, frames: a.frameCount, beforeMs: b.ms, afterMs: a.ms });
    if (a.check) output.checks.push({ label, ...a.check });
    console.log(label, 'changed', pair.changed, 'px, frames', a.frameCount, 'shots', a.releases.join('/'));
  } finally { await p.close(); }
}

async function review(browser, engine) {
  const { createServer } = await load('node_modules/vite/dist/node/index.js');
  const server = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: port + 2, strictPort: true, hmr: false, watch: null } });
  const p = await browser.newPage();
  try {
    await server.listen();
    await p.goto(server.resolvedUrls.local[0] + 'src/match/hoops/view/review.html?player=3&frame=6');
    await p.waitForFunction(() => document.querySelector('#sheet')?.width > 1000);
    const sheet = await p.evaluate(() => {
      const source = document.querySelector('#sheet'), crop = document.createElement('canvas');
      crop.width = source.width / 3;
      const row = document.querySelector('#cast').height + 14;
      crop.height = 4 * row;
      crop.getContext('2d').drawImage(source, 0, 4 * row, crop.width, crop.height, 0, 0, crop.width, crop.height);
      return crop.toDataURL();
    });
    await fileOf(engine + '-six-views.png', sheet);
  } finally { await p.close(); await server.close(); }
}

const stats = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  return { frames: values.length, p50: sorted[Math.floor(values.length / 2)], p95: sorted[Math.floor(values.length * 0.95)] };
};
try {
  for (const [label, dist] of Object.entries(builds)) {
    const n = port + servers.length;
    const { server, ready } = startPreview({ dist: path.resolve(dist), port: n });
    servers.push(server);
    await ready;
    urls[label] = 'http://127.0.0.1:' + n + '/';
  }
  output.timings = [];
  for (const [engine, api] of Object.entries({ chromium, webkit })) {
    const browser = await api.launch(engine === 'chromium' ? { args: ['--disable-webgl'] } : {});
    output.versions[engine] = browser.version();
    try {
      await review(browser, engine);
      for (const [width, height] of [[667, 375], [844, 390]]) {
        for (const reduced of [false, true]) {
          const prefix = [engine, width + 'x' + height, reduced ? 'reduced' : 'normal'].join('-');
          for (const sample of samples) {
            const label = prefix + '-' + sample.form;
            const run = version => visit(browser, version, width, height, reduced, sample, label);
            const before = await run('before');
            const after = await run('after');
            await compare(browser, label, before, after);
          }
          const rows = output.pairs.filter(p => p.label.startsWith(prefix));
          output.timings.push({ prefix, before: stats(rows.flatMap(x => x.beforeMs)), after: stats(rows.flatMap(x => x.afterMs)) });
        }
      }
    } finally { await browser.close(); }
  }
  assert.equal(output.pairs.length, 24);
  assert.equal(output.checks.length, 4);
  assert.equal(new Set(output.checks.map(v => v.fullMatch)).size, 1);
  await save('line.json', JSON.stringify(output, null, 2) + '\n');
  const gallery = output.pairs.map(row => {
    const label = row.label;
    const caption = label.replaceAll('-', ' · ');
    const motion = output.clips.some(c => c.file === label + '.webm');
    const still = label + '-pair.png';
    const media = motion ? '<video controls loop muted playsinline preload="none" poster="' + still + '" src="' + label + '.webm"></video>'
      : '<img alt="Comparison" src="' + still + '">';
    return '<article><h2>' + caption + '</h2>' + media + '<p><a href="' + still + '">Still</a> · Full screen <a href="' + label +
      '-before.png">before</a> / <a href="' + label + '-after.png">after</a> · ' + row.changed + ' changed pixels in crop</p></article>';
  }).join('\n');
  await save('index.html', '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
    + '<title>At the line · #223</title><style>body{font:16px/1.45 system-ui;background:#101729;color:#f6f1e7;margin:3vw}a{color:#ffd861}'
    + 'main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,600px),1fr));gap:20px}article{background:#192239;padding:14px}'
    + 'h2{font-size:17px;margin-top:0}img,video{display:block;width:100%;image-rendering:pixelated}</style><h1>At the line · #223</h1>'
    + '<p>Follow the shooter’s first bounce. Before on the left, after on the right. Clips at game speed, cropped from the same frames in both builds.</p>'
    + '<p>Red v Blue in the lab. Use seed 5 from tick 1102 for the compact shot, seed 6 from 158 for the high shot and seed 7 from 1920 for the standard shot.</p>'
    + '<p>All six directions in <a href="chromium-six-views.png">Chromium</a> and <a href="webkit-six-views.png">WebKit</a>. '
    + '<a href="line.json">Results</a> include synchronous game.step times in milliseconds. Browser emulation only.</p><main>' + gallery + '</main></html>');
  console.log(output.timings, 'Pass', output.pairs.length, 'pairs and', output.clips.length, 'clips');
} finally {
  for (const server of servers) { try { process.kill(-server.pid, 'SIGTERM'); } catch {} }
}
