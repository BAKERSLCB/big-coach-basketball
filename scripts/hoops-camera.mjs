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
} finally {
  await browser?.close();
  process.kill(-server.pid, 'SIGTERM');
}
