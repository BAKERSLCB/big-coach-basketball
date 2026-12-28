import path from 'node:path'
import fs from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const root = path.resolve(process.env.GAME_ROOT || process.cwd())
const {createServer} = await import(pathToFileURL(path.join(root,'node_modules/vite/dist/node/index.js')))
const browsers = await import(pathToFileURL(path.join(root,'node_modules/playwright-core/index.mjs')))
export async function proof(name, fn) {
 const server = await createServer({root,cacheDir:path.resolve(process.env.PROOF_OUT || '../endings-proof','.vite'),logLevel:'error',server:{host:'127.0.0.1',port:Number(process.env.PROOF_PORT) || 52772,strictPort:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:['phaser']}})
 await server.listen()
 const url=server.resolvedUrls.local[0]
 try{
 for(const engine of (process.env.BROWSERS || 'chromium,webkit').split(',')){
  const browser=await browsers[engine].launch(engine==='chromium'&&process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}: {})
  try{
   const out=path.join(path.resolve(process.env.PROOF_OUT || '../'+name+'-proof'),engine)
   await fs.mkdir(out,{recursive:true})
   const p=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:1})
   const errors=[]
   p.on('pageerror',err=>errors.push(err.message))
   p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())})
   await p.route('**/check.html',route=>route.fulfill({body:'<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>',contentType:'text/html'}))
   await p.goto(url+'check.html')
   await fn(p,out,engine)
   if(errors.length)throw Error(errors)
  }finally{await browser.close()}
 }
 }finally{await server.close()}
}
