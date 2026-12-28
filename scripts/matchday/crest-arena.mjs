import { chromium, webkit } from '../../after/node_modules/playwright-core/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const manifests = Object.fromEntries([0,1,7].map(i=>[i,JSON.parse(readFileSync('../fixtures/titles-'+i+'.json','utf8'))]));
for(const engine of process.env.WK ? [webkit] : [chromium]){
 const b=await engine.launch();
 try{
 for(const width of JSON.parse(process.env.SIZES||'[667,844]')){
 for(const port of JSON.parse(process.env.PORTS||'[52740,52741]')){
 const size={width,height:width===844?390:375};
 const tag=(port===52740?'before':'after')+'-'+engine.name(),dir=tag+'/'+width;
 mkdirSync(dir,{recursive:true});
 const p=await b.newPage({viewport:size,deviceScaleFactor:width===844?3:2,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:width===667?'reduce':'no-preference'});
 const err=[];p.on('pageerror',e=>err.push(e.message));
 p.on('response',r=>{if(r.status()>399) console.log(r.status(),r.url())});
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed=7&home=red&away=blue&tick=475');
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
 await p.evaluate(async identities=>{
   const {game}=window.__hooplab; game.sound.mute=true;
   window.signs=Object.values((await import('/src/data/sponsors.ts')).COURTSIDE_SIGNS);
   window.arena=await import('/src/match/hoops/view/art/arena.ts');
   window.board=await import('/src/match/hoops/view/scoreboard.ts');
   window.look=await import('/src/match/hoops/view/art/look.ts');
   window.kits=await import('/src/match/hoops/view/colours.ts');
   window.paper=await import('/src/match/hoops/view/backPage.ts');
   window.ids=identities;
   document.querySelector('.hb-board').remove();
 },manifests);
 if(process.env.CLASH){
   const result=await p.evaluate(async state=>{
     const {matchIdentity}=await import('/src/systems/homeCourt.ts');
     const {matchKits}=await import('/src/match/club/kits.ts');
     const player=state.league.clubs.find(c=>c.id===state.clubId),rival=state.league.clubs.find(c=>c.id==='rival-scorpions');
     state.clubName='Glass House Mountain Rangers';player.name=state.clubName;
     rival.name='Burnie Harbour Rangers';rival.colors=player.colors;
     const dress=c=>({clubId:c.id,colors:c.colors});
     window.strips={};
     for(const [key,home,away] of [['clash',player,rival],['reverse',rival,player]]){
       const identity=matchIdentity(state,{round:1,homeId:home.id,awayId:away.id});
       window.ids[key]=identity;
       window.strips[key]=matchKits(dress(home),dress(away));
       if(!window.kits.apart(window.strips[key].home.jersey,window.strips[key].away.jersey))throw Error('clash not resolved');
     }
     return [window.ids.clash,window.ids.reverse];
   },JSON.parse(readFileSync('../fixtures/state-0.json','utf8')));
   assert.deepEqual(result[0].home,result[1].away);assert.deepEqual(result[0].away,result[1].home);
   assert.equal(result[0].home.jersey,result[0].away.jersey);assert.equal(result[0].home.trim,result[0].away.trim);
 }
 const cases=[];
 for(const level of JSON.parse(process.env.LEVELS||'[0,1,2,3]')){
 for(const n of JSON.parse(process.env.SCENES||'[0,1,7,"away","neutral"]')){
 if(n==='neutral'&&level!==3)continue;
 const {png,seats,at}=await p.evaluate(async({level,n})=>{
   const {game,ctrl}=window.__hooplab, scene=game.scene.getScene('HoopLab');
   const neutral=n==='neutral',id=window.ids[n]||window.ids[0];
   const identity=n==='away'?{home:id.away,away:id.home,titles:[]}:neutral?{...id,neutral:true}:id;
   const kit=side=>({...identity[side],shorts:0x1a1a2e});
   const kits=window.strips?.[n]||{home:kit('home'),away:kit('away')};
   window.look.dressSides(kits);window.board.colourBoards(window.kits.boardColours(kits));
   const venue={level,fill:n===0?0:1,signs:neutral?[]:window.signs,identity,...(neutral?{neutral:true}:{})};
   game.scene.stop('HoopLab'); game.scene.start('HoopLab',{controller:ctrl,onLayout:scene.onLayout,offBall:scene.offBall,venue});
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   window.strip?.destroy();window.strip=new window.board.Scoreboard(identity);
   window.strip.place(scene.layout);
   window.teams={home:identity.home.name,away:identity.away.name};
   const {map,buf}=window.arena.paintArena(venue);const c=document.createElement('canvas');c.width=buf.w;c.height=buf.h;
   c.getContext('2d').putImageData(new ImageData(buf.data,buf.w,buf.h),0,0);window.floor=scene.floorTexture;
   return {map,png:c.toDataURL().split(',')[1],seats:window.arena.arenaSeats(venue).length,at:[-map.x+78,-map.y+129]};
 },{level,n});
 const label='L'+level+'-'+n;
 writeFileSync(dir+'/'+label+'-map.png',Buffer.from(png,'base64'));
 for(const tick of JSON.parse(process.env.TICKS||'[485,664,2111]')){
 const info=await p.evaluate(async tick=>{
   const {ctrl,game}=window.__hooplab;
   ctrl.seek(tick);
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   const sc=game.scene.getScene('HoopLab');
   window.strip.sync({...ctrl.runner.cur,teams:window.teams});
   const fans=sc.fans.length,bench=sc.stage.bench.seats.map(s=>s.picture.anim);
   return {tick:ctrl.runner.cur.tick,dir:ctrl.runner.cur.dir,at:ctrl.runner.cur.ballAt,camera:sc.window,bench,fans,level:sc.venue.level,fill:sc.venue.fill,signs:sc.venue.signs,reduced:sc.stage.bench.reducedMotion,sameFloor:window.floor===sc.floorTexture,balls:sc.stage.bodies.filter(b=>b.picture.ball).length+sc.children.list.filter(c=>c.texture?.key===sc.ball.texture.key&&c.visible).length};
 },tick);
 assert.equal(info.fans,seats); assert(info.sameFloor);assert.equal(info.level,level);assert.equal(info.tick,tick);assert.equal(info.reduced,width===667);assert.equal(info.bench.length,10);assert.equal(info.balls,1);
 const prev=cases.find(s=>s.tick===tick);if(prev){assert.deepEqual(info.camera,prev.camera);assert.deepEqual(info.at,prev.at);assert.deepEqual(info.bench,prev.bench);}
 cases.push({n,...info});
 await p.screenshot({path:dir+'/'+label+'-t'+tick+'.png',scale:'css'});
 }
 }
 }
 writeFileSync(dir+(process.env.CLASH?'/clash.json':'/frames.json'),JSON.stringify(cases,null,2));assert.deepEqual(err,[]); console.log(tag,width,cases.length,cases.map(c=>c.dir).filter((x,i,a)=>a.indexOf(x)===i));await p.close();
 }
 }
 }finally{await b.close()}
}
