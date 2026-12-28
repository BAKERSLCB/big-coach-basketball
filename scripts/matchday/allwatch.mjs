import {proof} from "./club-game.mjs"
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
 async function seedCase(page,seed){
 return page.evaluate(async seed=>{
  const [{startLeagueCareer},{getState},{previewLeagueEntry},{confirmLeagueEntry},{controlledSportingInterval},{registerAllSystems},{advanceWeek},{bus},{makeRng},{generateProspects},{admitRecruitIntake},{signedState},{autoPick}]=await Promise.all(['/src/systems/leagueCareerSetup.ts','/src/core/state.ts','/src/systems/leagueEntry.ts','/src/systems/leagueEntryCommit.ts','/src/qa/leagueCareer.ts','/src/qa/soak.ts','/src/core/time.ts','/src/core/events.ts','/src/utils/rng.ts','/src/systems/youth.ts','/src/systems/playerCareer.ts','/src/systems/freeagency.ts','/src/systems/lineup.ts'].map(f=>import(f)))
  localStorage.clear()
  bus.clear()
  await (await import("/src/core/storage/writerSession.ts")).acquireSlotWriterSession(1,null)
  const init=await startLeagueCareer({clubName:'Riverside',seed},{slot:1,expectedOriginal:null})
  if(!init.ok)throw Error(init.message)
  const preview=previewLeagueEntry(getState(),getState().competitions.world.profile.startingDivisionId)
  if(!preview.ok)throw Error(preview.message)
  const entry=confirmLeagueEntry(preview.preview)
  if(!entry.ok)throw Error(entry.message)
  registerAllSystems()
  const clock=await import('/src/core/time.ts')
  const msgs=[]
  bus.on('ui:notify',m=>msgs.push(m.text))
  bus.on('match:started',m=>msgs.push(m.live.seed))
  for(let j=0;j<4;j++){
   controlledSportingInterval(true)
   for(let i=0;i<400&&clock.weekHeld();i++)await new Promise(r=>setTimeout(r,12))
   if(getState().week!==j+2)throw Error(JSON.stringify([getState().week,clock.weekHeld(),clock.failedIntervalProblem(),msgs]).slice(0,470))
  }
  const s=getState()
  if(s.week!==5)throw Error('stuck week '+s.week)
  const intake=admitRecruitIntake(s,[{player:generateProspects(makeRng(17),2)[0],cohort:{kind:'academy',level:2}}])
  const kid=intake.players[0]
  const join=signedState({...s,money:1e6,freeAgents:[...s.freeAgents,kid],playerPopulation:intake.playerPopulation},kid.id)
  if(!join.state)throw Error(join.message)
  const lineup=autoPick(s.squad)
  lineup.bench=[join.signed.id,...lineup.bench.slice(1)]
  const state={...join.state,lineup,settings:{...join.state.settings,muted:true,watch:'full'}}
  localStorage.clear()
  localStorage.setItem('hoops-sim-save-slot-1',JSON.stringify(state))
  return {seed,id:kid.id,name:kid.name,week:state.week}
 },seed)
 }
