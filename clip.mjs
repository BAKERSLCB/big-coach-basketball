import {chromium} from './base/node_modules/playwright-core/index.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const [file='comparison-latest.html',folder='fast-players']=process.argv.slice(2)
const choices=[['two',7023.333,'Two hands on the ring'],['one',4046.33,'One-hand slam'],['mill',11393.333,'Windmill from the front'],['sideOne',443.333,'One hand in profile']]
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1350,height:835},deviceScaleFactor:1,reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
mkdirSync(folder,{recursive:true})
try{
await page.goto(pathToFileURL(file).href)
await page.evaluate(()=>{
  setPlay(false)
  $('joints').checked=false
  for(const c of [$('before'),$('after')]){
    c.style.cssText='width:600px!important;height:512px!important;min-width:600px!important;min-height:512px!important;position:fixed;left:0;top:0;max-width:none!important;max-height:none!important;'
  }
  const cv=document.createElement('canvas')
  cv.width=1280
  cv.height=720
  const t=cv.getContext('2d')
  const ink='#f6f8fa',sea='#88e7ca',night='#101d2c'
  function box(x,y,w,h,r,color){t.fillStyle=color;t.beginPath();t.roundRect(x,y,w,h,r);t.fill()}
  function txt(x,y,string,color,size,bold=700,align='left',family='Arial'){t.font=bold+' '+size+'px '+family;t.fillStyle=color;t.textAlign=align;t.fillText(string,x,y)}
  window.shot=(n,title,at,j)=>{
   i=at;draw()
   t.imageSmoothingEnabled=false
   box(0,0,1280,720,0,night)
   txt(36,55,title,ink,39,700)
   txt(36,95,$('actor').textContent,'#c5d2e0',24,500)
   txt(1243,55,'0'+(n+1)+'   /   04',sea,25,700,'right','monospace')
   txt(1243,95,'¼ speed',ink,23,600,'right')
   for(let k=0;k<2;k++){
    const x=32+632*k,y=121,w=584,h=510;
    const g=t.createLinearGradient(x,y,x+74,y+h);g.addColorStop(0,'#ffe4ae');g.addColorStop(1,'#eab074')
    box(x,y,w,h,18,g)
    t.save();t.clip()
    t.lineWidth=1.5;t.strokeStyle='#6d412310'
    for(let row=1;row<=9;row++){t.beginPath();t.moveTo(x,y+row*62);t.lineTo(x+w,y+row*62-76);t.stroke()}
    const c=$(k?'after':'before')
    t.drawImage(c,x-8,y-1)
    t.restore()
    box(x+17,y+16,118,40,7,k?sea:night)
    txt(x+76,y+44,k?'AFTER':'BEFORE',k?night:ink,21,700,'center','monospace')
   }
   txt(34,682,$('time').textContent,'#c5d2e0',20,500,'left','monospace')
   const progress=(j+1)/24
   for(let k=0;k<4;k++) {
    const x=662+152*k
    box(x,668,133,9,4,'#354860')
    if(k<=n)box(x,668,133*(k===n?progress:1),9,4,sea)
   }
   return cv.toDataURL().split(',')[1]
  }
})
let count=0
for(const [n,[key,lo,title]] of choices.entries()){
 const [at,times,who]=await page.evaluate(({key,lo})=>{choose('film',key);setPlay(false);const at=frames.findIndex(f=>f.time>=lo-.002);return [at,[frames[at]?.time,frames[at+23]?.time],$('actor').textContent]}, {key,lo})
 if(at<0||!times[1])throw Error('missing '+key)
 console.log(key,who,times)
 for(let j=0;j<24;j++){
   const frame=await page.evaluate(({n,title,i,j})=>window.shot(n,title,i,j),{n,title,i:at+j,j})
   writeFileSync(folder+'/'+String(count++).padStart(4,'0')+'.png',Buffer.from(frame,'base64'))
 }
}
if(errors.length)throw Error(errors.join(','))
}finally{await browser.close()}
