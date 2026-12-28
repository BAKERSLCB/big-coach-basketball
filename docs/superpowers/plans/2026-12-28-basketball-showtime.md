# Basketball match presentation implementation plan

> Use the subagent-driven-development or executing-plans workflow for individual tasks. The checklists describe acceptance. [Build order #129](https://github.com/ch-leon/big-coach-basketball/issues/129) tracks live delivery.

**Goal** — Make the play easy to follow at phone size, then let the right people react to what actually happened.

**Architecture** — The deterministic match supplies the ten players, the ball and the facts. The view selects a short movement from the current action and its history. Highlights may read the finished record to choose windows, but the live picture may only reveal what the viewer has seen.

**Stack** — TypeScript, Phaser, pixel buffers, Vitest, the basketball lab and the club browser check.

---

**28 December 2026 · approved direction.** The first five changes reached the club game. The owner then chose character, ball and rim contact, home courts and the moments between plays. Cinema mode and instant replay are on hold. Keep Full match, Highlights and Result only, including the current coaching stops. See the [decision and delivery record in #129](https://github.com/ch-leon/big-coach-basketball/issues/129).

## What should a viewer see?

Imagine a tied game. The wing asks for the ball. His guard takes one hard step, spins past his man and floats it over help. A trailing defender gets fingertips to it. The ball is still live. The nearest reserve jumps up. Everyone else waits to see who gets it. The guard scrambles, gets the ball back and finds the wing. Only when the three goes through does the stand erupt.

That is an illustrative sequence. Each moment needs its own evidence in the match. The first five passes should also improve a dull possession that ends in a miss. Watch muted, at normal zoom, before studying individual frames.

| Work | First visible payoff | Source of truth |
| --- | --- | --- |
| 1. Offensive flair | See the plant, deception and finish as one move | [#256](https://github.com/ch-leon/big-coach-basketball/issues/256) |
| 2. Physical contact | Understand who took the hit and who got up with the ball | [#257](https://github.com/ch-leon/big-coach-basketball/issues/257) |
| 3. The other players | See the open option and the defender who noticed | [#258](https://github.com/ch-leon/big-coach-basketball/issues/258) |
| 4. Atmosphere | Pick out the home bench, away pocket and coach by their response | [#230](https://github.com/ch-leon/big-coach-basketball/issues/230) |
| 5. Big moments | See contact, result, reaction and the next touch in order | [#214](https://github.com/ch-leon/big-coach-basketball/issues/214) · [#232](https://github.com/ch-leon/big-coach-basketball/issues/232) · [#259](https://github.com/ch-leon/big-coach-basketball/issues/259) |
| 6. Character | Recognise a favourite from how they react to a setback | [#222](https://github.com/ch-leon/big-coach-basketball/issues/222) · [#223](https://github.com/ch-leon/big-coach-basketball/issues/223) |
| 7. Ball, ring and sound | Tell a swish, a rim hit and a rejection apart | [#213](https://github.com/ch-leon/big-coach-basketball/issues/213) · [#9](https://github.com/ch-leon/big-coach-basketball/issues/9) |
| 8. On hold | Cinema mode and instant replay | [#224](https://github.com/ch-leon/big-coach-basketball/issues/224) · [#225](https://github.com/ch-leon/big-coach-basketball/issues/225) |
| 9. A home of our own | Recognise the host and what the club has earned | [#228](https://github.com/ch-leon/big-coach-basketball/issues/228) · [#229](https://github.com/ch-leon/big-coach-basketball/issues/229) |
| 10. Between plays | Remember the actual five, the break and the finish | [#226](https://github.com/ch-leon/big-coach-basketball/issues/226) · [#227](https://github.com/ch-leon/big-coach-basketball/issues/227) · [#234](https://github.com/ch-leon/big-coach-basketball/issues/234) · [#235](https://github.com/ch-leon/big-coach-basketball/issues/235) |

## Delivery of the first five

Each row below points to its own comparison and tests. The opening baseline is kept below so that the comparisons can be repeated. Try Red v Blue in the match lab at ×1 with sound off.

| Change | Where to watch | Delivery |
| --- | --- | --- |
| Attack | Seed 1, tick 945. Look for the defender planting on the wrong foot. Compare the ordinary drive at 260. | [#262](https://github.com/ch-leon/big-coach-basketball/pull/262) |
| Weight | Seed 3 at 6384 for a charge, then seed 1 at 6638 for a loose chase. | [#263](https://github.com/ch-leon/big-coach-basketball/pull/263) |
| Off the ball | Seed 1 around 2252. Watch who calls the switch and who gets back to their assignment. | [#265](https://github.com/ch-leon/big-coach-basketball/pull/265) |
| Bench and fans | Compare a filled Arena with the Shed. Watch the visitors after the lob at 11754 in seed 18. | [#264](https://github.com/ch-leon/big-coach-basketball/pull/264) |
| Big moments | Seed 9 at 157 for the block and rebound. Seed 3 at 6919 for the reverse. Compare seed 40 at 12440 with seed 201 at 11493 for a tie and a win. | [Selection #261](https://github.com/ch-leon/big-coach-basketball/pull/261), [timing #266](https://github.com/ch-leon/big-coach-basketball/pull/266), [restoring a call #191](https://github.com/ch-leon/big-coach-basketball/issues/191) and [direction #232](https://github.com/ch-leon/big-coach-basketball/issues/232) |

Checkmarks describe the implemented scope. The viewer exercises below still need people to try them. The additional post moves and feints below, a genuine sideline save and a teammate helping someone up still need suitable match events and poses. A rivalry needs a fixture signal. Physical phone testing and the five new viewers in [#212](https://github.com/ch-leon/big-coach-basketball/issues/212) remain separate from the automated phone-sized checks.

## Character, contact, home courts and breaks

The match lab opens paused. Press Play for each example. Use standard motion to see the free-throw glance and the appeal after a foul-out. With reduced motion, follow the ball and read the caption. The club scenes need a career. The linked pull requests give the setup. Their comments link to the browser captures while GitHub retains the files.

| Look for | Try it | Delivery |
| --- | --- | --- |
| Personal reactions | Compare [the long follow-through](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=11&home=red&away=blue&tick=2600) at 2658 with [a quiet nod and a steadying hand](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=14&home=red&away=blue&tick=5572) at 5626. A new assignment takes priority. | [#271](https://github.com/ch-leon/big-coach-basketball/pull/271) |
| Ball and sound | Follow [the reverse](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=1&home=red&away=blue&tick=2835) through 2864, then [the loose ball](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=1172&home=red&away=blue&tick=11750) into two hands at 11781. Listen for one contact. There is no invented bank or extra bounce. | [#273](https://github.com/ch-leon/big-coach-basketball/pull/273) |
| Home floor | Compare the same possession in four venues in #270. Try [the Prawns at home](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=7&home=big-prawns&away=blowflies&tick=620) then [the Blowflies at home](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=7&home=blowflies&away=big-prawns&tick=620). Follow the host crest. The Arena shows up to four recent verified titles and counts older ones. | [#270](https://github.com/ch-leon/big-coach-basketball/pull/270) · [#274](https://github.com/ch-leon/big-coach-basketball/pull/274) |
| Shirts and introductions | Note a guard’s assigned shirt in the squad. Swap him for a reserve, compare both starting fives, then tip immediately. Both players should keep their own number. | [#269](https://github.com/ch-leon/big-coach-basketball/pull/269) · [#275](https://github.com/ch-leon/big-coach-basketball/pull/275) |
| Timeout and substitutions | In [this timeout](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=7&home=red.legs51&away=blue.coach.plays&tick=22&calls=0h.timeout.f0-6-2-3-4.rfeed,400a.timeout.rbackdoor) #45 replaces #13. #42 catches his breath and stays in the five. Watch [nine changes at one whistle](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=29&home=red&away=blue&tick=11250) and [a foul-out](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=18&home=red&away=blue&tick=11316). In [a second whistle](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=18&home=red&away=blue&tick=11938&calls=11951h.timeout.f5-6-7-8-9) all five returning players should be seated by 12151. | [#276](https://github.com/ch-leon/big-coach-basketball/pull/276) · [#280](https://github.com/ch-leon/big-coach-basketball/pull/280) |
| Free throws | Compare [the compact setup](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=5&home=red&away=blue&tick=1102) with [a higher release](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=6&home=red&away=blue&tick=158). Watch the first dribble, then the hands and ball at release. | [#278](https://github.com/ch-leon/big-coach-basketball/pull/278) |
| First career basket | In the controlled League example in the PR, Tavaleosa scores at 4253, Moengaroa points when the lane clears and the paper credits Fenuamea. Skipping the match keeps the credit. Unknown history stays unverified. | [#272](https://github.com/ch-leon/big-coach-basketball/pull/272) · [#279](https://github.com/ch-leon/big-coach-basketball/pull/279) |
| At the horn | Compare [a tying buzzer](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=40&home=red&away=blue&tick=12415) with [a late winner](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=201&home=red&away=blue&tick=11455). The decisive lead has to last. Try [a winner followed by a timeout](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=84&home=red.coach&away=blue.coach&tick=11750). At tick 11784 the shot counts with 14.55 seconds left. The scoreboard rounds up to 0:15. Watch the benches in a club match where the scorecard waits for the closing beat. League careers 820 and 821 in the PR show defeat and the captain’s lift. The saved photo keeps that day's players and kit. | [#277](https://github.com/ch-leon/big-coach-basketball/pull/277) |

### Combined check

The combined build passed 1,551 tests in 116 files covering match play, the club and related features. We checked the combined build against [the previous five changes](https://github.com/ch-leon/big-coach-basketball/tree/4e50db9771e4e0db6a031ca10df7f6c31b01bb7c). In 38 Red v Blue matches the game state agreed on all 466,003 steps, including 19,202 events and the final lines for 760 players. The comparison used automatic and manual coaching, including two overtime fixtures with timeouts. The new record and presentation fields were checked separately.

- We checked 37 passages at 844 × 390 in Chromium and the same 37 with reduced motion at 667 × 375 in WebKit. All 10,099 sampled frames had one ball, ten active players and the correct bench identities. At the [baseline restart](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=45&home=red.coach&away=blue.coach&tick=12422) the sub reaches his spot by 12475 and inbounds at 12670. Compare the [sideline restart](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=44&home=red&away=blue.coach&tick=11060).
- A second whistle used to strand three players away from their seats. The fix cleared all 252 groups of five at three different times in seed 29. A separate stress test of 620 matches covered 22,888 entries and 22,120 inbounds. No returner froze and every inbounder passed within 5 cm of the restart spot. Ten entrants took more than a second of live play to reach a moving assignment. The longest took 1.85 seconds.
- For the first basket, the final comparison paired 16 runs before the change with 16 after. Those 32 runs agreed with 96 earlier development runs. All ended 38–27 with 95 events and the same Week 6 records for the squad, ladder, rewards and first basket. Full and Highlights finished on tick 12246. Highlights kept the decisions at 2614, 6154 and 8973. A skipped make still earns a note in the paper.
- A cut that lands exactly on a make used to leave a teammate pointing to a basket the viewer missed. We checked 33 cases across 17 seeds after scanning 600 controlled Cup fixtures. The correction removed all 16 stray gestures. Use the controlled Cup setup in `tests/match/club/firstBasket.test.ts`. The match lab has no career record. In seed 290, let Highlights jump to 5817. In seed 38, choose Push the pace at 3786. Compare both with Full. The same teammate should point only if the basket was shown. Both browsers confirmed the two cuts at both phone sizes. These fixtures made everyone eligible to expose the problem. They do not measure how often it occurs in a career.
- The browser club check reached Season 2, Week 2 and reopened the save in Chromium at 844 × 390 and WebKit at 667 × 375. The extra WebKit check used touch, reduced motion and a test driver that accounted for scaled recruitment cards.
- In the Android 16 emulator, five plays at 802 × 268, three with reduced motion requested through Chrome and two at 905 × 318 started and paused with screen taps. All nine changes completed in seed 29. On the shorter screen, swipe up in the control panel to reach the scrubber, slow motion and mute. Scrolling back left the clock and speed alone. Chrome used its OpenGL ES backend after an emulator graphics problem.
- In the iPhone simulator, a WebKit test app checked the control positions and triggered Play for six passages at 667 × 375 and six at 874 × 402. The two checks used successive builds, before and after the first-basket fix. One busy run stuttered. We then alternated the previous build (through #278) and the combined build on the larger simulator. We played the nine changes, overlapping timeout and baseline restart three times each on both builds. In all 18 runs the median frame interval was 17 ms and the 95th percentile was 17 or 18 ms. Check timing on real phones.
- A direct jump to the first dribble can show the protected hand immediately. In seed 1, #31 rebounds at 3533 and changes grip at 3537. Continuous play blends the grip over three frames. The same difference occurs on the earlier build. Full and Highlights agree on the block at 6378 through the recovery and first dribble.

**What still needs a viewer.** At phone size, ask someone to identify three players with names hidden, distinguish a nod from fatigue and name a hall without its sign. From behind, check whether the veteran’s two low palms look like a shrug and whether the enforcer’s hand reads differently from a leader pointing. Listen to the contacts without seeing them, then watch the plays muted. Record any confusion. Check frame pacing and sound on a real phone, especially fast substitutions and the last seconds at ×8 in a club match. The lab goes up to ×4. In short landscape windows, try scrolling the lab controls to reach the sound and slow-motion buttons. Browser captures and test results cannot establish those answers.

The wider work on accessories, signature comparisons, post play, retired shirts and career totals remains with #222, #223, #220 and #121. Keep the full contact review in #213. No personality changes a rating or shot result.

## Original comparison baseline

[Baseline c42a7f1](https://github.com/ch-leon/big-coach-basketball/tree/c42a7f16d99436ab2de6f5c4f50175fb307ad8d2) includes the fast-break camera, individual shots, catches, handles, strides, braces, rebounds, dunks, celebrations, defensive recoveries, steals, contests and glass work. Keep the short and tall silhouettes, tucked front elbows, legible fingers and one visible ball. [The original comparison](https://github.com/ch-leon/big-coach-basketball/actions/runs/52138409682/artifacts/17987224503) has 602 frame pairs while the artifact is retained.

Use [the club](https://ch-leon.github.io/big-coach-basketball/) and [the lab](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=11&home=red&away=blue&tick=5708). Fixtures below are Red v Blue lab seeds unless a club is named. A tick is 50 ms. A given event is a starting point for observation, never a demand to play a particular move on a hard-coded seed.

| Watch | Seed / tick | What must survive |
| --- | --- | --- |
| Screen and roll | [7 / 475–733](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=7&home=red&away=blue&tick=475) | #19 sets for #42 at 664. The next pass belongs to the actual receiver. |
| Chase-down | [11 / 5708–5748](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=11&home=red&away=blue&tick=5708) | Follow the ball all the way to the recovery. |
| Floor steal | [2 / 1601–1638](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=2&home=red&away=blue&tick=1601) | Keep orange leather and reaching fingers visible through overlapping shirts. |
| Late cut to a break | [1972 / 11430–11448](https://ch-leon.github.io/big-coach-basketball/#hooplab?seed=1972&home=red&away=blue&tick=11430) | A block at 11447 has less than the usual contact window before the interval. |

## Rules shared by the builds

- Check the [match spec](../../specs/basketball-live-match.md), [art spec](../../specs/basketball-art.md) and [phone checks](../../specs/basketball-phone.md). The paths below use `H = src/match/hoops`, `V = src/match/hoops/view` and `T = tests/match/hoops`. Commands run from the repository root.
- One worktree and one writer per change. Isolate the new selectors first. Integrate changes to `V/stage.ts`, `V/anim.ts` and `V/art/hooper/{picture,frames,poses}.ts` in order. Keep the independent reel edit separate. Use one shared contact rule across the bench, words and camera.
- The possession, direction, ball path, clock, ratings, actual substitutions, call inputs and event log stay authoritative. Never read a shot’s future success for a pose, zoom, sound or gesture. A different result needs its own proposal through the single engine lane.
- Use `s.men[p.man]` for identity. A place on the floor can change hands. Resolve conflict in this order — required action or substitution, real ball and contact, shot or assignment, off-ball gesture, idle. Clear every optional field on a reused picture. Key every visible variation in the bounded frame store, including mirroring.
- Prefer a normal step if a body cannot reach. Keep arms attached, the near hand on the correct side, a free hand clear of the face and the feet under the weight. Check all six directions. Use existing art units and anchors. Avoid long rotation of a flat sprite to stand in for joint motion.
- No extra stop in a week, no required save migration, no new match randomness, no real team or athlete likeness. Respect reduced motion, mute, slow-motion preferences and every coaching decision.

### 1. Beat a defender and finish with intent

**Already there** — #241, #242, #244 and #252 supply release differences, hand changes, stride and a beaten defender. #248 owns the eight dunk styles. Add the connecting motion in #256.

- [x] Start in `T/offensiveFlair.test.ts`. Compare seed 1 at 260 (contained), 945 (blow-by), 3654 (short make) and 8599 (pull-up). Find both made and missed examples. Run `npx vitest run tests/match/hoops/offensiveFlair.test.ts` and show the missing distinction before implementing.
- [x] Isolate the selection in `V/offensiveFlair.ts`. On a real blow-by, let the assigned defender bite on the wrong foot, catch their balance and push off. Give the handler a protected turn when there is space. Sell the spin with shoulders, hips and the far hand before facing the basket again. Other drivers use their existing cross or protect. Never put someone on the floor because a move looks impressive.
- [x] In `V/dribble.ts`, `V/stage.ts` and the hooper poses, plant under the body, sit back for the step-back, then release at the recorded point. A running short shot can rise off one leg into a soft high hand. A gathered scoop or two-step change of side needs time for both feet. Use a neutral shot if the gather is too short. Preserve the block anchor even when the shot fails.
- [ ] For the full repertoire, pair a post turn with a hook or fadeaway, a baseline approach with a reverse layup and a quick attacking board with a putback dunk. Try a behind-the-back change, a pump fake and a no-look feed only with a compatible route and known passer. A new dribble decision, additional travel, changed shot or extra fake that delays play goes to engine design first. These extensions follow the five named move families.
- [x] Repeat the new test alongside `T/dribble.test.ts`, `T/shotForm.test.ts`, `T/recovery.test.ts` and `T/blockContact.test.ts`. Count ordinary versus special moves, check a stable player after a kit change, and prove each selected family occurs in real play. Commit the tested change with the fixture list.

**Pass** — At ×1 a viewer can follow the plant through the change of direction and tell a floater from an ordinary jumper. No result leak, elbow across the face, foot slide, extra ball or substituted player inheriting the move.

### 2. Put weight behind contact

**Already there** — #247, #250, #251 and #253 supply grabs, seals, steals and hand contact. #257 adds the transfer of weight on both sides.

- [x] Write paired tests in `T/contactWeight.test.ts`. Start with seed 1 at 339 (drive foul), 1693 (shooting foul), 2629 (post), 6638 (loose recovery), 7359 (post foul) and seed 3 at 6384 (charge). Run `npx vitest run tests/match/hoops/contactWeight.test.ts`. Confirm the braced and ordinary examples look alike before the change.
- [x] In `V/contactWeight.ts`, check who actually met, their distance and their current task. Show the driver’s shoulder, a post pressing into a set defender or the shooter compensating for a hit during landing. Keep the normal two-hand board and show a competing body absorb the landing without granting it possession. #220 owns the full post and kick-out vocabulary.
- [x] Use the named recipient of a real charge for the fall. Lower the hips, slide a foot, catch with a hand, rise. On a true loose chase, show an outstretched lead arm, floor contact and a low recovery. A clean interception stays upright. Transition immediately to the next job on a quick outlet, replacement or whistle.
- [x] Add close, distant and interrupted cases to the new tests. Run with `T/steals.test.ts`, `T/boxOut.test.ts`, `T/reboundCatch.test.ts` and `T/gripContrast.test.ts`. Verify renders through recovery, then commit. A sideline save needs a genuine boundary incident. A teammate can offer a hand only when both players are present and free during a stoppage. Keep those extensions conditional.

**Pass** — Name the player who hit the floor, the reason and who got the ball without reading a caption. No phantom collision, early transfer, injury story or repeated collapse on an ordinary dunk.

### 3. Make the other nine players worth watching

**Already there** — #237 and #245 show the screen. #240 gives the receiver a catch. #258 covers the seconds when those hands are free.

- [x] In `T/offBall.test.ts`, record an open and an ignored request, a helper and a team response. Check seed 7 around 664 and seed 1 at 2252 (switch) and 5339 (hedge). Run `npx vitest run tests/match/hoops/offBall.test.ts` to expose the missing option or warning.
- [x] In `V/offBall.ts`, choose a cutter or spacer by current job and readiness. Glance back, show a target and plant for the direction already being taken. A helper points at the actual threat or signals a changed responsibility. Let an ignored hand drop. Keep most players occupied with normal movement.
- [x] Give at most one attacker and one defender an optional signal at a time. Use a short stagger and return to the underlying running or guard pose. Let a free teammate acknowledge a confirmed feed or finish, with no reaction to a pending shot. Avoid repeated waves across a long possession.
- [x] In `V/stage.ts` and the hooper poses, preserve the feet, direction and primary hands. Test a pass arriving mid-signal, ball going elsewhere, quick closeout, substituted player and interrupted set. Measure concurrent gestures and quiet frames. Run the new test with `T/screenMotion.test.ts`, `T/receive.test.ts`, `T/guardSlide.test.ts` and `T/runningArms.test.ts`, then commit.

**Pass** — Muted, it is possible to pick out the open option, a warning and a response without a speech bubble. Screen, switch, steal, shot and catch remain readable. The five new viewers requested in #212 are a separate human check.

### 4. Give the building a pulse

**Already there** — #27, #137, #155 and #236 supply actual bench seats, different halls and existing crowd moods. Extend #230 in place. Observe what is in frame on the club camera before placing details.

- [x] Start with `T/atmosphere.test.ts`. Follow a routine home score, a travelling side taking the lead, a live block recovered by either team, a miss, an equaliser and the final whistle. Run `npx vitest run tests/match/hoops/atmosphere.test.ts` to show the gap between generic mood and the desired timing.
- [x] Use `V/bench.ts` and `V/art/crowd.ts` for a restrained response to normal scores. After a big play the nearest eligible reserve moves first, then the bench, then supporters. A block gets a quick response. No prolonged team celebration until the outcome warrants it. Keep hurt or fouled-out teammates seated and let substitutions override cheering.
- [x] Replace the motionless coach with a recognisable response such as a controlled clap, a point back down court or hands to head. Give home and away groups distinct silhouettes, one recurring sign and a small original mascot in club colours. Respect occupied seats in `V/art/arena.ts`, even in a nearly empty Shed. Keep the sideline, scorer’s table and substitution lane clear.
- [x] Drive the sequence from observed match time in `V/hoopsScene.ts`. A visitor can silence the home end. Use neutral behaviour without a host and a rivalry variation only with explicit fixture evidence. Do not infer a rivalry from shirts or drama. Reduced motion keeps a readable static result.
- [x] Compare sparse, full and neutral games and a visiting upset. Test a substitution during the wave and seek past it. Run the new suite with `T/benchView.test.ts`, `T/hall.test.ts` and `T/reactions.test.ts`. Sample a full Arena and verify attendance unchanged, then commit.

**Pass** — A viewer can identify who is celebrating, which group is away and who is coaching. A live recovery can immediately reverse the mood. No empty seat fills, no double coach, no incorrect early cheer.

### 5. Direct attention to decisive plays

**Already there** — #238 frames the break, #248 limits repeated extreme dunks, #253 supplies the block and #254 clears the glass. There is already a camera push, a commentary strip and a Highlights editor. Ship two independently testable changes.

#### 5a. Choose the right plays · #259

- [x] In `T/highlights.test.ts`, use a block with the offence recovering, another lost to the defence and a steal followed by a miss. Prove at least one previously missing sequence with no score. Include steal-to-basket, overlap, whistle, no defensive events, scoreless overtime, last basket and full-time.
- [x] In `H/highlights/moments.ts`, give stand-alone stops their own reason, beginning before the touch and ending after the actual recovery or stoppage. Do not connect the block to a distant rebound after a new possession. Rank meaningful reversals and late plays. Join overlaps, leave room across periods and avoid double payment for linked scores.
- [x] Fill within the existing 97-second target for optional clips. Preserve the mandatory finish, overtime, coaching stops, accepted call windows and cut continuity in `H/highlights/watch.ts` and `src/match/club/watching.ts`. Recheck a resume with and without a call. [#191](https://github.com/ch-leon/big-coach-basketball/issues/191) separately owns the known missing pending call after a relaunch.
- [x] Run the benchmark below and `npx vitest run tests/match/hoops/highlights.test.ts tests/match/club/watching.test.ts`. Report real watch time separately from the sum of game ticks. Commit when a complete block reaches most eligible games, clean steal coverage is retained and optional clips respect the budget.

#### 5b. Let action lead the announcement · #214 and #232

- [x] Begin with `T/moment.test.ts`, `T/commentary.test.ts` and `T/banners.test.ts`. Reproduce an early block announcement in the club and lab. Check the first club match with match seed 2065155415 at 4590 and 12293. Compare seed 1972 at 11447 with a normal deflection.
- [x] Coordinate `V/anim.ts`, `V/moment.ts`, `V/show/choreo.ts`, `V/hoopsScene.ts`, `V/popups.ts`, `V/banners.ts`, `V/ticker.ts`, `H/lab/panel.ts` and `H/sound/cues.ts`. Share the observed contact threshold. Shorten the presentation to fit a real stoppage. Never delay the score, stop, substitution, decision or the next possession to finish an effect.
- [x] A routine two gets a compact identifier and brief follow-through. A scored lob for the lead, denied finish, late steal or shot at the buzzer can earn a brief change of pace and framing. Compare equally dangerous made and missed shots before contact. Use one headline after the touch, keep commentary available and avoid stale messages after a cut. Keep the near hand, ball, defender and recovery in view.
- [x] Compare style frequency, repeated effects, added time and ten consecutive normal and Highlights clips. Explicit choices in the dunk reel and All-Star contest always win. Compare big and small text, muted and reduced motion, ×1 and fast playback. Run `npx vitest run tests/match/hoops/{moment,commentary,banners,camera,show,signatureDunks,sound}.test.ts` plus new cases. Commit the verified change.

**Pass** — Identify what happened before the headline arrives. See the next touch. A tied score never reads as a win. No double call, spoiled result, extra stop, sticky slow speed or dramatic move every trip.

## Second group · four approved changes

### 6. Give players emotional character

- [x] Begin with the recognisable profiles and existing gestures in `V/art/hooper/actionStyle.ts`, `src/art/playerFigure.ts` and `T/actionStyle.test.ts`. Check the poses in `src/art/playerResponse.ts`. Compare one favourite, a teammate and a replacement after a make, a rejection and a tired stop. Test the same player after a kit change before adding expressions.
- [x] Pair a showman’s extended follow-through with a quiet assassin’s single nod. Contrast an enforcer steadying a teammate, a veteran settling everyone down, a young gun bouncing back, a hothead checking frustration and a leader signalling the next assignment. Keep an understated fallback. Give each one readable shoulders and eyes, a fatigue variant and a return to play. Avoid stereotypes tied to appearance.
- [x] Use the existing permanent identity. A live task overrides a reaction. Distinguish real fatigue from disappointment. Keep the character recognisable in `src/art/drillPlayer.ts` and on the bench. Recheck #222 for faces and #223 for movement. #115 owns traits that affect play.
- [x] Run `npx vitest run tests/match/hoops/{actionStyle,reactions,playerMotion,personality}.test.ts tests/art/drillPlayer.test.ts`. Compare a six-direction sheet and three short live examples. Check that a player’s match numbers are identical, then commit.

**Pass** — With names hidden, ask which response belongs to which player. Record confusion between similar styles. Decide whether development should change the style only after that comparison.

### 7. Make the ball, rim and net tell the outcome

- [x] In `T/art.test.ts` and `T/sound.test.ts`, align a clean make, soft rim, hard miss, dunk, swat and shooting foul with ball height, ring and next touch. Begin with seed 11 at 5735–5748 and 10289–10303 to see different recoveries at the same hoop. Compare 2145–2159 at the opposite end. Verify that a block never makes a net sound.
- [x] Follow the ball seams in `V/art/hooper/kit.ts`, the front and back rim and six net states including the new stretch in `V/art/hoop.ts`, and the real contact in `V/stage.ts`. Try readable rotation, net stretch and recoil, a short rim bend under weight and a quicker snap for a hard finish. Let the ball stay independent when it comes off the iron.
- [x] Sync `H/sound/cues.ts` and `H/sound/booth.ts` to visible contact. A bank, double bounce or special rattle needs a genuine path and contact evidence. If absent, keep the ordinary hit and propose the missing fact separately. No false backboard knock. Limit motion under the device setting, retain the visible result when muted and suppress repeated audio on a seek.
- [x] Run `npx vitest run tests/match/hoops/{art,sound,blockContact,hoopSight,ballSight,basketContact,reboundCatch}.test.ts`. Check consecutive slow frames through both sides of the rim, the very next outlet and a switch to Highlights, then commit.

**Pass** — One path, plausible contact, the correct net state and a single matching sound. A blind audio comparison and a muted visual comparison should agree on the result.

### 8. Cinema mode and instant replay · on hold

**28 December 2026 · owner decision.** Leave [#224](https://github.com/ch-leon/big-coach-basketball/issues/224) and [#225](https://github.com/ch-leon/big-coach-basketball/issues/225) out of this delivery. The choice of defensive moments in Highlights already shipped in [#261](https://github.com/ch-leon/big-coach-basketball/pull/261). The existing slow-motion setting stays available. No new viewing mode or replay control is part of this work.

### 9. Recognise the home floor through a career

- [x] Use #236 as the baseline for #228. In `T/hall.test.ts` capture the same passage in all four venues at sparse and full attendance. Check the old Shed sign, actual queue, seats and boundaries before adding detail.
- [x] In `V/art/hall.ts`, `V/art/arena.ts` and `V/art/floorMarks.ts`, use weathered iron and mismatched chairs in the Tin Shed, a school banner and retractable seating in the Gym, a canteen queue at the Leisure Centre and restrained lighting with space for banners in the Arena. Keep additions outside the playable silhouette and share supporter sections with #230.
- [x] Use a stable original crest in club colours under #229. Repeat the same mark on the floor, compact score display and `V/backPage.ts`. Share a title source with #121. Require verified host and earned titles, a neutral fallback and no invented banners for missing history. Coordinate the practice grounds separately with #231.
- [x] Run `npx vitest run tests/match/hoops/{hall,art,colours,layout,crest}.test.ts tests/systems/clubTitles.test.ts`. Check both scoring ends, clashing palettes, away fixtures, upgrades, reload and reduced motion. Measure full-house performance before committing each venue change.

**Pass** — Cover the name and identify the hall and host. Empty seats still look empty. Every banner can be traced to an earned honour. The action stays the highest contrast moving subject.

### 10. Use natural breaks for the moments people remember

- [x] Check `tests/match/club/openingFive.test.ts`, `T/huddle.test.ts` and `T/tableWalk.test.ts` for the replacement starter, timeout swap and foul-out. Show a brief skippable confirmed five in `V/scoutCard.ts` and `src/scenes/clubMatch.ts` under #226. Use the real kit, number and eligible player. Check #199 for shirt persistence. Do not assume the usual five started.
- [x] At an existing timeout, show the huddle from `V/huddle.ts` alongside the controls in `V/callSheet.ts` under #227. Show a tired guard, the coach’s board and a replacement stepping forward only once accepted. At the table, separate the incoming and returning players. Show the exit reaction only for a confirmed disqualification. At the line, give the actual holder a breath or a glance on the first bounce. #158 owns substitution travel and #201 the decision layout.
- [x] For #234, match a confirmed basket to a verified pre-match career record. When there is room, a teammate points to the scorer. The report names the confirmed passer even when no gesture fits. Suppress any first-career claim on unknown history. When a cut skips the make, omit the special point even if the next inbound stays on screen. Use `src/systems/careerBasket.ts` to record the first, `src/match/club/firstBasket.ts` to verify it and `V/backPage.ts` to display it. A skipped scene must preserve the credited event.
- [x] Use #235, `src/systems/finalPhoto.ts` and `src/ui/honoursArt.ts` for distinct endings. Show the eligible bench on a confirmed winner, a losing finalist sitting then regrouping, and the real captain and teammates with an earned trophy. Wait for a confirmed result, including overtime and any future series. A regular win stays brief.
- [x] Run `npx vitest run tests/match/hoops/{substitutes,benchView,report,highlights,freeThrowLook,ending}.test.ts tests/match/club/{watching,firstBasket}.test.ts` and `npm run e2e:club`. Compare watching, skipping, reload and Result only through the next week. Commit each scene with its own issue and opt-out evidence.

**Pass** — Every person belongs in the scene and every milestone has evidence. Decision buttons work immediately. No extra compulsory tap, duplicated trophy, invented career moment or lost reward.

## How to check the work

### Reproduce the selection baseline

From a clean checkout after `npm ci`, run the following in a POSIX shell. It uses the real record and edit functions. The complete-window measure is a consistent proxy for comparison. Also inspect the actual next touch, since a long loose ball can last past 12 ticks.

```sh
(
  set -eu
  file=$(mktemp ./showtime-check-XXXXXX)
  mv "$file" "$file.ts"
  trap 'rm -f "$file.ts"' EXIT
  cat > "$file.ts" <<'TS'
import { hoopsFactory } from './src/match/hoops/sim'
import { labSides } from './src/match/hoops/sheets'
import { recordMatch } from './src/match/hoops/highlights/record'
import { pickMoments, reelSeconds } from './src/match/hoops/highlights/moments'
let total = 0, seen = 0, complete = 0, games = 0, covered = 0
const seconds: number[] = []
for (let seed = 1; seed <= 100; seed++) {
  const { home, away } = labSides('red', 'blue')
  const m = recordMatch(hoopsFactory(home, away), seed)
  const reel = pickMoments(m)
  seconds.push(reelSeconds(reel))
  const blocks = m.events.filter(e => e.kind === 'block')
  total += blocks.length
  if (blocks.length) games++
  const was = complete
  for (const { tick } of blocks) {
    if (reel.some(c => c.from <= tick && c.to >= tick)) seen++
    if (reel.some(c => c.from <= tick - 10 && c.to >= tick + 12)) complete++
  }
  if (complete > was) covered++
}
seconds.sort((a, b) => a - b)
console.log({ total, seen, complete, games, covered, p50: seconds[50], max: seconds[99] })
TS
  npx vite-node "$file.ts"
)
```

At c42a7f1 the expected totals are **278 blocks, 30 visible, 18 with the comparison window, 91 games with a block and 15 games with a complete window**. The upper middle reel is 94.55 seconds of game time and the maximum is 97. The target is to reach more than half of the eligible games while protecting the important finish. Inspect steals with and without a subsequent basket separately.

### Each delivery

- [ ] Use a failing case first. Run the scoped checks above, then the commands below. Expect both type checks, the build, the named tests and the browser journeys to finish successfully. Compare the same seeds before and after, including odd matchups, substitutions and scoreless periods.
- [ ] Capture the same 15-second passage in Full and representative Highlights at 667 × 375 and 844 × 390. Check normal playback before stepping the contact frame. Include reduced motion, fast playback, seeking backwards and an immediate change of possession. Check both Chromium and WebKit. A desktop phone viewport is not a physical phone.
- [ ] Report frame times on the same machine with matched settings. Count missing or duplicate balls, stale assignments, differences in the event record and changes to final score or rewards. Require zero differences in game outcomes. Compare the combined build after every shared-file integration.
- [ ] Update the relevant spec and [feature notes](../../hub/features.md). Put clips, reproduction steps and measurements in the PR or a CI artifact. Keep screenshots out of Git. Record remaining viewer and physical-device tests honestly. Independently review the submitted commit against its issue and require green checks before merging. Verify the club and lab on the [deployed revision](../../basketball-deployment.md).

```sh
npx tsc --noEmit -p tsconfig.tools.json
npm run build
npx vitest run tests/match/hoops tests/match/club tests/art/drillPlayer.test.ts tests/qa/sportNeutral.test.ts
node scripts/hoops-camera.mjs
npm run e2e:club
```

The human check is simple. Watch muted and point to the player who created the chance, the defender who answered, the next player to control the ball and the side that reacted. Record the actual answers and which frame caused confusion. Never infer understanding from a green test.
