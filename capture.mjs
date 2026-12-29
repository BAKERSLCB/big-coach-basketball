// Use the real lab scene, including its sprite cache and phone camera. No injected poses.
import {chromium,webkit} from './game/node_modules/playwright-core/index.mjs';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {plays,toss} from './plays.mjs';
const [engine='chromium',dest='results',before='http://127.0.0.1:52950/',after='http://127.0.0.1:52951/',expected='']=process.argv.slice(2);
const jump=process.env.TOSS==='1', selected=process.env.ONLY?.split(','),first=process.env.BEFORE,second=process.env.AFTER;
const catalogue=(jump?toss:plays).filter(([id])=>!selected||selected.includes(id));
const dir=dest+'/'+engine;
const cases=[[844,390,3,false],[667,375,2,true]];
if(jump||process.env.BOTH)cases.push([667,375,2,false],[844,390,3,true])
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const browser=await (engine==='webkit'?webkit:chromium).launch();
const read=f=>JSON.parse(readFileSync(f));
try{
 for(const [width,height,dpr,calm] of cases){
  const mode=width+(calm?'-calm':'');
  if(process.env.MODE&&!process.env.MODE.split(',').includes(mode))continue;
  for(const [tag,url] of [['before',before],['after',after]]){
   if((first&&tag==='after')||(second&&tag==='before'))continue;
   const path=dir+'/'+mode+'-'+tag;
   mkdirSync(path,{recursive:true});
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:dpr,reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const stamp=url+'?check='+tag+(tag==='after'?'&revision='+expected:'')
   if(expected&&tag==='after'){
    await p.goto(stamp,{waitUntil:'domcontentloaded',timeout:50000})
    const label=(await p.locator('.nrl-title-build').textContent({timeout:30000})).trim()
    const rev=label.split(' ').at(-1)
    assert.ok(rev.length>=7&&expected.startsWith(rev),label+' needs '+expected)
    console.log(engine,mode,label)
   }
   for(const [id,seed,jersey,at,end,hits,start,stop,home='red',away='blue'] of catalogue){
    const output=path+'/'+id+'.json';
    if(process.env.REUSE&&existsSync(output)){console.log('already checked',output);continue}
    const link=stamp+'&play='+id+'#hooplab?seed='+seed+'&home='+home+'&away='+away+'&tick='+at;
    await p.goto(link,{waitUntil:'domcontentloaded',timeout:50000})
    await p.waitForFunction(t=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===t,at,{timeout:50000})
    if (jump) await p.addStyleTag({content:'.hl-feed,.ht-strip {visibility:hidden!important;}'})
    const config=await p.evaluate(async({at,jersey})=>{
     await document.fonts.ready
     const {game,ctrl}=window.__hooplab,r=ctrl.runner,s=game.scene.getScene('HoopLab');
     game.loop.sleep()
     if(game.sound)game.sound.mute=true
     ctrl.pause();window.clock=performance.now();r.seek(at);game.step(clock+=17,17)
     const stage=s.stage,idx=stage.men.findIndex(h=>h.number===jersey)
     if(idx<0)throw Error('shirt '+jersey)
     window.study={idx,poses:new Map(),highWait:0,changed:0,checked:0}
     window.sample=()=>{
       const a=s.stage,b=a.ball,m=a.ctx.snap;
       if(s.bodies.filter(t=>t.ball).length+Number(s.ball.visible)!==1||!Number.isFinite(b.x+b.ground+b.height))throw Error('ball at '+r.tick)
       const ids=[...m.players.map(t=>t.man),...a.bench.seats.map(t=>t.man)],worn=[...s.bodies,...s.bench],bodies=[...a.bodies,...a.bench.seats]
       if(a.bodies.length!==10||new Set(ids).size!==20||ids.some((man,k)=>worn[k].man!==a.men[man]||worn[k].man.number!==m.men[man].num))throw Error('lineup at '+r.tick)
       study.highWait=Math.max(study.highWait,...worn.map(w=>w.waited));
       const slot=ids.indexOf(idx),w=worn[slot],body=bodies[slot],p=body.picture
       if(s.frames.key(w.man,p)===w.shown&&!study.poses.has(w.shown))study.poses.set(w.shown,JSON.parse(JSON.stringify(p)))
       if(!study.poses.has(w.shown))throw Error('unidentified worn sprite '+r.tick)
       // The browser may be showing a cached picture for two frames. Record what was actually worn.
       const shown=study.poses.get(w.shown),at=+a.ctx.time.toFixed(4),ball=[b.x,b.ground-b.height,b.by,b.loose]
       const sprite=[w.sprite.x,w.sprite.y,w.sprite.angle]
       const free=s.ball.visible?[s.ball.x,s.ball.y,a.ballFrame()]:null
       const xy=s.cameras.main.matrix.transformPoint(w.sprite.x-s.cameras.main.scrollX,w.sprite.y-s.cameras.main.scrollY);
       return {tick:r.tick,at,phase:r.cur.phase,score:{...r.cur.score},events:r.cur.events.map(e=>[e.kind,e.tick,e.player,e.points]),
         source:[r.cur.ball.kind,r.cur.ball.by,r.cur.ball.passer,r.cur.ball.receiver,r.cur.offence,{...r.cur.clock}],ids,ball,sprite,free,
         spot:[body.x,body.ground-(body.up||0),body.roll||0],screen:[xy.x,xy.y],slot,shirt:w.man.number,pose:shown,
         key:w.shown.slice(w.shown.indexOf(' ')+1),cleared:!!w.cleared}
     }
     sample();ctrl.play()
     return {actor:stage.men[idx],who:r.cur.men[idx].name,calm:s.calm}
    },{at,jersey})
    assert.equal(config.calm,calm)
    const shots=[],trace=[]
    const frames=process.env.FILM==='1';if(frames)mkdirSync(path+'/'+id,{recursive:true})
    for(let n=0;n<390;){
      const next=hits[shots.length]??end
      const rows=await p.evaluate(([steps,to])=>{
       const {game}=window.__hooplab,rows=[]
       for(let k=0;k<steps;k++){
        game.step(clock+=1000/60,1000/60)
        const row=sample();rows.push(row)
        if(row.at>=to-.001)break
       }
       return rows
      },[frames?1:390-n,next])
      n+=rows.length;trace.push(...rows)
      const row=rows.at(-1)
      if(frames&&row.at>=start-.001&&row.at<=stop+.001){
       const file=path+'/'+id+'/'+String(Math.round(row.at*3)).padStart(6,'0')+'.png'
       await p.screenshot({path:file,scale:'css'})
      }
      if(row.at>=next-.001&&shots.length<hits.length){
       assert.ok(Math.abs(row.at-next)<.34,id+' tick '+row.at+' wanted '+next)
       if(id==='turn'&&next===2661)assert.ok(row.key.includes('side</score')&&row.key.includes('near'),row.key)
       if(id==='lane'&&shots.length===0)assert.ok(row.key.includes('lane/2/side<'),row.key)
       const shot=id+'-'+row.at.toFixed(2)+'.png'
       if(!process.env.NOSHOTS)await p.screenshot({path:path+'/'+shot,scale:'css'})
       shots.push({shot,at:row.at,key:row.key})
      }
      if(row.at>=end-.001)break
    }
    const stats=await p.evaluate(()=>({wait:study.highWait,...window.__hooplab.game.scene.getScene('HoopLab').frames.stats()}));
    assert.ok(stats.wait<=2&&stats.bytes<=16*1024*1024&&stats.kept<=8192&&stats.heads<=120,JSON.stringify(stats))
    assert.equal(shots.length,hits.length,id);assert.ok(trace.at(-1).at>=end-.001&&trace.at(-1).at<end+.34,id)
    assert.ok(trace.every(r=>r.shirt===jersey),id)
    if(['turn','lane'].includes(id)){assert.equal(trace.at(-1).pose.response,undefined);if(id==='turn')assert.equal(trace.at(-1).pose.anim,'run')}
    const digest=sha(trace.map(({tick,at,phase,score,events,source,ids,shirt})=>({tick,at,phase,score,events,source,ids,shirt})))
    const rec={engine,mode,tag,id,seed,jersey,at,end,start,stop,width,height,calm,home,away,...config,digest,stats,frames:trace.length,shots,trace}
    if(tag==='after'){
     const file=dir+'/'+mode+'-before/'+id+'.json'
     const base=read(file)
     assert.equal(digest,base.digest,id+' match, lineup or timing drift')
     assert.deepEqual(config.actor,base.actor)
    }
    writeFileSync(output,JSON.stringify(rec))
    console.log(engine,mode,tag,id,trace.length,digest.slice(0,9),config.who,shots.map(x=>x.key).join(' ').slice(0,95))
   }
   assert.deepEqual(errors,[]);await p.close()
  }
 }
}finally{await browser.close()}
