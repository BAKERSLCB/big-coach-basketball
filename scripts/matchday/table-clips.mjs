import {chromium} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const [tag,port]=process.argv.slice(2)
const path=(process.env.PROOF_OUT||'.')+'/clips'
mkdirSync(path,{recursive:true})
const browser=await chromium.launch()
try {
for(const [name,width,height,seed,tick,seconds] of [['table',667,375,29,11250,6],['foul',844,390,18,11316,4]]) {
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'no-preference',serviceWorkers:'block'})
 const errors=[]
 p.setDefaultTimeout(90000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed='+seed+'&home=red&away=blue&tick='+tick)
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive())
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab')
  g.loop.sleep();g.sound.mute=true
  let now=performance.now()
  window.frame=()=>g.step(now+=1000/60,1000/60)
  window.frame()
  window.lab={s,g,c,r:c.runner}
  c.runner.setSpeed(1);c.play()
 })
 const dest=path+'/'+tag+'-'+name
 const proc=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','png','-i','-','-an','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-preset','fast','-crf','15','-movflags','+faststart',dest+'.mp4'],{stdio:['pipe','inherit','inherit']})
 const status=once(proc,'exit')
 const rows=[]
 try {
 for(let i=0;i<seconds*30;i++){
   const a=await p.evaluate(i=>{
     const {s,r}=window.lab
     if(i){window.frame();window.frame()}
     const ball=s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)
     const labels=s.popups.filter(p=>p.text.visible).map(p=>p.text.text)
     return {time:s.stage.ctx.time,ball,labels}
   },i)
   assert.equal(a.ball,1)
   rows.push(a)
   const b=await p.screenshot({scale:'device'})
   if(!proc.stdin.write(b))await once(proc.stdin,'drain')
 }
 } finally {proc.stdin.end()}
 assert.deepEqual(errors,[])
 assert.equal((await status)[0],0)
 writeFileSync(dest+'.json',JSON.stringify(rows))
 console.log(dest,rows.length,rows.at(0),rows.at(-1))
 await p.close()
}
}finally{await browser.close()}
