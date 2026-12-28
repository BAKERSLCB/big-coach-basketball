import fs from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const [root,coldDir]=process.argv.slice(2);
const read=async dir=>JSON.parse(await fs.readFile(join(dir,'paired.json'),'utf8'));
const pairs=await read(root);
const cold=coldDir?await read(coldDir):pairs;
assert.equal(pairs.length,8);
assert.equal(cold.length,8);
const files=new Set(await fs.readdir(root));
const label=k=>k.replace('chromium','Chromium').replace('webkit','WebKit').replace('-667-',' · 667 × 375 · ').replace('-844-',' · 844 × 390 · ');
const scenes=[
 ['t30','Your timeout at tick 531. Up High and the new shooting guard'],
 ['tired','Feed the Big Fella. #42 catches his breath at tick 54'],
 ['guards','Assignments before cancelling the first draft'],
 ['draft','A draft timeout leaves the floor clear'],
 ['choice','Confirm the play and the changes'],
 ['t0','The whistle at tick 501'],
 ['t7','A reserve gets up'],
 ['t15','The five gather'],
 ['t48','The coach points out the play'],
 ['t74','The picture has cleared while the clocks are still stopped'],
 ['t145','The same five come back for the inbound'],
 ['spent','The spent timeout is unavailable'],
 ['reload','Save and exit, reload and continue at tick 531'],
 ['result','Skip from the timeout to the club report'],
 ['request','Timeout requested before the whistle at tick 1'],
 ['rise','Red take the timeout at tick 25'],
 ['gather','The incoming reserve joins Red'],
 ['breath','A tired guard catches his breath'],
 ['restart','Red return to the floor'],
 ['rival','Blue take a timeout. Red still see their own coach'],
 ['hold','Hold for the last shot leaves the court clear'],
 ['interval','A quarter break leaves the court clear'],
 ['restore','Revisit the first timeout from the quarter break']
];
const first=pairs[0].after;
const dual=(b,a)=>String(+b.toFixed(2))+' → '+String(+a.toFixed(2));
let table='',body='';
for(const p of pairs) {
 const k=p.key, q=cold.find(c=>c.key===k);
 for(const tag of ['before','after']) {
   assert.deepEqual(q[tag].accepted,p[tag].accepted);
   assert.equal(q[tag].seed,first.seed);
   assert.equal(p[tag].hash,first.hash);
   assert.equal(p[tag].lab.outcome,first.lab.outcome);
   assert.deepEqual(q[tag].cost.early,[]);
 }
 const [b,a]=[q.before.cost,q.after.cost];
 table+='<tr><td><a href="#'+k+'">'+label(k)+'</a></td><td>'+dual(b.intervalMs.p50,a.intervalMs.p50)+'</td><td>'+dual(b.intervalMs.p95,a.intervalMs.p95)+'</td><td>'+dual(b.firstPanelMs,a.firstPanelMs)+'</td><td>'+dual(b.panelMs.p95,a.panelMs.p95)+'</td></tr>';
 const shot=(tag,scene)=>{
   const name=k+'-'+tag+'-'+scene+'.png';
   assert.ok(files.has(name),name);
   return '<figure><figcaption>'+tag+'</figcaption><a href="'+name+'"><img loading="lazy" alt="'+tag+' '+scene+'" src="'+name+'"></a></figure>';
 };
 const rows=scenes.filter(([scene])=>p.after.reload||!['reload','result'].includes(scene)).map(([scene,caption])=>'<h3>'+caption+'</h3><div class="pair">'+shot('before',scene)+shot('after',scene)+'</div>');
 body+='<section id="'+k+'"><h2>'+label(k)+' <a href="#timing">↑ All sizes</a></h2>'+rows.slice(0,2).join('')+'<details><summary>Show all '+(rows.length-2)+' other comparisons</summary>'+rows.slice(2).join('')+'</details></section>';
}
const page='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Timeout huddle · #227</title><style>'+
  'body{font:16px/1.5 system-ui,sans-serif;background:#0d1424;color:#eff4fc;max-width:1720px;margin:auto;padding:2vw}h1{font-size:34px;margin:0}h2{margin-top:40px;border-top:1px solid #415474;padding-top:24px}h2 a{font-size:15px;float:right}p{max-width:90ch}h3{margin-bottom:2px;font-size:18px}a,summary{color:#f7c54a}td,th{text-align:left;padding:6px 15px;border-bottom:1px solid #344466;font-variant-numeric:tabular-nums;white-space:nowrap}.pair{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}figure{margin:0}figcaption{text-transform:uppercase;color:#adc4d9;letter-spacing:.1em;font-size:12px;margin:6px 0}img{width:100%;height:auto;display:block}summary{cursor:pointer;padding:16px 0}table{border-collapse:collapse}main{overflow:auto}@media(max-width:780px){.pair{grid-template-columns:1fr}body{padding:12px}h2 a{display:block;float:none}}'+
  '</style><h1 id="timing">Timeout huddle · #227</h1><p>At tick 500 choose Up High, change the shooting guard, assign the point guard to their shooting guard and put two on the small forward. Cancel, repeat and confirm. The whistle is at tick '+first.start+'. Seed '+first.seed+' finishes '+first.finalScore.home+'–'+first.finalScore.away+' on both builds. The match events, clock, players and score match across all eight pairs.</p>'+
  '<p>Tap a size to compare images. Timings are milliseconds before → after at 1× in Playwright phone emulation. Each run starts before the whistle with a fresh panel. First draw measures the whole panel update at the whistle. Physical iOS and Android timing remain untested.</p>'+
  '<main><table><thead><tr><th>Browser and motion</th><th>Median frame</th><th>Frame interval p95</th><th>First draw</th><th>Panel update p95</th></tr></thead><tbody>'+table+'</tbody></table></main>'+
  '<p>The two 667 × 375 normal-motion pairs also exit, reload and continue from tick 531. Skipping then reaches the same Week '+first.settlement.week+' state, including player XP, cash and competition rewards. See the <a href="paired.json">recorded inputs and checks</a>.</p>'+body+'</html>';
await fs.writeFile(join(root,'index.html'),page);
console.log('Verified every linked frame and eight matching outcomes.');
