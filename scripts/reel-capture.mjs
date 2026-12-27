// Drive real Highlights playback and report which frames the edit includes.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const [label, sha] = process.argv.slice(2);
const dir = process.env.OUTPUT_DIR;
mkdirSync(dir, {recursive:true});
const port = Number(process.env.E2E_PORT || 6317);
const server = await createServer({ server: { host:'127.0.0.1', port, strictPort:true } });
await server.listen();
const chrome = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args:['--disable-webgl'] });
const data = [];
try {
  for (const [width,height] of [[844,390],[667,375]]) {
    const p = await chrome.newPage({viewport:{width,height},hasTouch:true,deviceScaleFactor:2,reducedMotion:width===667?'reduce':'no-preference'});
    const errors = [];
    p.on('pageerror', e=>errors.push(e.message));
    for (const [seed,name,targets] of [
      [9, 'From block to break', [130, 156, 160, 169, 252, 262]],
      [1, 'The offence keeps it', [6355, 6378, 6381, 6391]],
      [16, 'The pass before the steal', [3234, 3237, 3252, 3277, 3286, 3349]],
    ]) {
      await p.goto('http://127.0.0.1:'+port+'/?seed='+seed+'#hooplab?seed='+seed+'&home=red&away=blue');
      await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
      const rec = await p.evaluate(async ()=>{
        await document.fonts.ready;
        const {game,ctrl} = window.__hooplab;
        game.loop.sleep();
        window.now=performance.now();
        game.step(window.now+=17,17);
        const m=ctrl.record();
        document.querySelector('[data-watch=highlights]').click();
        window.stops=[];
        return {score:m.marks.at(-1).score,events:m.events};
      });
      const frames=[];
      for (const tick of targets) {
        const hit=await p.evaluate(t=>{
          const {game,ctrl} = window.__hooplab;
          const s=game.scene.getScene('HoopLab'), r=ctrl.runner;
          for (let i=0;i<8400;i++) {
            if (s.stage.ctx.time>=t) break;
            if(r.finished)break;
            if (!r.playing) { window.stops.push(r.tick); r.play(); }
            game.step(window.now+=1000/30,1000/30);
            if(s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)!==1)throw Error('Ball count at '+r.tick);
          }
          return {time:s.stage.ctx.time,stops:window.stops};
        },tick);
        const file = hit.time>=tick && hit.time<tick+1 ? width+'-'+seed+'-'+tick+'.png' : null;
        if (file) await p.screenshot({path:dir+'/'+file,scale:'css'});
        frames.push({tick, file, time:hit.time});
      }
      data.push({seed,sha,width,height,name,frames,...rec});
      console.log(label,width,seed,frames.filter(f=>f.file).length,'of',targets.length);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
  writeFileSync(dir+'/frames.json',JSON.stringify(data));
} finally {
  await chrome.close();
  await server.close();
}
