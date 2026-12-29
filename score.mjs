import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {strict as check} from 'node:assert';
import {plays,toss} from './plays.mjs';
const [dir='results',kind='game']=process.argv.slice(2),list=kind==='tip'?toss:plays;
const read=file=>JSON.parse(readFileSync(dir+'/'+file,'utf8'));
const tally={passages:list.length,runs:0,frames:0,stills:0,maxWait:0,maxBytes:0,maxKept:0};
const jumps={};
for(const engine of ['chromium','webkit']) for(const mode of ['844','667','844-calm','667-calm']){
 const key=engine+'/'+mode;
 jumps[key]=[];
 for(const [id,seed,jersey] of list){
  const [a,b]=['before','after'].map(when=>read(key+'-'+when+'/'+id+'.json'));
  check.equal(a.digest,b.digest,id);
  check.deepEqual(a.actor,b.actor);
  check.equal(b.seed,seed);
  check.equal(b.jersey,jersey);
  check.equal(a.frames,b.frames);
  check.equal(a.shots.length,b.shots.length);
  for(const t of [a,b])for(const row of t.shots)check.ok(statSync(dir+'/'+key+'-'+t.tag+'/'+row.shot).size>100);
  const shots=a.shots.map((s,i)=>{
    const f=b.shots[i];
    check.equal(s.at,f.at);
    return [s.at,s.shot,s.key,f.key];
  });
  jumps[key].push({id,seed,jersey,who:b.who,home:b.home,away:b.away,shots});
  tally.runs++;tally.frames+=b.frames;tally.stills+=b.shots.length;
  tally.maxWait=Math.max(tally.maxWait,b.stats.wait);tally.maxBytes=Math.max(tally.maxBytes,b.stats.bytes);tally.maxKept=Math.max(tally.maxKept,b.stats.kept);
 }
}
console.log(JSON.stringify(tally));
writeFileSync(dir+'/summary.json',JSON.stringify(tally,null,2));
const page=readFileSync('court.html','utf8').replace('__DATA__',()=>JSON.stringify({tally,jumps}).replaceAll('<','\\u003c'));
writeFileSync(dir+'/index.html',page);
