import {chromium} from './game/node_modules/playwright-core/index.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const [src='new-tip/evidence',out='new-tip/movies']=process.argv.slice(2)
const browser=await chromium.launch()
const page=await browser.newPage({viewport:{width:1664,height:732},deviceScaleFactor:1})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
mkdirSync(out,{recursive:true})
try{
 await page.evaluate(()=>{
  const cv=document.createElement('canvas')
  cv.width=1664;cv.height=732
  const t=cv.getContext('2d')
  t.imageSmoothingEnabled=false
  const ink='#f6f8fa',sea='#88e7ca',night='#101d2c'
  function box(x,y,w,h,r,color){t.fillStyle=color;t.beginPath();t.roundRect(x,y,w,h,r);t.fill()}
  function txt(x,y,s,color,size,bold=700,align='left',family='Arial'){t.font=bold+' '+size+'px '+family;t.textAlign=align;t.fillStyle=color;t.fillText(s,x,y)}
  window.compare=async ([frames,fixture,title,n])=>{
   const [before,after]=await Promise.all(frames.map(async f=>{const im=new Image(); im.src='data:image/png;base64,'+f;await im.decode();return im}))
   box(0,0,1664,732,0,night)
   txt(26,50,'Opening tip  ·  Captions hidden',ink,34)
   txt(1636,50,n<72?fixture:title,ink,30,600,'right')
   for(const [k,pic] of [before,after].entries()){
    const x=k?844:20, y=78
    t.save()
    box(x,y,800,560,16,night)
    t.clip()
    t.drawImage(pic,k?96:10,k?56:34,400,280,x,y,800,560)
    t.restore()
    box(x+19,y+18,126,47,7,k?sea:night)
    txt(x+82,y+50,k?'AFTER':'BEFORE',k?night:ink,24,700,'center','monospace')
   }
   const phase=n<54?'Toss':n===54?'First touch':n<72?'Tap to the guard':'First possession'
   txt(24,697,phase,ink,27)
   txt(1636,696,'Tick '+(n/3).toFixed(2),'#c5d2e0',24,600,'right','monospace')
   const x=360,y=681,w=1014
   box(x,y,w,9,4,'#354860')
   if(n>0)box(x,y,w*(n/81),9,4,sea)
   for(const tick of [18,24]){const here=x+w*tick/27;box(here-2,y-8,4,25,2,ink)}
   return cv.toDataURL().split(',')[1]
  }
 })
 for(const [id,fixture,player] of [['kelridge','Big Prawns v Blowflies','Kelridge  →  Marford'],['wesden','Red v Blue','Wesden  →  Fenling']]){
  const tmp=src+'/pair-'+id;mkdirSync(tmp,{recursive:true})
  const original=cut=>src+'/'+cut+'-chromium-844-no-preference/'+id+'/'
  for(let i=0;i<=81;i++){
    const file=String(i).padStart(3,'0')+'.png'
    const raw=['before','after'].map(tag=>readFileSync(original(tag)+file).toString('base64'))
    const frame=await page.evaluate(args=>window.compare(args),[raw,fixture,player,i])
    writeFileSync(tmp+'/'+file,Buffer.from(frame,'base64'))
    if(i===54)writeFileSync(out+'/'+id+'.png',Buffer.from(frame,'base64'))
  }
  const render=(file,rate,input)=>{
    execFileSync('ffmpeg',['-y','-loglevel','error','-framerate',String(rate),'-i',input+'%03d.png','-frames:v','82','-an','-c:v','libx264','-threads','2','-preset','fast','-pix_fmt','yuv420p','-crf','13','-movflags','+faststart',file])
    console.log(file,execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,duration,nb_frames,r_frame_rate','-of','csv=p=0',file],{encoding:'utf8'}).trim())
  }
  render(out+'/'+id+'-slow.mp4',12,tmp+'/')
  render(out+'/'+id+'-x1.mp4',60,tmp+'/')
 }
 if(errors.length)throw Error(errors.join(' '))
}finally{await browser.close()}
