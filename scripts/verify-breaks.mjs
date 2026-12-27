import {chromium} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const [name,sha]=process.argv.slice(2);
const server=await createServer({server:{host:'127.0.0.1',port:5944,strictPort:true}});
await server.listen();
const browser=await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args:['--disable-webgl']});
const dir='evidence/'+name;
mkdirSync(dir,{recursive:true});
try {
 for (const [width,height,dpr] of [[667,375,2],[844,390,3]]) {
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,reducedMotion:width===667?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:5944/#hooplab?seed=7&home=red&away=blue&tick=450');
  await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===450);
  await p.evaluate(async()=>{await document.fonts.ready;const {ctrl,game}=window.__hooplab;game.loop.sleep();window.now=performance.now();ctrl.play()});
  const log=[];
  for(const t of [490,505,664,2118]){
   const data=await p.evaluate(t=>{
    const {ctrl,game}=window.__hooplab;
    if(t===2118){ctrl.pause();ctrl.runner.seek(2082);game.step(now+=17,17);ctrl.play()}
    for(let i=0;i<1200&&ctrl.runner.tick<t;i++)game.step(now+=1000/60,1000/60);
    const s=game.scene.getScene('HoopLab');
    return {tick:ctrl.runner.tick,zoom:s.layout.zoom,labels:s.popups.filter(p=>p.text.visible).map(p=>p.text.text)};
   },t);
   assert.equal(data.tick,t);
   if(t===2118)assert(data.labels.some(l=>l.includes('Ashley')));
   log.push(data);
   await p.screenshot({path:dir+'/'+width+'-tick-'+t+'.png'});
  }
  assert.deepEqual(errors,[]);
  writeFileSync(dir+'/'+width+'.json',JSON.stringify({sha,name,width,height,dpr,seed:7,log},null,2));
  await p.close();
 }
} finally {await browser.close();await server.close()}
