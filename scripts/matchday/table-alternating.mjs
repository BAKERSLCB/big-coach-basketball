import {webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.env.PROOF_OUT, ports=[52740,52741], w=Number(process.env.WIDTH||667)
if(!dir)throw Error("Set PROOF_OUT")
mkdirSync(dir,{recursive:true})
const browsers=[],pages=[],errors=[]
const compare=async(seed,regular,through,instances)=>{
 const variants=['before','after']
 for(let i=0;i<2;i++){
   const p=pages[i]
   await p.goto('http://127.0.0.1:'+ports[i]+'/?try='+seed+'#hooplab?seed='+seed+'&home=red&away=blue&tick='+regular,{waitUntil:'load'})
   await p.waitForFunction(x=>window.__hooplab?.game.scene.getScene('HoopLab')?.lastTick===x,regular)
   await p.evaluate(async()=>{
     await document.fonts.ready
     const {game,ctrl}=window.__hooplab
     game.loop.sleep()
     game.sound.mute=true
     const s=game.scene.getScene('HoopLab'),r=ctrl.runner
     let now=performance.now()
     const step=()=>game.step(now+=1000/60,1000/60)
     window.startTest=([t,speed])=>{
       game.loop.sleep()
       ctrl.pause();ctrl.seek(t);step()
       r.setSpeed(speed);ctrl.play()
     }
     window.visit=frames=>{
       const times=[]
       let bad=0
       for(let k=0;k<frames;k++){
         const t=performance.now()
         step()
         times.push(performance.now()-t)
         if(s.bodies.filter(b=>b.ball).length+Number(s.ball.visible)!==1)bad++
       }
       return {time:s.stage.ctx.time,score:r.cur.score,events:r.history.length,bad,times}
     }
   })
 }
 const timing=a=>{
   const sort=[...a].sort((a,b)=>a-b),r=x=>+x.toFixed(2)
   return {frames:a.length,p50:r(sort[Math.floor(.5*sort.length)]),p95:r(sort[Math.floor(.95*sort.length)]),p99:r(sort[Math.floor(.99*sort.length)]),mean:r(a.reduce((x,y)=>x+y,0)/a.length),over:a.filter(x=>x>16.7).length,max:r(sort.at(-1))}
 }
 const results=[]
 for(const speed of [1,4]){
  const block=speed===1?30:15
  const count=Math.ceil((through-regular)*3/speed/block)
  for(let rep=0;rep<=instances;rep++){
   for(const p of pages)await p.evaluate(args=>window.startTest(args),[regular,speed])
   const data=[[],[]],blocks=[],bad=[0,0]
   for(let j=0;j<count;j++){
    const current=[]
    for(const k of (j+rep)%2?[0,1]:[1,0]){
      current[k]=await pages[k].evaluate(n=>window.visit(n),block)
      data[k].push(...current[k].times)
      bad[k]+=current[k].bad
    }
    const key=v=>[v.time,v.events,v.score]
    assert.deepEqual(key(current[0]),key(current[1]))
    blocks.push({to:current[0].time,first:(j+rep)%2===1?'before':'after',cost:current.map(q=>q.times.reduce((a,b)=>a+b,0))})
   }
   assert.deepEqual(bad,[0,0])
   assert.deepEqual(errors,[])
   const line={seed,w,speed,rep,warmup:!rep,summary:data.map(timing)}
   console.log(JSON.stringify(line))
   results.push({...line,blocks,data})
   writeFileSync(dir+'/compare-'+w+'-'+seed+'.json',JSON.stringify(results))
  }
  const pairs=results.filter(q=>!q.warmup&&q.speed===speed)
  const both={seed,w,speed,before:timing(pairs.flatMap(q=>q.data[0])),after:timing(pairs.flatMap(q=>q.data[1]))}
  console.log('Paired',JSON.stringify(both))
 }
}
try{
 for(const port of ports){
   const b=await webkit.launch()
   browsers.push(b)
   const p=await b.newPage({viewport:{width:w,height:w===667?375:390},deviceScaleFactor:2,hasTouch:true,isMobile:true,serviceWorkers:'block'})
   p.setDefaultTimeout(130000)
   p.on('pageerror',e=>errors.push(String(e)))
   pages.push(p)
 }
 await compare(29,11241,11541,3)
 if(process.env.WITH_FOUL)await compare(18,11259,11559,2)
}finally{for(const b of browsers)await b.close()}
