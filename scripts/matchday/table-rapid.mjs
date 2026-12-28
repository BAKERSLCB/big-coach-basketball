import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [label,port]=process.argv.slice(2)
const root=process.env.PROOF_OUT||'.'
const engine=process.env.WK?webkit:chromium
const dir=root+'/'+label+'/timeout'
mkdirSync(dir,{recursive:true})
const width=process.env.WK?667:844,height=process.env.WK?375:390
const browser=await engine.launch()
try{
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:process.env.WK?'reduce':'no-preference'})
 const errors=[]
 p.on('pageerror',x=>errors.push(x.message))
 p.setDefaultTimeout(90000)
 const key=engine.name()+'-18'
 const route='http://127.0.0.1:'+port+'/#hooplab?seed=18&home=red&away=blue&tick=11938&calls=11951h.timeout.f5-6-7-8-9'
 await p.goto(route)
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===11938)
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {game:g,ctrl:c}=window.__hooplab
  const s=g.scene.getScene('HoopLab'),r=c.runner
  g.loop.sleep()
  g.sound.mute=true
  let now=performance.now(),frames=0,bad=0
  const picture=()=>{
    const stage=s.stage,snap=stage.ctx.snap
    const ids=[...snap.players.map(p=>p.man),...stage.bench.seats.map(t=>t.man)]
    if(new Set(ids).size!==20||[...s.bodies,...s.bench].some((b,i)=>b.man!==stage.men[ids[i]]))bad++
    if(s.bodies.filter(b=>b.ball).length+Number(s.ball.visible)!==1)bad++
    return stage.bench.seats.filter(t=>t.side==='home').map(t=>({id:t.man,shirt:snap.men[t.man].num,doing:t.doing,x:t.x,y:t.ground}))
  }
  const frame=()=>{g.step(now+=1000/60,1000/60);frames++}
  c.play()
  window.reportAt=(stop,jump)=>{
   if(jump){c.pause();r.seek(stop);frame()}
   else while(r.tick<stop&&frames<2700&&!r.finished){frame();picture()}
   return {tick:r.tick,frames,bad,men:picture(),events:r.history.map(e=>[e.tick,e.kind,e.man,e.off,e.player,e.side]),score:r.cur.score}
  }
 })
 const rows=[]
 for(const t of [11951,12041,12151,12401,12550,12401]){
  const jump=rows.length===5
  const data=await p.evaluate(([t,j])=>window.reportAt(t,j),[t,jump])
  assert.equal(data.tick,t)
  assert.equal(data.bad,0)
  const {events,...rest}=data
  if(t>11951)assert.ok(events.some(([tick,kind])=>tick===11952&&kind==='timeout'))
  if(t>=12151)assert.ok(events.filter(([tick,kind,,,,side])=>tick>=11951&&kind==='substitution'&&side==='home').length>=4)
  const digest=createHash('sha256').update(JSON.stringify(events)).digest('hex')
  rows.push({...rest,digest,jump})
  await p.screenshot({path:dir+'/'+key+'-'+t+(jump?'-seek':'')+'.png',scale:'css'})
 }
 writeFileSync(dir+'/'+key+'.json',JSON.stringify(rows,null,2))
 assert.deepEqual(errors,[])
 const late=rows.filter(x=>x.tick>=12151)
 console.log(engine.name(),label,'frames',rows.at(-1).frames,'returning at 12151, 12401, 12550 and 12401 after rewind',late.map(x=>x.men.filter(m=>m.doing!=='sat').map(m=>m.shirt)))
 if(label==='after'){
  const before=JSON.parse(readFileSync(root+'/before/timeout/'+key+'.json'))
  const trace=a=>a.map(({tick,frames,digest,score})=>[tick,frames,digest,score])
  assert.deepEqual(trace(rows),trace(before))
  assert.deepEqual(rows[3].men,rows[5].men)
  for(const x of late)assert.deepEqual(x.men.filter(m=>m.doing!=='sat'),[],'Still moving at '+x.tick)
 }
 await p.close()
}finally{await browser.close()}
