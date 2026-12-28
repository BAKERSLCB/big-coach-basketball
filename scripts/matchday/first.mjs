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
 const batch=process.env.SHORT?[[844,false,'watch']]:[[844,false,'watch'],[667,true,'watch'],[667,false,'resume'],[844,true,'skip'],[667,false,'highlights']]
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
 const leave=async()=>{
   await page.evaluate(()=>{const g=window.__nrlGame;g.scene.getScene('Match').runner.pause();g.loop.wake()})
   await page.locator('[data-match-exit]').first().click()
   await page.locator('[data-match-panel]').waitFor({state:'detached'})
   await page.reload()
   await page.locator('[data-nrl-continue-1]').first().click()
   await page.waitForSelector('[data-match-panel]')
   await hold()
   await listen()
   return page.evaluate(()=>window.__nrlGame.scene.getScene('Match').match.live.resumeAt)
 }
 let moments=[],frames=[],times=[],resume=[]
 if(mode==='watch'||mode==='resume'){
   await hold()
   const setup=await page.evaluate(()=>{
     const m=window.__nrlGame.scene.getScene('Match')
     document.querySelector('[data-tip-off]').click()
     m.runner.seek(4208)
     m.runner.play()
     for(let i=0;i<5;i++)window.advance()
     return [m.match.live.seed,m.runner.tick,m.runner.playing,m.runner.cur.score,m.watch.mode,m.calm]
   })
   assert.equal(setup[0],33634333)
   assert.equal(setup[4],'full')
   assert.equal(setup[5],calm)
   if(mode==='resume'){
     resume.push(await leave())
     assert(resume[0]>=4208&&resume[0]<4253)
     await page.evaluate(()=>window.__nrlGame.scene.getScene('Match').runner.play())
   }
   for(const tick of [4250,4253,4259,4266,4267,4270,4272,4275,4279,4283]){
     const sample=await page.evaluate(t=>{
       const m=window.__nrlGame.scene.getScene('Match')
       for(let i=0;i<420&&m.stage.ctx.time<t;i++)window.advance()
       const a=m.stage.bodies.flatMap((b,i)=>b.picture.signal?.kind==='debut'?[i]:[])
       return {tick:t,now:m.stage.ctx.time,a,calls:m.words.calls.filter(c=>c.key.startsWith('make:first')).map(c=>c.text),score:m.runner.cur.score}
     },tick)
     assert(Math.abs(sample.now-tick)<1,JSON.stringify(sample))
     const expected=changed&&tick>=4267&&tick<=4278
     assert.deepEqual(sample.a,expected?[6]:[],JSON.stringify(sample))
     if(tick<4253)assert.equal(sample.calls.length,0)
     moments.push(sample)
     await page.screenshot({path:out+'/'+tick+'.png'})
   }
   const end=await page.evaluate(()=>({cost:window.cost,events:window.__nrlGame.scene.getScene('Match').runner.history.filter(e=>e.tick===4253)}))
   assert.equal(end.events.find(e=>e.kind==='make').man,15)
   times=end.cost.sort((a,b)=>a-b)
   const said=moments.at(-1).calls
   assert.equal(said.length,changed?1:0)
   if(changed){assert.match(said[0],/Tavaleosa/);assert.match(said[0],/Fenuamea/)}
   if(mode==='resume'){
     resume.push(await leave())
     assert(resume[1]>4253)
     const again=await page.evaluate(()=>{const m=window.__nrlGame.scene.getScene('Match')
       m.runner.play();for(let i=0;i<20;i++)window.advance()
       return [m.stage.bodies.some(b=>b.picture.signal?.kind==='debut'),m.words.calls.some(c=>c.key.startsWith('make:first'))]})
     assert.deepEqual(again,[false,false])
   }
   await page.evaluate(()=>window.__nrlGame.loop.wake())
 }else if(mode==='highlights'){
   await page.locator('[data-match-panel] [data-watch="highlights"]').first().click()
   await page.locator('[data-tip-off]').first().click()
   await page.waitForTimeout(950)
 }
 for(let i=0;i<3;i++){
   if(await page.locator('[data-report]').count())break
   const result=page.locator('[data-match-panel] [data-watch="result"]').first()
   if(await result.count())await result.click()
   await page.waitForTimeout(750)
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
