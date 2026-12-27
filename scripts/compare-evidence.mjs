import {readFileSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const frames=[];
const notes=['# Big Coach Basketball', '', 'After extracting the artifact, open [the comparison viewer](index.html) with the folders beside it.', '', 'Compare the same plays in Red v Blue. Each pair uses matching ticks, seed and screen size. The 667 px run uses reduced motion. Open the JSON in each folder for the exact commit, call, roster, frame, ball and match events.', ''];
for (const section of process.argv.slice(2)) {
 notes.push('## '+section,'');
 for (const width of [667,844]) {
  const load=(side)=>JSON.parse(readFileSync('results/'+section+'-'+side+'/'+width+'.json','utf8'));
  const before=load('before'),after=load('after');
  assert.equal(before.log.length,after.log.length);
  const lean=({seed,tick,title,score,events})=>({seed,tick,title,score,events});
  assert.deepEqual(before.log.map(lean),after.log.map(lean));
  for(const frame of [...before.log,...after.log]) assert.equal(frame.lost,0);
  const count=after.log.reduce((n,x)=>n+x.frames,0);
  notes.push('### '+width+' × '+after.height,'',before.log.length+' pairs over '+count+' checked frames. Scores and events agree. One ball throughout.','');
  for(const {title,seed,tick} of after.log){
   const file=width+'-'+title+'-'+seed+'-'+tick+'.png';
   assert.match(section,/^[a-z0-9-]+$/);
   assert.match(file,/^[a-z0-9-]+[.]png$/);
   frames.push({section,title,seed,tick,width,height:after.height,file,from:before.sha.slice(0,8),to:after.sha.slice(0,8)});
   notes.push('- '+title+' · seed '+seed+' · tick '+tick+' · [Before]('+section+'-before/'+file+') · [After]('+section+'-after/'+file+')');
  }
  notes.push('');
 }
}
writeFileSync('results/README.md',notes.join('\n'));
writeFileSync('results/index.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Court comparisons | Big Coach Basketball</title>
<style>
:root{color-scheme:dark;--a:#81dbc4;--b:#96a5ba}
*{box-sizing:border-box}body{padding:16px 2vw;margin:auto;max-width:1776px;background:#101b28;color:#ecf3fe;font:15px system-ui}
nav,header,footer,section{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}
h1{margin:0;font-size:clamp(17px,2vw,24px)}b{letter-spacing:.12em;color:var(--a);font:700 13px monospace}
header{margin-bottom:14px}nav{justify-content:start;margin-bottom:10px}
button,select{background:#24354b;color:inherit;cursor:pointer;border:1px solid #466079;padding:7px;border-radius:6px;font:inherit;min-height:38px;max-width:98%}button:hover,select:hover{border-color:var(--a)}
button:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid var(--a)}
main{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}
figcaption{font:bold 14px monospace;padding:8px 0;color:var(--b)}figure+figure figcaption{color:var(--a)}
img{width:100%;display:block;image-rendering:pixelated}footer{margin-top:14px;color:#cad5e2;font-size:14px}a{color:inherit}
@media(max-width:650px){main{grid-template-columns:1fr}body{padding-top:10px}footer{font-size:13px}}
@media(max-height:450px){body{padding-top:5px}header,nav{margin-bottom:5px}figcaption{padding:3px 0}button,select{font-size:13px}}
</style>
<header><h1>Big Coach Basketball</h1><b>RED v BLUE &nbsp; / &nbsp; MATCH LAB</b></header>
<nav aria-label="Select matchup">
<select id="play" aria-label="Play"></select><select id="size" aria-label="Layout"><option value="844">844 × 390</option><option value="667">667 × 375 · Reduced motion</option></select>
<button id="prev">← Previous</button><button id="next">Next →</button><span role="status" id="tick"></span>
</nav>
<p id="watch" style="margin:4px 0 6px;color:#b3e7db;font-size:14px"></p>
<main><figure><figcaption id="from"></figcaption><a><img alt="Before"></a></figure>
<figure><figcaption id="to"></figcaption><a><img alt="After"></a></figure></main>
<footer><span>Use the arrows to step through captured frames. Open either image for full size.</span><span id="info"></span></footer>
<script>
const all=${JSON.stringify(frames)};
const $=id=>document.getElementById(id);
const which=f=>f.section+' · '+f.title+' · '+f.seed;
const label=f=>(f.section+'   /   '+f.title).replaceAll('-',' ').replace(/\\b[a-z]/g,c=>c.toUpperCase());
const unique=new Set(), groups=new Map();
const sectionNames={flair:'Creative offence',power:'Contact and the loose ball',life:'Off the ball',atmosphere:'Crowd, bench and coaches',air:'Quieter captions',drama:'Big moments',initial:'Screens, catches and footwork',players:'Player individuality',defense:'Defence and contact',contest:'Shot contests only',sight:'Ball visibility only'};
for(const f of all){
 if(!groups.has(f.section)){
   const group=document.createElement('optgroup');
   group.label=sectionNames[f.section]||f.section;
   $('play').append(group);
   groups.set(f.section,group);
 }
 if(!unique.has(which(f)))groups.get(f.section).append(new Option(label(f),which(f)));
 unique.add(which(f));
}
const look={
  "drama/everyday":"Follow the Blue finisher. Two knees bend as he lands, he nods to his passer and gets back. No extended show.",
  "drama/swing-high":"A lob at the near basket. The first wrist follows the ring as the legs swing forwards.",
  "drama/reverse-grip":"Follow the reverse grip after contact. Both arms reach overhead before the body turns back to the glass.",
  "drama/far-hand":"The far hand takes the ring on this through-the-legs finish. Follow the feet as the other hand takes the weight.",
  "drama/interval":"The buzzer interrupts a miss. Look for the same release, a carom outside the net and a two-foot landing.",
  "drama/late-miss":"An attempted dunk stays out at the break. Hands open and shoes hit the floor before the restart.",
  "drama/final-miss":"At full time the missed dunk stays on the lip with every player on the ground.",
  "drama/past-the-hip":"Watch the first defender bite and reach for balance. He stays on his feet.",
  "drama/lob-on-a-foul":"Watch the hands on the way up and the empty hands coming down. The free throw takes over.",
  "drama/missed-windmill":"The off-hand gather stays with the player through an attempted windmill. He misses and lands. Watch the next touch.",
  "drama/empty-handed":"Watch the follow-through and first step after this miss.",
  "drama/underneath":"A rim block. Watch the touch and the defending side securing the rebound.",
  "drama/chase-down":"The trailing defender gets there. The attack wins the ball back.",
  "drama/turn-through":"Through the reverse the ball passes through the middle as the shoulders turn.",
  "drama/switch-hands":"Watch the front view of the windmill as he turns. The ball stays with the swinging arm.",
  "drama/over-the-top":"Two hands on the lob, then a single grip into the windmill.",
  "drama/next-touch":"The old dunk clears for the inbound. Follow the receiver rather than the rim.",
  "drama/last-steal":"A steal at 2.6 seconds with the teams a single possession apart. The next whistle clears the effect.",
  "drama/late-block":"There are 7.6 seconds left. Look for the touch, the call and the recovery.",
  "drama/take-the-lead":"Ashley to Stoden. The lob puts Red up 30–28. The call waits for the finish.",
  "drama/horn-miss":"The final shot in overtime misses. No victory pose for the shooter.",
  "drama/tie-game":"The ball beats the horn to force overtime. The game is still alive.",
  "drama/horn-winner":"Watch the flight, then the winning three at the horn.",
  "drama/across-the-net":"Blue misses. Watch the bounce travel over the rim towards the rising rebounder.",
  "drama/under-net":"The rebound comes around the outside of the ring to a low pair of hands.",
  "drama/late-catch":"Follow the airborne receiver. The ball stays clear of the hoop through the reach.",
  "drama/opposite-board":"Keep the lip in view. The far-side rebounder cannot draw a miss through the net.",
  "drama/long-reach":"Follow the ball towards a player on the other side of the ring.",
  "drama/crossing-board":"Follow the ball from the miss to the first touch, underneath the hoop.",
  "drama/wide-board":"The ball clears the hoop as the rebounder moves across.",
  "drama/short-board":"The ball comes around the near lip and into the hands below the net.",
  "drama/near-board":"Watch the hands gather a miss immediately below the net.",
  "drama/own-miss":"The shooter lands, then springs back up to gather his own miss.",
  "drama/long-chase":"The finisher goes after the loose ball. The catch follows his landing.",
  "drama/curl-back":"A moving rebounder gathers a low bounce on the other side of the hoop.",
  "drama/two-ticks-left":"Full time arrives two ticks after the miss. The ball stays on the outgoing arc.",
  "drama/six-ticks-left":"The reverse comes off the ring. The horn sounds as it falls to the side.",
  "drama/horn-wins":"Full time cuts the chase short. Keep an eye on the loose ball as the defender turns.",
  "drama/same-tick":"The clock hits zero just as a rebound would first be possible. Nobody takes possession.",
  "drama/reverse-right":"The shooter lands after a reverse and reaches back across the lane for the ball.",
  "drama/reverse-whistle":"The shooter goes back for his miss. The rebound later comes with a foul and an inbound.",
  "drama/reverse-left":"The ball swings back to the shooter after a reverse at the other end.",
  "drama/wait":"Radling chases the miss. Keep watching his hands. He is still reaching when the quarter ends.",
  "drama/just":"Ashley closes both hands on a real rebound just before the horn. Compare the previous play.",
  "drama/finish-open":"Watch Blue reach as time expires. The ball stays loose through the final frame.",
  "drama/final-grip":"Red wins 41–40 after a loose-ball recovery. Four teammates can celebrate while the player with the ball keeps it low.",

  "power/keep-it-open":"The loose ball is live until 6037. Follow the fingers through the entire approach.",
  "power/supporting-hand":"Both palms wait for the recovery. Check the far hand in particular.",
  "power/reach-right":"Watch the reach from the other side before the grip at 4763.",
  "power/loose-fingers":"Keep an eye on the fingertips just before 8536.",
  "power/quick-shot":"Watch the instant jump shot after the recovery. The ball stays on the gathering side.",
  "power/side-jumper":"Follow the ball and shooting hand from the side.",
  "power/front-layup":"Watch the recovery straight into a layup in the front view.",
  "power/catch-to-post":"The loose-ball chase ends. The same player gets into the post and meets resistance.",
  "power/immediate-post":"A quick change from picking up the ball to playing with his back to the basket.",
  "atmosphere/last-minute-clock":"Blue’s basket came before the last minute. Watch the visitors sit down and stay seated when the clock reaches one minute.",
  "atmosphere/on-the-inbound":"Compare the response to this earlier lob at the one-minute mark with the pass coming back into play. The crowd sits at the catch.",
  "atmosphere/level-then-live":"Red #53 levels it. Watch the coach as the game clock restarts on the inbound catch.",
  "life/open-and-ignored":"Watch Red #13 show a hand to the ball handler. The pass goes elsewhere.",
  "life/mind-the-roll":"Watch Blue #32 warn a teammate of the screen and roll.",
  "life/both-sides":"Red #45 asks for the ball while Blue #44 points up the court.",
  "life/thanks":"Blue #52 finishes from a feed by #48. Follow #3 on the way back.",
  "life/red-reply":"Red #19 scores. Watch #13 acknowledge #42 after the feed.",
  "life/screen-and-return":"Red #13 asks for it as #19 sets a screen. The first pass goes to #31. Keep watching #13.",
  "life/quiet-break":"Look at a whole passage when everyone has a job and nobody needs to signal.",
  "life/find-the-wing":"Red #39 calls for the ball. Watch the hand lower as the pass comes across.",
  "life/hit-the-cutter":"Follow Blue #32 cutting into space as #3 finds him.",
  "air/regular-two":"Just the scorer and the points on an ordinary basket.",
  "air/live-swat":"Watch the hand arrive before the call. The next touch belongs to the rebounder.",
  "air/touch-and-board":"Watch the defender’s hand, the call and the recovery in that order.",
  "air/last-quarter-steal":"An interception with little time left, then the whistle.",
  "air/lead-changing-lob":"Wait for the lob to go through before the lead changes.",
  "air/go-ahead":"An early block and the break the other way, from one of the Highlights windows.",
  "air/whistle":"A real shooting foul. Follow the call into free throws.",
  "air/second-chance":"The rebound takes over when the ball is gathered.",
  "air/last-tick-block":"Watch the last block of the period. Look for any call that outlasts the horn.",
  "air/level-at-the-horn":"A tying shot at the horn. Overtime follows.",
  "air/miss-at-the-horn":"The last look in overtime misses. The defence holds on.",
  "air/winner":"A winning three that lands with no time left.",
  'atmosphere/full-house':'Full Arena fixture. #19 gets a hand to it. Watch the nearest reserve, the rest of the bench after #13 secures it, then the far stand.',
  'atmosphere/away-end':'Full Arena fixture. This time #24 blocks it and the visitors come away with the ball.',
  'atmosphere/back-to-the-attack':'The attack retrieves the block. Look for a quick response to the touch, then the return to play.',
  'atmosphere/shed':'Tin Shed at 26% occupancy. Follow the open seats as Red scores.',
  'atmosphere/neutral':'Full Arena with neutral support. Compare the same basket with Rivals.',
  'atmosphere/rivals':'Same full Arena with the rivalry flag and two sample coaching profiles. Watch the signs, colours and coach at the bench.',
  'atmosphere/steal-and-score':'Watch the bench at the interception, the reset, then the score on the break.',
  'atmosphere/late-away-three':'Blue #3 puts the visitors ahead in overtime. One final possession remains.',
  'atmosphere/last-look':'Compare the last attempt with the actual whistle. The lab result sheet is dismissed in the final frame to show both benches.',
  'flair/drive-to-scoop':'Watch Blue #3 plant, cross past the reaching defender, then lift the ball from the hip. The shot misses.',
  'flair/cut-off':'The guard gets cut off and passes. Watch the fallback when the lane stays closed.',
  'flair/regular-score':'A normal catch and shot. The extra footwork needs a real drive first.',
  'flair/front-spin':'Look at the shoulder shielding the ball as #31 turns.',
  'flair/front-cross':'Watch the defender’s reach, then the runner going up against help.',
  'flair/split-and-float':'First the change of direction. Then a high one-handed release before help can arrive.',
  'flair/plant-and-pull':'Check the lead shoe as #42 brakes and steps back into the pull-up.',
  'flair/reserve-spin':'Follow #44 through the turn. A substitute keeps his own handle.',
  'flair/denied-floater':'The regular shot contest takes over at release. Watch the defender get to the ball.',
  'power/take-the-charge':'The defender plants, skids onto one hip, braces with a hand and gets back up.',
  'power/left-dive':'Watch the lead hand close only when possession changes, then the recovery.',
  'power/high-lob':'Look at the defender meeting the shooter’s body, below the ball.',
  'power/straight-to-dunk':'Follow the same hand out of the pickup and into the gather.',
  'power/two-hands':'The rebounder catches with two hands. The other player braces without the ball.',
  'power/clean-steal':'A clean interception stays upright. Compare it with the dive.',
  'power/live-block':'The shot stays in play. Watch the blocker and the real player who recovers it.',
  'sight/floor-steal':'Watch the lower edge of Blue #3’s jersey as he secures the loose ball and turns away.',
  'sight/pass-pick':'Follow the interception into the protected carry. The number should still be readable above the ball.',
  'sight/strip':'Follow the hand from the dribble to the changing grip. Only one player should carry the ball.',
  'sight/block-board':'The same player blocks and rebounds. Watch the handoff between captions.',
  'sight/miss-to-board':'Watch the shooter recover his own miss and the call change at pickup.',
  'sight/glass':'Look through the backboard. The ball should stay readable while the near rim keeps its depth.',
  'contest/across':'Follow the long reach across the body. The open fingers should touch the ball before it changes direction.',
  'contest/high-lob':'Watch the defender rise higher to meet the lob without moving the shot.',
  'contest/trailer':'The defender behind the play catches the release. The attack wins the ball back.',
  'defense/teammate-chases':'The tipper and the chaser are different players. Keep watching the tipper after the deflection.',
  'defense/quick-inbound':'The scorer should break off the celebration in time to reach for the inbound.',
  'defense/second-effort':'The scorer is involved in the very next play. Compare the reach with the pickup.',
  'initial/screen':'Watch Red #19 plant for #42 before the defender changes direction.',
  'initial/cross':'Follow the ball and the free elbow on the change of hand.',
  'players/dunk':'Compare the gathering step, the grip and the landing.'
};
let options=[],index=0;
function update(){
 const f=options[index];$('play').value=which(f);
 const note=look[f.section+'/'+f.title];
 $('watch').hidden=!note;
 $('watch').textContent=note||'';
 $('tick').textContent='Seed '+f.seed+' · Tick '+f.tick;
 $('info').textContent=(index+1)+' / '+options.length+' frames';
 $('from').textContent='BEFORE   /   '+f.from;
 $('to').textContent='AFTER   /   '+f.to;
 document.querySelectorAll('img').forEach((im,i)=>{
  im.parentElement.href=im.src=f.section+'-'+(i?'after':'before')+'/'+f.file;
  im.width=f.width;im.height=f.height;im.style.height='auto';
  im.alt=(i?'After':'Before')+' · '+label(f)+' · seed '+f.seed+' · tick '+f.tick;
 });
}
function layout(){
 options=all.filter(x=>x.width===Number($('size').value));update();
}
$('play').onchange=()=>{index=options.findIndex(f=>which(f)===$('play').value);update()};
$('size').onchange=layout;
function step(n){index=(index+n+options.length)%options.length;update()}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
document.onkeydown=e=>{
 if(e.target.tagName!=='SELECT'&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
  e.preventDefault();step(e.key==='ArrowRight'?1:-1);
 }
};
const target=new URLSearchParams(location.search);
if(target.get('size')==='667')$('size').value='667';
layout();
const desired=options.findIndex(f=>f.section===target.get('section')&&f.title===target.get('play')&&(!target.has('tick')||String(f.tick)===target.get('tick')));
if(desired>=0){index=desired;update()}
</script></html>`);
