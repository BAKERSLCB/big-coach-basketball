import {proof} from './game.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
await proof('career',async (page,out,engine)=>{
 const row=await page.evaluate(async()=>{
  const [{createLegacyGame},{initLeague,getCurrentFixture},{getState,loadState},{makeRng},{generateProspects},{admitRecruitIntake},{signedState},{autoPick,resolveLineup},{teamSheetFromSquad},{rivalSheet},{runMatch},{applyMatchStats},{openPlayerPage},{ensureStyles}]=await Promise.all(['/tests/helpers/legacyGame.ts','/src/systems/fixtures.ts','/src/core/state.ts','/src/utils/rng.ts','/src/systems/youth.ts','/src/systems/playerCareer.ts','/src/systems/freeagency.ts','/src/systems/lineup.ts','/src/match/club/sheets.ts','/src/systems/rivalRound.ts','/src/match/club/match.ts','/src/systems/stats.ts','/src/ui/screens/player.ts','/src/ui/dom.ts'].map(f=>import(f)))
  createLegacyGame('Riverside',42)
  initLeague(getState())
  const s=getState(),f=getCurrentFixture(s,s.clubId)
  const newPlayers=admitRecruitIntake(s,[{player:generateProspects(makeRng(17),2)[0],cohort:{kind:'academy',level:2}}])
  const prospect=newPlayers.players[0]
  const p=signedState({...s,money:1e6,freeAgents:[...s.freeAgents,prospect],playerPopulation:newPlayers.playerPopulation},prospect.id)
  if(!p.state)throw new Error(p.message)
  const selection=resolveLineup(autoPick(s.squad),s.squad)
  selection.bench=[p.signed,...selection.bench.slice(1)]
  const us=teamSheetFromSquad(p.state.squad,s.clubId,s.clubName,['#113c63','#ffbc5b'],selection)
  const home=f.homeId===s.clubId
  const them=rivalSheet(s.league.clubs.find(c=>c.id===(home?f.awayId:f.homeId)))
  let result,line,seed=0
  do{
   seed++
   result=runMatch(home?us:them,home?them:us,{seed})
   line=result.players.find(r=>r.playerId===prospect.id)
  }while(!line?.shotsMade && seed<45)
  if(!line?.shotsMade||line.starter)throw Error('No scoring reserve')
  const squad=applyMatchStats(p.state.squad,result.players,us,s.season,f)
  const player=squad.find(r=>r.id===prospect.id)
  loadState({...p.state,squad})
  ensureStyles()
  const sheet=openPlayerPage(player,{kind:'squad'})
  sheet.querySelector('[data-player-tab=record]').click()
  const label=sheet.querySelector('[data-first-basket]')
  const career=sheet.querySelector('[data-xp]')
  if(label||career)(label||career).scrollIntoView({block:'center'})
  return {name:player.name,seed,team:us.name,id:player.id,scores:[result.homeScore,result.awayScore],line,first:player.firstBasket,text:label?.textContent||''}
 })
 console.log(engine,row.name,row.seed,row.scores,row.text)
 await fs.writeFile(out+'/receipt.json',JSON.stringify(row,null,2))
 assert.equal(row.line.starter,false)
 if(!process.env.BASELINE){assert.ok(row.text.includes('First basket')&&row.text.includes('Riverside'));assert.equal(row.first.season,1)}
 for(const [width,height] of [[667,375],[844,390]]){
  await page.setViewportSize({width,height})
  await page.emulateMedia({reducedMotion:width===667?'reduce':'no-preference'})
  await page.evaluate(()=>new Promise(resolve=>{document.querySelector('[data-first-basket],[data-xp]')?.scrollIntoView({block:'center'});requestAnimationFrame(()=>requestAnimationFrame(resolve))}))
  await page.screenshot({path:out+'/record-'+width+'.png'})
 }
})
