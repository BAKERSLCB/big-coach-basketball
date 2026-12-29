const $=id=>document.getElementById(id),rigs=[oldRig,newRig],{data,cast}=payload;
const modes={film:'Match sequences',actions:'Match actions',drills:'Training poses',finals:'Final scenes'};
const words={idle:'At rest',run:'Run',launch:'First step',stair:'Climbing stairs',winded:'Catching breath',pass:'Pass',catch:'Catch',lift:'Lifting',liftSetup:'Preparing to lift',watch:'Watching film',point:'Pointing',bath:'Ice bath',shoot:'Shoot',respond:'Reaction'};
const trophies={cup:'Open Cup',shield:'Shield',series:'Series',pennant:'Pennant',lid:'Lid',loss:'After a loss'};
const balls=rigs.map(r=>toImg(r.paintBasketball()));
const assets=new Map();
const ctxs=[$('before'),$('after')].map(c=>c.getContext('2d'));
const startReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let reachX=56,reachY=110;
let mode='film',id='',i=0,max=0,frames=[],running=false,last=0,rate=60,carry=0,wait=0;
const label=(s)=>s.charAt(0).toUpperCase()+s.slice(1);
const fmt=s=>s.replaceAll('-',' ').split(' ').map(label).join(' ');
const fixed=x=>(Math.round(x*100)/100).toFixed(2);
function toImg(raw){const c=document.createElement('canvas');c.width=raw.w;c.height=raw.h;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(raw.data),raw.w,raw.h),0,0);return c}
function options(sel,rows){
 const frag=document.createDocumentFragment();for(const [value,t] of rows)frag.append(new Option(t,value));sel.replaceChildren(frag)
}
options($('player'),cast.players.map((h,j)=>[String(j),fmt(h.strip.side==='home'?'red':'blue')+' #'+h.number+' · '+cast.men[j]]))
$('player').value='2'
if(payload.kind==='dunks')document.querySelectorAll('.tab:not([data-mode=film])').forEach(t=>t.hidden=true)
function choose(value,key){
 mode=value;assets.clear()
 document.querySelectorAll('.tab').forEach(el=>el.setAttribute('aria-selected',String(el.dataset.mode===value)))
 const rows=mode==='film'?Object.values(data).map(c=>[c.id,c.title]):mode==='drills'?Object.entries(words):mode==='finals'?Object.entries(trophies):Object.keys(newRig.FRAMES).filter(a=>oldRig.FRAMES[a]).map(a=>[a,newRig.labels[a]||label(a)])
 const mobile=rows.map(([k,t])=>[k,mode==='film'?'#'+data[k].jersey+' · '+t:t])
 options($('mobile'),mobile);$('category').textContent=modes[value];$('total').textContent=rows.length
 const list=$('list');list.replaceChildren()
 rows.forEach(([k,title],j)=>{
  const e=document.createElement('button');e.type='button'
  const c=mode==='film'?data[k]:null
  e.className='entry '+(c?c.h.strip.side:'one');e.dataset.key=k
  const badge=document.createElement('span'),text=document.createElement('span'),sub=document.createElement('div')
  badge.className='badge';badge.textContent=c?'#'+c.jersey:String(j+1).padStart(2,'0');text.className='w';text.textContent=title
  if(c){sub.className='smallprint';sub.textContent=c.who+' · Seed '+c.seed+' · '+Math.floor(c.hits[0]);text.append(sub)}
  e.append(badge,text);list.append(e);e.addEventListener('click',()=>select(k))
 })
 $('playerField').hidden=mode==='film'||mode==='finals';$('viewField').hidden=$('mirrorField').hidden=mode!=='actions'
 $('jointField').hidden=mode!=='actions'&&mode!=='film';$('quick').hidden=mode!=='film'
 $('choices').hidden=false;$('speed').value=mode==='film'?'.25':'1'
 select(rows.some(r=>r[0]===key)?key:rows[0][0])
}
function select(k,keep=false){
 const before=i,go=running;setPlay(false);id=k;assets.clear()
 const hIndex=Number($('player').value),c=data[k],film=mode==='film',action=mode==='actions',drill=mode==='drills'
 const h=film?c.h:cast.players[hIndex],club=film?fmt(c.club):h.strip.side==='home'?'Red':'Blue'
 const actor=mode==='finals'?'Club squad':club+' #'+h.number+' · '+(film?c.who:cast.men[hIndex])
 $('actor').textContent=actor;$('quick').textContent=film?actor:'';$('kit').style.background=h.strip.side==='home'?'#ff6859':'#4d91ff'
 $('kit').style.borderColor=h.strip.side==='home'?'#ffdb93':'#b7d8ff';$('kit').hidden=mode==='finals'
 $('move').textContent=film?c.title:action?newRig.labels[id]||label(id):drill?words[id]:trophies[id]
 $('desc').textContent=film?c.note:action?'Choose a player and direction. Step through the movement or show the path from shoulder to wrist.':drill?'The training player uses a smaller set of drawings. Compare the same movement from both builds.':'Check the poses around the podium and the last frame of the season.'
 $('lab').hidden=!film
 $('foot').textContent=film?'Captured at 60 frames per second in the match lab. The player stays centred here so you can see the joints. Open the court view for the other players, the camera and the play at full size.':action?'These are the base drawings. A live play adds timing, movement, player traits and contact. Some actions have no changes.':drill?'The drill poses are included as a check on player identity and movement away from the court.':'These are the seven frames used for each final scene.'
 if(film){
   $('lab').href='https://ch-leon.github.io/big-coach-basketball/#hooplab?seed='+c.seed+'&home='+c.home+'&away='+c.away+'&tick='+c.at
   $('lab').textContent='Open seed '+c.seed+' on court ↗'
 }
 $('mobile').value=id
 for(const el of $('list').children){
  const active=el.dataset.key===k;el.classList.toggle('active',active)
  if(active){el.setAttribute('aria-current','true');const list=$('list');if(el.offsetTop<list.offsetTop+list.scrollTop||el.offsetTop+el.offsetHeight>list.offsetTop+list.scrollTop+list.clientHeight)list.scrollTop=el.offsetTop-list.offsetTop-list.clientHeight/2}
  else el.removeAttribute('aria-current')
 }
 const face=$('view').value.toLowerCase(),left=$('direction').value==='Left'
 const n=film?c.pairs.length:action?newRig.FRAMES[id]:drill?newRig.drills[id]:7
 rate=film?60:action?10:drill?8:5
 frames=Array.from({length:n},(_,f)=>{
   const time=film?c.pairs[f][0]:f
   return {time,a:rigs.map((rig,j)=>{
     const [pic,sprite,ball]=film?c.pairs[f][j+1]:[action?rig.picture(id,f,face,left):null,null,null]
     const key=j+' '+(pic?JSON.stringify(pic):id+f)
     if(!assets.has(key)){
       const shown=pic?rig.draw(h,pic):{raw:drill?rig.drill(h,id,f):rig.photo(id,f)}
       assets.set(key,{im:toImg(shown.raw),pose:shown.pose})
     }
     return {...assets.get(key),pic,sprite,ball}
   })}
 })
 // Use one crop across both versions and the entire sequence so the scale stays fixed.
 reachX=33;reachY=72
 if(film||action)for(const {im} of assets.values()){
   const raw=im.getContext('2d').getImageData(0,0,im.width,im.height).data
   for(let k=3;k<raw.length;k+=4)if(raw[k]){
     const pt=(k-3)/4
     reachX=Math.max(reachX,Math.abs((pt%im.width)-newRig.ORIGIN_X)+1)
     reachY=Math.max(reachY,newRig.ORIGIN_Y-Math.floor(pt/im.width))
   }
 }
 if(film)for(const fr of frames)for(const sample of fr.a){
   if(sample.ball&&/^(block|swat|reverse|backtuck|windmill|milltuck|hammer|board|shot|jumper|stepback|dive|scoop|kelridge|wesden|other|swapped)$/.test(k)){
     reachY=Math.max(reachY,Math.min(115,2*(sample.sprite[1]-sample.ball[1])+10))
   }
 }
 max=n-1;$('slider').max=String(max);i=keep?Math.min(before,max):startReduced&&film?Math.max(0,frames.findIndex(f=>f.time>=c.hits[Math.floor((c.hits.length-1)/2)]-.001)):0
 draw()
 if(keep?go:!startReduced)setPlay(true)
}
function paint(j,p){
 const rig=rigs[j],ctx=ctxs[j],cv=ctx.canvas
 const cssWidth=cv.clientWidth,cssHeight=cv.clientHeight,pr=Math.min(2,devicePixelRatio||1),w=Math.round(cssWidth*pr),h=Math.round(cssHeight*pr)
 if(!w||!h)return
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
 ctx.clearRect(0,0,w,h);ctx.save();ctx.imageSmoothingEnabled=false
 const {im,pic,pose:q,sprite,ball}=p
 const scale=pic?Math.min(w*.86/(2*reachX),h*.765/reachY):Math.max(.1,Math.min((w-6*pr)/im.width,(h-15*pr)/im.height))
 const main=!!pic
 const floor=main?Math.round((h+reachY*scale)/2):h/2
 if(main){
  ctx.fillStyle='#67320f37';ctx.beginPath();ctx.ellipse(w/2,floor,scale*19,scale*1.95,0,0,Math.PI*2);ctx.fill()
  const x=w/2,y=floor
  ctx.translate(x,y);ctx.rotate((sprite?sprite[2]:0)*Math.PI/180);ctx.scale(scale,scale);ctx.translate(-rig.ORIGIN_X,-rig.ORIGIN_Y);ctx.drawImage(im,0,0)
  if(ball&&sprite){
   ctx.save();ctx.translate(rig.ORIGIN_X,rig.ORIGIN_Y);ctx.rotate(-sprite[2]*Math.PI/180);
   const size=rig.BALL_CELL;
   ctx.drawImage(balls[j],size*ball[2],0,size,size,2*(ball[0]-sprite[0])-size/2,2*(ball[1]-sprite[1])-size/2,size,size);ctx.restore()
  }
  if($('joints').checked){
   const xy=p=>[(pic.left?im.width-p[0]/2:p[0]/2),p[1]/2]
   for(const [arm,col] of [[q.farArm,'#ffbd54'],[q.nearArm,'#42efdb']]){
    const joints=[arm.shoulder,arm.elbow,arm.wrist].map(xy);ctx.lineJoin=ctx.lineCap='round'
    ctx.beginPath();ctx.moveTo(...joints[0]);ctx.lineTo(...joints[1]);ctx.lineTo(...joints[2])
    ctx.strokeStyle='#182431';ctx.lineWidth=2.15;ctx.stroke();ctx.strokeStyle=col;ctx.lineWidth=.94;ctx.stroke()
    joints.forEach(([x,y],k)=>{ctx.beginPath();ctx.arc(x,y,k===1?1.85:1.42,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();ctx.lineWidth=.75;ctx.strokeStyle='#101824';ctx.stroke()})
   }
  }
 }else{ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.drawImage(im,-im.width/2,-im.height/2)}
 ctx.restore()
 $(j?'rightView':'leftView').textContent=pic?label(pic.view)+(pic.left?'  ←':'  →'):''
}
function draw(){
 if(!frames.length)return
 const cur=frames[i];paint(0,cur.a[0]);paint(1,cur.a[1])
 $('slider').value=String(i)
 $('time').textContent=mode==='film'?'Tick '+fixed(cur.time):'Pose '+String(i+1).padStart(2,'0')
 $('counter').textContent='Frame '+String(i+1).padStart(2,'0')+' / '+String(max+1).padStart(2,'0')
 $('jointkey').hidden=!$('joints').checked||$('jointField').hidden
}
function setPlay(value){
 running=value;last=0;carry=0;wait=0
 if(value&&i>=max)i=0
 $('play').textContent=running?'Pause':'Play';$('play').setAttribute('aria-pressed',String(running))
}
function step(d){setPlay(false);i=(i+d+max+1)%(max+1);draw()}
function tick(t){
 if(running&&document.visibilityState==='visible'){
  if(!last)last=t
  const dt=Math.min(125,t-last);last=t
  if(wait>0){wait-=dt;if(wait<=0){i=0;draw()}}
  else {
   carry+=dt*rate*Number($('speed').value)/1000
   if(carry>=1){
    i=Math.min(max,i+Math.floor(carry));carry%=1;draw()
    if(i===max){if($('cycle').checked){wait=480;carry=0}else setPlay(false)}
   }
  }
 }
 requestAnimationFrame(tick)
}
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>choose(t.dataset.mode)))
$('mobile').onchange=()=>select($('mobile').value)
for(const el of ['view','direction','player'])$(el).onchange=()=>select(id,true)
$('joints').onchange=draw
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
$('play').onclick=()=>{setPlay(!running);draw()}
$('slider').oninput=()=>{setPlay(false);i=Number($('slider').value);draw()}
document.addEventListener('keydown',e=>{
 if(['SELECT','INPUT'].includes(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.code==='Space'){e.preventDefault();setPlay(!running);draw()}
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
})
window.addEventListener('resize',draw)
const target=location.hash.slice(1)
choose('film',target)
requestAnimationFrame(tick)
