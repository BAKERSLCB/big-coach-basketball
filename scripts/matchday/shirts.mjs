import { proof } from './game.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
await proof("shirt",async (p,out,engine)=>{
 const report=await p.evaluate(async()=>{
  const [{leagueSlotState},{kitFromColors},{installClubHoopers,paintClubPlayer},{honourStage,clubHonourCaptain},{encodeCanvas},{drillPlayerAppearance,drawDrillPlayer},{autoPick,resolveLineup},{teamSheetFromSquad,hoopsSides},{squadNumbers},{chibiLook}]=await Promise.all(['/tests/helpers/leagueSlot.ts','/src/art/match/kit.ts','/src/art/clubHoopers.ts','/src/ui/honoursArt.ts','/src/art/portrait.ts','/src/art/drillPlayer.ts','/src/systems/lineup.ts','/src/match/club/sheets.ts','/src/ui/screens/player.ts','/src/labs/art/chibi/identity.ts'].map(d=>import(d)))
  await import('/src/ui/seasonCelebration.css')
  installClubHoopers()
  const state=await leagueSlotState("West Rockers")
  state.lineup=autoPick(state.squad)
  const cap=state.squad.find(p=>p.id===state.lineup.starters[0])
  state.lineup.captain=cap.id
  const same=state.squad.find(p=>p.shirt===42)
  if(same)same.shirt=cap.shirt
  cap.shirt=42
  const captain=clubHonourCaptain(state)
  const kit=captain.kit
  const club=state.league.clubs.find(c=>c.id===state.clubId)
  const sheet=teamSheetFromSquad(state.squad,state.clubId,club.name,club.colors,resolveLineup(state.lineup,state.squad))
  const num=hoopsSides(sheet,sheet).men.find(m=>m.entry?.id===cap.id).sheet.num
  const practice=drillPlayerAppearance(cap.id,cap)
  const stage=honourStage('cup',captain)
  document.body.innerHTML='<style>*{box-sizing:border-box}body{margin:0;background:#111b2a;color:#fff8e8;font:17px system-ui}main{display:flex;align-items:end;justify-content:space-around;margin:15px}h2{font-size:20px;margin:23px}figure{margin:0;display:grid;place-items:center;gap:8px}figcaption{font-size:14px;color:#ade6db;font-weight:bold}.sample{image-rendering:pixelated;display:block;height:188px;max-width:100%;object-fit:contain}.podium{width:34%;height:126px;align-content:center}.podium>div{width:100%}</style><h2></h2><main></main>'
  document.querySelector('h2').textContent=cap.name+'   /   Captain   ·   Assigned #42'
  const show=(label,src)=>{
    const f=document.createElement('figure'),c=document.createElement('figcaption')
    c.textContent=label
    if(typeof src==='string'){let img=new Image();img.src=src;img.className='sample';f.append(img)}else{f.append(src);f.className='podium'}
    f.append(c);document.querySelector('main').append(f)
  }
  show('Match',encodeCanvas(paintClubPlayer(chibiLook(cap),kit,num,{view:'front'})))
  show('Training',encodeCanvas(drawDrillPlayer(practice,kit,'catch',2).pixels))
  show('Captain',stage.querySelector('[data-honour-pose=up]').src)
  show('Title ceremony',stage)
  await Promise.all([...document.images].map(i=>i.decode()))
  const {playDrillAnimation, DRILL_ANIMATION_CSS}=await import('/src/ui/screens/drillAnimation.ts')
  const title=document.querySelector('h2'),banner=document.querySelector('main')
  const practiceView=playDrillAnimation({drillId:'hotPotato',players:state.squad.filter(x=>x.id===cap.id||x.id===state.lineup.starters[1]).map(x=>({name:x.name,playerId:x.id}))},'Hot Potato',state,()=>{})
  const practiceStage=practiceView.querySelector('.nrl-drill-stage')
  const label=practiceStage.querySelector('[data-drill-actor="'+cap.id+'"]').textContent
  const copy=practiceStage.cloneNode(true)
  copy.querySelector('canvas').getContext('2d').drawImage(practiceStage.querySelector('canvas'),0,0)
  practiceView.querySelector('[data-drill-skip]').click()
  document.head.append(document.body.querySelector('style'))
  document.body.replaceChildren(title,banner)
  const section=document.createElement('section')
  const style=document.createElement('style')
  style.textContent=DRILL_ANIMATION_CSS+'section{width:318px;max-width:80%;margin:4px auto;--nrl-f-label:system-ui}body h2{margin:10px 20px 0;font-size:17px}body main{margin:0 16px 6px}body .sample{height:124px}body .podium{height:110px}section canvas{max-height:138px;object-fit:contain;} .nrl-drill-stage [data-drill-actor]{font-size:12px}'
  document.head.append(style);document.body.append(section);section.append(copy)
  return {label,player:cap.id,shirt:cap.shirt,match:num,squad:squadNumbers(state).get(cap.id),practice:practice.number,podium:Number(stage.querySelector('[data-honour-captain]').dataset.honourShirt),sameCaptain:stage.querySelector('[data-honour-captain]').dataset.honourCaptain===cap.id}
 })
 console.log(engine,report)
 await fs.writeFile(out+'/numbers.json',JSON.stringify(report,null,2))
 let included=true;for(const [width,height] of [[844,390],[667,375],[844,390]]){await p.setViewportSize({width,height});const first=await p.evaluate(()=>{const cap=document.querySelector('[data-honour-pose=up]').getBoundingClientRect(),t=document.querySelector('.nrl-honour-display').getBoundingClientRect();return {capRight:cap.right,trophyLeft:t.left}})
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  await p.screenshot({path:out+'/shirt-'+width+'.png'})
  const bounds=await p.evaluate(()=>['.nrl-honour-stage','.nrl-honour-captain','[data-honour-pose=up]','.nrl-honour-display'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.top,r.bottom,r.left,r.right]}))
  console.log(width,first,bounds)
  included&&=first.capRight<=first.trophyLeft+4&&bounds[2][3]<=bounds[1][3]+1&&bounds[2][3]<=bounds[3][2]+4&&bounds[0][2]<=bounds[2][2]&&bounds[0][1]<height&&bounds[0][0]<=bounds[2][0]&&bounds[0][1]>=bounds[2][1]
 }
 if(!process.env.BASELINE)assert.ok(included&&report.label.includes('#42')&&report.sameCaptain&&['shirt','match','squad','practice','podium'].every(k=>report[k]===42))
})
