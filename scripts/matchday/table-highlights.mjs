import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [tag,port]=process.argv.slice(2)
const folder=(process.env.PROOF_OUT||'.')+'/'+tag+'/highlights'
mkdirSync(folder,{recursive:true})
const engine=process.env.WK?webkit:chromium
const browser=await engine.launch()
try {
for(const width of [667,844]) {
 const calm=width===844
 const key=engine.name()+'-'+width
 const p=await browser.newPage({viewport:{width,height:width===667?375:390},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'})
 const errors=[]
 p.setDefaultTimeout(120000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed=29&home=red&away=blue&tick=4390')
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive())
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab')
  g.loop.sleep();g.sound.mute=true
  let now=performance.now()
  window.frame=()=>g.step(now+=1000/60,1000/60)
  window.frame()
  window.lab={s,g,c,r:c.runner}
  c.runner.setSpeed(1)
  document.querySelector('[data-watch="highlights"]').click()
  window.rows=[]
 })
 for(const count of [150,300,450]){
   const info=await p.evaluate(count=>{
     const {s,r}=window.lab
     for(let i=0;i<count;i++){
       if(!r.playing&&!r.finished)r.play()
       window.frame()
       const stage=s.stage,snap=stage.ctx.snap
       const man=[...s.bodies.map((b,k)=>[b,snap.players[k].man]),...s.bench.map((b,k)=>[b,stage.bench.seats[k].man])]
       const wrong=man.filter(([b,id])=>b.man!==stage.men[id]||b.man.number!==snap.men[id].num).length
       const balls=s.bodies.filter(b=>b.ball).length+Number(s.ball.visible)
       window.rows.push([r.tick,snap.tick,balls,wrong,new Set(man.map(([b,id])=>id)).size])
     }
     return {tick:r.tick,frame:window.rows.length}
   },count)
   await p.screenshot({path:folder+'/'+key+'-t'+info.tick+'-frame'+info.frame+'.png',scale:'css'})
 }
 const result=await p.evaluate(()=>{
    const {s,r}=window.lab
    document.querySelector('[data-watch="result"]').click()
    window.frame()
    return {finished:r.finished,calm:s.calm,rows:window.rows,match:{events:r.history,tick:r.tick,score:r.cur.score,men:r.cur.men}}
 })
 assert.equal(result.finished,true)
 assert.equal(result.calm,calm)
 assert.equal(result.rows.length,900)
 assert(result.rows.every(a=>a[2]===1&&a[3]===0&&a[4]===20),'disappearing player or ball '+JSON.stringify(result.rows.find(a=>a[2]!==1||a[3]!==0||a[4]!==20)))
 assert(result.rows.at(-1)[0]>result.rows[0][0]+150)
 assert.deepEqual(errors,[])
 const digest=createHash('sha256').update(JSON.stringify(result.match)).digest('hex')
 console.log(tag,key,digest,result.rows[0],result.rows.at(-1))
 writeFileSync(folder+'/'+key+'.json',JSON.stringify({digest,...result}))
 await p.close()
}
}finally{await browser.close()}
