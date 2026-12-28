// Run inside the target revision. The record produces the clip boundaries and
// the decision at tick 3786. No manual seek and no forced substitution.
import {createRequire} from 'node:module'
import {join, resolve} from 'node:path'
import {mkdir, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const require=createRequire(resolve('package.json'))
const esbuild=require('esbuild')
const pw=require('playwright-core')
const previous=process.env.HELD==='1'
const out=resolve(process.env.PROOF_OUT)
const source=
`import Phaser from 'phaser';
import { createNewGame,loadState } from './src/core/state';
import { ClubMatchScene } from './src/scenes/clubMatch';
import { teamSheetFromRival } from './src/match/club/sheets';
import { OFFICE_CALLS } from './src/match/club/plans';
function sheet(id:string) {
 const s=teamSheetFromRival({id,name:id+' Teens',strength:74,colors:['#111111','#ff0000']})
 const squad=[...s.roster,...s.bench];
 for(const [i,p] of squad.entries()){p.id=id+i;p.firstBasket=null}
 return {s,squad};
}
window.runProbe=(seed:number,width:number)=>{
 const {s:home,squad}=sheet('home'),{s:away,squad:visitors}=sheet('away');
 home.calls={...OFFICE_CALLS[0]};away.calls={...home.calls,auto:true};
 const s=createNewGame(home.name,42);
 const state={...s,clubId:'home',squad:squad.map((p,i)=>({...s.squad[i],...p})),settings:{...s.settings,muted:true,watch:'highlights'},league:{...s.league,clubs:[{...s.league.clubs[0],id:'away',name:away.name,colors:away.colors,squad:visitors.map((p,i)=>({...s.squad[i],...p}))}]}};
 loadState(state);
 const fixture={round:1,homeId:'home',awayId:'away',stageId:'cup'};
 const live={seed,planSide:'home',watch:'highlights',muted:true,plans:[],calls:[],playbackSpeed:1};
 const data={fixture,home,away,live};
 const g=new Phaser.Game({width,height:width===667?375:390,type:Phaser.CANVAS,pixelArt:true,parent:'game',audio:{noAudio:true},callbacks:{postBoot(g){g.scene.add('Match',ClubMatchScene,true,data)}}});
 window.g=g;
}
`
const built=await esbuild.build({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},platform:'browser',bundle:true,format:'iife',outdir:'unused',write:false,define:{'import.meta.env':'{}'},plugins:[{name:'worker-test',setup(b){
  b.onResolve({filter:/[?]worker&url$/},a=>({path:a.path,namespace:'worker-url'}))
  b.onLoad({filter:/.*/,namespace:'worker-url'},()=>({loader:'text',contents:'unused-worker'}))
}}]})
const javascript=built.outputFiles.find(x=>x.path.endsWith('.js')).text
const rows=[]
for (const engine of (process.env.BROWSERS||'chromium,webkit').split(',')) {
 const browser=await pw[engine].launch(engine==='chromium'&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
 try {
   for (const width of [844,667]) for (const [seed,tick,target,pace] of [[290,5817,5828,false],[38,3786,3794,true]]) {
    const page=await browser.newPage({viewport:{width,height:width===667?375:390},reducedMotion:'no-preference'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>r.fulfill({body:'<!DOCTYPE html><html><body style="margin:0;font:13px sans-serif"><div id="game"></div><div id="ui-root"></div></body></html>',contentType:'text/html'}))
    await page.goto('http://localhost/scene')
    await page.addScriptTag({content:javascript})
    await page.evaluate(([seed,width])=>window.runProbe(seed,width),[seed,width])
    await page.waitForSelector('[data-tip-off]',{state:'attached',timeout:12000})
    const probe=await page.evaluate(({tick,target,pace})=>{
     const g=window.g
     g.loop.sleep()
     const m=g.scene.getScene('Match'),r=m.runner
     let now=performance.now()
     const draw=()=>g.step(now+=1000/60,1000/60)
     const click=q=>{const b=document.querySelector(q);if(!b||b.disabled)throw Error('missing '+q);b.click()}
     const stops=[]
     click('[data-tip-off]')
     r.setSpeed(1)
     let prior=0
     for(let i=0;i<27000&&r.tick<tick;i++){
       if(!r.playing){stops.push(r.tick);click('.nrl-mp-play')}
       prior=r.tick
       draw()
     }
     if(r.tick!==tick||prior>=tick-1)throw Error('missed the generated cut '+prior+' '+r.tick)
     const busy=!!m.watch.waiting
     if(busy!==pace)throw Error('coaching stop mismatch')
     if(busy){
      for(let i=0;i<20;i++)draw()
      click('[data-calls]')
      click('[data-call="pace"]')
     }
     window.cutRead={m,r,draw}
     const points=[]
     const read=()=>{for(const b of m.stage.bodies)if(b.picture.signal?.kind==='debut')points.push(m.stage.ctx.time)}
     window.cutRead.read=read
     window.cutRead.points=points
     for(let i=0;i<155&&m.stage.ctx.time<target;i++){draw();read()}
     return {prior,landed:tick,stops,busy,actual:m.stage.ctx.time,clock:r.cur.clock.game,phase:r.cur.phase,score:r.cur.score,goal:r.history.find(e=>e.tick===tick&&e.kind==='make'),calls:m.words.calls}
    },{tick,target,pace})
    assert(probe.goal && !probe.goal.free)
    assert(!probe.calls.some(c=>c.of===tick&&c.key.startsWith('make:first')))
    assert.equal(probe.phase,'inbound')
    assert(probe.actual>=target && probe.actual<target+1)
    const folder=join(out,engine+'-'+width)
    await mkdir(folder,{recursive:true})
    await page.screenshot({path:join(folder,seed+'-inbound.png')})
    const end=await page.evaluate((tick)=>{
     const {m,r,draw,read,points}=window.cutRead
     for(let i=0;i<260&&r.tick<tick+44;i++){draw();read()}
     return {phase:r.cur.phase,end:r.tick,points,history:r.history,score:r.cur.score}
    },tick)
    assert(end.end>=tick+44)
    assert.equal(end.points.length>0,previous)
    assert.deepEqual(errors,[])
    const history=createHash('sha256').update(JSON.stringify(end.history)).digest('hex')
    const row={seed,width,engine,...probe,end:end.end,points:end.points,history,finalScore:end.score}
    rows.push(row)
    await writeFile(join(folder,seed+'.json'),JSON.stringify(row,null,2))
    console.log(engine,width,seed,row.prior,'to',row.landed,'point samples',row.points.length,'history',row.history.slice(0,10))
    await page.close()
   }
 } finally {await browser.close()}
}
await writeFile(join(out,'summary.json'),JSON.stringify(rows,null,2))
