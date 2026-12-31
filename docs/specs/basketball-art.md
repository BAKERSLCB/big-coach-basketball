# Basketball — the match's art in the lab

**Companion to** [`basketball-live-match.md`](basketball-live-match.md) §10 (how the match
is shown) and §15's slice M9 (art and sound). This page says what the lab's art is, where
it lives and how it is drawn. It is brought forward from M9 so the match is watched with
real bodies, not discs; M9's sign-off (Leon watching a full match) still decides it.
Its [highlights](#highlights), [sound](#sound) and [commentary](#commentary) are at the end.

The art is under `src/match/hoops/view/` (Stage 1 of the fork: no existing art file
is touched), painted in code into pixel buffers, as the rest of the game's art is
(`src/art/pixel.ts`; no image files). Tests: `tests/match/hoops/art.test.ts`,
`tests/match/hoops/hoopers.test.ts`, `tests/match/hoops/anim.test.ts` and
`tests/match/hoops/stage.test.ts`.

## How it is drawn

- **The rugby match's view.** The court is isometric, on the same 2:1 grid as the rugby
  pitch (`src/world/iso.ts`): its length runs down-right, the way the home side attacks,
  its width down-left. One function, `courtToWorld(x, y, height)` in `layout.ts`, puts
  everything on screen: floor, lines, hoops, stands, benches, players, ball, shadows, the
  ring and pop-ups. A metre is 12 px across and 6 down along the floor
  (`TILES_PER_M` 0.375 of a tile) and 16 px up (`LIFT_PX`). A shot's flight ends at the
  rim because the rim is drawn 3.05 m above the hoop's spot on the floor.
  This replaced the flat floor plan of the first art pass, which Leon found too far from
  the rugby match.
- **Nearer is in front.** Bodies, the ball and each piece of a hoop sort by how far down
  the screen they stand on the floor.
- **Crisp at any devicePixelRatio.** One art pixel is a whole number of canvas pixels
  (`layout.zoom`, the camera's), images sit on the canvas pixel grid, and the game
  samples textures nearest (`pixelArt`). The players and the ball are finer, two painted
  pixels to an art pixel like the rugby match's, so at an odd zoom theirs are a pixel and a
  half each and sample a little unevenly. On a 3× iPhone the canvas runs at 1.5 and an art
  pixel is two or three canvas pixels.
- **Painted once.** The floor, the hoops and the crowd are one painting for every layout, as
  only the camera depends on the viewport. They are repainted when a Flag's knobs change the
  court. A player's frame is painted the first time it is shown and kept across restarts, in
  a bounded store; each player has one small texture, written only when his frame changes.
- **Read, never written.** `anim.ts` reads the snapshot and the event history; it never
  touches the match or its dice. The same snapshot gives the same picture after a seek
  too, but for what is a player's own history: which foot is forward and the side he last
  turned to.

## The rugby match's players in basketball kit (`art/hooper/`)

Live in the lab since 23 December 2026
([#7](https://github.com/ch-leon/big-coach-basketball/issues/7)). Leon's call on the lab's
first players was that they were too far from the rugby game's; these replaced them.

They are drawn by the rugby match's own chibi painters (`src/labs/art/chibi/`). They share the same heads, faces
and cuts, skin and cloth ramps, three builds, forearms and hands, outline, and the same
reduction from a drawing at four texels to a match pixel down to two. The feet and spine use the twelve-beat stride
(`carryStride`). Each running arm swings from its own shoulder, opposite the leading foot.
In profile the upper arm and forearm keep the painters' lengths of 21 and 18 texels.
The forearm follows the upper arm through the turn. From behind, the hands travel past
the sides of the shirt. In the front view, keep the trailing arm visible beside the torso.
On the dribble the free elbow sits just outside the ribs. A relaxed hand with fingers
together folds back across the shirt. Both hands drop toward the middle for the
crossover and trade roles on the floor beat. The open hand used to call for a pass
stays distinct from this guard. As a fast-break
bounce runs ahead, the fingers stop short of full extension while the ball continues
on its original path. Keep the same hand on that bounce going into a crossover, even in profile ([#217](https://github.com/ch-leon/big-coach-basketball/issues/217)).

| File | What it does |
| --- | --- |
| `kit.ts` | What a footy player doesn't wear: singlet, bare upper arms, long shorts, crew socks, high-tops, the number (cream on a dark backing; dark on a light singlet), the ball |
| `poses.ts` | Every action as a few key poses, solved into joints from where the hands and feet are, with frames blended between them |
| `body.ts` | Puts one frame together, and says where the ball, hands, chest and crown are in it (`hooperAnchors`) |
| `cast.ts` | One look per player for the court and bench. The club supplies each player's own figure. Generated lab teams use a roster key and give each player on a side a different cut. |
| `picture.ts` | What a frame shows (action, frame, view, left, moving, ball), the frames in each action, when the ball leaves or reaches the hands |
| `frames.ts` | Paints a frame when it is first asked for and keeps it in the rugby match's bounded store |

**Player identity · implemented 26 December 2026 · [#200](https://github.com/ch-leon/big-coach-basketball/issues/200).**
`src/art/playerFigure.ts` uses the permanent appearance key, falling back to the career ID, for
face, build and shoes. The number and kit are separate. The match uses the recorded sheet,
including centimetres, so a later growth spurt cannot change that replay. Where an old entry
lacks an ID, keep its old named face and use the generated roster for the body. Missing height
gives a middle figure.

- **Three sizes.** Below 191 cm, 191–202 cm and 203 cm or taller. These steps put most point
  guards and centres at opposite ends, leaving room to notice a junior cross a boundary.
  From short to tall the crown rises nine art pixels on court and four in training. The bench
  shows a smaller rise above a fixed seat. The card shifts the crop with the head and shoulders.
  All three use the same measurements for game purposes as before.
- **Repeatable examples** for #222, #223 and #226 from the opening catalogue, using
  `profileAppearanceKey(id)` with the recorded height. Clancy Tacklebox (`v1-preset-clancy-tacklebox`,
  186 cm) is compact, Jaxon Moengaroa (`v1-local-007`, 198 cm) stocky and Isaac Chargeworth
  (`v1-local-010`, 207 cm) lean. For #169 the growth regression uses 190 → 192 cm at rollover.

- **Not from the rugby game:** nobody wears a scrum cap, or has the swollen ear that goes
  with scrums.
- **Size.** A frame is 112 × 120 px, drawn at half scale like the rugby match's 88 × 84
  frame, with the same body in it; the extra room is for a ball held over the tallest
  head. The floor point is (56, 110), in the middle, so turning a player doesn't move him.
- **Views.** Front, side and back, each facing right and left. A left-facing frame is the
  mirror of the right-facing one with the number lettered backwards first.
- **The ball is in the frame** whenever he has it, between the body and the fingers, the
  dribble's bounce included: one bounce to a stride, so hand, ball and feet keep time.
  In the air it is the same drawing on its own (`paintBasketball`). The seams turn
  under a steady light. A jumper has backspin and the turn follows match time, so
  a pause, speed change or seek keeps the same angle. It stops on the floor.
  Reduced motion holds the loose ball's seams still.
- **Changing hands** ([#217](https://github.com/ch-leon/big-coach-basketball/issues/217), 26 December 2026).
  The ball keeps its side as the picture turns. A moving carrier who turns 40° or more within a
  six-tick sample can plant and cross over once per 16 ticks. After beat three, wait for the next
  push. Beat six is still floor contact. A pass, strip or whistle ends the action with the dribble.
  A new dribble starts away from the nearest defender within 1.45 m. With space on a break,
  stretch the first two strides and push the ball ahead. On a first bounce both hands guide
  the ball out from the previous grip over the first three beats. The feet and floor contact
  keep their timing even if the player turns. These are drawing choices only.
  On an off-hand pickup he brings the ball in low with two hands, then through the middle
  in the first tick of his next action. The pose stops as soon as he lets go. A seek starts a
  fresh bounce, while consecutive single steps follow the transfer.
  Compare Red v Blue at seed 7 from tick 55 (drive) and 454 (stripped), then seed 10 from
  9350 (open break). The wider crossover and low guard add poses to the same bounded store.
- **Cost.** About half a millisecond to paint a frame and 2.5 KB to keep it. The store
  holds 8,192 frames or 16 MB, whichever comes first: one match at normal
  speed needs about 6,300 to 6,800, which nearly fills the 16 MB.

**The starting five · implemented 28 December 2026 · [#226](https://github.com/ch-leon/big-coach-basketball/issues/226).**
The scout card uses the court's own `Stage.men` by the player occupying each place at the tip.
This keeps the faces, size, shirt numbers and visiting strip right even when both guards wear 42.
The five stand together from the first frame. A light picks each out for 600 ms, starting with
one bounce at point guard. The others lift a hand, nod, flex or acknowledge the crowd. A repeated
gesture gives way to an unused one. The match stays paused until the coach starts it. Reduced
motion and switching sides show the final poses at once. The panel reads the full names and
positions to screen readers and drops its canvases when play starts.

To review them, run the dev server and open `/src/match/hoops/view/review.html`: both
sides, then one player doing every action in all six views. Pick the player, slow it down
or step it. `?player=4&frame=4` opens it paused.

## Who does what, and where the ball is (`anim.ts`, `stage.ts`)

`pickAnim` chooses each player's action and frame from the snapshot and the moments just
gone. `Stage` puts the bodies and the ball in the picture; it has no Phaser in it, so
`stage.test.ts` follows the ball through a whole match.

- **Who.** A place on the floor shows the man the snapshot has in it (`players[i].man`), so a
  substitute has his own face, number and build. From the tick he takes the place he runs on
  from the scorer's table while the other man, now one of the bench, walks off, and a seek or
  a link to a later tick shows the same man as playing to it. `substitutes.test.ts` checks this.
- **Opening jump ([#282](https://github.com/ch-leon/big-coach-basketball/issues/282)).**
  The two centres have a separate one-handed reach (`jumpBall`). The stage uses the
  height and hand position of each player to bring both within reach of the same
  touch point. Both follow the toss until the award. Only the winning hand reaches
  the ball, which stays separate from the jumpers' sprites. The first pass starts
  there without a wind-up. The far-side pass clears the heads on its way to the guard.
  Keep the camera centred until contact and the tip caption above the hands.
- **Facing.** By the heading as it points on screen (`headingToScreen`, then `faceToward`):
  front, side or back, and left or right, with the rugby match's bands and some hysteresis
  so it doesn't flicker. Home attacks toward the camera and right, away up the screen and
  left. A shooter faces the hoop, a passer follows the flight and a receiver faces
  the incoming pass as his hands give. The first bounce or grip can be part of that
  catch. A defender faces the ball or his mark. A runner follows his heading.
- **Through a turn ([#285](https://github.com/ch-leon/big-coach-basketball/issues/285)).**
  A free player plants for a tick before changing shoulders. A full turn goes through
  profile. The torso comes upright over the planted feet when the front or back changes
  sides. The intermediate views belong to the picture alone. A touch, jump, seek or
  change of player takes its own direction immediately. Keep a warning glance on
  its target as the arm lowers and keep a substitute looking down the path to the table.
- **Through a change of grip.** Carry the dribble hand through a protected bounce.
  Bend the knees for a low pickup and let the elbows follow the ball down from a board.
  Keep the shooting arm visible beside the head in profile. On defence, the high and
  low hands keep their roles through the slide. When a player changes reach, swing
  the elbow around the shoulder instead of folding the arm through itself. Watch
  the low elbow as the defender comes around a screen to contest. On a reverse or
  a windmill, keep the bend as the ball comes in against the chest. Include
  the turn, grip and hand choice in the frame key when they change the drawing.
- **Coming to rest.** Finish the pass back to the free thrower before resting
  hands on hips. Let a guard keep his stance through a brief change of pace.
  A substitute who checks his step behind a teammate holds that stride until
  the gap opens. Give him his resting pose as soon as he reaches the table.
- **Feet.** A stride covers the ground he covers (`ANIM.strideM`), so a planted foot stays
  put. He is always drawn on the sim's own spot, except during a dunk, a fall or a charge,
  as he runs on for another man, and at the scorer's table, where men the sim has waiting on one
  spot are drawn a body apart. A jump lifts him
  off his shadow, which shrinks.
- **Ball screens and Up High** ([#212](https://github.com/ch-leon/big-coach-basketball/issues/212), 26 December 2026).
  In the brace the screener stacks his forearms against the ribs and shortens the last steps.
  Stocky players sit six drawing units lower with a wider base and the shoulders behind the hips.
  This uses the existing build for a readable silhouette (#223). It adds no contact or influence on the pick.
  Only a stationary screen fixes both feet. In Red v Blue seed 7 compare ticks 663–665 to the
  standing brace in the pose viewer. The live screener is still moving when he starts to roll.
  The snapshot names the handler, screener and their current defenders from `markOf`. The big shortens his step
  inside 2.5 m of the defender and tucks his elbows. His feet still step while travelling above 0.4 m/s.
  He turns to the hoop and offers a hand for the first 0.35 s if his job becomes a cut. The handler shields
  a held ball or keeps his dribble. For up to 0.65 s from the decision, a defender reaches round to fight over,
  sinks low going under, turns to his new man on a switch or lifts both hands when he steps out to help.
  A pass, a broken play or a change of possession cuts the sequence short. No extra time or contact is added.
  Five fresh viewers still need to try the silent replay before extending this to other plays.
- **Hand to hand.** The sim flies the ball from chest height to chest height. In the picture
  a pass is drawn in first, then leaves the passer's fingers and ends in the catcher's
  hands, arriving on the sim's tick. Where its path is cut (tipped, off the rim, a man
  turning under it) the gap closes over a few frames instead of jumping. A shot leaves over the head at the top of the jump.
- **Steals and tips (#219, #154).** A strip pairs a turnover with a steal on the same
  tick. The defender faces his mark and can reach across his body for the last visible
  bounce. A clean interception arrives between both hands along the incoming pass.
  On the transfer tick the defender draws the ball in before turning up court. The
  previous snapshot gives him the same direction on a seek, even if the passer has
  crossed his path. A fresh seek has no previous bounce to match the hand to.
  On a recorded deflection the open hand follows through for the first loose tick.
  If the scorer contests the next inbound he finishes his dunk reaction before
  reaching. Both the tipper and the chaser stay where the play has moved, even
  when they are different players. The drawing tracks the tipper until the
  loose play ends. The same priority applies to a normal make and to the passer.
  Check seed 23 at 3185, seed 150 at 1182, seed 294 at 3046 and seed 350 at 12769.
  A pass beyond reach drops untouched. The ball follows its loose path until the
  actual recovery. A broken-up lob comes down to chest height at the tip. A reach
  foul or an unrecorded miss gets no steal.
  `steals.test.ts` checks the picture at 60 Hz over Red v Blue seeds 1–30, including
  the 14 px limit on either side of a tip. Compare the interception at seed 4 tick
  619, the strip at seed 10 tick 1846 and the deflection at seed 7 tick 7326.
- **Contact and loose balls** ([#257](https://github.com/ch-leon/big-coach-basketball/issues/257), 28 December 2026).
  A close drive foul drops the driver's shoulder into a planted defender. In the post
  the man with the ball leans back into his current marker, still bouncing the ball.
  A shooting foul can twist a finish and leave the shooter needing a second step on
  landing. On a close rebound the winner bends under the two-hand grip and the
  opponent gives ground. The shot, block and rebound keep their existing hand positions.
  A distant whistle or a routine stop gets no collision.
  Only the defender who takes a charge can skid onto his hip, plant his hand and
  push back up. If he has to fetch the inbound he only braces. The snapshot keeps
  the players and their positions at the whistle so a replay can start mid-fall.
  On a loose pass the chaser can stretch out along the floor or scoop at his feet.
  The open hand closes on the actual recovery tick. A quick outlet, drive or shot
  gets the ball straight away. A clean interception stays upright. All of this is
  drawing only (`contactWeight.ts`, `art/hooper/weightPose.ts`).
  In Red v Blue compare seed 3 ticks 6384–6397 with seed 12 ticks 8482–8495
  for the charge, seed 5 ticks 298–316 with seed 1 ticks 6632–6641 for the
  dive and outlet, and seed 3 tick 4805 with seed 4 tick 619 for a low pickup
  and a clean steal. Seed 1 shows the drive at 339, a fouled lob at 1693, the
  post before 2629 and the push at 7359. Seed 3 has a close board at 151.
- **Dunk.** At the rim a big, a runner on a break or a lob receiver can try one.
  He carries the ball right to the ring on a make or a miss. A defender can still
  get a hand on it. See [dunks and alley-oops](#dunks-and-alley-oops-show).
- **Tired.** Under 60 legs (`ANIM.tired`) a man with nothing to do stands with his hands on his
  knees, and runs head down with short arms. In a lab match that is about 4.5% of all the time
  men spend on the floor, nearly all of it late.
- **Free throws (#223).** On the first bounce of each attempt the shooter looks up at the
  ring. He leans in for a compact shot or opens his chest for a high release. The standard
  shooter lifts his chin with a smaller rise. His usual dribble still places both hands and
  the ball. The men along the key wait, get down as he gathers and go up on their toes
  during the flight. Nobody guards anybody. Reduced motion keeps the ordinary bounce.
  Open `/src/match/hoops/view/review.html?player=3&frame=6` on the dev server to compare
  the stationary dribble with the next three rows. In Red v Blue play from seed 5 tick
  1102 for the compact pair, seed 6 tick 158 for the high pair and seed 7 tick 1920
  for the standard single.
- **Gathering.** Layup or jump shot is settled as he gathers, from where his run will have
  taken him by the release (`gathersAtRim`), so he rarely changes his mind on the way up.
- **Rebound.** A man under the miss goes up, takes it out of the air and brings it down while
  the sim's ball is still falling to him, and keeps it. A late chaser plants wide,
  sinks at the hips and reaches down with both hands open. The ball stays separate
  until the award, including when a teammate gets there first or the horn cuts in.
- **At a rim** draw the ball between the back of the ring and the front at the
  same rounded depth. A make clears the mesh before the return to the line or
  the next inbound. A miss comes up and round the lip, then follows the rebound
  or the trip to the line. Keep the original destination and arrival tick.
- **The knobs of the picture** are `ANIM` in `anim.ts`. None of them is a match knob: nothing
  here reaches the sim.

**Beating a marker and gathering** ([#256](https://github.com/ch-leon/big-coach-basketball/issues/256),
28 December 2026). `offensiveFlair.ts` reads the visible drive and the shooter's approach.
`art/hooper/offensiveStyle.ts` uses the same rig and store as a normal bounce and jumper.
The crossover loads one hip, turns the shoulders and changes hands at floor contact. A
spin brings the ball behind the hip as the shoulders turn. Track the feet from the first
plant in projected court space, rounded to half a world pixel. Once the body passes
that shoe, lift the heel and alternate by distance. The beaten guard's arm reaches
for the fake while his original shuffle and chase still carry him.

On the step-back the front shoe brakes and the weight rocks over the other leg. The
floater has one knee up and the guide hand out early. The scoop stays palm-up as the
ball sweeps out from the waist. Both carry the shooting wrist round the brow into the
original last grip. Use that grip for flight and block contact, even on a missed shot.
Compare the [match examples](basketball-live-match.md#creating-room-on-a-drive-256-28-december-2026)
at normal speed, on single steps and from a direct seek.

Shadows and the rings under the ball handler are in `art/floorMarks.ts`.

## Off-ball signals

Implemented for review on 28 December 2026 under [#258](https://github.com/ch-leon/big-coach-basketball/issues/258).

- **Ask once.** An open cutter checks the handler and shows a palm in stride after three
  ticks on the cut if the passing lane is still clear. When a defender goes under a
  screen, switches or helps, an open teammate on the perimeter can raise a high hand.
  The handler may pass elsewhere. A pass in any direction ends the request.
- **Warn.** After a switch or hedge, a third defender with planted feet points at the big
  man once he starts rolling. The two defenders assigned to the screen keep their hands.
  A defender who needs to slide drops the signal immediately.
- **Acknowledge the pass.** After an assisted field goal, a free teammate can nod and
  give the passer a thumbs-up on the way back. Require the recorded make, both players
  still on court and the clock running. End by the inbound pass.
- **Keep it brief.** At most one attacker and one defender signal together. Stagger their
  starts and return to the underlying pose within 0.6 seconds. Keep both feet and the
  spare arm in stride. A new job, screen, substitution, whistle or broken set takes
  priority. Reduced motion holds a single gesture. The hand nearest the target stays
  on that side and drops if the players cross in the picture.
- **Glance over a shoulder.** When the target is behind a runner in profile, turn
  the head one step towards or away from the camera. A player seen from the front
  or back can glance across the shirt. Switching the reaching hand during a scoring
  reaction leaves the face aligned with the body
  ([#283](https://github.com/ch-leon/big-coach-basketball/issues/283)).

A cut can span more than one pass and has no separate event. `view/offBall.ts` reads
the jobs and player identities on each tick, including those skipped in Highlights or
rebuilt by a seek. It keeps the last two ticks for interpolation. `Stage` adds the
optional pose after placing the players and ball. No match or save data is added.

In Red v Blue, compare seed 1 at tick 215 (#13 cuts, #53 gets the pass) with seed 5
at 720 (#32 cuts, catches at 733). Try seed 7 at 668 for a high hand beside the
screen, or seed 4 at 6724 for #39 asking before his catch at 6747. In seed 1,
look for #32 pointing after the switch at 2252, #44 after the hedge at 5339, and
#3 thanking #48 at 2654. Watch seed 7 from 475 to 583 for a break and miss without
any signals.
`offBall.test.ts` checks both ends, interruptions, the paint budget and playback modes.

## Dunks and alley-oops (`show/`)

**Live games · 28 December 2026 · #232.** Judge the attempt from the kind of shot and the
player. The outcome stays hidden until the rim. This is presentation on the ordinary match
clock. The game still chooses every basket, miss, foul, steal and rebound.

- **Eight finishes.** Tomahawk, hammer, star jump, windmill, through the legs, full spin,
  reverse and flip. Use the [player's signature and recent attempts](basketball-live-match.md#signature-dunks).
  A named finish in a contest or the reel wins.
- **Takeoff.** Both hands meet a lob. A big goes up strong. A guard can go from a layup
  to a windmill on the break. A bump can carry a jumper into range. Keep the last grip and
  lift, bring the ball through the centre as the shoulders turn and carry the wrists with it.
  In a match a regular takeoff peaks near the backboard and the descent starts 61% through
  the flight. Keep the original catch height for a lob and the full jump in a contest or reel.
- **Over the brow** ([#213](https://github.com/ch-leon/big-coach-basketball/issues/213)).
  On a one-handed finish, two-handed finish or windmill, the shoulder rises and
  the elbow moves forward with the wrist. Keep both arm segments visible over
  the hair, the eyes clear and the hand on its original contact point. Carry
  the bend through the first swing, including the contest's direct cut to the
  ring. In Big Prawns v Blowflies, watch #5 from the front at 7026–7029 in
  seed 5 and #8 at 11396–11399 in seed 4. Compare #19 in profile in Red v Blue
  seed 1 at 446–449 and the miss by #32 in seed 5 at 7322.
- **Miss.** The same hand leaves the ball at the ring, opens and comes down. The feet plant in
  0.15 seconds. A rebound or other live assignment can take over. A missed dunk earns no word,
  hang, fall or cheers for scoring. A raised hand on the far side takes the bounce over
  the ring. A low catch comes round the lip, below the net and into the first grip.
  Use the rebounder's steps at take-off to choose the same path on a seek. The
  shooter plants before rising for his own miss. Compare Red v Blue seed 145 at
  4148, seed 578 at 3934, seed 1452 at 7780 and seed 4399 at 1069.
  A foul still goes to the line. At a quarter break carry the ball off the near lip
  and land from the actual release. If the final horn coincides with the miss, freeze
  on the lip. If it comes during the bounce, keep the ball on its arc. Everyone lands.
  If the quarter ends on or before the earliest possible rebound, keep the ball loose
  all the way to the horn. The clock runs before the rebound can be awarded.
  Compare seed 155 at 6854, seed 230 at 11414, seed 4032 at 12062 and seed 2037 at
  11564. In seed 2215, the first possible rebound and the break both fall on 9241.
  If the chaser starts outside the catch radius and time is short enough to interrupt
  the gather, he reaches with open hands. Follow the incoming side of the bounce
  and close his grip only on a real rebound. In seeds 4434 and 5048 he runs out of
  time at 6503 and 12290. In seed 344 he secures it at 3058 with one tick left.
- **Score.** Follow the finishing wrist down to the bent ring. Start a reverse from
  the turned grip. On a through-the-legs finish, shift weight from the far hand as
  the other comes overhead. Paint the grip before a less urgent running pose, even
  on a busy frame. Compare seed 3 at 6919 and seed 115 at 5899 in play and after a seek.
  On a routine finish the ring snaps back after 0.24 seconds, feet land by 0.42
  and he rises by 0.56. Give a nod to the actual passer still on the floor until 0.80. Start
  back straight away without a passer. The movement ends by 1.18 seconds or when the next
  play needs him. On an and-one, keep the same wrist on the moving ring through
  the longer hang. Follow the ball through the mesh on Red v Blue seed 1,
  ticks 1705–1710 (lob) and 2864–2869 (reverse). The scripted tumble belongs to the reel.
  A player recovering a loose ball at full time keeps his grip while teammates can celebrate.
- **One subject.** The [camera](#big-shots-momentts) can follow a lob or rare trick in flight.
  Only a confirmed special finish earns the call and sparks. Keep an injury or foul-out
  notice. The full dim, trails, flash and brief stop on impact belong to a scripted show.
  Both ends of the reel and the All-Star contest keep their named moves and longer timing.
- **The reel**: `#hooplab?reel=all` (the *Dunks* button) plays every one at both ends, from the moment it opens;
  `reel=oop` the alley-oops; `reel=windmill` and so on one of them. It is not a match, so it
  has no banners, commentary, scout report or highlights, and the row for how to watch is
  greyed out; the choice made there is kept for the match after it.

**Alley-oops from the sim.** The sim throws a pass with `lob: true`, begins the shot on the
tick it is caught, and marks that shot and its events `oop: true`; the picture is made from
those. Every one that goes in is a dunk. One that misses, or is blocked, brings him down
without the ball.

**Blocks** (`ANIM.block*`): the blocker goes up (higher at a lob), the ball stays in the
shooter's hands until the hand gets to it and flies off from there, and the shooter comes
down. Only the block is called, not the shot.

## Court and arena (`art/arena.ts`, `art/hoop.ts`, `art/crowd.ts`)

- **Floor.** Maple planks along the length in four tones, staggered joints, seams and
  grain; the keys painted in the home colour; inside the three-point line a touch paler;
  every line (boundary, half-way, centre circles, keys with lane marks, free-throw circles
  dashed in the key, three-point lines, restricted areas). The [home club’s crest](basketball-grounds.md#whose-floor-and-which-titles)
  sits inside the chalk circle. A neutral venue has a plain shield. The run-off round it is dark.
- **Hoops.** A padded stanchion behind each baseline with its pole and boom, a glass
  board with its frame, an orange rim and a net. The far hoop is seen from the front, with
  its shooter's square; the near one from behind, so its glass is clearer and the ring,
  the net and a shot going in are drawn over it. At that end the net opens around
  the ball and stretches down, with shadows along the edges against white shirts.
  The hem snaps back after 0.20 seconds on a dunk or 0.25 on a softer make,
  then settles (`netFrame`). On a miss the ring and cords move briefly together
  (`rimShake`). Reduced motion keeps a brief swish and the weight on the ring,
  without the rattle or spring. A block leaves both rings alone.
- **Stands.** From the folding chairs in the Tin Shed to the Arena’s five far rows
  and two low terraces, fill only the seats the gate allows. The same spectator
  keeps the same shirt and face at a fuller house. The home end wears the home kit.
  A pocket at the far end wears the visitors’ colours. Both draw from the shared
  crowd atlas (`src/art/match/crowd.ts`).
- **Benches.** The scorer’s table sits at halfway. Each coach stands between the
  inside pair and the outer three on their own bench. The match’s five real reserves
  have their own faces and numbers. A player sent for gets up and waits at the table.
  The player replaced walks back to that seat.

### At the scorer’s table

Implemented for [#158](https://github.com/ch-leon/big-coach-basketball/issues/158)
on 28 December 2026. Try Red v Blue, seed 29 at tick 4390 and again at 11250.
Five Red players and four Blue players change at the later whistle.

- `tableWalk.ts` follows each player at the match’s fixed step. Reserves line up
  in seat order. Those coming off aim for separate spots from the whistle, take
  a step around one another and file back along the inside lane. If a timeout
  calls more players over before the first group sits down, the two groups can
  pass in front of the seats. They leave a gap for the next reserve to run on.
  No step exceeds the match’s sprint speed. The substitution still happens on
  its recorded tick, even if someone has farther to walk. A seek retraces those
  same steps.
- In `bench.ts` a routine change earns a breath. An injured player trudges back.
  Only a confirmed foul-out substitution draws a look back, open hands and
  dropped shoulders over the first 1.25 seconds of the walk. The replacement
  runs on independently. Watch Blue #24 and #36 in seed 18 at 11337.
- Reduced motion keeps the shirt numbers and the reason above the pair, skips
  the gesture and holds the seated pose. Injured and disqualified players stay
  seated through a later celebration.

### Timeout huddle

Implemented for [#227](https://github.com/ch-leon/big-coach-basketball/issues/227)
on 28 December 2026 in `view/huddle.ts`. The first 3.6 seconds of the existing
seven-second timeout show the bench just above the commentary. The picture follows
the whistle on the scoreboard. A request waiting for a whistle, a live call and
a quarter break leave the court alone.

- Your five wear the same kit, faces and numbers as on court. An incoming reserve
  rises and joins them. A guard below 60% legs bends over to catch his breath.
  The coach holds a half-court board and points to it for a known set play on
  your timeout. On their timeout the picture stays with your coach and gives
  nothing away about theirs.
- Read accepted changes at the table, then the actual substitutions since the
  whistle. Omit the picture if there are fewer than five distinct eligible players.
  Seeking or resuming rebuilds it from the same match. Reduced motion shows the five
  already gathered. Leave the panel, clocks and restart untouched.
- Try `#hooplab?seed=7&home=red.legs51&away=blue.coach.plays&tick=25&calls=0h.timeout.f0-6-2-3-4.rfeed,400a.timeout.rbackdoor`.
  Watch #45 get up beside the bench, then #42 catch his breath. At tick 543
  Blue have called time and Red’s coach holds the board still.

### Arena reactions

Implemented for [#230](https://github.com/ch-leon/big-coach-basketball/issues/230)
on 28 December 2026. The view reads events up to the picture on screen. Rewinding or
pausing puts the whole hall at the corresponding point in the reaction.

- A routine basket brings one reserve to their feet and gets scattered applause. On a three,
  dunk, and-one, buzzer basket, late equaliser or lead change, the nearest available
  reserve gets up first. Teammates follow over the next quarter second. The stands
  join in from 0.34 to 0.53 seconds. Steals get a shorter cheer. A substitution
  always takes priority. Hurt and fouled-out reserves stay seated.
- At the **BLOCK!** call one reserve stands and the coach points. The ball is
  still live. Only a confirmed defensive rebound starts the rest of the bench.
  An attacking recovery or the horn ends the response. A new shot clears the
  previous cheer. At full time the final score decides who celebrates, even when
  the other side just scored.
- The coach’s face follows the coach name, falling back to the club. The jacket
  matches the kit. A coach who opens with a press soon points everyone back.
  A late equaliser draws instructions, a lost lead draws hands to the head.
- A real supporter holds the home **GO!** card. The travelling group have drawn
  their bus. The cards change to **OURS!** and **NOPE!** only for a recorded main
  rival. On a visiting win, the home card turns over and the home koala covers
  its eyes. The koala works the aisle clear of the lines and paid signs. An empty
  house has no cards or mascot. Neutral games and individual All-Star contests
  have mixed sections, equal chances of each shirt and no home mascot.

In Red v Blue try seed 11 at 5736–5748 for the attack getting it back, seed 3 at
1399–1425 for a defensive stop and seed 18 at 13299–13415 for the visitors’ lead
and the last heave. `atmosphere.test.ts` and `benchView.test.ts` check the sequence.

## Big shots (`moment.ts`)

At normal speed or slower, `directPlay` chooses one moment from the visible play.

- Follow a possible lead change in the last minute or a shot in the air at the horn,
  including a miss. The horn can slow to 0.4 pace. A possible lead change stays at
  0.56 or faster. A long heave keeps its space. Keep the pause out of routine scores.
- Briefly follow a real change of direction with a beaten marker, a block from visible
  hand contact, or a steal in the final 30 seconds with at most three points in it.
  A lob or rare trick can build anticipation before the result. Hold back the payoff
  until a confirmed make. Recompute on a seek and clear a previous clip's reaction.
- The 🎬 button beside mute in the club and the lab shares the device preference. At ×2,
  ×4, with the switch off or with reduced motion, keep normal playback for the selected
  speed and leave out the extra camera movement and effects.
- Try Red v Blue at 1/106 (ordinary), 7/552–564 (missed windmill), 11/5736 (chase),
  32/11801 (steal), 18/11754 (lead lob), 18/13415 (overtime miss), 40/12440 (tie),
  201/11493 (winner) and 294/15288 (last recovery). The flight, contact and first
  live touch matter as much as the result. See `finish.test.ts`, `direction.test.ts`,
  `rimAttempt.test.ts` and `scripts/hoops-camera.mjs`.

## Camera

**26 December 2026 · Implemented for [#216](https://github.com/ch-leon/big-coach-basketball/issues/216).**
Use the court between the score, controls and the 30 CSS px commentary strip. In a set,
`cameraTarget` frames the hoop and everyone within 16 m of the attacked baseline. On an inbound,
bring-up or fast break, take the runners at both ends into account, look up to 8 m along the lane
towards the hoop and include the destination of a pass in flight. Keep the nearest trailing defender
in frame where possible. The ball takes priority. The Red v Blue seed 7 breaks at ticks 475 and 2107
fit at the existing zoom on both landscape phones (`tests/match/hoops/camera.test.ts`).

`panCamera` eases in match time. A cut, seek, step or rotation frames the play afresh. Once the
stage has placed the hands and ball, the camera leaves room for the drawn ball and a dunker's
head even at the top of a lob. Extra headroom eases away as the ball comes down. This also
works with reduced motion, which keeps the existing zoom and shake effects off.

The zoom is the largest whole
number of canvas pixels per art pixel at which 260 × 150 world px (`SET_VIEW`, a half-court
set) still fits: a standing player is about 74 CSS px at 844 × 390. Upright the window is
capped at 350 world px high, and the panel takes the rest. In a club match the court is painted over the whole
screen (`full` in `hoopsLayout`): the play is still framed clear of the score, the notch and the home bar, and at least as large.

## The picture clock

In the club and the lab the court and scoreboard use the snapshot currently in view.
`publicThrough` sets a limit on which events the play list, ticker and banner can
describe. A blocked attempt stays in the permanent log at release. Its sound waits for
the hand on the ball. The call follows one tick later. If the horn would interrupt the
reach, the hand meets the ball on the last live tick and the call can share that tick.
A deflected pass also gets time to reach the defender before commentary calls the tip.

Ordinary attempts speak for themselves, and so does a rebound. What is called, and how
big, is in [the words over the court](#the-words-over-the-court-calloutsts). The next
call replaces the one on screen when the next event is visible, even at ×4. A foul-out
or injury takes priority over the replacement on the same tick. A dunk's word waits for
the hand to clear the ring, a tenth of a second after contact at ×1. A new period
clears any remaining call. No caption stops the clock or advances a coaching decision.

## The words over the court (`callouts.ts`)

**30 December 2026 · Decided by the owner, for
[#296](https://github.com/ch-leon/big-coach-basketball/issues/296).** The big plays are called in
big words. Until then one large headline was kept for exceptional finishes
([#214](https://github.com/ch-leon/big-coach-basketball/issues/214),
[#232](https://github.com/ch-leon/big-coach-basketball/issues/232)): a three was a line of plain
white text and most dunks said only `+2`. What those issues protected still holds: the ball and the
ring stay clear, one call shows at a time, and nothing is said before the picture shows it.

| | When | How it looks |
| --- | --- | --- |
| Big word | A three, a dunk or alley-oop (each kind has its own words), a block, an and-one, a foul-out, a shot-clock violation | Archivo Black on a slant with a thick dark edge, and the player's number and name on a dark strip under it, edged in his side's colour. A block is smaller, as play goes straight on |
| Tag over the player | A two, a steal, a foul, a charge, free throws, a set play, a substitution, an injury, a lost ball, the tip | Oswald on a solid tag: yellow for points and steals, dark for the rest |
| Nothing | A shot, a miss, a rebound | The commentary and the box score have them |

- **Good news or bad.** The edge under a big word is orange when it helps the coach's side and
  blue when it doesn't, and the letters are paler. In the lab, with nobody coaching, it is orange.
  The player is always named, so colour is never the only sign.
- **How often.** 18.5 big words a match over 30 lab matches (red v blue, seeds 1 to 30), about one
  every 32 seconds. The test allows no more than one every 20 seconds.
- **Where** (`wordSpot`). The top middle of the court window, over the stands. When the ring or the
  ball is up there it goes beside them, down to three quarters of its size if it must, and only
  then to the foot of the court, above the buttons. It holds still unless the ball comes to it.
  It can still pass over a player.
- **How wide.** No more than 54% of the window. A longer call goes on two lines (`twoLines`), and a
  single long word is lettered smaller.
- **At any speed.** A dunk is called whether or not its slow-motion show plays, in the same words
  (`dunkCall`). With reduced motion the words come up without moving.
- **When it goes.** After 1.4 seconds of real time (1.5 after a show), or when the next call comes. Free
  throws don't cut a foul-out short. A seek, a restart or a cut in the highlights clears it, so at ×4
  the last word of a clip is brief. In a timeout it makes way for the huddle after about 0.7 seconds.
- **When the match stops.** The word's clock is real time, so a basket the match stops on is called
  while it is stopped. At a quarter break the coach's sheet waits for the call, 1.5 seconds at most.

The words are part of the page, not the canvas, so their edges are clean at any zoom. They sit under
the scoreboard, the huddle, the panels and every card. The scoreboard, the commentary and the banners
use the same fonts as the club, and a big commentary line fills yellow.

## Banners (`banners.ts`)

A strip in the bottom left corner of the court window, above the
[commentary](#commentary), in the side's colour, for what a pop-up over one player can't say. Built for
[#29](https://github.com/ch-leon/big-coach-basketball/issues/29).

| In order of importance | When |
| --- | --- |
| Closing | Three points or fewer in it with 30 seconds or less on the clock of the last quarter or an overtime; once in each |
| Foul trouble | A man picks up the foul that leaves him one from fouling out |
| Run | 8 points without reply, and again each time the same run grows by 6 more |
| Milestone | A man reaches 10, 20, 30 or 40 points |

- **One at a time.** Each can stay up for up to 3.5 seconds of match time. The
  most important one waiting goes next, and one that has waited 6 seconds is dropped. A run
  that ends, or a man who fouls out, while his banner waits never gets it.
- **Priority.** A banner waits while a shot is in flight, an on-court label is visible
  or a decision needs the coach. A cut, timeout or break retires an interrupted banner.
- **Seeking.** `readBanners` reads every tick in turn, through the controller's `onStep`,
  which runs in a seek's replay too. So a seek shows what playing to that tick shows.
- **How often.** 3.1 a match over 60 lab matches (red v blue, seeds 1 to 60), 10 at most.
- **The numbers** are `BANNER` in `banners.ts`. None of them is a match knob.

## On a phone

`layout.ts` keeps the scoreboard, the court window and the panel apart at 390 × 844 and
844 × 390, with and without a notch's safe-area insets (tested). Tags sit over the
player's head, clear of the ring (`popupClearOf`), and stay inside the court window; a big word keeps off the ring, the ball and the buttons too (`wordSpot`); the full-time card lies over the window.
Every button and field in the lab, on the scout and full-time cards and on the club's match panel is at least 44 px each way
(`TOUCH_PX`), the lab's play, step, restart and speed buttons on one row at 390 px upright; text fields are 16 px so Safari doesn't zoom into them;
the canvas takes no scroll or zoom gestures and the page doesn't rubber-band. At 844 × 390 the
panel shows everything that plays the match without scrolling (`sidePanelHeight`); the sides, the seed, the Flag codes and the
reel are a scroll below. Panels end above the home bar, so a row scrolled past is never under it.

The painter normally draws three new player pictures per frame (`PAINT` in `frames.ts`).
When all ten change at once, some can wait up to two frames. A substitution, a change
of grip and a defender reaching for a strip, tip or interception always get painted
on time. A seek or a step refreshes everyone (`paintTurns.test.ts`, `steals.test.ts`).

When the device asks for reduced motion there is no slow motion, camera lean, shake, flash, spark, dust or trail.
The bench, coaches, mascot and supporters hold one still pose per reaction. Pop-ups stay where they come up.
The match reads this setting when it opens.

`node scripts/phone-lab.mjs` checks the buttons and times the frames ([what it measured](basketball-phone.md)).

The scoreboard has room for 14 letters of a side's name (`nameRoom`): upright on a line of its
own over the fouls and the score. A longer one is cut to its last word, or to its first when both
sides end the same (`boardNames`), so Ceduna Oysters are Oysters.

**In a club match · 31 December 2026 · [#301](https://github.com/ch-leon/big-coach-basketball/issues/301).** The board shows three letters
a side, so a star on a dark chip marks the coach's club: the home side is always on the left and his changes
sides. Team fouls are the word over three dots, one for each before free throws (`foulDots`), and the chip
turns yellow in the penalty. There is no figure: beside the score `F0` and `0` read as one number.
The count is in its label for a screen reader. The lab's board says `F` for the same dots and has no star.

## Highlights

Built for [#35](https://github.com/ch-leon/big-coach-basketball/issues/35), under
`src/match/hoops/highlights/`. The panel offers **Full match**, **Highlights** (about a
minute and a half, or two for a close one) and **Result only**. Tests: `tests/match/hoops/highlights.test.ts`.

| File | What it does |
| --- | --- |
| `record.ts` | Plays the same seed to the end out of sight and keeps its events, with the clock and score at each |
| `moments.ts` | Picks the clips from that record: a pure function. Its numbers are `REEL` and `WORTH`; none is a match knob |
| `watch.ts` | The way of watching: when to cut, and running the match ahead to the next clip |
| `bar.ts` | The panel's row of buttons; the Highlights one counts the clips while they play |
| `measure.ts` | How long the reels take, over many seeds |

- **What is picked.** Full time and the last basket from open play always, and the points
  that forced an overtime, the basket or free throw that won one, and the last play of one nobody scored in; then, when the last minute (after an overtime, the last
  overtime's) starts with the sides within six points, its baskets, free throws, steals, blocks
  and late misses that mattered. Give each period a chance to show its best play, then add the best of
  the rest until the reel is full (97 seconds). A basket is worth more for capping a run
  of eight or more, taking the lead, drawing level, coming off a steal, finishing
  a lob, a dunk, an and one, a three, a fast break or beating the buzzer, and a little more each quarter.
- **A close finish is shown whole · 31 December 2026 · [#301](https://github.com/ch-leon/big-coach-basketball/issues/301).**
  Once the sides are within three points (`REEL.tight`) with 30 seconds left or less (`REEL.decider`), nothing
  more is cut: it plays from the possession before to the horn (`decider`). If they only come within three
  later, it starts at that basket. It is added last and on top of the 97 seconds, so the rest of the
  match loses nothing. It is the end of the last period: a fourth quarter that goes to overtime is picked
  like any other.
  Red against Blue, seeds 1 to 200: 82 matches ended close enough and run a median 28 seconds longer, 124
  seconds in all and at most 146. The other 118 are unchanged, at a median of about 96.
- **A normal scoring clip** starts at most 5.5 seconds before the basket, within the
  possession, and ends 1.6 seconds after. Two clips within two seconds play as one.
- **Defensive plays · 28 December 2026 · [#259](https://github.com/ch-leon/big-coach-basketball/issues/259).**
  Include steals without a basket and blocks recovered by either side. Start up to
  2.1 seconds before a block and favour the defence regaining possession or denying
  a lob or fast break. Give the recovery 0.75 seconds to read where possible. If
  a shot goes up in that time, follow it through the result, including a shooting
  foul. Bound the search to 5.5 seconds and stop at the horn. A steal normally
  gets 1.2 seconds of setup. When the pass is known, get back at least 0.35 seconds
  before release within that same 5.5-second limit. A score on the same trip within
  nine seconds includes the steal, or the block behind a fast break, in its lead-in.
  Budget the joined clip once. Mandatory calls, the finish and overtime have priority.
- **Same match.** Every tick is still played, in order, by the same sim; between clips it
  is run ahead unseen. So the score, fouls and legs are right at each cut, and the result
  is the full match's.
- **At a cut** the picture comes up from black, what was sounding stops, and nothing
  skipped is heard or pops up. The banner and the commentary line are cleared: both read
  the skipped ticks (`Watch.skipping`), so they have the runs, the fouls and each man's
  points right, but neither says anything from them. A close finish is still called after
  the cut if it is still close. Result only shows neither. Tests:
  `tests/match/hoops/reel.test.ts`.
- **Earlier scoring edit.** Red against Blue, seeds 1 to 200, at ×1: median 94 s, 10th percentile 91 s,
  90th 97 s, about 13 clips; the full match's median is 594 s. The twelve of them that went to
  overtime are no longer: 91 to 97 s.
- **Selection check for #259.** Red v Blue seeds 1–100. A block with ten ticks before
  it and twelve after appeared in 85 of the 91 games with a block, up from 15 in
  c42a7f1. Median selected game time was 95.95 seconds, maximum 97. Slow motion
  and time spent coaching are separate. To compare, play seed 9 in Highlights
  and watch the attempt before the block at 157, rebound at 169 and score at 262.
- **Changing over.** Highlights and Full match carry on from where the match is, or from
  the tip once it is over. The choice holds for the next match, which then opens straight
  into it, past the scout report; but a link or Flag to a moment opens in full. Play at full
  time changes nothing, and Result only then brings back a full-time card that was closed.
- **In a club match** (`src/scenes/clubMatch.ts`) Highlights is how it opens. The scout report stays
  up until Tip off, and before that a tap on the row is only a choice. The last choice is kept in the career (`settings.watch`) and in the match's own record
  and a match picked up again carries on in it, at the stop he left it on. There is no way back to the tip once it is over, saved there or not (`match/club/watching.ts`).
- **After a call or a change of plan** the rest is picked again as the match goes on, not at the tap: that plays the match
  out unseen, about a fifth of a second on a computer, and longer on a phone. The same pause comes at the tip.
  A resumed club match uses the latest accepted call or plan for the coached side
  at or before the saved tick. Keep only the remaining play. The runner already has
  the orders and never spends a call twice. A completed passage still counts towards
  the reel budget so a later highlight stays in place. A cut saves its landing tick.
  Only a decision at that exact tick can be waiting. The optional `playedOn` flag in
  the club match record distinguishes a tap before the next tick from an unanswered
  question. It clears as soon as the clock moves. Older records still open.

## The final horn and the team photo (#235)

- After the official end event, read the scoring backwards from the winning margin.
  Only a go-ahead score that held up in the last 15 seconds of the deciding period
  brings the bench on. When a confirmed basket or free throw takes its side from level
  or behind to ahead, remember the tick and seconds left on the game clock. A seek
  rebuilds this drawing reference from the same makes. Only the final picture exposes
  it. Match its tick to the winning score, so timeouts, fouls and inbounds use none
  of those 15 seconds. An equaliser, a lead since lost and a score before overtime
  cannot trigger it. Use the actual occupants of the winning bench after substitutions,
  leave injured and fouled-out players in place and omit unregistered stand-ins.
- The run itself takes up to about a second and a half. In a club match the full-time card then waits until 3.2
  seconds after the horn, so the celebration is seen ([#301](https://github.com/ch-leon/big-coach-basketball/issues/301)).
  Any other finish keeps its 1.6 seconds (`match/club/fullTime.ts`). The camera includes
  the ball, scorer and arriving reserves. Nobody is added to the simulation. An ordinary
  win keeps its usual finish. Result only can go straight to the card. A save made at
  the final horn opens there immediately.
- A played Grand Final, Open Cup final or Champions Series clincher gets one short scene.
  Use the official winner and the game that completed the competition. A losing finalist
  sits down, teammates come over and an opponent nods. The winners gather as the captain
  lifts the earned cup, Big Tin Lid or series banner. The first series lift is on the
  existing career completion card. Awards night still precedes the season review.
- Matchday saves an optional `finalPhotos` entry alongside the accepted result, including
  quick results. The match sheet and box must agree on team, player ID and starter status.
  Keep the shirt from the box, original appearance and height, and actual match colours.
  A substituted captain can lift it. With no verified captain, the trophy stands alone
  among the team. Never fill a gap with today's squad. Old saves keep their recorded honours.
- The report and season review show the settled pose. Under reduced motion both the bench
  and the podium use stills. No scene requires an extra tap, changes a receipt or locks the
  Report button. Season review matches each picture to its final, Cup receipt or series result.
  A picture can illustrate an earned outcome in #231, but cannot award anything.

## The full-time card (`summary.ts`, `cardTab.ts`, `boxScore.ts`, `flowChart.ts`, `reasonsTab.ts`)

At the end of a match a card lies over the court window: who won, the player of the match,
and a row of tabs. Close puts it away, and so does scrubbing back.

- **Teams:** the score by quarter and the two sides' totals beside each other.
- **Players:** the box score, a line for each of the twenty and a total for each side:
  minutes, points, shots, threes, free throws, rebounds, assists, steals, turnovers, fouls.
  The head of each table stays put as its rows scroll. There is no column for blocks until
  the match has them.
- **Flow:** the lead through the match, home's above the line and away's below, with a mark
  at each quarter, the biggest run shaded and the last lead change ringed. A finger on it
  reads the score off. Under it, in words: that run and that change, how many lead changes
  there were, how often it was level, and each side's biggest lead.

The flow comes from `matchFlow` in `flow.ts`. A lead change is a score that puts a side
ahead when the other led last, level in between or not; the first lead is not one. A run is
points with none in between by the other side, free throws included; of two the same, the
first counts. Events carry no game clock, so a score sits as far along its quarter as its
tick does, stoppages included, and the words name the quarter, never a time.

- **Why:** up to three reasons the match was won, in words with the numbers behind them and
  what each was worth in points; the biggest thing that went the loser's way; the bench, on a line of
  its own; then the whole margin split into its parts. Won by three or less it says the match was close, and gives
  what mattered most either way. Under two points is not a reason.

- **Paper:** the Monday back page, a headline and three or four sentences on a page of newsprint.

The report is `backPage` in `words/report.ts`: what happened, how it went, who was best, and
one more thing when the match has one. `reportFacts.ts` reads the facts off the event log,
the flow and the box score, and picks the first kind of match that is true: a draw, a
buzzer-beater, an upset, a comeback, overtime, a blowout, a close one, a see-saw, one side
in front all the way, or none of those. Its numbers are in `STORY`: they are the paper's,
not match knobs. The lines are in `reportLines.ts`, and a line may only claim what its
blanks hold. Headlines and openers are dealt in turn by the seed, so the next match never
has this one's. An upset needs the two sides' ratings, which the lab has. A career match is
told the same way at the top of the club's match report (`page` on the match result), by the
club's nicknames. Its seeds are not in order, so there a headline can come round again, and a
side with a volunteer in its five is never called the favourite.

The split is `splitMargin` in `insight/reasons.ts`. A shot is worth the match's average:
what both sides scored from the floor over the shots they took.

| Part | What it was worth to a side |
|---|---|
| Twos (not on a fast break), threes | The gap in points a shot, over the average number each side took |
| Fast breaks (twos; a three on the break is with the threes) | What each side scored on them over what as many average shots bring, one less the other |
| Free throws | Those made, less an average shot for each trip that took a shot's place (an "and one" did not), one less the other |
| Turnovers, offensive rebounds | One average shot for each more or fewer |
| Everything else | The mix of twos and threes, more possessions, and those that ended with no shot |

These add up to the margin exactly. The **bench** is not one of them: its points are already
in the parts, scored by other men. It is measured on its own (points a minute against the
other bench, over the average bench time, and not what it let in), it is never one of the
reasons, and its line on the tab says that the figure is over the
same minutes and that its points are counted in the parts already. The parts say where the points came from, not
what caused them: a steal that ends in a lay-up is a turnover for one side and a fast break
for the other.

The player of the match is chosen by the rule in the match spec's
[§13](basketball-live-match.md#13-contract-with-the-club-shell) (`playerOfMatch` in `totals.ts`).

A tab is a `CardTab`: a short label, a `draw` that is given the finished match (`FullTime`:
the last snapshot, the events, both sides' totals, the player lines and the player of the
match) and the room it has, and its own styles. To add one, write it in its own file and
put it in `TABS` in `summary.ts`; the row has room for six on a phone upright. `draw` runs
again when the phone is turned. When a tab is longer than the card, an arrow at the foot
says there is more below.

## Sound

Built for [#9](https://github.com/ch-leon/big-coach-basketball/issues/9), under
`src/match/hoops/sound/`. Every sound is made in code, as the rugby match's are; there are
no recordings. How it sounds has not been signed off: only a person can hear it.
Tests: `tests/match/hoops/sound.test.ts`.

| File | What it does |
| --- | --- |
| `cues.ts` | Decides, without making a sound: what falls due between one frame and the next, and how loud the crowd is. Its numbers are `SOUND` |
| `presets.ts` | The sounds as tones and bursts of noise, how often each may repeat, and the mix (`PRESETS`, `MIX`) |
| `player.ts` | Makes them with WebAudio. Opens on the first tap; what is asked for before that, or while muted, is dropped |
| `booth.ts` | Listens to each frame while the match is played, and hushes everything when it isn't |
| `mute.ts` | Remembers the lab's mute button on this device, apart from the club game's sound settings |

| Sound | When |
| --- | --- |
| Bounce | The dribble reaches the floor, softer standing still. A loose ball that reaches the floor sounds once |
| Pass, catch, slap | The ball leaves a hand, reaches one, or is knocked away or stolen, as drawn |
| Net | A clean make, on the first swish frame |
| Rim | One hit on a miss. A missed dunk or shot from midrange or beyond sounds harder than a short shot or free throw |
| Dunk | One combined slam and brief swish on the frame the ring bends |
| Squeak | A man at a run brakes or turns hard, about once every two and a half seconds of a match |
| Whistle | A foul, a dead-ball turnover and the start of a quarter. A steal is played on |
| Shot-clock buzzer | A shot-clock turnover, then the whistle |
| Horn | The game clock reaches nothing, even with a shot still in the air |
| Crowd | A murmur; up for a basket (more for the home side, a three or a fast break; less for a free throw) and a steal; a little for a shot in the air; rising through the last 45 seconds of a match within five points; the winner's roar at full time |

- **One contact, one cue** (#213, 28 December 2026). The whistle can accompany a
  basket. A block gets the slap at the hand. A separate bank or second bounce
  would need a recorded path to that contact before it could be heard.
- **Heard with the picture.** The dribble, the hands and the shoes are read from the
  scene's own `Stage`, and an event sounds when the time on screen reaches its tick, not
  when the sim steps to it.
- **Silence.** A pause, a step, a seek, a scrub or another browser tab stops everything
  within a tenth of a second, and so does the Flag prompt. What a seek passes over is
  never played.
- **Speed.** Sounds keep their own length and pitch at any speed. Each has a shortest gap
  before it may repeat, in real time. From ×2 the squeaks and passes go, and at ×4 the
  catches and drops too.
- **New events.** A kind `cues.ts` doesn't know is silent. A stoppage the officials
  whistle (a timeout, say) is added to `WHISTLED` there.
- It only reads the match: nothing in it reaches the sim or its dice.

## Commentary

Built for [#36](https://github.com/ch-leon/big-coach-basketball/issues/36), under
`src/match/hoops/words/`, with the strip in `view/ticker.ts`. The words follow
[tone.md](../hub/tone.md). Tests: `tests/match/hoops/commentary.test.ts`.

| File | What it does |
| --- | --- |
| `words/commentaryLines.ts` | The bank: every line, by moment |
| `words/commentary.ts` | Decides which moment an event is, which line it gets and whether there is time to say it. Its numbers are `CALLS` |
| `view/ticker.ts` | One row along the foot of the court window; gold for the big ones. Whatever else sits at the foot of the court window is placed with `aboveTicker(l)`, as the full-time card and the banners are |

- **Which moment.** Read off the event, the score and the clock: a basket can be the lead
  changing hands, a run, one on the horn, one in the last minute, or just a corner three.
  A dunk is called when the picture shows one (`isDunk` in `anim.ts`).
- **What gets said.** Each moment has a weight. A line keeps the strip long enough to read,
  a bigger moment may cut in sooner, and what is still waiting goes stale. From ×2 the
  strip shows only baskets, steals and bigger.
- **Beside a banner.** While a man's points are up on a [banner](#banners-bannersts), the
  call of that basket is of something else.
- **No repeats.** The lines of a moment are dealt like a shuffled pack. A routine moment that
  has used its pack says nothing; only a big one deals again.
- **The same match, the same words**, played, stepped, scrubbed or opened from a Flag. The
  pack is shuffled from the match seed by its own generator, never the match's dice.
- **Screens.** There are about 14 a match. At most one every two minutes of match time is
  offered a line, and only when nothing bigger is going on: about four a match are spoken of.
- **Playing the clock.** The match sends no event when a side holds the ball for the last shot
  or sits on a lead, so `Commentary.holding` reads it off the clocks, the score and the man
  standing there with the ball, by the rules in `endgame.ts`, once a possession. A rule that
  changes there has to change here.
- **A kind of event** the bank doesn't know is passed over; the tests fail when the match
  sends one with nothing to say of it.
- **A new line** has to be true every time its moment comes up (a word on how open a shot was
  belongs under an `open` key), and fit `TICKER_FIT_CHARS`
  with the longest names.
