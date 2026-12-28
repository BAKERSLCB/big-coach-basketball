// Targeted UI fixtures. Qualifying ledgers are controlled; box scores come from runMatch.
import {proof} from './finals-club-game.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const after=!process.env.BASELINE
await proof('endings',async(page,out,engine)=>{
 const check=page.url()
 page.on('pageerror',e=>console.log('error',e.message))
 const receipts=[]
 for(const width of [667,844]){
  const height=width===667?375:390
  await page.setViewportSize({width,height})
  await page.goto(check)
  await page.evaluate(async after=>{
    const [{bus},state,{MATCH_ACTIVE_CLASS},report,art,series,{careerScore},ui,sheets,{runMatch},fixtures,defs,cup,{fixtureBridge},dom]=await Promise.all([
       '/src/core/events.ts','/src/core/state.ts','/src/ui/updatePrompt.ts','/src/ui/screens/matchReport.ts','/src/art/clubHoopers.ts','/src/data/championsSeries.ts',
       '/src/systems/careerScore.ts','/src/ui/seasonCelebration.ts','/src/match/club/sheets.ts','/src/match/club/match.ts','/tests/data/leagueCareerFixtures.ts',
       '/tests/fixtures/competition.ts','/src/systems/openCup.ts','/src/systems/competitionCalendar.ts','/src/ui/dom.ts','/src/ui/fonts.css'].map(p=>import(p)))
    const photo=after?await import('/src/systems/finalPhoto.ts'):null
    art.installClubHoopers()
    document.body.style.background='#141f33'
    report.initMatchReport()
    ui.initCareerCelebration()
    const a=state.buildNewGameState('Riverside',821),b=state.buildNewGameState('Tully',820)
    const rival=fixtures.clubIds[1]
    const us=sheets.teamSheetFromSquad(a.squad,'player','Riverside',['#ffd534','#202040'])
    const them=sheets.teamSheetFromSquad(b.squad,rival,'Tully',['#285944','#ffe468'])
    const box=[]
    function one(home,away,won) {
      for(let i=21;i<65;i++) {
        const key=home.clubId+i
        const result=box[key]??(box[key]=runMatch(home,away,{seed:i,injuryRate:0}))
        if((result.homeScore>result.awayScore)===(home.clubId==='player'?won:!won))return result
      }
      throw Error('No fixture')
    }
    window.run=async kind=>{
      dom.closeModal()
      document.querySelector('.nrl-mo-ft')?.remove()
      const calendar=fixtures.competitions()
      calendar.leagueCareer=fixtures.progress()
      const div=calendar.instances[0]
      const won=!kind.endsWith('loss')
      let instance,f
      if(kind.startsWith('series')){
        instance=series.buildChampionsSeries(div,'player',rival,false)
        const [one,two,three]=instance.fixtures
        if(kind==='series-game-one'){f=one;instance.status='active'}
        else{
          one.status='completed'
          one.result={homeScore:23,awayScore:22,winnerId:'player',decider:'score'}
          if(kind==='series-loss'){
            two.status='completed'
            two.result={homeScore:24,awayScore:21,winnerId:rival,decider:'score'}
            f=three
          }else{
            three.status='cancelled'
            f=two
          }
          instance.status='completed'
        }
        calendar.instances.push(instance)
      }else if(kind.startsWith('cup')){
        const definition=defs.cupDefinition()
        definition.id='au:open-cup'
        definition.name='Open Cup'
        definition.stages[0].slotIds=[7,19]
        instance=cup.drawOpenCup({definition,season:1,seed:4,clubIds:['player',rival],currentSlot:1}).instance
        f=instance.fixtures[0]
        instance.status='completed'
        calendar.instances.push(instance)
      }else{
        instance=div
        f=kind==='ordinary'?div.fixtures[0]:div.fixtures[2]
      }
      const player=structuredClone(us)
      if(kind==='cup-absent')player.captain='not-in-the-five'
      const home=f.homeId==='player'?player:them, away=f.awayId==='player'?player:them
      const sim=one(home,away,won)
      const {homeScore,awayScore}=sim
      f.status='completed'
      f.result={homeScore,awayScore,winnerId:won?'player':rival,decider:'score'}
      if(instance.status==='completed')instance.winnerId=f.result.winnerId
      const fixture=fixtureBridge({instance,fixture:f})
      const s={...structuredClone(a),week:f.slot,competitions:calendar}
      s.league.clubs=[{id:'player',name:a.clubName,colors:us.colors,strength:50},{id:rival,name:'Tully',colors:them.colors,strength:50,squad:b.squad}]
      if(kind==='series-repeat')s.careerCompletion={season:0,week:3,rivalId:rival,seriesLosses:0,...careerScore(s,1,0)}
      if(photo)Object.assign(s,photo.finalPhotoPatch(s,fixture,home,away,sim))
      state.loadState(s)
      document.body.classList.add(MATCH_ACTIVE_CLASS)
      bus.emit('match:started',{fixture,home,away,live:{seed:21}})
      bus.emit('match:committed',{fixture,result:sim})
      const card=document.querySelector('.nrl-ft-card')
      const first=kind==='series-first'
      const early=card.querySelectorAll('[data-honour-art]').length
      if(first){
        card.closest('.nrl-mo-ft').remove()
        document.body.classList.remove(MATCH_ACTIVE_CLASS)
        const completion={season:1,week:f.slot,rivalId:rival,seriesLosses:0,...careerScore(s,1,0)}
        state.setState({careerCompletion:completion})
        bus.emit('career:completed',completion)
      }
      await document.fonts.ready
      return {kind,home:home.name,away:away.name,score:[homeScore,awayScore],early,
        events:sim.events.length,photo:s.finalPhotos?.[0]?.kind,captain:s.finalPhotos?.[0]?.captainId}
    }
  },after)
  for(const kind of (process.env.CASES||'ordinary,cup-win,cup-loss,cup-absent,series-game-one,series-first,series-repeat,series-loss').split(',')){
   await page.emulateMedia({reducedMotion:'reduce'})
   const r=await page.evaluate(kind=>window.run(kind),kind)
   await page.waitForTimeout(980)
   const layout=await page.evaluate(()=>{
    const box=document.querySelector('.nrl-ft-card,[data-career-result]'), stage=box?.querySelector('[data-final-scene]')
    const action=box?.querySelector('[data-report],.nrl-career-actions button')
    const a=action?.getBoundingClientRect()
    return {scene:stage?.getAttribute('data-final-scene'),n:box?.querySelectorAll('[data-honour-art]').length,
       kit:stage?.querySelector('[data-honour-art]')?.getAttribute('data-honour-art'),
       shirt:stage?.querySelector('[data-honour-shirt]')?.getAttribute('data-honour-shirt'),
       reachable:a&&document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)?.closest('button')===action,
       bottom:a?.bottom,words:box?.innerText?.replaceAll('\n',' ').slice(0,150)}
   })
   const receipt={engine,width, ...r,...layout}
   receipts.push(receipt)
   console.log(JSON.stringify(receipt))
   await page.screenshot({path:out+'/'+kind+'-'+width+'.png'})
   if(after){
    const ordinary=['ordinary','series-game-one'].includes(kind)
    const lost=kind.endsWith('loss')
    assert.equal(layout.n,ordinary||lost?0:1)
    assert.equal(layout.scene,ordinary?undefined:lost?'regroup':'lift')
    if(kind==='cup-absent')assert(!layout.shirt&&!r.captain)
    if(kind==='series-first')assert.equal(r.early,0)
    assert(layout.reachable)
   }
  }
 }
 await fs.writeFile(out+'/extra.json',JSON.stringify(receipts,null,2))
})
