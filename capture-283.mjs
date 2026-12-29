// Compare two public builds using their own lab and renderer at normal pace.
import {chromium, webkit} from './game/node_modules/playwright-core/index.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [platform]=process.argv.slice(2),run='results',urlA='http://127.0.0.1:52950/',urlB='http://127.0.0.1:52951/';
const dir=run+'/'+platform;
const cases=[
  ['lane',13,7874,7909,[7879+2/3,7886,7901]],
  ['turn',11,2620,2676,[2649,2655,2661,2664,2667]],
  ['wait',13,7851,7874,[7859,7871]],
  ['cut',1,201,229,[215]],
  ['call',7,655,680,[668]],
  ['warn',1,2238,2266,[2252]],
  ['thanks',1,2638,2667,[2654]],
  ['glance-left',6,2784,2807,[2796]],
  ['glance-right',7,3454,3479,[3466]],
  ['glance-away',4,6402,6427,[6414]],
  ['glance-front',2,4484,4509,[4498]],
];
const browser=await (platform==='webkit'?webkit:chromium).launch();
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
try {
 for(const [width,height,dpr,calm] of [[844,390,3,false],[667,375,2,true]]) {
  const base=new Map();
  for(const [name,url] of [['before',urlA],['after',urlB]]) {
   const folder=dir+'/'+width+'-'+name;
   mkdirSync(folder,{recursive:true});
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:dpr,
     reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const stamp=url+'?motion='+name;
   for(const [id,seed,at,end,hits] of cases) {
    await p.goto(stamp+'&play='+id+'#hooplab?seed='+seed+'&home=red&away=blue&tick='+at);
    await p.waitForFunction(t=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===t,at,{timeout:45000});
    const mode=await p.evaluate(async at=>{
      await document.fonts.ready;
      const {game,ctrl}=window.__hooplab;
      game.loop.sleep();
      if(game.sound)game.sound.mute=true;
      ctrl.pause();
      window.clock=performance.now();
      ctrl.runner.seek(at);
      game.step(clock+=17,17);
      ctrl.play();
      return game.scene.getScene('HoopLab').calm;
    },at);
    assert.equal(mode,calm);
    const trace=[],shots=[],seen=new Set();
    for(let i=0;i<360;){
     const step=360-i;
     const slice=await p.evaluate(([count,target])=>{
       const {game,ctrl}=window.__hooplab,s=game.scene.getScene('HoopLab'),r=ctrl.runner;
       const records=[];
       for(let j=0;j<count;j++){
         game.step(clock+=1000/60,1000/60);
         const a=s.stage,b=a.ball,m=a.ctx.snap;
         if(s.bodies.filter(t=>t.ball).length+Number(s.ball.visible)!==1||!Number.isFinite(b.x+b.ground+b.height))throw Error('ball at '+r.tick);
         const ids=[...m.players.map(t=>t.man),...a.bench.seats.map(t=>t.man)];
         const all=[...s.bodies,...s.bench];
         if(a.bodies.length!==10||new Set(ids).size!==20||ids.some((man,k)=>all[k].man!==a.men[man]||all[k].man.number!==m.men[man].num))throw Error('lineup at '+r.tick);
         const focus=s.bodies[2],cam=s.cameras.main;
         const xy=cam.matrix.transformPoint(focus.sprite.x-cam.scrollX,focus.sprite.y-cam.scrollY);
         records.push({tick:r.tick,time:a.ctx.time,phase:r.cur.phase,score:{...r.cur.score},events:r.cur.events.map(e=>[e.kind,e.tick,e.player,e.points]),
           ball:[b.x,b.ground,b.height,b.by,b.loose],focus:[xy.x,xy.y],men:a.bodies.map((v,k)=>[m.players[k].man,v.hooper.number,v.x,v.ground,v.up,v.roll,{...v.picture}]),
           worn:s.bodies.map(t=>t.shown)});
         if(a.ctx.time>=target-.001)break;
       }
       return records;
     },[step,hits[shots.length]??end]);
     i+=slice.length;
     trace.push(...slice);
     const row=trace.at(-1);
     for(const frame of slice)for(const actor of frame.men){
       const f=actor[6];
       if(f.anim==='lane')seen.add('lane'+f.frame);
       if(f.response)seen.add(f.response.kind+'-'+(f.response.hand??'far')+'-'+f.response.beat);
       if(f.signal)seen.add(f.signal.kind+'-'+(f.signal.near?'near':'far')+'-'+f.view);
     }
     if(shots.length<hits.length){
       const t=hits[shots.length];
       assert.ok(Math.abs(t-row.time)<((id==='lane'||id==='turn') ? .001 : .34),id+' unexpected time '+row.time+' wanted '+t);
       if(id==='lane'||id==='turn')assert.equal(row.men[2][1],53);
       if(id==='lane'&&shots.length===0)assert.ok(row.worn[2].includes('lane/2/side<'),row.worn[2]);
       if(id==='turn'&&t===2661)assert.ok(row.worn[2].includes('side</score')&&row.worn[2].includes('near'),row.worn[2]);
       const file=id+'-'+t.toFixed(2)+'.png';
       await p.screenshot({path:folder+'/'+file,scale:'css'});
       shots.push({file,time:row.time,score:row.score,ball:row.ball,number:row.men[2][1],key:row.worn[2],shot:row.men[8][6].anim});
     }
     if(row.time>=end-.001)break;
    }
    const last=trace.at(-1);
    assert.ok(last.time>=end-.001&&last.time<end+1);
    if(id==='lane'||id==='turn')assert.equal(last.men[2][6].response,undefined);
    if(id==='turn')assert.equal(last.men[2][6].anim,'run');
    if(id==='lane')assert.notEqual(last.men[2][6].anim,'lane');
    const digest=sha(trace.map(({worn,...q})=>q));
    if(name==='before')base.set(id,digest);
    else assert.equal(digest,base.get(id),id+' state, timing or identity drift');
    const rec={platform,name,id,seed,at,end,width,height,dpr,calm,frames:trace.length,score:last.score,seen:[...seen],digest,shots};
    writeFileSync(folder+'/'+id+'-report.json',JSON.stringify(rec,null,2)+'\n');
    console.log(platform,width,name,id,rec.frames,digest.slice(0,10),rec.seen.join(' ').slice(0,85));
   }
   assert.deepEqual(errors,[]);
   await p.close();
  }
 }
}finally{await browser.close()}
