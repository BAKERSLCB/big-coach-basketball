import { chromium, webkit } from '../../after/node_modules/playwright-core/index.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const engine=process.env.WK?webkit:chromium;
const b=await engine.launch();
const results=[];
try{
for(const width of JSON.parse(process.env.SIZES||'[667,844,390,320]')){
 const height=({844:390,667:375,390:844,320:568})[width],reduced=width===667||width===320;
 for(const port of JSON.parse(process.env.PORTS||'[52740,52741]')){
 const dir=(port===52740?'before':'after')+'-'+engine.name()+'/'+width;
 mkdirSync(dir,{recursive:true});
 for (const [home,away] of (width<400?[['bin-chickens','road-trains']]:[['big-prawns','blowflies'],['blowflies','big-prawns'],['red','blue']])){
 const key='lab-'+home;
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:reduced?2:3,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'});
 const err=[];p.on('pageerror',e=>err.push(e.message));
 p.setDefaultTimeout(12000);
 try{
 await p.goto('http://127.0.0.1:'+port+'/#hooplab?seed=7&home='+home+'&away='+away+'&tick=664');
 await p.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.sys.isActive());
 await p.evaluate(async()=>{window.__hooplab.game.sound.mute=true;await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))});
 const read=selector=>p.evaluate(selector=>[...document.querySelectorAll(selector+' [data-crest]')].map(c=>[c.getAttribute('aria-label'),c.getAttribute('data-crest'),c.toDataURL()]),selector);
 await p.waitForTimeout(450);
 const marks=await read('.hb-board');
 const layout=async()=>p.evaluate(()=>[...document.querySelectorAll('.hb-team')].map(team=>{
   const crest=team.querySelector('.hoops-crest')?.getBoundingClientRect();
   const badge=team.querySelector('.hb-name'), rect=team.getBoundingClientRect();
   const collisions=crest?[...team.querySelectorAll('.hb-fouls,.hb-score,.hb-name,.hb-ball,.hb-stops,.hb-legs')].filter(e=>{
      const a=e.getBoundingClientRect();return Math.min(a.right,crest.right)-Math.max(a.left,crest.left)>0.5&&Math.min(a.bottom,crest.bottom)-Math.max(a.top,crest.top)>0.5
   }).map(e=>e.className):[];
   return {name:badge.innerText,full:badge.getAttribute('aria-label'),clipped:badge.scrollWidth>badge.clientWidth+1,collisions,
     fit:!crest||(crest.right<=rect.right&&crest.left>=rect.left&&crest.bottom<=rect.bottom&&crest.top>=rect.top)};
 }));
 const first=await layout();
 if(port===52741){
   const plain=home==='red';
   assert.deepEqual(marks.map(c=>c[1]),plain?['plain','plain']:[home,away]);
   const court=await p.evaluate(()=>window.__hooplab.game.scene.getScene('HoopLab').venue.identity);
   assert.equal(court.home.motif,marks[0][1]);assert.deepEqual(court.titles,[]);
 }
 await p.screenshot({path:dir+'/'+key+'-match.png',scale:'css'});
 await p.getByRole('button',{name:/Result only/i}).first().tap();
 await p.getByRole('button',{name:'Paper',exact:true}).tap();
 await p.waitForSelector('.hr-page');
 await p.screenshot({path:dir+'/'+key+'-paper.png',scale:'css'});
 const finish=await p.evaluate(()=>{const r=window.__hooplab.ctrl.runner;return {tick:r.cur.tick,score:r.cur.score,events:r.history,headline:document.querySelector('.hr-head').innerText}});
 const hash=createHash('sha256').update(JSON.stringify(finish)).digest('hex');
 const last=await layout();
 assert.deepEqual(await read('.hr-page'),marks);assert.equal(await p.locator('.hr-titles').count(),0);
 assert.deepEqual(err,[]);
 const row={engine:engine.name(),port,width,home,away,tick:finish.tick,score:finish.score,hash,first,last,crests:marks.map(c=>[c[0],c[1],createHash('sha256').update(c[2]).digest('hex')])};
 console.log(JSON.stringify(row));results.push(row);
 const previous=results.find(r=>r.home===home&&r.away===away);assert.equal(hash,previous.hash);
 if(port===52741&&home==='blowflies'){
   const prior=results.find(r=>r.home===away&&r.width===width&&r.port===port);
   assert.deepEqual([row.crests[0][2],row.crests[1][2]],[prior.crests[1][2],prior.crests[0][2]]);
 }
 for(const side of [...first,...last]){assert(side.fit);assert.deepEqual(side.collisions,[])}
 writeFileSync('lab-'+engine.name()+'.json',JSON.stringify(results,null,2));
 }catch(e){await p.screenshot({path:dir+'/'+key+'-error.png',scale:'css'});throw e}
 finally{await p.close()}
 }
 }
}
}finally{await b.close()}
