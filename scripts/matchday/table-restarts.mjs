import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [label,port]=process.argv.slice(2)
const root=process.env.PROOF_OUT||'.'
const engine=process.env.WK?webkit:chromium
const suffix=engine.name()
const dest=root+'/'+label+'/inbounds'
mkdirSync(dest,{recursive:true})
const width=process.env.WK?667:844, height=process.env.WK?375:390
const browser=await engine.launch()
const cases=[[45,12453,4,12670],[13,4746,18,4981],[29,4228,19,4462],[44,11086,4,11132]]
try{
 for(const [seed,entry,man,end] of cases){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:process.env.WK?'reduce':'no-preference'})
  const errors=[]
  p.on('pageerror',x=>errors.push(x.message))
  p.setDefaultTimeout(120000)
  const start=entry-18
  const home=seed===44?'red':'red.coach'
  await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed='+seed+'&home='+home+'&away=blue.coach&tick='+start)
  await p.waitForFunction(t=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===t,start)
  const sample=await p.evaluate(async({entry,end,man})=>{
   await document.fonts.ready
   const {game:g,ctrl:c}=window.__hooplab
   const s=g.scene.getScene('HoopLab'),r=c.runner
   g.loop.sleep()
   g.sound.mute=true
   let now=performance.now(),frames=0,bad=0,duplicates=0
   c.play()
   let at
   const value=b=>[b.x/24+b.ground/12,b.ground/12-b.x/24]
   while(s.stage.ctx.time<end-1e-5&&frames<2400&&!r.finished){
    g.step(now+=1000/60,1000/60)
    frames++
    const stage=s.stage,snap=stage.ctx.snap
    const ids=[...snap.players.map(p=>p.man),...stage.bench.seats.map(t=>t.man)]
    if(new Set(ids).size!==20||[...s.bodies,...s.bench].some((b,i)=>b.man!==stage.men[ids[i]]))duplicates++
    if(s.bodies.filter(b=>b.ball).length+Number(s.ball.visible)!==1)bad++
    const ix=snap.men[man].place
    if(ix!=null&&snap.tick>=entry){
     const actor=stage.bodies[ix],sim=snap.players[ix],b=snap.ball
     const [x,y]=value(actor)
     at={id:ix,shirt:snap.men[man].num,atTable:actor.atTable,x,y,official:[sim.at.x,sim.at.y],gap:Math.hypot(x-sim.at.x,y-sim.at.y),time:stage.ctx.time,running:snap.clock.running,kind:b.kind,passer:b.passer}
    }
   }
   const entered=r.history.find(e=>e.kind==='substitution'&&e.tick===entry&&e.man===man)
   return {entered,at,frames,bad,duplicates,events:r.history,score:r.cur.score}
  },{entry,end,man})
  const suffixName=suffix+'-'+seed
  await p.screenshot({path:dest+'/'+suffixName+'.png',scale:'css'})
  const hash=createHash('sha256').update(JSON.stringify(sample.events)).digest('hex')
  const {events,...rest}=sample
  writeFileSync(dest+'/'+suffixName+'.json',JSON.stringify({...rest,hash,events:events.length},null,2))
  console.log(suffixName,hash.substring(0,10),sample.entered?.tick,sample.at)
  assert.deepEqual(errors,[])
  assert.ok(sample.entered&&sample.at)
  assert.equal(sample.bad,0)
  assert.equal(sample.duplicates,0)
  assert.ok(sample.at.time>=end-1e-5)
  if(label==='after'){
   const before=JSON.parse(readFileSync(root+'/before/inbounds/'+suffixName+'.json'))
   assert.equal(hash,before.hash)
   assert.deepEqual(sample.score,before.score)
   assert.equal(sample.at.atTable,false)
   if(seed===45||seed===44){
    assert.equal(sample.at.kind,'pass')
    assert.equal(sample.at.passer,sample.at.id)
    assert.ok(sample.at.gap<0.02)
   }else{
    assert.ok(sample.at.running)
    assert.ok(sample.at.gap<0.5)
   }
  }
  await p.close()
 }
}finally{await browser.close()}
