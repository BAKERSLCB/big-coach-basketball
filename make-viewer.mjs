import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {plays,notes as text} from './plays.mjs';
const [dir='results',out='results/motion-review.html']=process.argv.slice(2)
const original=process.env.ORIGINAL||'rig',current=process.env.CURRENT||'after'
const load=p=>JSON.parse(read(p,'utf8'))
const data={}
function add(play,root){
 const [id,seed,jersey,at,end,hits,start,stop]=play
 const records=['before','after'].map(tag=>{
   const p=root+'/chromium/844-'+tag+'/'+id+'.json'
   return load(p)
 })
 const a=records[0],b=records[1]
 if(a.digest!==b.digest)throw Error(id+' differs')
 const grab=r=>r.trace.filter(x=>x.at>=start-.001&&x.at<=stop+.001)
 const left=grab(a),right=grab(b)
 const simple=r=>[r.pose,r.sprite,r.free]
 const pairs=left.map((x,i)=>[x.at,simple(x),simple(right[i])])
 data[id]={id,title:text[id][0],note:text[id][1],seed,jersey,who:a.who,h:a.actor,club:a.actor.strip.side==='home'?a.home:a.away,pairs,hits,at,home:a.home,away:a.away}
}
for(const p of plays)add(p,dir)
const payload={data,cast:load('cast.json'),kind:'dunks'}
const source=n=>read(n+'.js','utf8').replaceAll('</script','<\\/script')
const html=read('motion.html','utf8').replace('__PLAYER__',()=>read('motion.js','utf8')).replace('__OLD__',()=>source(original)).replace('__NEW__',()=>source(current)).replace('__DATA__',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
write(out,html)
console.log(out,html.length,Object.keys(data).length)
