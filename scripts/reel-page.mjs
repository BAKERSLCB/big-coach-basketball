import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const [before,after]=['before','after'].map(d=>JSON.parse(readFileSync(d+'/frames.json','utf8')))
assert.equal(before.length,6)
assert.equal(after.length,6)
let added=0
const samples=after.map((g,i)=>{
 const a=before[i]
 assert.deepEqual(a.events,g.events)
 assert.deepEqual(a.score,g.score)
 assert.equal(g.seed,a.seed)
 assert.equal(g.width,a.width)
 const frames=g.frames.map(({tick,file},j)=>{
  const old=a.frames[j]
  assert.equal(tick,old.tick)
  assert.ok(file,'missing new tick '+tick)
  if(!old.file)added++
  for(const f of [file,old.file].filter(Boolean))assert.match(f,/^[0-9-]+\.png$/)
  return {tick,was:old.file,file}
 })
 return {name:g.name,width:g.width,height:g.height,frames,seed:g.seed,score:g.score}
})
assert.ok(added>=12)
writeFileSync('index.html',`<!doctype html><html lang=en>
<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Defence in Highlights · Big Coach Basketball</title>
<style>
:root{color-scheme:dark;--mint:#80dec1;--soft:#b9c7d9}
*{box-sizing:border-box}body{margin:0 auto;padding:20px 3.2vw;max-width:1800px;background:#101a28;color:#fcfbf7;font:16px/1.48 system-ui}
b,small{font:700 14px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em;color:var(--mint)}
h1{font-size:clamp(22px,3.7vw,46px);margin:8px 0 0;line-height:1.07}p{max-width:740px;color:var(--soft);margin:10px 0 18px}
header,nav,article{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
header{justify-content:space-between;border-bottom:1px solid #425069;padding-bottom:10px}nav{padding:9px 0}article{align-items:start;gap:1.2%}
button,select{font:600 15px system-ui;border:1px solid #445269;background:#1e2b40;color:inherit;border-radius:8px;cursor:pointer;min-height:44px;padding:6px 13px}
[aria-pressed=true]{color:#101a28;background:var(--mint)}button:hover,select:hover{border-color:#ffd473}button:focus-visible,select:focus-visible{outline:2px solid #ffd473}
figure{width:49.4%;margin:10px 0}figcaption{font-weight:700;font-size:15px;margin-bottom:6px;display:flex;justify-content:space-between}
section{border-radius:8px;overflow:hidden;display:grid;align-items:center;justify-items:center;aspect-ratio:844/390;background:#1c2839;color:var(--soft);text-align:center;box-shadow:0 0 0 1px #33425a}img{width:100%;display:block}
a{color:var(--mint)}footer{font-size:14px;color:var(--soft);border-top:1px solid #425069;margin-top:12px;padding-top:12px}
@media(max-width:840px){figure{width:100%}body{padding:14px}b,small{font-size:12px}button{padding:5px 10px}}
</style>
<header><b>Big Coach Basketball · Highlights</b><small>Red v Blue</small></header>
<h1>Watch how they got the ball</h1>
<p>Pick a play and step through the frames with the arrow keys. A blank side means that edit skipped the moment. Both versions use the same match and result.</p>
<nav><select aria-label="Play" id=pick></select><select aria-label="Display" id=size><option value=844>844 × 390</option><option value=667>667 × 375 · reduced motion</option></select></nav>
<article><figure><figcaption>Before <small>${before[0].sha.slice(0,8)}</small></figcaption><section id=older></section></figure><figure><figcaption>After <small>${after[0].sha.slice(0,8)}</small></figcaption><section id=newer></section></figure></article>
<nav id=steps aria-label="Compare frames"></nav>
<p id=note aria-live=polite></p><footer><a id=lab>Try the seed in the live lab</a> · Select Highlights to watch the current dev build. The comparisons above come from the pinned commits. Both event records are included with this page.</footer>
<script>
const runs=${JSON.stringify(samples)},by=id=>document.getElementById(id),sel=by('pick'),size=by('size')
let index=0
for(const r of runs.filter(v=>v.width===844))sel.add(new Option(r.name,r.seed))
const read=()=>runs.find(r=>r.width===Number(size.value)&&r.seed===Number(sel.value))
const step=(n)=>{const r=read();index=(n+r.frames.length)%r.frames.length;draw()}
function draw(){
const r=read(), f=r.frames[index]
const frame=(id,file,side)=>{
 const el=by(id);el.style.aspectRatio=r.width+'/'+r.height
 if(file){const i=new Image();i.alt=side+' · '+r.name+' · tick '+f.tick;i.src=side+'/'+file;el.replaceChildren(i)}
 else el.textContent='Skipped in this edit'
}
frame('older',f.was,'before');frame('newer',f.file,'after')
by('note').textContent='Seed '+r.seed+' · Tick '+f.tick+' · Final score '+r.score.home+'–'+r.score.away+'. '+({9:'The block at 157 sets up the break. Look for the board at 169 and the score at 262.',1:'Blue gets a hand to the shot at 6378. Red gets the ball back.',16:'Follow the pass at 3236 through the steal at 3277 and the basket at 3349.'})[r.seed]
by('lab').href='https://ch-leon.github.io/big-coach-basketball/#hooplab?seed='+r.seed+'&home=red&away=blue'
by('steps').replaceChildren(...r.frames.map((a,i)=>{const b=document.createElement('button');b.textContent='Tick '+a.tick;b.setAttribute('aria-pressed',String(i===index));b.onclick=()=>step(i);return b}))
}
sel.onchange=()=>step(0);size.onchange=draw;document.onkeydown=e=>{if(e.target.tagName==='SELECT')return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(index+(e.key==='ArrowRight'?1:-1))}};draw()
</script></html>`)
console.log('Paired records',after.length,'newly shown',added)
