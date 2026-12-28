import fs from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=process.argv[2]||fileURLToPath(new URL('./',import.meta.url))
const read=async (...p)=>JSON.parse(await fs.readFile(path.join(root,...p),'utf8'))
const output={matches:0,controlled:0,watch:[],fingerprints:{},receipts:{}}
for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')){
 const rows=await read('after',engine,'receipts.json'),before=await read('before',engine,'receipts.json')
 assert.equal(rows.length,before.length)
 for(const [i,r]of rows.entries()){
  const b=before[i]
  for(const k of ['seed','engine','width','height','calm','mode','score','events','digest','resumed','finished'])assert.deepEqual(r[k],b[k],engine+' mismatched '+k+' in comparison '+i)
  assert.equal(r.end?.steps,b.end?.steps)
  if(!output.fingerprints[r.seed])output.fingerprints[r.seed]=r.digest
  assert.equal(r.digest,output.fingerprints[r.seed])
  assert.equal(r.count,1)
  if(!output.receipts[r.seed])output.receipts[r.seed]=r.photo
  assert.deepEqual(r.photo,output.receipts[r.seed])
  if(r.mode==='watch'){
   assert.equal(r.scroll,0)
   assert(r.reachable&&r.hidden<=1&&r.review.same&&!r.review.animated)
   assert.equal(r.end.ballOutside,0)
   output.watch.push({engine,seed:r.seed,width:r.width,calm:r.calm,frames:r.frames,p95:[b.p95,r.p95],arrival:[b.arrivalP95,r.arrivalP95],reportedAtStep:r.end.steps})
  }
  output.matches++
 }
 if(!process.env.NO_EXTRA){
  const also=await read('extra-after',engine,'extra.json'), previously=await read('extra-before',engine,'extra.json')
  assert.equal(also.length,previously.length)
  for(const [i,r]of also.entries()){
   for (const k of ['engine','width','kind','home','away','score','events'])assert.deepEqual(r[k],previously[i][k])
   assert(r.reachable)
   output.controlled++
  }
 }
}
console.log(JSON.stringify(output,null,2))
