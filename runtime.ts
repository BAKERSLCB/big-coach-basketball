import {paintHooper,paintBasketball,BALL_CELL, FRAME_H, FRAME_W, ORIGIN_X, ORIGIN_Y} from './base/src/match/hoops/view/art/hooper/body'
import {FRAMES,LOOPS,VIEWS,holding} from './base/src/match/hoops/view/art/hooper/picture'
import {headView,mirroredGlance} from './base/src/match/hoops/view/art/hooper/signal'
import {hooperPose} from './base/src/match/hoops/view/art/hooper/poses'
import {drawDrillPlayer,drillPlayerAppearance} from './base/src/art/drillPlayer'
import {REACTIONS,motionFor} from './base/src/art/playerFigure'
import {drawFinalFrame} from './base/src/art/finalPhoto'
import {KIT_BASE} from './base/src/match/hoops/view/art/look'
import {rushPose} from './base/src/match/hoops/view/ending'
import {paintDrillScene,DRILL_STILL_MS,DRILL_SCENE_WIDTH,DRILL_SCENE_HEIGHT} from './base/src/ui/screens/drillScenes'
import {createDrillSceneActor} from './base/src/ui/screens/drillActor'
const labels={...(FRAMES.jumpBall?{jumpBall:"Opening tip"}:{}),idle:"At rest",defend:"Defend",run:"Run",dribble:"Dribble",receive:"Catch",hold:"Hold",pass:"Pass",jumpShot:"Jump shot",layup:"Layup",dunk:"Dunk",rebound:"Rebound",contest:"Contest",steal:"Steal",brace:"Set a screen",roll:"Roll",protect:"Protect",trail:"Fight over",drop:"Go under",switch:"Switch",hedge:"Hedge",celebrate:"Celebrate",dunkOne:"One hand",dunkTwo:"Two hands",dunkMill:"Windmill",dunkLegs:"Through the legs",dunkBack:"Reverse",dunkHang:"Hang on rim",lob:"Lob catch",cower:"Duck",floored:"Floored",swagger:"Swagger",nod:"Nod",spent:"Catch breath",trudge:"Tired run",lane:"Free-throw lane",seat:"Bench"}
const drills={idle:2,run:6,launch:6,stair:12,winded:2,pass:9,catch:9,lift:11,liftSetup:9,watch:9,point:9,bath:9,shoot:6,respond:8}
const scenes={chaseTheUte:'Chase the Ute',hotPotato:'Hot Potato',milkCrateMaxOut:'Milk Crate Max Out',stairwellOfRegret:'Stairwell of Regret',pauseItThereGaz:'Pause It There, Gaz',shootPastTheBins:'Shoot Past the Bins',iceBaths:'Ice Baths'}
const move=new Set(['run','roll','trail','switch','drop','hedge','trudge','dribble'])
const grip=new Set(['receive','dribble','hold','pass','jumpShot','layup','dunk','dunkOne','dunkTwo','dunkMill','dunkLegs','dunkBack','rebound','lob','protect'])
const picture=(anim,frame,view='front',left=false)=>({anim,frame,view,left,moving:move.has(anim),ball:grip.has(anim)})
function draw(h,p){
 const pose=hooperPose(h.look,p)
 const raw=paintHooper(h,p,{pose,blink:!!p.blink})
 return {raw,pose,head:headView(p),rev:mirroredGlance(p.view,p.signal),hold:holding(p)}
}
const drillLook=(h)=>({...h.look,stature:h.look.stature<0?-2:h.look.stature>1?2:0})
function drill(h,anim,index){return drawDrillPlayer(drillLook(h),h.strip.kit,anim,index).pixels}
function photo(type,frame){
 const players=Array.from({length:5},(_,i)=>({id:'red-'+i,shirt:[53,42,13,31,19][i],heightCm:[198,182,201,199,210][i]}))
 const opp=type==='loss'?{opponent:{player:{...players[1],id:'opp',shirt:26},kit:KIT_BASE.away}}:{captainId:players[0].id,award:type}
 return drawFinalFrame({players:players.slice(0,type==='loss'?3:5),kit:KIT_BASE.home,...opp},frame)
}
function scene(canvas,id,players){
 canvas.width=DRILL_SCENE_WIDTH;canvas.height=DRILL_SCENE_HEIGHT
 const ctx=canvas.getContext('2d')
 const actors=players.map(h=>createDrillSceneActor(ctx,drillLook(h),h.strip.kit))
 return ms=>paintDrillScene(ctx,id,actors,ms)
}
export {paintBasketball,BALL_CELL,REACTIONS,FRAMES,LOOPS,VIEWS,labels,picture,draw,drills,drill,scenes,scene,photo,DRILL_STILL_MS,rushPose,FRAME_W,FRAME_H,ORIGIN_X,ORIGIN_Y,motionFor}
