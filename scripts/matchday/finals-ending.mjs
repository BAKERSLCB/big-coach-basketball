import {proof} from './finals-club-game.mjs'
import fs from 'node:fs/promises'
 async function seedCase(page,seed){
 return page.evaluate(async seed=>{
  const [{startLeagueCareer},{getState,loadState},{previewLeagueEntry},{confirmLeagueEntry},{controlledSportingInterval},{registerAllSystems},{advanceWeek},{bus},{hoopsSides},{clubFactory},{Runner,TICK_S}]=await Promise.all(['/src/systems/leagueCareerSetup.ts','/src/core/state.ts','/src/systems/leagueEntry.ts','/src/systems/leagueEntryCommit.ts','/src/qa/leagueCareer.ts','/src/qa/soak.ts','/src/core/time.ts','/src/core/events.ts','/src/match/club/sheets.ts','/src/match/club/match.ts','/src/match/core/engine.ts'].map(f=>import(f)))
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
  const div=getState().competitions.world.divisions.find(d=>d.id===getState().competitions.world.profile.startingDivisionId)
  const week=getState().competitions.instances.find(i=>i.id===div.instanceId).definition.slotCount
  for(let j=0;j<week-1;j++){
   controlledSportingInterval(true)
   for(let i=0;i<400&&clock.weekHeld();i++)await new Promise(r=>setTimeout(r,12))
   if(getState().week!==j+2)throw Error(JSON.stringify([getState().week,clock.weekHeld(),clock.failedIntervalProblem(),msgs]).slice(0,470))
  }
  const s=getState()
  const state={...s,settings:{...s.settings,muted:true,watch:'full',tutorialDone:true,hintsSeen:[]}}
  loadState(state)
  const raw=JSON.stringify(state)
  let m
  bus.on('match:started',v=>m=v)
  advanceWeek()
  if(!m)throw Error('No match at '+s.week)
  const {home,away,live}=m
  const sides=hoopsSides(home,away,live.difficultyEdge,live.injuryRate)
  const r=new Runner(clubFactory(sides,[],[]),live.seed)
  while(!r.finished)r.step()
  const end=r.history.at(-1)
  const gap=r.cur.score.home-r.cur.score.away
  let v=Math.abs(gap)
  let winner
  for(const e of [...r.history].reverse()){
    if(e.kind!=='make')continue
    v+=e.side===end.side?-e.points:e.points
    if(v<=0){winner=e;break}
  }
  const me=(home.clubId==='player'?home:away)
  return {seed,raw,week:s.week,fixture:m.fixture,home:home.name,away:away.name,captain:me.roster.find(p=>p.id===me.captain),seedMatch:live.seed,won:end.side===live.planSide,tick:r.tick,score:r.cur.score,late:(r.tick-winner.tick)*TICK_S,winner:winner.text}
 },seed)
}
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const pct=(xs,p=.95)=>xs.length ? +xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length*p)].toFixed(2):null
// Controlled qualifying rounds; both finals are played by the real engine.
await proof('endings',async(page,out,engine)=>{
 const check=page.url(),url=new URL('/?e2e',check).href
 const changed=!process.env.BASELINE
 page.setDefaultTimeout(45000)
 page.on('pageerror',err=>console.log('error',err.message))
 const receipts=[]
 for(const seed of (process.env.SEEDS||'820,821').split(',').map(Number)){
   await page.goto(check)
   const cache=process.env.CACHE&&process.env.CACHE+'/seed'+seed+'.json'
   const data=cache ? await fs.readFile(cache,'utf8').then(JSON.parse).catch(()=>seedCase(page,seed)) : await seedCase(page,seed)
   if(cache)await fs.writeFile(cache,JSON.stringify(data))
   const {raw,...row}=data
   console.log(engine,seed,row.score,row.late,row.won)
   let digest
   const modes=[[667,false,'watch'],[844,false,'watch'],[667,true,'watch'],[844,true,'watch'],
     [667,false,'skip'],[844,false,'highlights'],[667,false,'resume'],[844,false,'whistle'],[844,false,'fast']]
   for(const [width,calm,mode] of modes){
     if(process.env.SHORT&&mode!=='watch')continue
     if(process.env.MODES&&!process.env.MODES.split(',').includes(mode))continue
     if(process.env.WIDTH&&String(width)!==process.env.WIDTH)continue
     const height=width===667?375:390
     await page.goto(check)
     await page.setViewportSize({width,height})
     await page.emulateMedia({reducedMotion:calm?'reduce':'no-preference'})
     await page.evaluate(value=>{localStorage.clear();localStorage.setItem('hoops-sim-save-slot-1',value)},raw)
     const stem=out+'/'+seed+'-'+width+'-'+(calm?'reduced-':'')+mode
     const shot=async name=>page.screenshot({path:stem+'-'+name+'.png'})
     const continueClub=async()=>{
       await page.goto(url)
       await page.waitForSelector('[data-nrl-continue-1]')
       await page.evaluate(async()=>{
         const {bus}=await import('/src/core/events.ts')
         window.finished=[]
         bus.on('match:finished',v=>window.finished.push(v.result))
       })
       await page.locator('[data-nrl-continue-1]').first().click()
     }
     await continueClub()
     await page.waitForFunction(()=>window.__nrlGame?.scene.isActive('Grounds'))
     await page.waitForTimeout(300)
     const expansion=page.locator('[data-expansion-work]').first()
     if(await expansion.isVisible())await expansion.click()
     await page.waitForTimeout(300)
     await page.evaluate(async()=>{const {advanceWeek}=await import('/src/core/time.ts');advanceWeek()})
     await page.waitForSelector('[data-tip-off]')
     const hold=async()=>page.evaluate(async()=>{
       const g=window.__nrlGame,m=g.scene.getScene('Match')
       await document.fonts.ready
       g.loop.sleep()
       window.now=performance.now()
       window.cost=[]
       window.missingBall=0
       window.advance=(n=1)=>{
         for(let i=0;i<n;i++){
           const t=performance.now()
           g.step(window.now+=1000/60,1000/60)
           window.cost.push(performance.now()-t)
           if(m.runner.finished&&!m.reported&&(!m.ball.visible||m.ball.x<m.window.x||m.ball.x>m.window.x+m.window.w||m.ball.y<m.window.y||m.ball.y>m.window.y+m.window.h))window.missingBall++
         }
       }
       m.runner.pause()
     })
     await hold()
     let resumed
     if(mode==='skip'){
       await page.locator('[data-match-panel] [data-watch="result"]').first().dblclick()
     }else{
       await page.evaluate(({tick,mode})=>{
         const m=window.__nrlGame.scene.getScene('Match')
         document.querySelector('[data-tip-off]').click()
         m.runner.seek(mode==='whistle'?tick:mode==='resume'?tick-18:tick-160)
         if(mode==='whistle'||mode==='resume'){
           if(!m.saveProgress())throw Error('Could not save the match')
           return
         }
         if(mode==='fast')m.runner.setSpeed(8)
         if(mode==='highlights')document.querySelector('[data-match-panel] [data-watch="highlights"]').click()
       },{tick:row.tick,mode})
       if(mode==='whistle'||mode==='resume'){
         await continueClub()
         await page.waitForFunction(()=>window.__nrlGame?.scene.isActive('Match'))
         if(mode==='resume')await hold()
         resumed=await page.evaluate(()=>window.__nrlGame.scene.getScene('Match').match.live.resumeAt)
         assert.equal(resumed,row.tick-(mode==='whistle'?0:18))
       }
     }
     let start,end,times=[],arrival=[]
     if(mode!=='skip'&&mode!=='whistle'){
       start=await page.evaluate(()=>{
         const m=window.__nrlGame.scene.getScene('Match')
         m.runner.play()
         for(let i=0;i<2100&&!m.runner.finished;i++){
           if(m.watching.waiting)m.watching.playOn()
           window.advance()
         }
         if(!m.runner.finished)throw Error('did not finish '+m.runner.tick)
         return {tick:m.runner.tick,mode:m.watching.mode,calm:m.calm,age:m.rushAge,runners:m.rush?.runners.map(r=>r.man)??[],
           eligible:m.stage.bench.seats.filter(t=>{const p=m.runner.cur.men[t.man];return p?.side===m.runner.history.at(-1).side&&!p.out&&!p.hurt&&m.sides.men[t.man].entry?.id}).map(t=>t.man),
           cost:window.cost.splice(0)}
       })
       times=start.cost
       delete start.cost
       assert.equal(start.tick,row.tick)
       assert.equal(start.calm,calm)
       assert.deepEqual(start.runners,changed&&row.late<=15?start.eligible:[])
       if(mode==='watch'){
         await shot('horn')
         await page.evaluate(()=>window.advance(42))
         await shot('rush')
         await page.evaluate(()=>window.advance(48))
         await shot('arrive')
       }else await page.evaluate(()=>window.advance(90))
       end=await page.evaluate(()=>{
         const m=window.__nrlGame.scene.getScene('Match')
         const spots=m.rush?.runners.map(r=>[r.man,Math.round(r.x+r.dx),Math.round(r.ground+r.dy)])
         const receipt={spots,age:m.rushAge,ballOutside:window.missingBall,early:m.reported,cost:window.cost.splice(0)}
         for(let i=0;i<12&&!m.reported;i++)window.advance()
         return {...receipt,steps:90+window.cost.length,reported:m.reported}
       })
       arrival=end.cost
       delete end.cost
       assert.equal(end.early,false)
       assert(end.reported)
       assert.equal(end.ballOutside,0)
       if(changed&&row.late<=15)assert(calm?start.age>=1.6:end.age>1.39)
     }
     await page.waitForSelector('[data-report]')
     await page.waitForTimeout(mode==='watch'?420:30)
     if(mode==='watch'&&!calm)await shot('half')
     if(mode==='watch'||mode==='whistle')await page.waitForTimeout(850)
     await page.waitForFunction(()=>window.__nrlState().history.length>0)
     await shot('settled')
     const scene=await page.evaluate(()=>{
       const card=document.querySelector('.nrl-ft-card'),s=window.__nrlState()
       const info=card.querySelector('[data-final-scene]')
       const p=card.querySelector('.nrl-ft-potm').getBoundingClientRect()
       const a=card.querySelector('.nrl-ft-actions').getBoundingClientRect()
       const b=card.querySelector('[data-report]').getBoundingClientRect()
       const r=window.finished.at(-1)
       return {photo:s.finalPhotos?.at(-1), count:s.finalPhotos?.length, revealed:!!info?.closest('.nrl-season-reveal'),
         nAwards:card.querySelectorAll('[data-honour-art]').length,scene:info?.getAttribute('data-final-scene'),
         hidden:Math.ceil(p.bottom-a.top),scroll:card.scrollHeight-card.clientHeight,
         reachable:document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('[data-report]')!=null,
         finished:window.finished.length,score:[r?.homeScore,r?.awayScore],events:r?.events.length,
         parity:{match:r,league:s.league,history:s.history,squad:s.squad,money:s.money,week:s.week,season:s.season,calendar:s.competitions,
          gear:s.clubLoop.gear,rewards:s.competitionRewards,income:s.matchIncome}}
     })
     assert.equal(scene.finished,1)
     assert.deepEqual(scene.score,[row.score.home,row.score.away])
     const fingerprint=hash(scene.parity)
     delete scene.parity
     if(digest)assert.equal(fingerprint,digest);else digest=fingerprint
     if(changed){
       assert.equal(scene.scene,row.won?'lift':'regroup')
       assert.equal(scene.count,1)
       assert.equal(scene.nAwards,row.won?1:0)
       if(row.won){assert.equal(scene.photo.captainId,row.captain.id);assert.equal(scene.photo.players[0].shirt,row.captain.shirt)}
       else assert(scene.photo.opponent)
       assert.equal(scene.revealed,!calm)
       if(mode==='watch')assert(scene.hidden<=1&&scene.scroll<=1,JSON.stringify(scene))
     }
     if(mode==='watch')assert(scene.reachable)
     await page.locator('[data-report]').first().click()
     await page.waitForSelector('.nrl-rp-left')
     if(mode==='watch'){
       const panel=page.locator('.nrl-rp-scroll [data-finals-result]')
       await panel.evaluate(e=>e.scrollIntoView({block:'center'}))
       assert.equal(await panel.locator('[data-season-revealed],.nrl-season-reveal').count(),0)
       await page.waitForTimeout(220)
       await shot('report')
       await page.evaluate(async()=>{const {closeModal}=await import('/src/ui/dom.ts');closeModal()})
       await page.waitForSelector('[data-report]')
       if(changed)assert.equal(await page.locator('.nrl-ft-card .nrl-season-reveal').count(),0)
       await page.evaluate(()=>window.__nrlGame.loop.wake())
       await page.locator('.nrl-ft-card [data-back-to-club]').click()
       await page.waitForSelector('[data-awards-night],.nrl-season-review')
       const awards=page.locator('[data-awards-skip]')
       if(await awards.isVisible())await awards.click()
       await page.waitForSelector('.nrl-season-review')
       await page.waitForTimeout(400)
       await shot('review')
       const review=await page.evaluate(async()=>{
         const {openSeasonReview}=await import('/src/ui/screens/seasonReview.ts')
         const {loadState,getState}=await import('/src/core/state.ts')
         const src=()=>document.querySelector('.nrl-season-review canvas.nrl-final-team')?.toDataURL()
         const original=src(), s=getState()
         const who=s.finalPhotos?.[0].players[0].id
         const moved={...s,squad:s.squad.filter(p=>p.id!==who),lineup:{...s.lineup,captain:s.squad.at(-1).id}}
         loadState(moved)
         openSeasonReview(s.history[0],{back:()=>{}})
         const tree=document.querySelector('.nrl-season-review')
         return {photo:!!src(),same:src()===original,animated:tree.querySelectorAll('.nrl-season-reveal').length,
           awards:tree.querySelectorAll('[data-honour-art="cup"],[data-honour-art="lid"]').length}
       })
       if(changed)assert.deepEqual(review,{photo:true,same:true,animated:0,awards:row.won?1:0})
       await page.waitForTimeout(300)
       await shot('history')
       scene.review=review
     }
     const receipt={engine,seed,width,height,calm,mode,resumed,...scene,digest,frames:times.length,p50:pct(times,.5),p95:pct(times),
       arrivals:arrival.length,arrivalP50:pct(arrival,.5),arrivalP95:pct(arrival),start,end}
     console.log(engine,seed,width,calm,mode,scene.score,scene.events,digest.slice(0,12),receipt.p95,receipt.arrivalP95,resumed)
     receipts.push(receipt)
     await fs.writeFile(out+'/receipts.json',JSON.stringify(receipts,null,2))
   }
 }
})
