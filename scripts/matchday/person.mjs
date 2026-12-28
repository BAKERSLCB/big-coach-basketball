// Captures original Big Coach Basketball matches. Run inside the revision under review.
import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';

import assert from 'node:assert/strict';
const [name,platform,sha,list]=process.argv.slice(2);
const cases=JSON.parse(readFileSync(list || 'cases.json','utf8'));
const port=name==='before'?52740:52741
const dir='results/'+platform+'-'+name
mkdirSync(dir,{recursive:true});
const browser=await (platform==='chromium'?chromium:webkit).launch();
try{
 for(const [width,height,dpr] of [[667,375,2],[844,390,3]]){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:width===667?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  let lastSeed=-1;
  const log=[];
  for (const [title,seed,at,...targets] of cases){
   // Optional match-lab venue fixture. Identical attendance and context on both revisions.
   const venue=typeof targets[0]==='object'?targets.shift():null;
   const key=JSON.stringify([seed,venue]);
   if(lastSeed!==key){
    if(lastSeed!==-1)await p.goto('about:blank');
    await p.goto('http://127.0.0.1:'+port+'/?seed='+seed+'#hooplab?seed='+seed+'&home=red&away=blue&tick='+at);
    await p.waitForFunction(at=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===at,at);
    if(venue)await p.evaluate(async venue=>{
      const {ctrl,game}=window.__hooplab;
      const scene=game.scene.getScene('HoopLab');
      ctrl.pause();
      game.scene.stop('HoopLab');
      game.scene.start('HoopLab',{controller:ctrl,onLayout:scene.onLayout,venue});
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    },venue);
    await p.evaluate(async()=>{await document.fonts.ready;const {game}=window.__hooplab;game.loop.sleep();if(game.sound)game.sound.mute=true;window.now=performance.now()});
    lastSeed=key;
   }
   await p.evaluate(t=>{const {ctrl,game}=window.__hooplab;ctrl.pause();ctrl.runner.seek(t);game.step(now+=17,17);ctrl.play()},at);
   for(const target of targets){
    const data=await p.evaluate(t=>{
     const {ctrl,game}=window.__hooplab;
     const s=game.scene.getScene('HoopLab');
     const events=[], times=[];
     let lost=0,at=-1;
     for(let i=0;i<2400&&ctrl.runner.tick<t;i++){
      const start=performance.now();
      game.step(now+=1000/60,1000/60);
      times.push(performance.now()-start);
      if(s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)!==1)lost++;
      if(at!==ctrl.runner.tick){at=ctrl.runner.tick;events.push(...ctrl.runner.cur.events)}
     }
     const q=s.stage.ball;
     times.sort((a,b)=>a-b);
     return {time:s.stage.ctx.time,cache:s.frames.stats(),calm:s.calm,tick:ctrl.runner.tick,frames:times.length,lost,median:times[Math.floor(times.length/2)],p95:times[Math.floor(times.length*.95)],zoom:s.layout.zoom,ball:[q.x,q.ground-q.height,q.by],score:ctrl.runner.cur.score,events,bench:s.stage.bench.seats.map(v=>({number:s.stage.men[v.man]?.number,style:s.stage.men[v.man]?.look.motion?.reaction,doing:v.doing,picture:{...v.picture}})),men:ctrl.runner.cur.men,players:s.stage.bodies.map(b=>({number:b.hooper.number,x:b.x,y:b.ground,up:b.up,style:b.hooper.look.motion?.reaction,picture:{...b.picture}})),calls:s.popups.filter(p=>p.text.visible).map(p=>p.text.text)};
    },target);
    assert.equal(data.tick,target);
    assert.equal(data.lost,0,title+' '+data.tick);
    log.push({title,seed,...data});
    if(venue || cases.some(row=>typeof row[3]==='object')){
      const close=p.getByRole('button',{name:/^close$/i}).first();
      if(await close.isVisible())await close.click({timeout:1200});
    }
    await p.screenshot({path:dir+'/'+width+'-'+title+'-'+seed+'-'+target+'.png',scale:'css'});
   }
   console.log(width,title,seed,at,targets.join('/'));
  }
  assert.deepEqual(errors,[]);
  writeFileSync(dir+'/'+width+'.json',JSON.stringify({sha,name,width,height,dpr,reduce:width===667,log},null,2));
  await p.close();
 }
}finally{await browser.close();}
