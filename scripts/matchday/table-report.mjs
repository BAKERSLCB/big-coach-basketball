import assert from 'node:assert/strict'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
const folder=process.env.PROOF_OUT||'.'
const suffix=process.env.SUFFIX||''
const path=(side,name)=>folder+'/'+side+suffix+'/'+name
const data=(side,name)=>JSON.parse(readFileSync(path(side,name+'.json')))
const pairs=[],checks=[],summary=[],shots=[]
const limited=!!process.env.PARTIAL
const stat=rows=>{
 const t=rows.map(a=>a[1]).sort((a,b)=>a-b)
 const q=f=>+t[Math.floor(t.length*f)].toFixed(2)
 return {frames:t.length,p50:q(.5),p95:q(.95),p99:q(.99),max:+t.at(-1).toFixed(2),over:t.filter(x=>x>16.7).length,peak:+Math.max(...rows.map(a=>a[4])).toFixed(3),gap:+Math.min(...rows.map(a=>a[5])).toFixed(3)}
}
for(const engine of ['chromium','webkit']){
 const old=[],now=[]
 for(const width of [667,844])for (const motion of ['normal','reduced'])for (const speed of [1,4])for(const seed of [29,18]){
  const name=[engine,width,motion,'x'+speed,'s'+seed].join('-')
  if(limited&&!existsSync(path('after',name+'.json')))continue
  const a=data('before',name),b=data('after',name)
  const sa=a.summary,sb=b.summary
  assert.deepEqual(a.match,b.match,name+' score, clock, player state, substitutions or event log')
  assert.equal(sa.digest,sb.digest,name+' digest')
  assert.deepEqual(a.rows.map(r=>r[0]),b.rows.map(r=>r[0]),name+' presentation tick trace')
  assert.deepEqual(a.snaps.map(q=>q.time),b.snaps.map(q=>q.time),name+' capture times')
  for(const f of [a,b])assert(f.rows.every(r=>r[2]===0&&r[3]===1),name+' stale player or ball count')
  assert(sb.peak<7.50001,name+' sprint ceiling exceeded '+sb.peak)
  assert(sb.gap>0.8,name+' queue spacing below contact gap '+sb.gap)
  assert.deepEqual(b.backwards[0].men,b.backwards.at(-1).men,name+' rewind landing')
  if(b.calm)assert(b.snaps.every(q=>q.men.every(m=>!m.exit)),name+' gesture in reduced motion')
  if(seed===18&&b.snaps.length){
   const e=b.match.events.find(e=>e.kind==='substitution'&&e.detail==='fouled-out'&&e.tick===11337)
   const label='#'+b.match.men[e.off].num+' FOULED OUT · #'+b.match.men[e.man].num+' ON'
   const hit=b.snaps.find(q=>q.time>=11355-1e-5&&q.time<11356.5)
   assert(hit?.labels.includes(label),name+' missing label')
   const actor=hit.men.find(m=>m.id===e.off)
   assert.equal(actor.exit,b.calm?undefined:'appeal')
   assert.equal(actor.job,'back')
   assert(b.snaps.every(q=>q.men.every(m=>!m.exit||(m.id===e.off&&q.time>=e.tick))),name+' wrong exit')
   assert.equal(b.snaps.at(-1).men.find(m=>m.id===e.off).anim,'seat')
  }
  old.push(...a.rows);now.push(...b.rows)
  checks.push({name,digest:sa.digest,events:sa.events,score:sa.score,frames:sb.frames,peakBefore:+sa.peak.toFixed(3),peakAfter:+sb.peak.toFixed(3),gapBefore:+sa.gap.toFixed(3),gapAfter:+sb.gap.toFixed(3),p99Before:sa.p99,p99After:sb.p99})
  for(const snap of b.snaps){
    const time=Math.round(snap.time*100)/100,base=Math.floor(snap.time+1e-5)
    const target=[base,base-1].find(t=>existsSync(path('after',name+'-t'+t+'.png')))
    if(!target)continue
    const file=name+'-t'+target+'.png'
    assert(existsSync(path('before',file)))
    shots.push({name,time,file})
  }
 }
 if(old.length)summary.push({engine,before:stat(old),after:stat(now)})
 for(const width of [667,844]){
  const name='highlights/'+engine+'-'+width
  if(limited&&!existsSync(path('after',name+'.json')))continue
  const a=data('before',name),b=data('after',name)
  assert.deepEqual(a,b,name+' Highlights and Result only')
  assert.equal(b.digest,checks.find(q=>q.name.endsWith('s29')).digest,name+' result differs from Full')
  pairs.push({name,frames:b.rows.length,first:b.rows[0][0],last:b.rows.at(-1)[0],digest:b.digest})
 }
}
if(!limited){assert.equal(checks.length,32);assert.equal(pairs.length,4)}
const results={full:checks.length,highlights:pairs.length,pairedPictures:shots.length,summary,checks,pairs}
console.log(JSON.stringify({full:checks.length,highlights:pairs.length,pairedPictures:shots.length,summary},null,2))
writeFileSync(folder+'/table-report'+suffix+'.json',JSON.stringify(results,null,2))
const html='<!doctype html><meta charset="utf-8"><title>At the scorer’s table</title><style>body{font:17px/1.5 system-ui;color:#f1f6fb;background:#11182a;margin:2rem auto;padding:0 1.5rem;max-width:1690px}figcaption{font-size:18px}figure{margin:1rem 0 2rem}img{width:49.7%}pre{white-space:pre-wrap}details{margin-bottom:.5rem}summary{cursor:pointer}</style><h1>At the scorer’s table</h1><p>Before on the left, after on the right. The time shown is the actual match tick, including fractional steps. Seed 29 has the nine-player change. Seed 18 has the foul-out.</p><p>'+checks.length+' Full comparisons and '+pairs.length+' Highlights comparisons. Final scores, substitutions, minutes, fatigue and complete event records agree. Each frame has one ball and twenty distinct players.</p><details><summary>Frame times in ms, peak speed in m/s and closest spacing in m</summary><pre>'+JSON.stringify(summary,null,2)+'</pre></details>'+[...new Set(shots.map(s=>s.name))].map(name=>'<details><summary>'+name+'</summary>'+shots.filter(s=>s.name===name).map(s=>'<figure><figcaption>Tick '+s.time+'</figcaption><img loading="lazy" alt="Before" src="before'+suffix+'/'+s.file+'"> <img loading="lazy" alt="After" src="after'+suffix+'/'+s.file+'"></figure>').join('')+'</details>').join('')
writeFileSync(folder+'/table'+suffix+'.html',html)
