import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const [path,port]=process.argv.slice(2)
const engine=process.env.WK?webkit:chromium
const browser=await engine.launch()
mkdirSync(path,{recursive:true})
try {
for(const width of [844,667])for(const calm of [false,true]) {
const p=await browser.newPage({viewport:{width,height:width===667?375:390},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:calm?'reduce':'no-preference',serviceWorkers:'block'})
await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed=18&home=red&away=blue&tick=11330')
await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive())
await p.evaluate(async()=>{
 await document.fonts.ready
 const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab')
 g.loop.sleep();g.sound.mute=true
 let now=performance.now()
 window.frame=()=>g.step(now+=1000/60,1000/60)
 window.frame()
 window.lab={s,g,c,r:c.runner,seen:0,over:0,edge:0}
 c.play()
})
for(const t of [11347,11355,11368]){
 const stat=await p.evaluate(t=>{
  const lab=window.lab,{s,r}=lab
  for(let i=0;i<100&&s.stage.ctx.time<t;i++){
    window.frame()
    const label=s.popups.find(p=>p.text.visible&&p.text.text.includes('FOULED OUT'))
    if(!label)continue
    lab.seen++
    const bounds=label.text.getBounds()
    const room=s.captionWindow
    if(bounds.left<room.x-1 || bounds.right>room.x+room.w+1 || bounds.top<room.y-1 || bounds.bottom>room.y+room.h+1)lab.edge++
    for(const p of [s.stage.bodies.find((_,i)=>s.stage.ctx.snap.players[i].man===19),s.stage.bench.seats.find(t=>t.man===14)]){
      const mid=p.ground-28
      if(p.x+6>bounds.left&&p.x-6<bounds.right&&mid+7>bounds.top&&mid-7<bounds.bottom)lab.over++
    }
  }
  return {seen:lab.seen,over:lab.over,edge:lab.edge}
 },t)
 if(t===11368) console.log({width,calm,...stat})
 else if(!calm)await p.screenshot({path:path+'/'+engine.name()+'-'+width+'-'+t+'.png',scale:'css'})
 if(t===11368&&!process.env.RED){ assert(stat.seen>65);assert.equal(stat.over,0);assert.equal(stat.edge,0) }
}
await p.close()
}
}finally{await browser.close()}
