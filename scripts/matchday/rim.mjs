import {chromium,webkit} from '../../after/node_modules/playwright-core/index.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const wanted={"667": {"1": [1704, 1705, 1706, 1708, 1710, 1712, 7942, 7945, 7946, 7947, 7948, 7949, 7951], "1172": [11773, 11777, 11779, 11780, 11781, 11783], "11": [2145, 2146, 2148, 2149, 2152, 2158, 5735, 5736, 5738, 5739, 5741, 5748, 10289, 10290, 10292, 10293, 10296, 10302, 3590, 3594, 3601, 3602, 3603, 3604], "6": [6191, 6192, 6193, 6194, 6196, 6198]}, "844": {"1": [2863, 2864, 2865, 2866, 2868, 2870, 805, 806, 807, 809, 811, 813, 105, 106, 107, 108, 109, 110, 983, 984, 985, 986, 988, 991, 3518, 3519, 3520, 3521, 3523, 3526, 7942, 7945, 7946, 7947, 7948, 7949, 7951], "1172": [11773, 11777, 11779, 11780, 11781, 11783], "11": [5736, 5739, 5741, 5748, 5755, 5757, 10290, 10293, 10296, 10302, 10314, 10317, 3590, 3594, 3601, 3602, 3603, 3604], "7": [579, 583, 584, 586, 593, 596], "6": [6191, 6192, 6193, 6194, 6196, 6198]}}
const cases={
  7:[[475,775,[547,558,563,564,565,566,567,568,570,576,579,582,583,584,585,586,588,593,596,652,664,685,733]]],
  1:[[72,134,[103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,120]],[775,835,[793,797,800,803,805,806,807,808,809,810,811,812,813,814,815,816,819,823]],[950,1012,[981,983,984,985,986,987,988,989,990,991,992,995,999,1004]],[1669,1736,[1680,1693,1699,1702,1703,1704,1705,1706,1707,1708,1709,1710,1711,1712,1713,1714,1716,1719,1722,1724,1726,1728]],[2831,2899,[2857,2861,2862,2863,2864,2865,2866,2867,2868,2869,2870,2871,2872,2874,2876,2881,2884,2886]],[3490,3551,[3516,3518,3519,3520,3521,3522,3523,3524,3525,3526,3527,3530,3533,3535,3541]],[4248,4314,[4260,4266,4273,4296,4301,4302,4303,4305,4310]],[5094,5146,[5117,5119,5120,5122,5123,5124,5126,5129,5131,5132,5133,5134,5137,5139]],[9482,9520,[9496,9498,9502,9506,9510,9514,9515,9516]]],
  1172:[[11720,11799,[11748,11752,11754,11755,11756,11757,11758,11759,11760,11761,11762,11765,11770,11773,11776,11777,11778,11779,11780,11781,11782,11783,11785,11788,11791]]],
  11:[[2114,2170,[2145,2146,2147,2148,2149,2150,2152,2157,2158,2159,2164,2169]],[5706,5767,[5735,5736,5737,5738,5739,5740,5741,5747,5748,5749,5754,5755,5756,5757,5762]],[10262,10327,[10289,10290,10291,10292,10293,10294,10296,10301,10302,10303,10308,10314,10315,10317,10322]]],
  6:[[6159,6234,[6182,6191,6192,6193,6194,6195,6196,6197,6198,6201,6206,6210,6214,6218]]],
  344:[[3014,3061,[3044,3045,3052,3057,3058,3059,3060]]],
  23:[[9077,9123,[9107,9110,9113,9114,9115,9116,9117,9118]]]
}
cases[1].push([7927, 7958, [7942, 7945, 7946, 7947, 7948, 7949, 7951]])
cases[11].push([3583, 3611, [3590, 3594, 3601, 3602, 3603, 3604]])
const [tag,port,...seeds]=process.argv.slice(2)
const width=Number(process.env.DW||844),height=width===844?390:375
const speed=Number(process.env.SPEED||1),calm=width===667,engine=process.env.WK?webkit:chromium
const fps=Number(process.env.FPS||60),mode=process.env.MODE||'shots'
const name=[tag,engine.name(),width,speed,calm?'calm':'live'].join('-')
const b=await engine.launch()
mkdirSync(mode+'-'+tag,{recursive:true})
const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex')
try{
for(const id of seeds){
 const seed=Number(id),path=mode+'-'+tag+'/'+name+'-'+seed
 const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block',reducedMotion:calm?'reduce':'no-preference'})
 const errs=[]
 p.on('pageerror',e=>errs.push(e.message))
 p.setDefaultTimeout(60000)
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed='+seed+'&home=red&away=blue&tick='+cases[seed][0][0])
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive())
 await p.waitForTimeout(300)
 const fixture=await p.evaluate(({speed,fps})=>{
   const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab'),r=c.runner
   g.loop.sleep();r.pause();if(g.sound)g.sound.mute=true
   window.t=performance.now();window.next=()=>{let d=1000/fps;g.step(window.t+=d,d)}
   window.next()
   const m=c.record()
   window.scene=s
   window.n=0;window.rows=[];window.bad=[];window.drifts=[]
   r.setSpeed(speed)
   return {ticks:m.ticks,events:m.events,score:m.score,side:c.side,now:r.tick,playing:r.playing,calm:s.calm}
 },{speed,fps})
 assert.equal(fixture.calm,calm)
 let captured=0
 for(const [start,end,shots] of cases[seed]){
   await p.evaluate(({start,speed})=>{
     const {ctrl:c}=window.__hooplab
     c.seek(start);window.next();c.runner.setSpeed(speed);c.play()
   },{start,speed})
   let state
   const targets=mode==='video'?Array.from({length:225},(_,i)=>start+20*i/15):mode==='extra'?shots.filter(t=>wanted[width][seed]?.includes(t)):[]
   for(const tick of [...targets,end]){
     state=await p.evaluate(({tick,fps})=>{
       const {ctrl:c}=window.__hooplab,s=window.scene,stage=s.stage,r=c.runner
       const current=()=>stage.ctx.time
       for(let i=0;i<fps*30&&current()+1e-5<tick;i++){
        if(r.finished)break;if(!r.playing)r.play()
        const before=performance.now()
        window.next()
        const ms=performance.now()-before,a=current()
        const count=s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)
        if(count!==1)window.bad.push([a,r.tick,count])
        const b=stage.ball,cam=s.cameras.main,seen=b.by>=0?s.bodies[b.by].ball:s.ball.visible
        if(!seen)window.drifts.push([a,r.tick,b.by])
        window.rows.push({time:a,tick:r.tick,ms,x:b.x,y:b.ground-b.height,by:b.by,ball:stage.ctx.snap.ball.kind,
           rim:s.hoops.map(x=>x.net),spin:s.ball.visible?Number(s.ball.frame.name):null,pace:s.how?.pace??1,
           score:stage.ctx.snap.score,phase:stage.ctx.snap.phase,depth:b.depth,
           screen:[(b.x-cam.worldView.x)*cam.zoom/2,(b.ground-b.height-cam.worldView.y)*cam.zoom/2]})
       }
       return {a:current(),tick:r.tick,finished:r.finished,n:window.n++}
     },{tick,fps})
     if(state.a+1e-5<tick&&!state.finished)throw Error('stalled '+JSON.stringify({state,tick}))
     if(tick!==end){
       const shot=mode==='video'?String(captured).padStart(4,'0'):tick
       await p.screenshot({path:path+'-'+shot+'.png',scale:'css'})
       captured++
     }
   }
   const h=await p.evaluate(()=>window.__hooplab.ctrl.runner.history)
   assert.deepEqual(h,fixture.events.filter(e=>e.tick<=state.tick))
 }
 const result=await p.evaluate(({start,fps})=>{
   const {ctrl:c}=window.__hooplab,s=window.scene,r=c.runner
   c.seek(start+1);window.next(); c.seek(start);window.next()
   const seek={tick:r.tick,by:s.stage.ball.by,count:s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)}
   document.querySelector('[data-watch="highlights"]').click()
   for(let f=0;f<fps;f++)window.next()
   const switchCount=s.bodies.filter(x=>x.ball).length+Number(s.ball.visible)
   c.seek(1e6)
   return {rows:window.rows,bad:window.bad,drifts:window.drifts,final:r.cur.score,seek,switchCount,events:r.history,ticks:r.tick}
 },{start:cases[seed][0][0],fps})
 assert.deepEqual(result.events,fixture.events)
 assert.equal(result.seek.tick,cases[seed][0][0])
 assert.equal(result.seek.count,1)
 assert.equal(result.switchCount,1)
 assert.deepEqual(result.bad,[])
 assert.deepEqual(result.drifts,[])
 assert.deepEqual(errs,[])
 const ms=result.rows.map(a=>a.ms).sort((a,b)=>a-b)
 const pctl=v=>+ms[Math.floor(ms.length*v)].toFixed(2)
 const stat={name,seed,speed,fps,frames:ms.length,captured,seconds:+(ms.length/fps).toFixed(2),p50:pctl(.5),p95:pctl(.95),p99:pctl(.99),max:+ms.at(-1).toFixed(2),events:fixture.events.length,digest:hash(result.events),final:result.final}
 console.log(JSON.stringify(stat))
 writeFileSync(path+'.json',JSON.stringify({stat,...result}))
 await p.close()
}
}finally{await b.close()}
