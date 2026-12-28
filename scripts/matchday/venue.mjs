import { chromium, webkit } from '../../after/node_modules/playwright-core/index.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const [tag='before',port='52741']=process.argv.slice(2);
const which=process.env.WK?webkit:chromium;
const out=fileURLToPath(new URL('../../results/'+tag+'-'+which.name()+'/',import.meta.url));
await fs.mkdir(out,{recursive:true});
const b=await which.launch();
try{
for(const width of JSON.parse(process.env.SIZES||'[667,844]')){
 const page=await b.newPage({viewport:{width,height:width===844?390:375},deviceScaleFactor:width===844?3:2,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:width===667?'reduce':'no-preference'});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 const seed=process.env.SEED||7;
 const url='http://127.0.0.1:'+port+'/#hooplab?seed='+seed+'&home=red&away=blue&tick=475';
 await page.goto(url);
 await page.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
 await page.evaluate(async mono=>{
    const {game}=window.__hooplab; game.sound.mute=true;
    window.signs=Object.values((await import('/src/data/sponsors.ts')).COURTSIDE_SIGNS);
    window.arena=await import('/src/match/hoops/view/art/arena.ts');
    window.look=await import('/src/match/hoops/view/art/look.ts');
    if (mono) {const dark={jersey:0x384253,trim:0xc1c4cb,shorts:0x2a3444};window.look.dressSides({home:dark,away:dark});}
 },!!process.env.MONO);
 const cases=[];
 for(const level of JSON.parse(process.env.LEVELS||'[0,1,2,3]'))for(const fill of JSON.parse(process.env.FILL||'[0,0.17,1]')){
 const hall=await page.evaluate(async({level,fill,noSigns,neutral})=>{
   const {game,ctrl}=window.__hooplab, scene=game.scene.getScene('HoopLab');
   const venue={level,fill,signs:noSigns?[]:window.signs,...(neutral?{neutral:true}:{})};
   game.scene.stop('HoopLab'); game.scene.start('HoopLab',{controller:ctrl,onLayout:scene.onLayout,offBall:scene.offBall,venue});
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   const {map,buf}=window.arena.paintArena(venue); const c=document.createElement('canvas');c.width=buf.w;c.height=buf.h;
   c.getContext('2d').putImageData(new ImageData(buf.data,buf.w,buf.h),0,0);window.floor=scene.floorTexture;
   return {map,png:c.toDataURL().split(',')[1],seats:window.arena.arenaSeats(venue).length};
 },{level,fill,noSigns:!!process.env.NOSIGNS,neutral:!!process.env.NEUTRAL});
 const label=width+'-L'+level+'-f'+fill;
 await fs.writeFile(out+label+'-map.png',Buffer.from(hall.png,'base64'));
 for(const tick of JSON.parse(process.env.TICKS||'[485,664,2111,2678]')){
 const info=await page.evaluate(async tick=>{
   const {ctrl,game}=window.__hooplab;
   ctrl.seek(tick);
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   const sc=game.scene.getScene('HoopLab');
   const fans=sc.fans.length,bench=sc.stage.bench.seats.map(s=>s.picture.anim);
   return {tick:ctrl.runner.cur.tick,dir:ctrl.runner.cur.dir,at:ctrl.runner.cur.ballAt,camera:sc.window,bench,fans,level:sc.venue.level,fill:sc.venue.fill,signs:sc.venue.signs,reduced:sc.stage.bench.reducedMotion,sameFloor:window.floor===sc.floorTexture,balls:sc.stage.bodies.filter(b=>b.picture.ball).length+sc.children.list.filter(c=>c.texture?.key===sc.ball.texture.key&&c.visible).length};
 },tick);
 console.log(label,tick,'dir',info.dir,info.fans,info.balls, JSON.stringify(info.camera));
 assert.equal(info.fans,hall.seats);assert(info.sameFloor);assert.equal(info.level,level);assert.equal(info.tick,tick);assert.equal(info.reduced,width===667);assert.equal(info.bench.length,10);assert.equal(info.balls,1);
 const prev=cases.find(s=>s.tick===tick);if(prev){assert.deepEqual(info.camera,prev.camera);assert.deepEqual(info.at,prev.at);assert.deepEqual(info.bench,prev.bench);}
 cases.push(info);
 const clip=process.env.MONO?{x:0,y:34,width:Math.round(width*.7),height:(width===844?390:375)-64}:undefined;
 await page.screenshot({path:out+label+'-t'+tick+'.png',scale:'css',clip});
 }
 }
 await fs.writeFile(out+width+'-matrix.json',JSON.stringify(cases,null,2));assert.deepEqual(errors,[]);await page.close()
}
}finally{await b.close()}
