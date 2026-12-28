import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [label,port]=process.argv.slice(2)
const dir=process.env.PROOF_OUT||'.'
const config = {
  29: [[4390,4690,[4390]],[5410,5570,[5475,5497,5506,5526]],[11241,11541,[11257,11278,11282,11286,11295,11302,11314,11331,11364,11396]]],
  18: [[11259,11559,[11279,11281,11292,11322,11336,11337,11342,11346,11355,11380,11430,11525]]],
}
const engine=process.env.WK?webkit:chromium
const browser=await engine.launch()
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
mkdirSync(dir+'/'+label,{recursive:true})
try {
for(const width of JSON.parse(process.env.SIZES||'[667,844]'))for (const calm of JSON.parse(process.env.CALM||'[false,true]'))for (const seed of JSON.parse(process.env.SEEDS||'[29,18]')){
 const p=await browser.newPage({viewport:{width,height:width===667?375:390},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(120000)
 if(process.env.SLOW){
   const cdp=await p.context().newCDPSession(p)
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.SLOW)})
 }
 const trials=config[seed]
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed='+seed+'&home=red&away=blue&tick='+trials[0][0])
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive())
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab')
  g.loop.sleep();g.sound.mute=true
  let now=performance.now()
  window.frame=()=>g.step(now+=1000/60,1000/60)
  window.frame()
  window.lab={s,g,c,r:c.runner}
  window.sample=()=>{
   const {s, r}=window.lab
   const stage=s.stage, snap=stage.ctx.snap
   const all=[...stage.bodies.map((b,i)=>[b,snap.players[i].man,snap.changes.some(c=>c.player===i)?'off':'floor',s.bodies[i]]), ...stage.bench.seats.map((b,i)=>[b,b.man,b.doing,s.bench[i]])]
   let wrong=0
   const men=all.map(([b,id,job,drawn])=>{
    if(drawn.man!==stage.men[id]||drawn.man.number!==snap.men[id].num)wrong++
    const {x,ground,picture:f}=b
    return {id,job,walk:!!b.atTable,x:x/24+ground/12,y:ground/12-x/24,view:f.view,anim:f.anim,exit:f.exit}
   })
   if(new Set(men.map(q=>q.id)).size!==20)wrong++
   const visible=s.popups.filter(p=>p.text.visible),labels=visible.map(p=>p.text.text)
   let clipped=0
   for(const p of visible){
     if(!p.text.text.includes('FOULED OUT'))continue
     const bounds=p.text.getBounds(),room=s.captionWindow
     if(bounds.left<room.x-1||bounds.right>room.x+room.w+1||bounds.top<room.y-1||bounds.bottom>room.y+room.h+1)clipped++
   }
   return {time:stage.ctx.time,tick:r.tick,labels,men,wrong,clipped,balls:s.bodies.filter(b=>b.ball).length+Number(s.ball.visible)}
  }
 })
 for(const speed of JSON.parse(process.env.SPEEDS||'[1,4]')){
  const name=[engine.name(),width,calm?'reduced':'normal','x'+speed,'s'+seed].join('-')
  const path=dir+'/'+label+'/'+name
  const snaps=[]
  for(const [start,end,capture] of trials){
   await p.evaluate(({start,speed})=>{
    const {c,r}=window.lab;r.pause();c.seek(start);window.frame()
    r.setSpeed(speed);c.play()
    window.rows=window.rows||[]
    window.last=null
   },{start,speed})
   const shots=process.env.NOSHOTS?[]:process.env.FEW?capture.filter(t=>[11282,11286,11314,11342,11355,11364,5506,11525].includes(t)):capture
   for(const tick of [...shots,end]){
    const snap=await p.evaluate(tick=>{
      const {s,r}=window.lab
      for(let k=0;k<2400 && s.stage.ctx.time+1e-5<tick&&!r.finished;k++){
        const start=performance.now()
        window.frame()
        const ms=performance.now()-start
        const now=window.sample(),prev=window.last
        let peak=0,gap=50
        if(prev&&now.time>prev.time+1e-4)for(const a of now.men){
         if(a.job==='floor'&&!a.walk)continue
         const b=prev.men.find(p=>p.id===a.id)
         const v=Math.hypot(a.x-b.x,a.y-b.y)/((now.time-prev.time)*0.05)
         peak=Math.max(v,peak)
         if(a.job==='back'||a.job==='up')for(const other of now.men)if(other.id!==a.id&&(other.job!=='floor'||other.walk))gap=Math.min(gap,Math.hypot(a.x-other.x,a.y-other.y))
        }
        window.rows.push([now.time,ms,now.wrong,now.balls,peak,gap,now.clipped])
        window.last=now
      }
      return window.sample()
    },tick)
    assert(snap.time>=tick-1e-5,name+'/'+tick+' stalled '+snap.time)
    if(tick!==end){
     snaps.push(snap)
     await p.screenshot({path:path+'-t'+tick+'.png',scale:'css'})
    }
   }
  }
  const info=await p.evaluate(seed=>{
    const {c,s,r}=window.lab
    const backwards=[]
    for(const tick of seed===29?[11331,11256,11290,11289,11331]:[11342,11279,11336,11337,11342]){
      c.seek(tick);window.frame();backwards.push(window.sample())
    }
    c.seek(1e6)
    const match={events:r.history.slice(),tick:r.tick,score:r.cur.score,men:r.cur.men}
    const rows=window.rows;window.rows=[]
    return {rows,match,backwards,calm:s.calm}
  },seed)
  assert.equal(info.calm,calm)
  assert.deepEqual(info.backwards.at(-1).men.map(({id,job})=>[id,job]),info.backwards[0].men.map(({id,job})=>[id,job]))
  assert(info.rows.every(a=>a[2]===0&&a[3]===1))
  if(label.startsWith('after')){
   assert.deepEqual(info.backwards.at(-1).men,info.backwards[0].men)
   assert(info.rows.every(a=>!a[6]),'clipped foul-out label')
  }
  assert(info.backwards.every(a=>a.wrong===0&&a.balls===1))
  assert.deepEqual(errors,[])
  const ms=info.rows.map(a=>a[1]).sort((a,b)=>a-b)
  const q=f=>+ms[Math.floor(ms.length*f)].toFixed(2)
  const summary={name,digest:digest(info.match),score:info.match.score,events:info.match.events.length,frames:ms.length,peak:Math.max(...info.rows.map(a=>a[4])),gap:Math.min(...info.rows.map(a=>a[5])),p50:q(.5),p95:q(.95),p99:q(.99),max:+ms.at(-1).toFixed(2),over:ms.filter(t=>t>16.7).length}
  console.log(JSON.stringify(summary))
  writeFileSync(path+'.json',JSON.stringify({summary,snaps,...info}))
 }
 await p.close()
}
}finally{await browser.close()}
