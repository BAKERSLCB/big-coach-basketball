import {readFileSync as read, writeFileSync as write, existsSync as exists} from 'node:fs';
import {plays,toss} from './plays.mjs';
const [dir='proof285',out='motion-review.html',tipProof='',kind='full']=process.argv.slice(2)
const original=process.env.ORIGINAL||'rig',current=process.env.CURRENT||'after'
const quick=process.env.DEMO==='1'
const load=p=>JSON.parse(read(p,'utf8'))
const text={
calledoff:['Turning towards the table','Watch the shoulders turn through the front when he is called off.'],
latecall:['Turning on tired legs','The head turns with the chest as he trudges off.'],
setfeet:['Approach to the box-out','Watch the arms stay up until he braces for contact.'],
aisle:['Stepping around a teammate','Watch the tired substitute briefly check his stride on the way off.'],
takingoff:['Waiting for a gap','Watch the hands stay on the knees until the player can step away.'],
arrival:['Arriving at the table','Watch the arm swing end as the player reaches his spot.'],
backtuck:['Reverse dunk grip','Follow both elbows as the ball comes in towards the chest during the turn.'],
milltuck:['Windmill grip','Watch the elbow nearest the camera while the ball comes past the shoulder.'],
angle:['From screen to contest','Follow the low elbow as the chaser opens his fist to contest the shot.'],
tiredsteps:['Getting into position','Watch the arms keep pumping until the runner settles by the key.'],
returnline:['Returning a free throw','Follow the hands as the ball goes back to the shooter.'],
holdslide:['Keeping a defensive stance','Watch both arms stay out as the defender shuffles sideways.'],
staychase:['Staying in pursuit','Look at the hands as the defender moves past the edge of his slide.'],
keyback:['Last steps at the line','Watch the arms swing through a short adjustment on the way to the key.'],
scoop24:['Shooting off a loose ball','Watch the low scoop turn into a shot. The hands come up on the side that picked up the ball.'],
lift:['Front-on pull-up','Follow the ball from the bottom of the bounce into both hands. Watch the knees and elbows bend.'],
fastpass:['Low dribble into a pass','Follow the last bounce by the shin. Watch the hands bring the ball up before it leaves.'],
dunkload:['Dunk from a standstill','Watch the outside elbow stay down until the player starts to lift the ball.'],
dunkrun:['Dunk on the move','Look for the change from one dribbling hand to two hands at the chest.'],
second:['Board into a shot','Follow the ball across the player as he turns to put it back up.'],
shoulder:['Catching under the hoop','Watch the ball stay by the shooting shoulder as the receiver plants for the shot.'],
pickup:['Squaring after a run','Watch the ball move across the chest on its way into the shot.'],
frombreak:['Pulling up at speed','Keep an eye on the player’s elbow as he crosses the ball in front of his body.'],
inbound:['Taking the inbound','Watch the guard face up court as the pass crosses his body and he makes a single bounce.'],
screen:['Screen and roll','Follow the screener as he braces in profile and offers a hand on the roll.'],
fast:['Quick outlet on the run','Watch the running shoulder as the player gathers and passes in two steps.'],
swing:['Catch and turn','Watch the ball come through the middle as the receiver turns his shoulders.'],
square:['Squaring to the basket','Watch where the ball sits as the player sets his feet after the catch.'],
lineback:['Return after a miss','Follow the returning ball into the hands at the stripe.'],
andone:['Bonus free throw','Watch the ball reach the fouled player after the finish.'],
gather:['Running gather','Watch the elbows and head through the last bounce and the throw ahead.'],
outlet:['From the floor to an outlet pass','Watch the elbow as the player pushes himself up to make the pass.'],
late:['Late box-out','Follow the face as the player plants, braces and springs for the rebound.'],
post:['Posting up after the catch','Watch the shoulders through the catch, brief hold and first dribble.'],
bounce:['A single bounce','Follow the face and near elbow on the bounce between two catches.'],
stripe:['Back to the stripe','Watch the player collect the ball on the way back to the free-throw line.'],
release:['Quick release in profile','Look for the connection between the shoulder and the shooting hand next to the face.'],
runner:['Protected dribble into a layup','Watch the elbow below the ball as the player gathers for a scoop.'],
knees:['Low dribble into a hold','Follow the elbow as the player bends his knees to collect the ball.'],
stride:['Run through a turn','Watch Ashley’s head as he changes direction. His weight passes over his hips before he leans into the next stride.'],
slide:['Front-on slide','Follow the high hand. It stays up as Halkin slides across the court and changes his lead foot.'],
trail:['Chasing over a screen','Watch the arm nearest the camera. The elbow follows the hand past Ashley’s ribs.'],
under:['Going under a screen','Follow the far elbow as Molley ducks under the screen and starts to rise.'],
role:['Rolling to the basket','Watch Stoden’s far elbow as he opens his shoulders to the passer.'],
close:['Closing out','Wesrett goes from a low stance to an outstretched hand. Follow the elbow on the way up.'],
block:['Protecting the rim','Watch the hand beside Fenrett’s eyes on the way to the ball.'],
swat:['Contesting a shot','Follow the space between Wesrett’s face and his raised hand as he closes out.'],
recovery:['Recovering after a drive','Watch Ashley get his feet back under him. His free arm swings down as he turns to chase.'],
dive:['Diving for the ball','Follow the near shoulder through the dive. The elbow stays on the same side of the arm.'],
scoop:['Gathering a loose ball','Watch Corling reach down for the loose ball. The elbow folds as the hand comes back up.'],
box:['Boxing out','Watch Halkin hold his ground. He keeps looking over the same shoulder while his assignment changes.'],
pass:['Pass to the right','Watch where Molford’s hands finish. They now point along the path of the pass.'],
left:['Pass to the left','Watch Pelster’s hands as the ball leaves. The wrists and ball travel together.'],
catch:['Catch and pass','Watch the far elbow as Briwood gathers the ball and moves it on.'],
dribble:['Dribble across the front','Follow Molley’s head through the turn. Check the height of the bounce as he switches shoulders.'],
grip:['Gathering the dribble','Watch the ball rise from the bounce into Ashley’s hands. Look for the far elbow as he gathers it.'],
protect:['Protecting the ball','Follow the elbow as Ashley tucks in the ball to use a screen.'],
shot:['Jump shot','Follow the shooting hand past Ashley’s face. The eyes stay on the basket.'],
jumper:['Front-on layup','Follow the arm nearest the camera as Wesrett lifts the ball to finish.'],
stepback:['Step-back','Watch the ball rise on the far side of the body as Brirett plants for the shot.'],
reverse:['Reverse dunk','Watch Halkin’s turn on the rim. The arms stay extended as he swings through the finish.'],
board:['Two-handed rebound','Follow the inside elbow from the high catch down to Halkin’s chest.'],
windmill:['Windmill finish','Watch the forearm sweep above the brow on the way to the rim.'],
hammer:['Two-handed finish','Follow both elbows as Stoden brings the ball down. Watch the hands open on the miss.'],
fist:['Scorer’s reaction','Watch Pelster’s far elbow as he lowers the fist and runs back.'],
support:['Assisting the scorer','Watch the shirt number. Ashley keeps facing the play as he starts to celebrate.'],
warn:['Calling a switch','Watch Brirett’s eyes and pointing hand. They follow the same teammate as his arm comes down.'],
sideline:['Running on from the bench','Watch the face as Molley moves through traffic. He keeps looking down the lane through the sidesteps.'],
appeal:['Walking off after a foul','Watch Wesden open both palms, then lower his arms and chin together.'],
lane:['Waiting for the free throw','An earlier fix kept for comparison. Check Wesrett’s elbows as he waits to rebound.'],
turn:['Showman’s follow-through','An earlier fix kept for comparison. Follow the raised shooting hand and the swing of the free arm.'],
kelridge:['Home team wins the tip','Watch Kelridge jump and tap the descending ball towards his guard. The other hand stays clear.'],
wesden:['Away team wins the tip','Watch Wesden meet the ball above his head before the first pass.'],
other:['Coming down after a lost tip','Watch Halkin reach and drop away as the other centre wins the ball.'],
swapped:['Kelridge at the other end','Watch his jump and landing when the other centre gets the touch.'],
}
const data={}
const order=['stride','slide','pass','lift','reverse','shot','dunkload','recovery','board','block','turn','lane','fist','dribble','jumper','dive','support','appeal','trail','left','catch','windmill','hammer','scoop','stepback','protect','grip','under','role','close','box','swat','warn','sideline','post','bounce','stripe','late','outlet','release','runner','knees','inbound','screen','fast','swing','square','lineback','andone','gather','dunkrun','fastpass','second','shoulder','pickup','frombreak','scoop24','backtuck','milltuck','angle','tiredsteps','returnline','holdslide','staychase','keyback','aisle','takingoff','arrival','setfeet','calledoff','latecall']
function add(play,root){
 const [id,seed,jersey,at,end,hits,start,stop]=play
 const records=['before','after'].map(tag=>{
   let p=root+'/chromium/844-'+tag+'/'+id+'.json'
   if(!exists(p)&&quick)p=p.replace('844-after','844-before')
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
if(kind!=='tip')for(const id of order){const play=plays.find(v=>v[0]===id);if(play)add(play,dir)}
if(tipProof)for(const p of toss)add(p,tipProof)
const payload={data,cast:load('cast.json'),kind}
const source=n=>read(n+'.js','utf8').replaceAll('</script','<\\/script')
const html=read('motion.html','utf8').replace('__PLAYER__',()=>read('motion.js','utf8')).replace('__OLD__',()=>source(original)).replace('__NEW__',()=>source(current)).replace('__DATA__',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
write(out,html)
console.log(out,html.length,Object.keys(data).length)
