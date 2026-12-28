import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [before,after]=process.argv.slice(2).map(d=>JSON.parse(readFileSync(join(d,'summary.json'))))
assert.equal(after.length,8)
assert.equal(before.length,after.length)
assert.equal(new Set(after.map(x=>[x.engine,x.width,x.seed].join('/'))).size,8)
let checks=0
for(let i=0;i<after.length;i++){
 const {points:a,...old}=before[i],{points:b,...fresh}=after[i]
 assert.deepEqual(old,fresh)
 assert(a.length>0&&b.length===0)
 checks++
}
console.log('Verified',checks,'pairs of real Highlights cuts, no point for a skipped make, matching events, clock, score and coaching stops')
