import { chromium, webkit } from '../game/node_modules/playwright-core/index.mjs';
import { mkdirSync,writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const [cut='after',engine='webkit',size='667',motion='no-preference',record='stills',live='52951']=process.argv.slice(2)
const past=cut==='before'
const width=+size, height=width===667?375:390, deviceScaleFactor=width===667?2:3
const prefix='evidence/'+cut+'-'+engine+'-'+width+'-'+motion
mkdirSync(prefix,{recursive:true});
const film=record==='film'
const browser=await (engine==='webkit'?webkit:chromium).launch()
const errors=[]
try{
 const page=await browser.newPage({ viewport:{width,height}, hasTouch:true,isMobile:true,deviceScaleFactor,serviceWorkers:'block',reducedMotion:motion })
 page.on('pageerror',e=>{errors.push(String(e));console.error(e)})
 const log={}
 for(const [name,home,away,seed,winner,guard] of [
   ['kelridge','big-prawns','blowflies',7,4,0],
   ['wesden','red','blue',2,9,5],
   ['fenling','red','blue',1,9,5],
   ['pelton','big-prawns','blowflies',2,9,5],
   ['halkin','red','blue',7,4,0]
 ]){
   if(past&&!['kelridge','wesden'].includes(name))continue
   const main=['kelridge','wesden'].includes(name)
   const dir=prefix+'/'+name
   mkdirSync(dir,{recursive:true})
   await page.goto('http://127.0.0.1:'+(past?'52950':live)+'/?audit='+name+'#hooplab?home='+home+'&away='+away+'&seed='+seed+'&tick=0',{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>window.__hooplab?.game.scene.getScene('HoopLab')?.stage?.bodies?.length===10,null,{timeout:45000})
   await page.addStyleTag({content:'.hl-feed,.ht-strip {visibility:hidden!important;}'})
   const start=await page.evaluate(async hideCaptions=>{
     await document.fonts.ready;
     const {game:g,ctrl:c}=window.__hooplab,s=g.scene.getScene('HoopLab')
     g.loop.sleep();c.pause();if(g.sound)g.sound.mute=true
     // In the comparison movies only, let the player contact identify the
     // winner. The regular phone stills keep the game's floating captions.
     if(hideCaptions)s.events.on('postupdate',()=>{
       for(const p of s.popups)s.cameras.main.ignore(p.text)
     })
     window.auditTime=performance.now(); c.setSpeed(1);
     window.paint=(delta=1000/60)=>g.step(auditTime+=delta,delta)
     window.read=()=>{
       const z=s.stage, m=z.ctx.snap, b=z.ball
       const who=[0,4,5,9].map(i=>{
         const k=z.bodies[i],p=k.picture,a=s.bodies[i]
         let maxY=-1
         const pix=a.image.data;
         for(let y=119;y>=0&&maxY<0;y--)for(let x=0;x<112;x++)if(pix[(y*112+x)*4+3]>127){maxY=y;break}
         const sole=a.sprite.y+(maxY+1-a.sprite.displayOriginY)*a.sprite.scaleY
         return {i,num:k.hooper.number,height:m.men[m.players[i].man].heightCm,key:a.shown,asked:s.frames.key(k.hooper,p),view:p.view,left:p.left,x:k.x,ground:k.ground,up:k.up,shadow:[a.shadow.x,a.shadow.y],air:a.shadow.y-sole,shadowVisible:a.shadow.visible}
       })
       const spot=s.ball.visible?s.ball:s.gripCentre
       const pop=s.popups.find(p=>p.text.visible)
       const btm=pop?.text.getBounds().bottom;
       return {t:Math.round(z.ctx.time*300)/300,phase:m.phase,clock:m.clock,score:m.score,pos:m.possession,speed:c.runner.speed,cam:[s.cam.x,s.cam.y],bound:s.boundRing.visible,place:[b.x,b.ground-b.height],paint:[spot.x,spot.y],loose:s.ball.visible,carriers:s.bodies.flatMap((k,i)=>k.ball?[i]:[]),by:b.by,who,popup:pop?.text.text,room:btm===undefined?null:spot.y-btm}
     }
     c.seek(0);paint();const q=read();c.play()
     return [q,s.calm,matchMedia('(prefers-reduced-motion: reduce)').matches,innerWidth,innerHeight]
   },film)
   assert.equal(start[2],motion==='reduce')
   assert.equal(start[3],width)
   const rows=[start[0]]
   if(main)await page.screenshot({path:dir+'/000.png',scale:'css'})
   let seen=-1
   for(let n=1;n<=81;n++){
     const row=await page.evaluate(n=>{
       for(let i=0;i<12;i++){
         paint()
         const f=read()
         if(f.t>=n/3-.001)return f;
       }
     },n)
     if(!row||Math.abs(row.t-n/3)>.005)throw new Error('missed '+name+' step '+n+' at '+row?.t)
     rows.push(row)
     if((main&&(film||n%3===0||n>=50&&n<=72))||(!main&&[48,49,50,51,52,53,54,65,66,68,69,71,72].includes(n)))await page.screenshot({path:dir+'/'+('00'+n).slice(-3)+'.png',scale:'css'})
   }
   const seeks=await page.evaluate(()=>{
     const c=window.__hooplab.ctrl;c.pause()
     const frames=[]
     for(const t of [17,18,19,20,21,22,23,24,0,18,0]){
       if(t>=18&&t<=24&&c.tick===t-1)c.step();else c.seek(t)
       paint(); frames.push(read())
     }
     return frames
   })
   writeFileSync(dir+'/frames.json',JSON.stringify({seed,home,away,width,height,motion,deviceScaleFactor,calm:start[1],rows,seeks},null,1))
   for(const row of rows) {
     assert.equal(row.speed,1)
     assert.equal(Number(row.loose)+row.carriers.length,1,'one ball at '+row.t)
     if(!past&&row.t<24){
       assert.equal(row.loose,true,'loose until catch at '+row.t)
       assert.equal(row.bound,row.t>=18,'receiver ring on time '+row.t)
       for(const b of [row.who[1],row.who[3]]) {
         assert.equal(b.asked,b.key,'centre '+b.num+' age '+row.t)
         if(row.t<=18)assert.deepEqual(b.shadow,rows[0].who.find(k=>k.i===b.i).shadow,'plant at '+row.t)
         if(row.t===18)assert(b.air>5&&b.shadowVisible,'visible gap between shadow and shoe on '+b.num+' '+b.air)
       }
       if(row.t>=18) {
         const b=row.who.find(x=>x.i===guard)
         assert.equal(b.view,guard===0?'front':'back','guard at '+row.t)
         assert.equal(b.left,guard!==0)
       }
     }
     if(!past&&row.t===24){assert.deepEqual(row.carriers,[guard]);assert.equal(row.by,guard);assert(row.who[1].up===0&&row.who[3].up===0)}
   }
   if(!past)for(const [i,t] of [17,18,19,20,21,22,23,24,0,18,0].entries()){
      const a=seeks[i],b=rows[t*3];
      assert.equal(a.t,t)
      assert.deepEqual(a.carriers,b.carriers,'carrier on seek to '+t)
      assert.deepEqual(a.place,b.place,'ball path on seek to '+t)
      if(t<24)for(const j of [1,3]){
        assert.equal(a.who[j].asked,b.who[j].asked,'centre pose on seek to '+t)
        assert.equal(a.who[j].up,b.who[j].up,'vertical on seek to '+t)
      }
   }
   const tip=rows[54],catcher=rows[72].who.find(k=>k.i===guard)
   const keys=rows.filter(q=>q.t>=18&&q.t<=24).map(r=>r.who.find(k=>k.i===guard)).map(k=>k.view+(k.left?'<':'>'))
   console.log(name,'calm='+start[1],'tip='+tip.who.find(k=>k.i===winner).key,'to='+catcher.key,'sole clearances',tip.who[1].air,tip.who[3].air,'poses',[...new Set(keys)].join(','),'popup clearance',Math.min(...rows.filter(r=>r.room!==null).map(r=>r.room)),'frames',rows.length,'seeks',seeks.length)
   log[name]=rows
 }
 if(!past)for(let k=0;k<54;k++){
  for(const [a,b] of [[log.kelridge,log.pelton],[log.wesden,log.halkin]]){
    assert.deepEqual(a[k].cam,b[k].cam,'camera before contact '+k)
    assert.deepEqual(a[k].paint,b[k].paint,'ball before contact '+k)
    assert.equal(a[k].popup,undefined,'early popup '+k)
  }
 }
 assert.deepEqual(errors,[])
 console.log(prefix,'OK')
}finally{await browser.close()}