import {createHash} from 'node:crypto'
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
await proof('first',async(page,folder,engine)=>{
 const check=page.url(),url=new URL('/?e2e',check).href
 const changed=!process.env.BASELINE
 page.setDefaultTimeout(35000)
 page.on('pageerror',err=>console.log('error',err.message))
 const row=await seedCase(page,825)
 const raw=await page.evaluate(()=>localStorage.getItem('hoops-sim-save-slot-1'))
 const batch=[[844,false,'full'],[667,true,'highlights'],[667,false,'skip']]
 let wanted
 for(const [width,calm,mode] of batch){
 const out=folder+'/'+width+'-'+mode
 await fs.mkdir(out,{recursive:true})
 if(page.url()!==check)await page.goto(check)
 await page.setViewportSize({width,height:width===667?375:390})
 await page.emulateMedia({reducedMotion:calm?'reduce':'no-preference'})
 await page.evaluate(value=>{localStorage.clear();localStorage.setItem('hoops-sim-save-slot-1',value)},raw)
 await page.goto(url)
 await page.locator('[data-nrl-continue-1]').first().click()
 await page.waitForFunction(()=>window.__nrlGame?.scene.isActive('Grounds'))
 await page.locator('[data-expansion-work]').click()
 await page.waitForTimeout(400)
 const skip=page.locator('.nrl-tutorial-skip').first()
 if(await skip.isVisible())await skip.click()
 await page.waitForTimeout(400)
 const listen=async()=>page.evaluate(async()=>{
   const {bus}=await import('/src/core/events.ts')
   bus.on('match:finished',v=>window.played=v.result)
 })
 await listen()
 await page.evaluate(async()=>{const {advanceWeek}=await import('/src/core/time.ts');advanceWeek()})
 await page.waitForSelector('[data-tip-off]')
 const hold=async()=>page.evaluate(async()=>{
   const g=window.__nrlGame,m=g.scene.getScene('Match')
   await document.fonts.ready
   g.loop.sleep()
   window.now=performance.now()
   window.cost=[]
   window.advance=()=>{const t=performance.now();g.step(window.now+=1000/60,1000/60);window.cost.push(performance.now()-t)}
   m.runner.pause()
 })
 let moments=[],times=[],resume=[]
 if(mode==='skip'){
  await page.locator('[data-match-panel] [data-watch="result"]').first().dblclick()
 }else{
  await hold()
  const travel=await page.evaluate(mode=>{
    const m=window.__nrlGame.scene.getScene('Match')
    if(mode==='highlights')document.querySelector('[data-match-panel] [data-watch="highlights"]').click()
    document.querySelector('[data-tip-off]').click()
    m.runner.setSpeed(8)
    m.runner.play()
    const report={stops:[],call:false,point:false,scoreTickSeen:false,watched:m.watching.mode,frames:0,seq:[]}
    window.receipt=report
    return {tick:m.runner.tick,seed:m.match.live.seed,watch:m.watch.mode}
  },mode)
  console.log('open',travel)
  if(mode==='full')assert.equal(travel.tick,0)
  else assert(travel.tick>0&&travel.tick<4253)
  assert.equal(travel.seed,33634333)
  assert.equal(travel.watch,mode)
  for(let pass=0;pass<110;pass++){
    const stat=await page.evaluate(()=>{
      const m=window.__nrlGame.scene.getScene('Match'),r=m.runner,w=window.receipt
      for(let i=0;i<175&&!r.finished;i++){
        if(m.watching.waiting){w.stops.push(r.tick);m.watching.playOn()}
        const before=r.tick
        window.advance()
        if(r.tick-before>10)w.seq.push([before,r.tick])
        if(m.stage.ctx.time>=4253&&m.stage.ctx.time<4256)w.scoreTickSeen=true
        if(m.stage.bodies.some(b=>b.picture.signal?.kind==='debut'))w.point=true
        if(m.words.calls.some(c=>c.key.startsWith('make:first')))w.call=true
        w.frames++
      }
      return {tick:r.tick,done:r.finished,mode:m.watching.mode,wait:!!m.watching.waiting}
    })
    if(stat.done){
     const row=await page.evaluate(()=>{
       const m=window.__nrlGame.scene.getScene('Match')
       const meta={...window.receipt,tick:m.runner.tick,atEnd:m.watching.mode}
       for(let j=0;j<145&&!m.reported;j++)window.advance()
       window.__nrlGame.loop.wake()
       return {...meta,reported:m.reported}
     })
     times=await page.evaluate(()=>window.cost.slice(0,window.receipt.frames).sort((a,b)=>a-b))
     assert.equal(times.length,row.frames)
     assert(times.length>0)
     assert.equal(row.reported,true)
     assert.equal(row.atEnd,mode)
     assert.deepEqual([row.call,row.point,row.scoreTickSeen],[changed,changed,true])
     assert.equal(row.tick,12246)
     if(mode==='highlights')assert.deepEqual(row.stops,[2614,6154,8973])
     console.log('played',JSON.stringify(row).slice(0,260))
     await fs.writeFile(out+'/play.json',JSON.stringify(row,null,2))
     break
    }
    if(pass===109)throw Error('never finished '+JSON.stringify(stat))
  }
 }
 await page.waitForSelector('[data-report]')
 await page.locator('[data-report]').first().click()
 await page.locator('.hr-page').first().waitFor()
 await page.waitForTimeout(260)
 const paper=page.locator('.hr-page').first()
 const note=paper.locator('.hr-firsts')
 assert.equal(await note.count(),changed?1:0)
 if(changed){
   assert.match(await note.innerText(),/Tavaleosa/)
   assert.match(await note.innerText(),/Fenuamea/)
   assert.equal(await note.locator('p').count(),1)
 }
 // The report can open while other matches are still settling.
 // Compare the same completed week for every playback path.
 const printed=await page.evaluate(()=>window.__nrlState().week)
 await page.waitForFunction(()=>window.__nrlState()?.week===6)
 if(printed!==6)console.log('Finished settling week',printed)
 const result=await page.evaluate(id=>{
   const s=window.__nrlState(),r=window.played
   const kid=s.squad.find(x=>x.id===id)
   return {score:[r.homeScore,r.awayScore],week:s.week,cash:s.money,first:kid.firstBasket,events:r.events,stats:r.players,league:s.league,squad:s.squad,rewards:s.matchIncome}
 },row.id)
 const digest=hash(result)
 if(wanted)assert.equal(digest,wanted);else wanted=digest
 const record={engine,mode,width,calm,resume,score:result.score,eventCount:result.events.length,first:result.first,digest,frames:times.length,p95:times[Math.floor(.95*times.length)],moments}
 console.log(width,engine,mode,record.score,record.eventCount,digest.slice(0,10),record.p95,resume)
 await fs.writeFile(out+'/receipts.json',JSON.stringify(record,null,2))
 await page.screenshot({path:out+'/report.png'})
 if(changed) {
   const sizes=await page.evaluate(()=>{
     const rect=k=>document.querySelector(k).getBoundingClientRect()
     return [Math.ceil(rect('.nrl-rp-head .nrl-rp-tag').right-rect('.nrl-rp-left').right),
       Math.ceil(rect('.hr-firsts').bottom-rect('.nrl-rp-scroll').bottom),
       Math.floor(rect('.hr-firsts').top-rect('.nrl-rp-scroll').top)]
   })
   console.log('fit',...sizes)
   assert(sizes[0]<=1&&sizes[1]<=1&&sizes[2]>=-1,'First or score clipped '+JSON.stringify(sizes))
 }
 if(changed){
   await note.evaluate(e=>e.scrollIntoView({block:'center'}))
   await page.screenshot({path:out+'/first.png'})
 }
 }
})
