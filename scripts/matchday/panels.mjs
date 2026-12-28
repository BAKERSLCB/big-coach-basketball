import {chromium} from '../../after/node_modules/playwright-core/index.mjs'
import {readFileSync} from 'node:fs'
const b=await chromium.launch()
const page=await b.newPage()
const groups=[
['1-and-one',[
 ['The lob drops straight through',1,667,211,146,112,100,[1704,1705,1706,1708,1710,1712]],
 ['The reverse stays on the ring',1,844,288,141,112,106,[2863,2864,2865,2866,2868,2870]],
]],
['2-net',[
 ['Jumper     /     Centre, stretch and recoil',1,844,285,142,112,105,[805,806,807,809,811,813]],
 ['Dunk     /     A quicker snap at the other end',1,844,171,57,112,100,[105,106,107,108,109,110]],
]],
['3-gather',[
 ['Floor rebound     /     Open hands to low grip',1172,667,123,120,112,100,[11773,11777,11779,11780,11781,11783]],
 ['Floor rebound     /     Same play at full motion',1172,844,130,135,112,105,[11773,11777,11779,11780,11781,11783]],
]],
['4-miss',[
 ['Soft miss     /     The ball clears the cords',1,844,175,62,112,105,[983,984,985,986,988,991]],
 ['Hard miss     /     A firmer kick off the iron',1,844,180,62,112,105,[3518,3519,3520,3521,3523,3526]],
]],
['5-swat',[
 ['Swat     /     The ball turns at the hand',11,667,166,147,128,115,[2145,2146,2148,2149,2152,2158]],
 ['Swat     /     No rim hit on a deflection',11,667,139,115,128,115,[5735,5736,5738,5739,5741,5748]],
 ['Swat     /     Full match',11,667,86,125,128,115,[10289,10290,10292,10293,10296,10302]],
]],
['7-outlet',[
 ['After the block     /     The offence recovers and passes',11,844,210,70,150,150,[5736,5739,5741,5748,5755,5757]],
 ['After the block     /     Wesrett collects it himself',11,844,58,147,150,150,[10290,10293,10296,10302,10314,10317]],
 ['After the miss     /     Wesrett gathers low and looks up',7,844,166,99,150,150,[579,583,584,586,593,596]],
]],
['6-opposite',[
 ['Fouled dunk     /     Over the far ring',6,844,208,123,112,110,[6191,6192,6193,6194,6196,6198]],
 ['Fouled dunk     /     The reduced motion view',6,667,160,82,112,110,[6191,6192,6193,6194,6196,6198]],
]]
]
const style='<style>*{box-sizing:border-box}body{margin:0;background:#121928;color:#f3f6ff;font-family:Helvetica Neue,Arial,sans-serif}article{padding:19px 24px 26px;display:inline-block}article+article{border-top:2px solid #31384b}section{display:flex;align-items:center;gap:6px}section+section{margin-top:6px}header{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px;font-weight:700;font-size:25px}header span{font-weight:500;color:#adb9d8;font-size:18px}small{display:inline-block;text-align:center;font-size:16px;color:#b8c4df;font-family:Menlo,monospace}b{display:inline-block;width:88px;text-transform:uppercase;letter-spacing:1px;font-size:17px}div{position:relative;overflow:hidden;border-radius:3px}img{position:absolute;image-rendering:pixelated}main{display:flex;align-items:center;justify-content:space-between;padding:0 24px}main+main{border-left:2px solid #2b3854}main span{color:#b8c4df;font-size:19px}main strong{font-size:22px;letter-spacing:1.6px;text-transform:uppercase}em{font-style:normal;color:#76edc4}</style>'
const desc=w=>w===667?'667 × 375    ·    reduced motion':'844 × 390    ·    full motion'
for(const [file,lines] of groups){
 if(process.argv[2]&&!file.startsWith(process.argv[2]))continue
 let out=style
 let width
 for(const [title,seed,screen,x,y,w,h,marks] of lines){
   width=48+88+6*6+2*w*6
   out+='<article><header>'+title+'<span>Seed '+seed+' &nbsp; • &nbsp; '+desc(screen)+'</span></header>'
   out+='<section><b></b>'+marks.map(m=>'<small style="width:'+2*w+'px">'+m+'</small>').join('')+'</section>'
   for(const tag of ['before','after']){
     out+='<section><b>'+(tag==='after'?'<em>After</em>':'Before')+'</b>'
     for(const tick of marks){
       const path='extra-'+tag+'/'+[tag,'chromium',screen,1,screen===667?'calm':'live',seed,tick].join('-')+'.png'
       out+='<div style="width:'+2*w+'px;height:'+2*h+'px"><img style="width:'+2*screen+'px;left:-'+2*x+'px;top:-'+2*y+'px" src="data:image/png;base64,'+readFileSync(path).toString('base64')+'"></div>'
     }
     out+='</section>'
   }
   out+='</article>'
 }
 await page.setViewportSize({width,height:150})
 await page.setContent(out)
 await page.screenshot({path:'proof/'+file+'.png',fullPage:true})
}
for(const width of [667,844]){
 const height=width===667?61:62
 await page.setViewportSize({width:width*2,height})
 await page.setContent(style+'<section style="gap:0">'+['Before','<em>After</em>'].map(a=>'<main style="width:'+width+'px;height:'+height+'px"><strong>'+a+'</strong><span>'+desc(width)+'</span></main>').join('')+'</section>')
 await page.screenshot({path:'head-'+width+'.png'})
}
await b.close()
