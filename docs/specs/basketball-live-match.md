# Basketball: live match design

**16 December 2026. Direction agreed; numbers are starting points.** Leon asked for a
basketball game built from this one and, on 16 December, chose the starting choices in
[Decisions](#16-decisions) (D1 to D5). Every number here is a starting point until its
slice is signed off in the match lab. Issue
[#1591](https://github.com/ch-leon/nrl-sim/issues/1591).

This is the basketball counterpart of [BAK-207](BAK-207-live-match-sim.md) (how the live
sim is built) and [BAK-208](BAK-208-match-rules-and-skills.md) (why a match is worth
watching). It follows the [fork plan](../plans/2026-12-basketball-fork.md): the match is
built first, beside the rugby league one, and the club shell is only changed once this
match has been watched and signed off.

## 0. Where this sits

- **Stage 1 of the plan is additive.** All of this is built in a fork, in a new folder
  `src/match/hoops/`, with its own lab page. Nothing that exists is renamed or deleted,
  so the fork keeps merging this repository's `main`. The one existing file the fork
  edits is `src/main.ts`, to add the lab's route.
- **It reuses `src/match/core/`**: the 20 Hz fixed step and `Runner`, replay from a
  seed, Flag codes, 2D bodies and steering, and planned ball flights. The engine is
  generic over its snapshot type, so the basketball sim brings its own.
- **It reuses three more things**, each separated from the rugby league code in this
  repository ([§14](#14-code)): the part of the lab's controller that drives a match,
  the knob registry, and the balance harness's sweep, statistics and run loop. Both
  games share one copy and the fork receives it by merge.
- **It does not reuse `src/match/league/`.** That sim is one class built as a chain of
  thirteen layers around the tackle and the play-the-ball. Basketball is written new.
- **It ends at the same door.** `runMatch(home, away, opts)` plays a whole match
  headless and returns a result ([§13](#13-contract-with-the-club-shell)). The cutover
  in Stage 2 swaps that contract into matchday, the ladder, stats and the screens.

## 1. Principles

BAK-208's first four hold unchanged: show, don't imply; earned, not random; identity
through traits; deterministic, one seeded roll per decision. The fifth changes:

5. **Five on a court.** Space is small and the shot clock is short. The interest is in
   who gets an open look and how: a screen, a drive that pulls help, a pass to the
   corner. Every possession should end in something the coach can name.

## 2. Format and rules

| Rule | Starting value | Note |
|---|---|---|
| Players | 5 a side on court, bench of 5 | Match-day ten; squad of about 12 (D1) |
| Court | 28 m × 15 m | Hoop 1.575 m in from each baseline |
| Three-point line | 6.75 m from the hoop, 6.6 m in the corners | |
| Key and free-throw line | Key 4.9 m wide; line 5.8 m from the baseline | |
| Periods | Four quarters of 2:00 | Open decision O1 |
| Game clock | Stops on every whistle and timeout. Runs through made baskets, except in the last minute of the fourth quarter and of overtime | |
| Shot clock | 12 s. Set to 7 s after an offensive rebound. After a defensive foul it goes up to 7 s if it was lower | |
| Scoring | 2, 3 from beyond the line, 1 for a free throw | |
| Personal fouls | A player fouls out on his 4th | Open decision O2 |
| Team fouls | From a side's 4th in a half, each further defensive foul is two free throws | |
| Timeouts | 2 a half, 1 more in each overtime | [§8](#8-coach-calls) |
| Overtime | Periods of 1:00 until someone leads | No draws |
| Substitutions | On any whistle, by the rotation or by the coach at a break | [§6.3](#63-rotation) |
| Start | Tip-off, then alternating possession at each quarter | |

**Length.** The rugby league match is 5:00 of clock. At that length a basketball game
has about 18 possessions a side and ends about 19–18, which does not read as basketball. Four quarters of 2:00 with a
12-second shot clock gives about 29 possessions a side and about 30 points a side. That
is arithmetic, not a measurement: slice M2 measures it, and O1 decides between 2:00 and
3:00 quarters once it has been watched.

**Measured in M2 (22 December 2026, 200 seeds a cell).** At 2:00 quarters each side has
about 30 possessions and scores about 29 points, both inside the [§12](#12-balance-targets)
bands. At 3:00 quarters each side has about 44 possessions and scores about 42 points,
past both bands, and a match takes about 12.6 minutes to watch against about 8.6. The
default stays 2:00; O1 stays open until Leon has watched M2.

**Changed on purpose from the international game.** Its shot clock is 24 s and 14 s;
this one is half of each. Its team-foul count is by quarter, from the 5th; here it is by
half, from the 4th, because a 2:00 quarter has about two fouls in it. Its clock stops on
a made basket in the last two minutes; here, the last minute.

**Left out of v1.** Three-second, five-second and eight-second counts, the backcourt
violation, goaltending, held-ball jump balls, technical fouls and ejections. Travelling
and double dribble are not separate calls; they are one "ball-handling error" turnover.

## 3. Stats, height and positions

### 3.1 Base stats

Six stats, 1 to 100, the same number the club game already trains, shows and caps.

| Stat | What it drives |
|---|---|
| **Speed** | Top speed, the first step on a drive, getting back in transition, closing out |
| **Strength** | Finishing through contact, holding position in the post, boxing out, screens |
| **Stamina** | How fast legs go ([§9](#9-fatigue)); tired players lose their three first |
| **Handling** | Dribbling under pressure, passing, catching, protecting the ball |
| **Shooting** | Jump shots from every range, and free throws |
| **Hoops IQ** | Shot selection, the right pass, help defence, reading a screen, late-game choices |

Shooting takes the place of Kicking and Hoops IQ the place of Footy IQ. Training, drills,
potential, star ratings and the fixed player catalogue keep working on six stats.

**Height** is new: a fixed number in centimetres, set when a player is made and never
trained. Men who arrive aged 17 to 19 may still grow until 21
([recruiting](basketball-recruiting.md) §3). It adds to rebounds, blocks, post play and finishing at the rim.

| Position | Height band (cm) |
|---|---|
| Point guard | 178–191 |
| Shooting guard | 185–198 |
| Small forward | 193–203 |
| Power forward | 198–208 |
| Centre | 203–216 |

In Stage 1 the match's own sheet builder gives each generated player a height. It
becomes a field on the player at the cutover.

### 3.2 Derived ratings (not stored)

| Rating | Made from | Used for |
|---|---|---|
| Drive | (Speed + Handling) / 2 | Beating the on-ball defender |
| Finish | (Strength + Speed) / 2, plus height | Shots at the rim |
| Post | Strength, plus height | Backing a defender down |
| Passing | (Handling + Hoops IQ) / 2 | Completing and choosing passes |
| Perimeter defence | (Speed + Hoops IQ) / 2 | Staying in front, closing out, steals |
| Interior defence | (Strength + Hoops IQ) / 2, plus height | Contesting at the rim, blocks |
| Rebounding | (Strength + Hoops IQ) / 2, plus height | Winning a miss |

Height counts as a difference between the two players in a contest: each 5 cm is worth
about as much as 3 stat points.

**How much a rating shows (as built).** Played at face value, a 20-point gap was a certainty: a 70
side beat a 50 in 94% of the games not level. So a player's stats are drawn toward 60 as a match
starts, by `stat.effect` (0.33: an 80 plays as a 66.6). The order of players and every contest's rule
stay as they are; the size of a gap is one number.

### 3.3 Positions and groups

Five positions in three groups. As now, a player shows four of the six stats and his
overall is their mean. The other two are hidden and do not grow. In rugby league they
start at 10 to 25; open decision O7 asks whether that is too low here.

| Group | Positions | Shown stats |
|---|---|---|
| Guards | Point guard, shooting guard | Handling, Shooting, Speed, Hoops IQ |
| Forwards | Small forward, power forward | Shooting, Strength, Speed, Hoops IQ |
| Centre | Centre | Strength, Stamina, Speed, Hoops IQ |

The hidden stats do real work. A centre's Shooting is low, so he does not take threes.
A guard's Strength is low, so he loses in the post and on the glass. Two of them cut
the wrong way at 10 to 25: guards and forwards hide Stamina, so the shooters would tire
first, and forwards hide Handling, which feeds Drive and Passing (O7).

## 4. The possession

Everything that changes the score or the ball is a thing that happens on the court.

```
tip-off / inbound
  → bring it up (walk it up, or push in transition)
  → half-court set (the offence's shape, or a called set play)
  → action loop: dribble · pass · drive · post up · screen · cut · shoot
  → shot: release → flight → make | miss | blocked | fouled
       miss → rebound contest → defence (outlet, go the other way)
                              → offence (shot clock to 7 s, go again)
  → or turnover: steal · bad pass · ball-handling error · shot-clock violation · charge
  → or foul: free throws, or the ball from the side
made basket → the other side inbounds from the baseline
```

- **The ball always has a state**: held, dribbled (held, with a bounce), passed, shot,
  or loose. A shot is a planned flight to the rim; whether it goes in is rolled at the
  release and shown at the rim.
- **Bodies stay 2D.** A jump is a pose and a lift on the sprite, not a third axis in the
  physics. Blocks, rebounds and dunks are decided by contests, then drawn.
- **Each attacker has a job every tick**: handle the ball, space to a spot, cut, set a
  screen, or post up. Each defender has a man or a zone, and a help rule.

## 5. Contests

Every contest uses BAK-208's recipe unchanged:

```
baseline(situation) → ± attributes → ± traits (announced when they fire) → one roll
```

Baselines below are for two 60-rated players of equal height with fresh legs.

### 5.1 The shot

| Where | Open make |
|---|---|
| At the rim (inside 1.5 m) | 62% |
| Short (1.5 to 4 m) | 44% |
| Mid-range (4 m to the line) | 40% |
| Three | 35% |
| Corner three | 37% |
| Heave (beyond 9 m, or at the buzzer) | 12% |

**As built (M3).** Most shots are contested, so the open rates had to sit above the table for
the makes to reach the [§12](#12-balance-targets) bands: 76, 53, 48, 43, 45 and 12%. The
[tuning reference](basketball-tuning.md) has each step.

- **Shooter.** ±0.5 points for each point of Shooting (Finish at the rim) from 60.
- **Contest.** Nearest defender within 2 m: −8. Within 1 m and set: −16. Height
  difference applies on top.
- **How it was taken.** Catch and shoot off a pass: +3. Off the dribble: −3. Late in the
  shot clock (under 2 s): −5.
- **Legs.** Tired legs take points off, threes first ([§9](#9-fatigue)).
- **At the rim** the roll also has: blocked (Interior defence and height), fouled, and
  made while fouled ("and one").

### 5.2 The drive

Ball-handler against his defender, Drive against Perimeter defence.

| Outcome | Baseline | What follows |
|---|---|---|
| Blow-by | 22% | Lane open; a helper must leave his man |
| Contained | 53% | Dribble stalls, clock runs |
| Pull-up | 10% | Mid-range shot off the dribble |
| Stripped | 6% | Steal, likely fast break |
| Foul on the defender | 7% | Blocking foul |
| Charge | 2% | Offensive foul, turnover |

A defender who is closing out late, or has just been screened, gives up far more
blow-bys. The helper's choice (leave the corner shooter or not) is a Hoops IQ roll.

### 5.3 The pass

| Pass | Completed |
|---|---|
| Short (under 5 m) | 97% |
| Medium (5 to 10 m) | 93% |
| Long (over 10 m) | 85% |

A defender in the lane takes 8 points off, pressure on the passer 5, and each point of
Passing from 60 adds or takes 0.2. A pass that fails is deflected to a loose ball (50%),
intercepted (35%) or thrown away (15%). A basket within two seconds of the catch and no
more than one dribble credits an assist.

**Receiving a live pass (#218, 26 December 2026).** Show the target hands and reach over the
last quarter-second of flight, compressed to fit a short pass. The receiver reaches even if the
ball will be tipped or thrown away. The ball stays in flight until the actual catch. He gives
at the elbows and draws the ball in within the first tick, before turning. Seen from behind,
he sits over the planted foot and keeps the ball visible just outside the hip.
The full load takes 0.15 seconds. A new pass, dribble or
shot takes over immediately. The view reads the incoming direction and catch tick from the holder's
snapshot. Tracking the flight through contact keeps the hands on the same side when the
passer cuts across the lane (seed 4, tick 4098), including on a seek. The tap, inbound and alley-oop keep their own
timing. In the Red v Blue lab at seed 7, compare Stoden catching at tick 683 and passing at 686
with Wesrett catching at 1514 and beginning his corner shot at 1517.

**The alley-oop (added).** With a man cutting to the rim, or a runner on a break, and nobody waiting
there, the passer may throw it up at the hoop instead. Tall men and good finishers are thrown it most.
It goes over the defence but is harder to complete (−8), and the man who catches it is already on his
way up: he shoots on that tick, +8, and it can still be fouled or blocked. Target: 1 to 2 made a match.

### 5.4 The screen

A screener sets; the ball-handler's defender does one of four things, chosen by the
defence's plan and his Hoops IQ:

| Choice | Man, baseline | Gives up |
|---|---|---|
| Fights over | 50% | A step to the driver |
| Goes under | 20% | The open jump shot |
| Switches | 20% | A mismatch: a big on a guard, a guard on a big |
| Help comes early (hedge) | 10% | The pass to the screener rolling to the rim |

Going under a good shooter (Shooting 65 or more) is the mistake. A defender's Hoops IQ
moves up to 15 points from that choice to fighting over. A Zone does not chase over
screens: it holds its shape and gives up the shot from the top, so it makes no choice
here. A Press fights over 40%, hedges 40%, switches 10% and goes under 10%.

**Built, for Man.** A big man comes up to screen for the handler, once a set at most, and then rolls to
the rim. A switch lasts until the ball changes hands. The Zone and Press answers above are built with
the presets (§6.2): the `cover.zone` and `cover.press` columns of the tuning reference.

### 5.5 The post-up

Post against Interior defence.

| Outcome | Baseline |
|---|---|
| Shoots from short range, 6 points better than [§5.1](#51-the-shot) | 45% |
| Draws a second defender and passes out to the open man | 25% |
| Gives it back out; the possession resets | 10% |
| Is fouled | 12% |
| Loses the ball | 8% |

**Built.** Anyone with the ball between the rim and 5.5 m may post up, keener the better he matches up:
a guard left on a big man by a switch is posted. A better post man shoots more, and loses it less.

### 5.6 The rebound

A miss lands where the shot says it should: long shots miss long. Every player near the
landing gets a weight from Rebounding, distance, and whether he has inside position (a
defender between his man and the hoop has boxed out). One roll picks the winner. At
60 v 60 the offence wins 26%. Every position gets its share (the bands are in
[§12](#12-balance-targets)): the winner is a lean toward the best claim, not the best claim itself.

### 5.7 Steals, blocks and loose balls

- **Reach on the ball.** Wins it 6%, misses 79%, fouls 15%. Defenders reach rarely;
  Hoops IQ picks the moment.
- **Jump a passing lane.** Wins it 18%; otherwise his man is open.
- **Rim protection.** At the rim the man within 2 m who leaves the shooter the least chance contests the
  shot: the best rim protector, unless somebody else is all over him. Inside short range each point of his Interior defence from 60 takes 0.4 off the make.
- **Block.** A contested shot that is not fouled is blocked 12% of the time at the rim, 6% from short
  range and 1% beyond, moved by his Interior defence and height against the shooter's skill. The ball
  goes loose where it is knocked; the defence recovers 60%. It never reached the rim, so the shot
  clock runs on. The recovery counts as a rebound.
- **Loose ball.** Whoever can reach it first takes it. Within 0.2 s of each other it is
  one roll, weighted by Speed.

### 5.8 Fouls and free throws

Fouls come out of the contests above. They are not a separate dice roll over the top.

| Where | Foul |
|---|---|
| A contested shot at the rim | 18%; the shot still goes in a quarter of the time ("and one") |
| A contested jump shot | 2% |
| A drive | 7% on the defender, 2% a charge ([§5.2](#52-the-drive)) |
| A reach | 15% ([§5.7](#57-steals-blocks-and-loose-balls)) |
| A post-up | 12% ([§5.5](#55-the-post-up)) |
| A contested rebound | 5% |

**As built (M3).** The shot's foul is part of the shot's one roll, called at the release:
the clocks stop, the ball flies on, and the shot counts if it drops. A rebound's foul is
by the side that lost it, on the man who won it, and is called as he takes it. The penalty
starts with the 4th defensive foul itself. A charge goes on the man but not on his side's
count. A player shoots his own free throws; the defence has three men along the key, the
offence two, and the rest stand beyond the arc.

An offensive foul is a turnover and never free throws. These rates are sized to reach
the foul band in [§12](#12-balance-targets) at about thirty drives, twelve reaches and
eight post-ups a match, both sides together. That count was an estimate. Measured in M3 there are about fifty drives and three
reaches, and no post-ups yet, and the rates as written give 10.4 fouls and 9.1 free throws a match.

A free throw goes in at `50% + 0.4 × Shooting` (74% at 60). In the last minute of a game
within one score, Hoops IQ adjusts it (0.2 points for each point from 60).

### 5.9 The fast break

A steal or a long rebound with numbers (two on one, three on two) gives a rim attempt
with the contest reduced or gone. Who gets back is decided by the defence's plan and the
legs of the nearest two.

### 5.10 Playing the clock

Both sides know the time and the score. This is the default play until a coach's call
([§8](#8-coach-calls)) says otherwise.

- **Last shot.** With one possession left in a quarter the offence holds the ball and plays with five
  seconds to go. At the end of the match a side three or more behind does not wait.
- **A lead.** Ahead in the last 45 seconds, it runs the shot clock down before it plays. Once the shot
  clock outlasts the match it does not shoot.
- **Behind.** It brings the ball up faster and takes the first good shot; three or more behind in the
  last 30 seconds, it hunts a three.
- **Foul to stop the clock.** Up to eight behind, with too little time to get the ball back by
  waiting, the man on the ball fouls. He does not if it would be his last.

**Overtime (built).** Level after four quarters, they play 1:00 periods until one ends with a side ahead.
The side that opened Q1 opens the first. Team fouls carry over from the second half.

## 6. Tactics

**Practice** ([#290](https://github.com/ch-leon/big-coach-basketball/issues/290)) makes a side a little better at the offence, defence and set plays it
works on through the weeks. The rules and what it is worth are in [weekly practice](basketball-practice.md).

### 6.1 Offence

| Preset | What changes | Costs |
|---|---|---|
| **Inside** | Post-ups and drives; more shots at the rim; more fouls drawn | Slow; needs size and strength |
| **Balanced** | The reference | |
| **Perimeter** | Drive and pass out; more threes | Lives and dies by shooting |
| **Run and gun** | Pushes after every rebound; shoots early in the clock | Legs; more turnovers |
| **Motion** | More passes, cuts and screens before a shot; better looks | Uses the clock; needs Handling and Hoops IQ |

Each preset is a set of named knobs: seconds before the first look, the weight on rim,
mid-range and three, passes wanted before a shot, how many crash the offensive glass,
and how hard to push in transition.

### 6.2 Defence

| Preset | What changes | Costs |
|---|---|---|
| **Man** | Each defender has a man; no weak spot on the floor | Beaten by movement: screens and cuts |
| **Zone** | Packs the key; fewer shots at the rim; saves legs | Gives up threes and offensive rebounds |
| **Press** | Picks up full court; more steals; faster game | Legs; easy baskets when it is beaten |

**Counters (starting matrix).** A plus means the offence gains.

| | Man | Zone | Press |
|---|---|---|---|
| Inside | 0 | − | 0 |
| Perimeter | 0 | + | 0 |
| Run and gun | 0 | + | + |
| Motion | + | + | − |

The acceptance test is the one already used for rugby league's counters: a counter is
worth a 4 to 6 point swing in win share against the same match without it, and no plan
averages above 53% across a round-robin of all fifteen.

**Fit.** A squad built for a plan gets more from it, as now: shooters for Perimeter,
size for Inside, handlers and legs for Run and gun and Press.

**As built (M4).** A plan is a column of knobs (`offence.*` and `cover.*` in the
[tuning reference](basketball-tuning.md)), read by the contests that already exist; Balanced and Man
are the neutral columns, so a match without plans plays exactly as before. In a Zone the four men off
the ball drift from their own man towards five places round the key (`zoneSpots`). A Press picks up
the ball the length of the floor and sends a second man at it. A side's plan is set on its team sheet
and in a lab address: `home=red.inside.zone`.

**What makes the counters (24 December 2026, [#91](https://github.com/ch-leon/big-coach-basketball/issues/91)).**

- **Zone** keeps sides off the rim (34% of their shots against 37% for Man) and smothers what they get
  there. It gives up the early shot, before it has set, and loses the odd cutter. Motion finds the gaps in it.
- **Press** wears its own men out: running on defence costs them twice the legs. It gives up the early shot and jumps
  the cutter. It is run past less often than it was (12% of trips, not 27%), so fast breaks make 15 to
  18% of the points against it, inside the [§12](#12-balance-targets) band. They were 19 to 21%.

Share of games won by the side with the attack, 60 v 60, 2,500 matches a cell with the luck of the shots
taken out ([how](basketball-tuning.md#shot-luck-out)), ±0.8. The away side defends with the column's
plan, and the other end of the floor is Balanced against Man. Measured again with the changes of
[#92](https://github.com/ch-leon/big-coach-basketball/issues/92), which let a good shooter have the ball more
(Run and gun against Man and Press are from 7,500 matches, ±0.45):

| | Man | Zone | Press | Average |
|---|---|---|---|---|
| Inside | 50.5% | 45.1% | 49.4% | 48.3% |
| Balanced | 50.4% | 51.7% | 47.2% | 49.8% |
| Perimeter | 49.3% | 55.2% | 48.0% | 50.8% |
| Run and gun | 49.7% | 54.3% | 52.7% | 52.2% |
| Motion | 51.9% | 57.2% | 47.3% | 52.1% |
| Average | 50.4% | 52.7% | 48.9% | |

| Counter | Wanted | Swing against the same plan v Man, ±1.1 |
|---|---|---|
| Inside v Zone | − | -5.4 |
| Perimeter v Zone | + | +5.9 |
| Run and gun v Zone | + | +4.6 |
| Run and gun v Press | + | +3.0 (±0.6) |
| Motion v Zone | + | +5.3 |
| Motion v Press | − | -4.6 |
| Motion v Man, against Balanced v Man | + | +1.5 |

**The acceptance test is met but for two counters.** Five of the seven are worth 4 to 6 points and no plan
averages above 53%. Run and gun against a Press is worth about 3 since #92, a point short; it has room under the cap to be
put back. Motion against Man is worth about 2. It cannot reach 4
under the cap: 54% there, at least 4 more against a Zone and at most 6 fewer against a Press average
53.3%. The cap wins.

**Fit, measured.** A lab squad built for a plan (`red.forgun`) trades 20 points of what the plan does not need
for 20 of what it does, so it is no better a squad. Two rules carry the fit that the contests did not
already give: quick men get away early when a side runs (`run`), and strong men make a packed key harder
to score in (`size`). Against Balanced and Man, 2,000 matches a row, shot luck out, ±1.3 on each gain (`fit.json`; played
just before the last small change to the Zone, 1 point of make % on `inside` and 2 on `flat`):

| Built for | Trades | Gain from its plan over Balanced and Man | An ordinary squad's gain |
|---|---|---|---|
| Inside | Shooting for Strength | +1.5 | -0.8 |
| Perimeter | Strength for Shooting | +2.8 | +0.5 |
| Run and gun | Strength and Hoops IQ for Speed and Handling | +3.0 | +0.3 |
| Motion | Strength and Shooting for Handling and Hoops IQ | +4.6 | +1.1 |
| Zone | Speed for Strength | +1.2 | -2.1 |
| Press | Strength and Shooting for Speed and Stamina | +4.4 | +1.2 |

So the right plan is worth about 2 to 3.5 points more to a squad built for it than to an ordinary one. Each row
alone is only one to two standard errors from nothing (±1.8); that all six agree is the evidence. (Measured for #91, before #92.)

**Who guards whom, as built** ([#112](https://github.com/ch-leon/big-coach-basketball/issues/112)). A man guards the man in
his own position until his coach says otherwise: on Matchday ▸ Game plan, for the next match only, or in a timeout. It goes
by position, so it holds when a substitute comes on, and two men who switch on a screen still switch. In a Zone, a man told to take
somebody has that man's place in it.

- The stopper's own Speed, Hoops IQ, Strength and height count in the contests that were there already: drives, steals, passes, posts.
- On top of that a better defender moved on to a star takes something off his contested shots, whoever gets a hand up, and a worse one adds to them
  (`matchup.bite`). It counts in full on a man about 9 points better on his card than his own five, and in step below that, so there is little to win by moving men between ordinary players. It stops while he has been switched off his man on a screen.
- A coach may keep *two men on* one of theirs all match. It is half as strong as the live call *Double him*, and somebody is open.
- The rival's coach answers at each break and timeout: once a man has 5 points in the half, he puts on him whoever stops him best, if that is worth more than what it gives away on the man he leaves. At a break with nobody hot his men go back to where they started; a timeout alone never takes a stopper off.

Measured with `src/match/hoops/balance/matchups.json`, 4,000 or 8,000 matches a side. Home wins, shot luck out:

| The hosts' choice | Their point guard is | Every man his own | With the choice | Worth |
|---|---|---|---|---|
| Best stopper on him (a small forward 20 better than the man he replaced) | a star, 20 better | 48.3 | 51.6 | +3.3 ± 0.6 |
| Two men on him all match | a star, 20 better | 48.3 | 50.2 | +1.9 ± 0.7 |
| A weak centre on him (20 worse) | a star, 20 better | 37.3 | 33.3 | -4.0 ± 0.8 |
| Two men on him all match | ordinary, even sides | 50.2 | 50.8 | +0.6 ± 0.8, nothing |
| Best stopper on him (10 better) | a good player, 10 better | 48.6 | 49.2 | +0.6 ± 0.6 |

So it is a choice for the night a real star comes to town. Between ordinary players, as in most of a new career, it is too small to tell
from luck. With both coaches making calls (the row of that name in `balance/calls.json`, with set plays on), the hosts win 49.6 ± 0.6, 48.6% of matches are close and 6.4% go to overtime.
In 360 matches between the clubs of new careers the rival's coach moved somebody in 143, about four in ten.

With no choice made by either coach every seed plays as it did.

### 6.3 Rotation

Three presets, as now, renamed from off, standard and heavy: **Tight** (starters play
most of the match), **Standard**, **Deep**. The rotation also subs on its own for:

- **Legs.** Off below 45%, back on above 75%.
- **Foul trouble.** Two fouls in the first half sits a player until the break. One
  short of fouling out sits him until the last quarter.
- **A blowout.** The bench finishes it.

The coach can change the plan and the five at each quarter break, at half-time and in a
timeout.

**As built (M3).** A preset is how long a starter plays before a planned rest and the least he
rests: 4:00 and 0:30 for Tight, 2:10 and 0:55 for Standard, 1:20 and 1:10 for Deep. That is for up to about 42 Stamina. A fitter man stays on longer: 2:33 at 60 on Standard, 2:59 at 80 ([#92](https://github.com/ch-leon/big-coach-basketball/issues/92)). A side makes at
most two planned changes on one whistle. A blowout is 13 or more with a minute left, and both benches
finish it; in any closer last minute the starters come back. One foul short of out, a player plays it
safe: he fouls a shot, a drive or on a reach 40% less often. The man coming off runs to the scorer's table, the new man takes his
place there, and play waits for him. No change uses a dice roll. If a side ever has fewer than
five men who have not fouled out, a man who has plays on.

**A minutes plan, as built** ([#94](https://github.com/ch-leon/big-coach-basketball/issues/94)). A sheet may carry `minutes`,
seconds for each of its ten men: a starter and the man behind him share the match between them. It takes the place of
the preset. At a whistle a place changes hands when the bench man is far enough behind his share so far, or ahead; the
starter begins the match and is due to finish it, but a bench man still owed minutes gets them, even in a close last minute. Tired legs, foul trouble, fouling out, an injury and a blowout still come first. A rotation the
coach names at a break ends the plan. With no minutes set every seed plays as it did. The plan covers the
four quarters: overtime belongs to the starters, and nobody goes in for the plan then.

Measured over 400 even matches (`balance/minutes.json`), a man who does not foul out or get hurt averages within 29 seconds of
his minutes when the starter is asked for 2:00 to 7:00. Past that the rules above decide: a man asked for all 8:00
plays about 6:50, because his legs, his fouls and settled games take him off, and a starter asked for 0:30 plays about 1:55,
because he starts, he is due to finish, and the man behind him tires.

## 7. Set plays

Bought and taken as now: up to three into a match, from the attack coach.

| Family | Examples |
|---|---|
| Pick and roll | High screen and roll; screen and pop for the shooting big |
| Isolation | Clear a side for one player |
| Post-up | Entry pass to the block; pass out against a double |
| Off the ball | A shooter runs off two screens to the corner |

A play starts from one of four places: a half-court set, out of a timeout, a sideline
inbound, a baseline inbound. Each is a short script of named steps with roles. It is
shown on court, and it visibly works or breaks down.

**Built** ([#123](https://github.com/ch-leon/big-coach-basketball/issues/123)): six plays, run from a half-court set, and from a
sideline inbound once the ball has come up. They were tried in the lab first, and from 25 December 2026 clubs run them.

- **Your club** takes up to three into a match, picked on Matchday ▸ Game plan. It knows all six. A club that has not picked
  takes Up High, Feed the Big Fella and Special Delivery.
- **Each rival** has two or three of its own, the same all season, to go with how it plays (`words/styles.ts`).
- **From a timeout** the coach may pick one for his side's next trip that comes to a set. A coach the match plays for picks
  the one in his book that suits the five he has out there best.
- **Still to come:** plays bought from the attack coach
  ([#116](https://github.com/ch-leon/big-coach-basketball/issues/116)), and a baseline inbound under the hoop you attack, which the match does not have.

| Play | Family | What happens | It breaks down when |
|---|---|---|---|
| **Up High** | Pick and roll | A big man screens up top and rolls. The handler drives, shoots if his man goes under, or finds the roller if two come at him | The drive is cut off |
| **Pop Shop** | Pick and roll | The big man who can shoot screens, then steps out for a three | His man stays with him |
| **Elbow Room** | Isolation | Four men clear out and the best driver goes at his man | He is cut off |
| **Feed the Big Fella** | Post-up | Into the wing, then to the big man with his defender sealed behind him. Doubled, he passes out | He cannot seal, or gives it back |
| **Traffic Jam** | Off the ball | The best shooter runs off two screens to the far corner | His man gets through both |
| **Special Delivery** | Off the ball | A back screen, and a lob thrown up at the rim | His man is not caught on the screen |

- **Who.** The play picks its own man: the best at what it asks for among the places it may go to.
- **Does it suit you.** A play works more often for a side that has the man for it, and less for one built for something else: the best
  at what it asks for, against how good the five are on average (`play.suit`). Up High goes by the point guard's drive. The Game plan
  says so on each play: *Suits your five*, *Will do* or *Not your five*.
- **How often.** A side with three plays calls one on 35% of the trips that come to a set (65% off a sideline inbound), a third
  as often for each play. None is started late in the clock, or by a side holding the ball or chasing the game.
- **The defence learns.** Each time it has seen a play that match, the play works a little less.
- **On court.** The play's name goes up over the man it is for, and the men's routes are chalked on the floor, gold once it has
  made its chance. The commentary says when it worked and when it did not.
- **When it breaks down** the five play on with what is left on the shot clock.

**Balance.** Share of games won by the side with the play in its book, 60 v 60, 1,200 matches a row, shot luck
out, ±1.1 a row, so ±1.6 on a difference (`src/match/hoops/balance/plays.json`, 25 December 2026, no home crowd on either side).

| Squad | Play | Wins | Against the same squad with none |
|---|---|---|---|
| Ordinary (51.4% with none) | Up High | 51.2% | -0.2 |
| | Pop Shop | 51.4% | 0.0 |
| | Elbow Room | 51.5% | 0.0 |
| | Feed the Big Fella | 52.0% | +0.6 |
| | Traffic Jam | 52.2% | +0.8 |
| | Special Delivery | 51.2% | -0.2 |
| | Up High, Feed the Big Fella and Special Delivery | 56.2% | +4.7 |
| | The same three, on both sides | 50.4% | -1.1 |
| Quick handlers (47.6% with none) | Elbow Room | 50.2% | +2.6 |
| | Feed the Big Fella | 46.6% | -1.0 |
| Shooters (51.8% with none) | Traffic Jam | 53.9% | +2.1 |
| | Feed the Big Fella | 52.0% | +0.2 |
| Strong men (50.0% with none) | Feed the Big Fella | 55.0% | +5.0 |
| | Traffic Jam | 48.7% | -1.3 |

- **One play is a small thing** for an ordinary squad: none of the six rows is clear of luck. A side with only one runs it about 3 times a match.
- **It pays to pick for your squad.** The play that suits a squad beat the one that does not by 2 to 6 points in all three pairs. Only the
  strong men's pair and the quick handlers' are clear of luck on their own; that a wrong play costs you anything is not.
- **Each play makes a good shot.** Points a trip, 500 matches a play: 1.12 to 1.24 when it is run, about 1.05 on that side's other trips.
- **Three plays** together are worth 4.7 points against a side with none. An earlier run, before the last change to the numbers, gave 2.4. Every club has a book, so this is not an edge over the league.
- **Alley-oops** are 2.25 a match when both sides run Special Delivery, over the band of 1 to 2 in [§12](#12-balance-targets).
  Over the whole league, where only some clubs run it, they are 1.84.

## 8. Coach calls

The **timeout** is the main call. It stops the clock, lets the coach change the plan
and the five, and lets him call a set play for the next possession. This spec assumes it
also gives every player on court a little of his legs back; that is open decision O6. It also ends the other side's run ([§10](#10-how-it-is-shown)).

Live calls. Each can be made twice a half, and one is active at a time:

| Call | Effect |
|---|---|
| Go inside | Next possession looks for a rim or post shot |
| Let it fly | Next possession hunts a three |
| Push the pace | Next three possessions run |
| Press now | Next two defensive possessions press |
| Double him | Two defenders on a chosen opponent for three possessions |
| Clear out | Isolation for a chosen player |
| Hold for the last shot | End of a quarter: shoot with the clock nearly gone |
| Foul to stop the clock | Trailing late: foul their worst free-throw shooter |

The rival coach uses the same calls with the same limits.

**As built, in the match** ([#97](https://github.com/ch-leon/big-coach-basketball/issues/97), `calls.ts`, `phases/timeout.ts`):

- A sheet's `calls` says what its coach may do each half: timeouts, live calls altogether, and of any one kind. A sheet
  without it makes none, and a match in which nobody calls is the match it always was.
- A call is an input on a tick, kept in a list. The same seed, sheets and calls play the same match.
- **A timeout** is asked for and comes as soon as play allows: for the side with the ball while it is in hand and nothing is
  on, for either side on a dead ball. Both clocks stop for 7 seconds of watching. The ten on the floor get 3 legs back,
  the other side's run is over, and a new plan and five take effect. The ball goes in from the side; in the last 24
  seconds it comes up the floor. Two a half, and one more in each overtime. The five play in the
  places they were picked for, so men already out there can change places. They stay for the rest of the quarter: tired legs, a man hurt, foul trouble and a blowout still come first.
- **A live call** is for the trip going on if there is still something to change in it, else for the next one. *Go inside*, *Let it fly*, *Clear out*
  and *Hold* last one trip, *Push the pace* and *Double him* three, *Press now* two, and *Foul* one of theirs. The next waits until it is done.
  A call ends early when the man it is about goes off. *Hold* and *Foul* cannot be made at a quarter break, and do not carry into the next quarter.
- *Double him* sends the nearest other defender at the man while he holds the ball, so somebody is open.
- *Clear out* gets the ball to the man, stands the others wide and leaves the help at home. While *Go inside*, *Let it fly* or *Clear out* is on, his side starts no set play; one he has asked for waits for the next trip.
- *Foul* goes for whoever has the ball, or for their worst shooter from the line once a foul sends him there.
- **The rival coach** (`calls.auto`) goes by rules, with no dice, each time the ball changes hands: a timeout after 8 points without reply,
  or behind by 3 or less with his ball late on; a foul, a hold or a chase when the clock says so; a second man on whoever has 9 in the half.

What a call is worth to an even side that makes it at every chance, far more than the limits allow
(`balance/calls.json`, 1,200 matches each, ± 1.1): *Push the pace* 53.8% of matches won, *Let it fly* 52.6, *Double him* 51.5,
*Go inside* 51.1, *Press now* 50.9, *Foul* 50.7, *Clear out* 49.5, *Hold* 48.8. So none wins matches by itself; the right moment is what counts.

With both coaches calling, 4,000 even matches keep every band of [§12](#12-balance-targets): 47.3% end within 5 points, 6.9% go to overtime (since set plays and matchups, 48.6% and 6.4%). The rival's
coach fouls only in the last 20 seconds; from a minute out it stretched the scores, and 42.5% ended close.

**As built, for the coach** (`view/callSheet.ts`):

- One button is always on screen, and says how many calls are left, or which is on. It opens a card with
  the timeout and the eight calls, what each does and, when it cannot be made, why. The match waits while the card is open.
- **On the court in a club match** (`src/ui/matchPanel.ts`, [#291](https://github.com/ch-leon/big-coach-basketball/issues/291)) there is no panel. The court fills
  the screen, with the score top left and the commentary in a line under it. *Coach*, bottom left, is this button. Pause, one speed button (×1, ×2, ×4, ×8
  and round again) and *Skip* are bottom right. Skip takes two taps, goes to the result this once, and leaves how you watch as it was.
- **The plan is set when play has stopped:** on the scouting card before the tip, at each quarter break, and in a timeout. At a break a sheet shows your
  five with their fouls and legs, the offence and the defence, and Play on. A tap on either shows every choice and what it does. A Full match stops at
  the breaks too, as Highlights do. Result only never stops.
- **Pause** opens sound, slow motion, how to watch, and Save and exit. The first three are in Settings as well. The match waits while any of these is open and goes on as it was.
- *Double him* and *Clear out* then ask which man. *Timeout* shows the plan and a list for each position, with every man's legs and fouls.
- At the timeout whistle [your five gather round the board](basketball-art.md#timeout-huddle).
  They show the changes the match accepted. Backing out of the card costs nothing.
  On the other side’s timeout you still see your own bench. Calls, assignments and
  Play remain available immediately. There is nothing extra to dismiss.
- The scoreboard has a mark by a side's name for each timeout it has left.
- **Highlights** stop at each quarter break, and once a half when the other side has scored 8 without reply. The button is there between stops
  too. After a call the rest of the match is a new one, so the reel is cut again from there, the call's own trips first.
  Keep the usual two changes of possession. If the other team receives first, stay through
  the first trip the live call actually affects, on offence or defence. A timeout can take
  several changes of possession to arrive. Include the huddle and the trip coming out of
  it. A later plan change, another call or switching from Full to Highlights keeps the
  pending result in view. The reel uses the
  match's own count of trips left, including when the call expires. The clip includes the next
  1.6 seconds of play, or stops at full time, so the result and scorer can be seen. A decision
  shows the score at its actual tick even at ×4. Resuming from there or a paused seek holds
  that picture until the match advances. In Red v Blue choose Let it fly at 2466 on seed 3
  and watch Ashley make the three at 2832. With Blue receiving first, try the same call at
  8732 on seed 19 for Molford’s make at 9117, or at 7971 on seed 18 for the miss and
  Fenmore’s rebound at 8417. Seed 53 shows 14–18 at the break at 5826.
- **Return to a club match** after Save and exit or a closed tab. If you made a call
  or changed the plan, Highlights plays the rest of that passage from the saved tick.
  Setting the plan at a break does not answer it: Play on or a call does, so you come back to the same sheet. A break you answered stays answered. A later break still waits for you, even if
  the previous change came just before it. Pressing Play on dismisses that break
  even if you leave before the next tick. At the tip the scout card still comes first.
- In the lab you coach the home side. A Flag code and the address carry its calls, so they open on the same match.
- **In the club** the Coach's Office sets what both coaches get each half (`OFFICE_CALLS`): 2 calls and 1 timeout without one, then 4, 6 and 8 calls
  and 2 timeouts at levels 1 to 3. The rival's coach always calls for himself. Yours never does, so a match skipped or never watched has only the calls you made.
- The resume record keeps the calls. A club match opens in Highlights ([#100](https://github.com/ch-leon/big-coach-basketball/issues/100)), and Result only takes two taps there, since the match counts.

## 9. Fatigue

The two tanks carry over: **legs** for the match and **gas** for sprints.

- **Drains:** running, guarding the ball, pressing, posting up, crashing the glass.
- **Comes back:** on the bench, a little at each quarter break and (O6) each timeout,
  more at half-time.
- **Tired means:** slower, fewer points on every shot with threes hit hardest, weaker
  defence, more reaching fouls.

The week's fatigue from the club game feeds the starting legs exactly as it does now.

**As built (M3).** Nothing is lost above 85 legs. Below that every effect grows in a straight line to
its full size at none: 20% of top speed, 7 points at the rim, 12 on any other two, 18 on a three, 20
points of Perimeter defence, two fifths of what a contest takes off a shot, and more reaches with more
of them fouls. Low gas slows a man for the moment only. Each point of Stamina under 60 costs 1% more
legs. A quarter break gives back 4, half-time 10. Running costs a Press twice the legs on defence and a
Zone 0.85 (M4). Posting up and timeouts are still to join. The scoreboard has a bar for each man on the floor: green, yellow once the rotation
would keep him resting, orange once it wants him off.

## 10. How it is shown

- **View.** Isometric, on the rugby match's own 2:1 grid: home attacks down-right, away
  up-left. Everything on court goes through one projection.
- **Camera.** Frame the half in play between the scoreboard and commentary. On a break, follow the ball and nearest
  chasing defender, leaving space for the pass ahead. The [camera rules](basketball-art.md#camera) give the ball priority when the pack stretches out.
- **Off the ball.** A free player can ask for the pass, a defender can point out the roller
  and a teammate can acknowledge a recorded assist. [The gestures](basketball-art.md#off-ball-signals)
  follow the existing assignments and leave every decision and clock alone.
- **Ball-handler ring**, as now. It turns in the last three seconds of the shot clock.
- **The shot** draws its arc. At the ring a make goes through the net and a miss
  bounces clear. A shooting foul can accompany either. A bank would need its
  own backboard contact in the flight.
- **Pop-ups** for the notable outcomes. A three, a dunk, a block, an and-one, a foul-out and
  a shot-clock violation get a big word with the player's name under it; a steal, a two and the
  other calls get a tag over the player
  ([the words over the court](basketball-art.md#the-words-over-the-court-calloutsts)). A trait's
  name goes under it when a trait fired.
- **Big moments** use the three impact tiers the match already has. Slow motion and
  the close-up: a shot at the buzzer, a go-ahead basket in the last minute. A short
  freeze and shake: a dunk, a block, a steal. The pop-up alone: everything else.
- **Runs.** An 8–0 run gets a banner. Offering the trailing coach a timeout comes with
  timeouts (M5).
- **Banners.** A run, a man one foul from fouling out, a man's tenth, twentieth or
  thirtieth point, and a one-score game in the last 30 seconds. One at a time, in a
  corner of the court ([basketball-art.md](basketball-art.md#banners-bannersts)).
- **Scoreboard:** score, quarter, game clock, shot clock, team fouls, timeouts left.
- **Foul trouble and legs** show on the bench strip, where substitutions are made.

- **How much of it.** Full match, Highlights (about 90 seconds of its best moments, and a close finish whole) or
  Result only: the same match whichever is chosen. How the moments are picked is in
  [basketball-art.md](basketball-art.md#highlights).

The lab's art (players, ball, court, hoops, crowd and their animations), brought forward
from M9, is described in [basketball-art.md](basketball-art.md), and so is its sound.

### The scout report

**Club starters · implemented 28 December 2026 · [#226](https://github.com/ch-leon/big-coach-basketball/issues/226).**
At a fresh Full match or Highlights tip, the scout card introduces your five in about three
seconds. **Their five** switches to the opposing starters and **Our five** switches back.
**Tip off** starts play immediately. **View court** puts the card away with the match still
paused. The report scrolls below the five, with both buttons always in reach. The first match
uses this same card and Mick still waits for the first coaching stop.

Use the opening snapshot's occupied places and the match sheet for the two clubs. A replacement
or volunteer gets the place, position and shirt actually on the floor. The lineup change
appears under the five and in News so a toast cannot cover the players. Only a player whose ID
matches that side's recorded captain gets **CAP**. The switch and reduced motion show the
settled poses. Result only and returning to the fixture skip the introduction. At tick zero the
scout report itself still comes back, even when the saved match has no calls or plan changes.

**Which match it is · 31 December 2026 · [#301](https://github.com/ch-leon/big-coach-basketball/issues/301).**
The card names the match (`match/club/occasion.ts`). A round, a semi final or a trial has two short lines beside
the club's name: the week, and the competition with its round. A Grand Final, the Open Cup final and every
Champions Series game have a gold strip across the top instead. The words are the fixture's own, as on the calendar.
The return marker is part of the handoff to the scene, with no new field in a save.

Before the tip the lab shows a card about the other side, from the two team sheets alone
(`insight/scout.ts`, `view/scoutCard.ts`; [#40](https://github.com/ch-leon/big-coach-basketball/issues/40)).
The home side is the coach's. *Tip off* or *Skip* puts it away. It says only what played
matches bear out. `insight/scoutCheck.ts` measures that; run it again when the match's
numbers change.

Measured on 8,400 matches on each of two engines, both newer than `main`: three runs of 2,800,
seeds 80001, 200001 and 300001 on, between even sides whose men's stats lie within 15 of the
rating. *Believable* is `claude/hoops-believable` at `f8c0c104`. *Combined* is a local trial
merge that is not a branch here: that work with the choices and reasons work, plus alley-oops,
overtime and screens. ± is one standard error. A claim stays only if it is at least four of them
from nothing on both.

| It says | Compared with | Believable | Combined |
| --- | --- | --- | --- |
| Who scores most: the point guard | Points over his other four's average | 3.98 ± 0.03 | 2.06 ± 0.03 |
| Who else to stay close to: best Shooting of the other guards and forwards | Points over the other two | 0.55 ± 0.03 | 0.49 ± 0.03 |
| The biggest height gap between opposite numbers, from 6 cm | Points over his man | 0.22 ± 0.05 | 0.25 ± 0.05 |
| … | Rebounds over his man | 0.11 ± 0.02 | 0.11 ± 0.02 |
| Ahead in Speed by 6 or more | Drives past their man, % | 1.36 ± 0.24 | 1.29 ± 0.28 |
| Ahead in Strength inside by 6 or more | Rebounds by the front three | 0.30 ± 0.06 | 0.25 ± 0.06 |

- **All but the first are small**, and the card's words say so. The point guard is top of his
  five, or level, in 58% of matches on Believable and 41% on Combined.
- **The lab's own sides** differ by only 5 a stat. There (2,800 matches, seeds 200001 on) the
  second man scored 0.14 ± 0.05 and 0.18 ± 0.05 more than the others, and the taller man 0.20 and
  0.35 ± 0.09 more than his. A side is hardly ever 6 ahead in an area, so the card mostly says
  there is little in it.
- **Dropped.** Ahead in Shooting: 0.55 ± 0.31 and 0.71 ± 0.33 more jump shots made, %. Ahead in
  Handling: 0.14 ± 0.05 and 0.13 ± 0.04 turnovers saved, one in seven matches, and less than
  nothing in one run on each. A man who shoots 30 better than the point guard as top scorer: at
  stats within 25 (1,400 matches) he scored 1.71 ± 0.19 and 0.17 ± 0.18 fewer. Different words
  for tall guards and tall big men: forwards did not show it. Hoops IQ, and the deeper bench.
- **Uneven sides** (70 against 50) show every area plainly, Shooting and Handling too, but there
  one side is better at everything.
- Run the check again when the match's numbers change, and drop what they no longer bear out.

**The readability risk.** Ten bodies share half a court on a phone. Slice M1 exists to
answer this before anything else is built. If it does not read, the fallbacks are a
court drawn larger than scale, and wider spacing in the offence's shapes.

### Signature dunks

**28 December 2026 · #213, #223, #232.** The permanent drawing key with `/dunk-v1`
selects one of eight preferences. A missing key gives a tomahawk. Use roster identity
through substitutions. In a real game choose from the attempt, before its outcome.
A layup or a block at release stays out of the rotation. Avoid both the two most recent
attempts and the two most recent makes. The reel and All-Star contest can name a move.

A specialist can flip, spin or go through the legs on an open attempt or a break with
a trailing contest. Allow one eligible tick hash in six for a flip, one in three for
the others. Halve those rates with the trailing contest. Leave room between tricks.
The player's ordinary alternative is a reverse for the flip, hammer for the spin and
windmill for through the legs. A lob normally uses the hammer, windmill, tomahawk or
star jump. If the last two attempts and last two makes rule out all four, use a reverse.
The call, camera and [player art](basketball-art.md#dunks-and-alley-oops-show) use the same
choice. No extra match draw, save field or reward.

Across Red v Blue seeds 1–100 the same 823 made dunks include 18 tricks, down from 39,
and three flips, down from seven. All eight styles occur. The first choice appears on
259 makes, down from 363. Another 118 use the specialist's named ordinary alternative.
Across 1,350 attempts there are 27 tricks and no repeat of either of the previous two
finishes. Check the trade between recognising a favourite and seeing less repetition
at normal size on a handset.

## 11. Traits

Levels I, II and III keep their ×1.0, ×1.6 and ×2.2. A trait adds its points only in its
situation and always shows its name.

| Trait | Fires when |
|---|---|
| **Marksman** | An open catch-and-shoot three |
| **Dancing Feet** | One on one off the dribble: more blow-bys (kept) |
| **Wrecking Ball** | Finishing at the rim through a contest (kept) |
| **Playmaker** | The pass that finds the open man; fewer bad passes (kept) |
| **Low Block Bully** | Post-ups |
| **Board Hog** | Any rebound |
| **Big Moment** | Shots in the last minute of a game within two scores |
| **Spark Plug** | The first minutes after coming off the bench |
| **Jets** | Transition, both ways; a bigger sprint tank (kept) |
| **Brick Wall** | Contests at the rim; more blocks (kept) |
| **Shadow** | On the ball: fewer blow-bys |
| **Last Line** | Getting back on a fast break (kept) |
| **Pickpocket** | Reaching on the ball (kept) |
| **Poacher** | Jumping passing lanes (kept) |
| **Hothead** | Fouls more; plays harder when behind (kept) |
| **Razzle Dazzle** | After two makes in a row, takes harder shots: hits more, or misses badly (kept) |
| **Gambler** | Goes for steals and blocks; gets beaten when he misses (kept) |

Eleven keep the name and id they have in rugby league, with a basketball meaning. Six
are new. Each starts at 10 points on its own contest at level I; M6 sets each one and
records it in the tuning reference.

Five more do not act in a match and carry over unchanged: Workhorse, Young Gun, Veteran,
Club Legend, Injury Prone.

## 12. Balance targets

For 60 v 60, Balanced against Man, a full match of four 2:00 quarters. Starting bands.
The rates come from the real game. The counts, and the two bands about how close a match
is, are scaled to 29 possessions a side: fewer possessions mean smaller margins and more
ties. They move with O1.

| Measure | Band |
|---|---|
| Possessions, each side | 26–32 |
| Points, each side | 26–36 |
| Shots at the rim / short and mid-range / three, share of attempts | 30–40% / 20–30% / 30–40% |
| Field goals made | 43–49% |
| Threes made | 32–38% |
| Free throws made | 68–78% |
| Free throws attempted, both sides | 7–12 |
| Turnovers, share of possessions | 12–16% |
| Offensive rebounds, share of misses | 22–30% |
| Made shots that were assisted | 50–65% |
| Steals / blocks, both sides | 4–7 / 2–4 |
| Alley-oops made, both sides | 1–2 |
| Share of a side's rebounds, PG / SG / SF / PF / C | 5–12 / 6–14 / 13–22 / 20–30 / 30–45% |
| Fouls, both sides | 9–14 |
| A player fouls out | Fewer than 0.15 a match |
| Points from fast breaks | 10–18% |
| Final margin of 5 or fewer, even sides | 45–55% of matches |
| Overtime, even sides | 4–7% of matches |
| Stronger side wins at a 20-point rating gap, of games not level | 70–75% |
| Starters' share of the minutes, Tight / Standard / Deep | 76–82% / 70–76% / 55–62% |
| Starters' legs at full time, Tight / Standard / Deep | 63–73% / 70–80% / 82–92% |
| A side that starts on 30 legs, against its equal on 100 | Field goals 3–6 points lower; loses by 2–5 on average |

M3 added the last three rows: there was no fatigue band before it. They were drawn around what it
measured, so they guard against a later change; whether the size is right is for Leon to say in the lab.

The balance harness measures these. Its sweep, statistics and run loop are reused; the
scenarios, measures, report and bands are new, in their own module.

## 13. Contract with the club shell

What the headless runner takes and returns. Stage 1 must produce it; Stage 2 wires it in.

- **Team sheet:** club id, name, two colours; five starters and up to five on the
  bench, each with name, position, the six stats, height, traits, injury risk and
  starting legs; rotation; offence and defence presets; up to three set plays; how sharp practice has made each of them
  ([weekly practice](basketball-practice.md)); captain.
- **Options:** seed, injury rate, length (periods and minutes), the coach's calls and
  plan changes, the rival coach, the difficulty edge. No weather: the game is indoors.
- **Result:**
  - both scores, and the score by period;
  - the event log;
  - team totals: possessions; field goals, threes and free throws made and attempted;
    attempts and makes by zone (rim, short, mid-range, three); points from fast breaks;
    offensive and defensive rebounds, assists, steals, blocks, turnovers, fouls;
  - a **box score**, one line a player: minutes, points, shots, rebounds, assists,
    steals, blocks, turnovers, fouls;
  - the momentum timeline, injuries, who played off the bench, calls made.
- **Events:** tip-off, period start and end, half-time, full time, overtime; made two,
  made three, dunk, miss, free throw made or missed, and one; block, steal, turnover;
  foul, foul-out; timeout, substitution; scoring run; set play; coach call; injury.
  Every shot carries its zone, where it was taken from (`at`) and whether it came on a fast break.
  The shot chart is drawn from them ([basketball-season-stats.md](basketball-season-stats.md) §5).
- **Player of the match:** the highest game score on the winning side, where game score
  is points + rebounds + assists + 2 × steals + 2 × blocks − turnovers. In a drawn match it
  is the highest on either side. Level on game score: more points, then fewer missed shots
  from the floor, then the order of the team sheets, home first. The lab's full-time card
  shows it; blocks count once the match has them.
- **Career tallies:** games, points, rebounds, assists, steals, blocks.
- **Experience:** from points, assists, rebounds and player of the match.
- **Deterministic:** a match is its seed, sheets, calls and plans.
- **Injuries, as built** ([#93](https://github.com/ch-leon/big-coach-basketball/issues/93)). A man's sheet may carry
  `injury`, his chance of being hurt if he plays the whole match; what he really runs is that times his share of it.
  It is settled before the tip from its own stream of rolls, so with no chance set every seed plays as it did, and one
  man's luck never moves another's. Hurt, he limps (`hurt.pace`) until his side or the other has the ball under control
  with nothing on. Then play stops, he is replaced, and he does not come back.
  The side with the ball puts it in from the side as after a foul, with at least the after-foul time on the shot clock. With nobody left to send on, he stays.
  The result names each man and the quarter. The club sets the chance from his injury risk (2.2% for a risk of 20,
  more if he is injury prone, times the difficulty's rate) and rolls the weeks he misses.
- **Changes of plan, as built.** A sheet may carry `breaks`, what it changes to at each break in turn, and `behind`, what
  it changes to instead at a break it reaches `by` points down or more. A change names an offence, a defence, a
  rotation or any of them; what it leaves out stays. A side that turns to a new `behind` plan is named on the
  `quarter-start` event, and the commentary says so. The changes are part of the sheet, so a replay is the same match.
- **The quick score model**, for rival fixtures nobody watches (`CHEAP` in `src/systems/fixtures.ts`): each side scores
  `21.5 + 0.19 × (its strength − the other's)` plus a whole number from 0 to 20. The side ahead before rounding wins a level
  score by 3. Fitted to the match with `npm run quick-fit`, 1,000 matches a gap, the two sides around strength 60:

  | Stronger by | Match: wins, margin | Quick score: wins, margin |
  |---|---|---|
  | 0 | 47%, -0.4 | 50%, 0.0 |
  | 10 | 67%, 3.2 | 65%, 3.1 |
  | 20 | 80%, 7.2 | 79%, 7.1 |
  | 30 | 91%, 10.9 | 90%, 11.0 |

  Both sides together score 63 in each, and a margin strays about 9 from its average in each. The match's own figures are good to
  ±1.5 wins in 100 and ±0.3 points.
  Each man's line comes from the score afterwards ([basketball-season-stats.md](basketball-season-stats.md) §2).

## 14. Code

```
src/match/
  core/     reused: the engine, bodies, ball flights, Flag codes, the knob registry
  hoops/    rules, court, roles, the possession, contests, tactics, plays, calls,
            fatigue, traits, sheets, the headless runner and recorder, knobs by name
  hoops/view/   the court, bodies, ball and shot arc, pop-ups, scoreboard feed
  hoops/lab/    /#hooplab: teams, seed, play, pause, step, scrub, Flag
```

**Made sport-neutral in this repository first.** Four PRs here, each changing no
behaviour, each needed before the slice named. All four merged on 17 December 2026;
the fork receives them by merge. `tests/qa/sportNeutral.test.ts` keeps the ten shared
files free of sport-specific imports; ARCHITECTURE §1.3 lists them.

| What | Today | Change | Before |
|---|---|---|---|
| The engine | Done ([#1595](https://github.com/ch-leon/nrl-sim/issues/1595)): `MatchSim`, `SimFactory`, `Runner`, `replayTo` and `replayRange` in `core/engine.ts` take the snapshot type as a parameter and read only its `events`. It defaults to the rugby league `Snapshot`, as a type only, so existing callers are unchanged. `replayRange` takes the snapshot copy as an argument; rugby league's is `copySnapshot` in `core/snapshot.ts` | Generic over its snapshot type | M1 |
| The lab's controller | Done ([#1596](https://github.com/ch-leon/nrl-sim/issues/1596)): `lab/runControl.ts` holds `RunControl` (play, pause, step, speed, seek, reseed, the Flag code) and the seed, teams and tick part of the hash, and imports only `core/`. It takes the snapshot type as a parameter, like the engine ([#1609](https://github.com/ch-leon/nrl-sim/issues/1609)). `LabController` in `lab/controller.ts` extends it with the league's options | Split the `Runner`, scrub and Flag handling from the league options | M1 |
| The knob registry | Done ([#1597](https://github.com/ch-leon/nrl-sim/issues/1597)): the registry (walk a path, override, restore, list) is `core/knobs.ts`; `league/tuning.ts` keeps the league's tables and builds `checkTuning`, `applyTuning` and `listKnobs` from it | Move the registry out; the league registers its tables with it | M1 |
| The balance harness | Done ([#1598](https://github.com/ch-leon/nrl-sim/issues/1598)): plan expansion and cell keys are in `balance/sweep.ts`, the mean, standard error and starred comparison in `stats.ts`, and the run loop (`--jobs`, `--resume`, shards) in `run.ts`, which takes the sport's plan check, measure, report and knob list; `scripts/balance.ts` passes rugby league's. The league's scenarios, measures and bands stay in `plan.ts`, `measure.ts` and `report.ts` | Separate plan expansion, the seed loop, the statistics and the report from the league's measures, sides and bands | M2 |

Three engineering notes for whoever builds M1:

1. `core/field.ts` is a rugby field with in-goals and reads a Labs setting, and
   `core/snapshot.ts` holds the rugby league snapshot's types. The court and the
   basketball snapshot get their own modules in `hoops/`; those two are left alone.
2. Build the sim as state plus phase modules, not as a chain of classes. Each contest in
   [§5](#5-contests) should be a function that can be tested with a seed and a situation.
3. Flag codes from `core/flag.ts` start `hoops1`. `core/ball.ts` has kick and grubber flights beside
   `passFlight`, which a pass or a shot can use; the extra ones are unused, not in the way.

**The same match on every device (23 December 2026).** Browsers may round `Math.sin`, `exp`, `pow`, `hypot`
and the like in their own way, and one bit is enough to turn a roll. The sim uses `hoops/exact.ts`
(and `Math.sqrt`, which is exact) instead, and `exact.test.ts` fails if a sim file calls one of the others.

Every knob is registered by name from the first slice, as the tuning reference requires,
and the fork starts its own tuning reference with M1.

## 15. Delivery

**Changed 24 December 2026.** M5 to M7 are now built in the order in the
[whole game plan](../plans/2026-12-basketball-whole-game.md#milestones), which puts what the club needs
first. The table still says what each slice contains.

Each slice is one or more PRs with lab sign-off. Apart from that change the order is fixed; the numbers are
negotiable. The four PRs in [§14](#14-code) come before the slices that need them.

| Slice | Builds | Done when |
|---|---|---|
| **M1** One possession | Court, ten bodies, placeholder art; pass, drive, shot, make or miss, rebound | In the lab on a phone, a coach can follow who has the ball, who shot and who got the rebound for ten possessions in a row |
| **M2** A whole game | Transition, shot clock, quarters, steals and turnovers, the scoreboard | A headless match finishes and is deterministic; possessions and points are measured against [§12](#12-balance-targets), and O1 is decided |
| **M3** Fouls and the bench | Fouls, free throws, team fouls, fouling out, substitutions, rotation, legs and gas | Foul, free-throw and fatigue bands hold; a tired five visibly plays worse |
| **M4** Tactics | Five offence and three defence presets, fit, the counter matrix | The counter acceptance test in [§6.2](#62-defence) passes |
| **M5** Plays and calls | Four play families, timeouts, the live calls, the rival coach using them | Each play can be seen to work or break down; a timeout ends a run |
| **M6** Traits | The seventeen match traits at three levels | Each trait is seen firing by name in the lab, and the harness shows it moving its own contest by its listed points at each level |
| **M7** The full contract | Overtime, injuries, plan changes at breaks, the recorder, the box score, the quick score model | `runMatch` returns everything in [§13](#13-contract-with-the-club-shell) |
| **M8** Balance | The standard plan and the report bands | The standard plan runs in CI and every band in [§12](#12-balance-targets) holds |
| **M9** Art and sound | Player poses (dribble, pass, jump shot, layup, dunk, block, rebound, screen, stance), the arena, hoop and ball; bounce, net, rim, buzzer | Leon watches a full match in the lab and signs it off |

M9's sign-off is the gate for Stage 2 of the [fork plan](../plans/2026-12-basketball-fork.md).

## 16. Decisions

Chosen by Leon on 16 December 2026 as the starting choices:

- **D1. Five a side**, with a squad of about 12. Not 3x3, which leaves recruitment,
  lineup and contracts with a squad of four.
- **D2. An Australian setting.** Local basketball, so the towns, name pools, event
  cards, tone and club-loop currencies carry over.
- **D3. v1 is League career plus the club loop.** Card Week, Roguelite, the Grand Final
  Week demo and the one-on-one challenges are left out and can come back.
- **D4. The "Big Coach" family name** with a basketball subtitle. The exact name is
  needed before the cutover, because the app ids hang off it.
- **D5. Cut over after the match is signed off**, and after this repository's player art
  and club loop have stopped changing.

Still open. Each needs Leon, O9 before Stage 2 and the rest at the slice named:

- **O1. Quarter length.** 2:00 keeps a match near eight minutes of clock and about 30
  points a side. 3:00 gives about 45 points a side and a longer sit. *Recommendation:*
  start at 2:00 and decide after watching M2.
- **O2. Fouling out.** On the 4th foul or the 5th. Four makes foul trouble matter in a
  short game; five is the real rule. *Recommendation:* four, checked against the
  foul-out band in [§12](#12-balance-targets). *M3:* on four, 0.11 men foul out
  a match on even sides, inside the band (`foul.out`).
- **O3. Is height shown?** A visible number on the player card, or hidden and felt
  through results. *Recommendation:* shown. It is the first thing anyone asks about a
  basketball player, and it makes recruiting a centre a real choice.
- **O4. The sixth stat's name.** "Hoops IQ" or "Court IQ". *Recommendation:* Hoops IQ,
  the same kind of word as Footy IQ.
- **O5. Finals.** Single games, as now, or best of three. The competition code already
  supports a series. *Recommendation:* single games in v1; a best-of-three grand final
  later.
- **O6. Do timeouts rest legs?** If they do, they are worth saving. If not, they only
  change the plan. *Recommendation:* a small amount, so a timeout is never wasted.
  [§8](#8-coach-calls) and [§9](#9-fatigue) are written that way.
- **O7. How low are the two hidden stats?** At 10 to 25, as in rugby league, guards and
  forwards have almost no Stamina and forwards almost no Handling. Options: keep 10 to
  25; start hidden stats at 35 to 50 in this game; or show five stats a player.
  *Recommendation:* 35 to 50. A hidden stat stays a weakness without being a hole, and
  the four-stat player card does not change. *M3 checked
  it* on 400 even matches each: 35 to 50 holds every band. At 10 to 25 the starters end on 71 legs, not 76,
  and turnovers (16.4%), close games (41.5%) and level games (3.3%) leave theirs. The lab uses 35 to 50.
- **O8. Specials.** [Specials](specials.md) lets the coach call a player's trait in a
  rugby league match. Does basketball have them? *Recommendation:* not in v1. Traits at
  level II and III keep their ids, so specials can be added later without a new model.
- **O9. The exact name.** D4 fixes the family, not the name. The Android and iOS ids,
  the save keys and the hosting names all take it. *Recommendation:* work under "Big
  Coach Basketball" and settle the name before Stage 2 begins.

### First career basket (#234, 28 December 2026)

The club supplies the [eligible scorers](basketball-season-stats.md#a-first-official-basket--28-december-2026--121-and-234)
before tip. Follow the player through substitutions by permanent ID and the
match by the same man in the recorded events. A skipped basket still counts.
Only call it or point to the scorer if the coach saw it go in. Skip both
when Highlights or a resumed match lands on the scoring tick.
On a clean change of possession an available teammate can smile and point to
the scorer, leaving the passer and scorer free to react. Allow up to 0.8 seconds for space to open.
Check the reach against moving faces on both sides of the arm. Give up on a
crowded floor, drop the gesture before the pass and yield to a foul or a live
assignment.
An urgent call such as a late lead change keeps priority on the ticker.
The Monday back page can still tell the story from the full box and events.

### Personal reactions (#222, #223, #232, 28 December 2026)

The scorer and passer each get one eight-beat response, up to one second after a recorded make.
The showman holds the shooting wrist, the quiet assassin nods once, the enforcer steadies his
teammate with an open palm and the veteran presses both palms down. The young gun bounces
twice, the hothead pumps a fist and the leader points to the next matchup. A small fist lift
is the fallback. A passer or cheering reserve never borrows the shooter’s follow-through.

On a miss or rejection, only the recorded shooter reacts, for up to three quarters of a second
from the visible miss or block contact, ending when the ball is recovered. A showman spreads
his hands, the hothead clenches then releases his fists and the quiet player tightens his brow.
A landing or run to the boards leaves only the expression. The chaser, contact, defensive work,
a new touch and substitutions take priority. Players keep their stride when turning back.
A planted showman can hold the last release through a long jumper, the same on a make or miss.

On the turn back the shooting hand stays towards the ring while the head turns with
the shirt. The free arm follows the stride and the raised wrist comes down outside the
shoulder. Watch Red #53 after his second free throw in Red v Blue, seed 11, ticks
2649–2667 ([#283](https://github.com/ch-leon/big-coach-basketball/issues/283)).

Players with less than 60 in Legs show heavy lids, lower shoulders and shorter reaches.
Reduced motion holds the settled gesture. The [bench and crowd](basketball-art.md#arena-reactions)
still respond to the actual play. The same player shows his own response after a basket in
Shoot Past the Bins, once the chase is over if there is one. Dunk landings, lob passes, contests
and full time keep their existing treatment, including the chest tap, skip and fist pumps.

Use the permanent drawing key below with `/reaction-v1`. Its upper bits select a single style
independently of the action and shot. A player with several plausible styles keeps this one
through kit and club changes, substitutions, reloads and seeks. The names describe gestures.
They imply no age, skill or trait. No new save fields, gameplay rolls, pauses or reward changes.

Compare the same face in six directions in
`/src/match/hoops/view/review.html?player=2&frame=3&responses=fresh&blind`.
Select Tired reactions, step the poses and reveal the style names. In Red v Blue, try seed 14
near tick 5616 for #9 and #35, seed 3 near 1530 for #13 after a rejection and seed 1972 near
11628 for a tired #52. Before considering changes through development, check which gestures
viewers confuse with names hidden, including at phone size and from behind.

### Signature jump shots (#223, first study, 26 December 2026)

The ordinary jumper is joined by two finishes. A compact shooter loads low, drops the guide hand early and folds the wrist forward through the landing. A high shooter rises upright and spreads the guide arm while keeping the shooting hand up. Both meet the original ball at frame 4 and release on frame 5. The same finish appears after the release in Shoot Past the Bins. No change to flight, timing, odds or the match engine.

Use one permanent drawing choice per player. The appearance key takes precedence over the career ID. A generated rival without either uses the same name as the face. The lab uses its original team and roster index. The drawing key with the suffix `/shot-v1` picks one of high, snap and standard, with standard for a missing key. This resolves competing styles once, even for a player with several traits. There is no automatic change with age, height, ability, trait level, lineup slot or club. The drawing affects no save fields. The existing frame store includes the full look in its key.

In the art viewer compare all three rows for the same shooter in six directions. In Red v Blue seed 7, watch #53 Wesrett at tick 1524, #42 Ashley at 1801 and #48 Pelster at 2907.

**28 December 2026 · #223.** The same shot form picks the [look at the ring](basketball-art.md)
on the first stationary dribble of each free throw. The pose follows the existing bounce
for about 0.59 seconds at normal speed. A seek starts that bounce in the hand as usual.
A pass, a still hold or a gather clears the look immediately. No extra bounce, pause or
change to the release. Reduced motion omits the look.

Beside the key, players keep their elbows low as the shooter gathers and bring both
hands forward for the rebound. In profile the hands are staggered so both stay visible.
The original footwork and the timing of the rise stay the same. See Red #53 in Red v
Blue, seed 13, ticks 7874–7901 ([#283](https://github.com/ch-leon/big-coach-basketball/issues/283)).

### Off-ball stride contrast (#223, 26 December 2026)

Leon asked for clearer differences at match speed. Glide stays tall with level hips, low hands
and a shallow heel lift. Drive leans into the run, dips on contact and brings the heel up before
the knee comes through. In profile the arms swing through a wider arc on Drive. From the front
and back, both styles keep the standard elbow bend relative to the shoulder.

Both runs keep the twelve court beats and the original planted shoes. Only the free foot changes
height and pitch. The six-beat chase drill shows the same posture, arm swing and heel recovery,
with both styles landing together. The standard run, launch, tired run and dribble stay as drawn.
Compare the three run rows at frames 0, 2 and 5, then play the loop at normal speed.

### Player movement (#223, 26 December 2026)

Leon approved individual running styles, dribble rhythms, shooting forms and signature moves.
The match reads a permanent drawing key at cast time. Use the appearance key, then the career ID.
A named generated rival with neither uses the same name as the face. The lab uses its roster key.
Missing keys use the standard motion. No age, ratings or gameplay traits change the drawing.

The five choices in `motionFor` have separate versioned suffixes. A player's run, ordinary dribble,
signature action, reaction and preferred dunk can coexist with any shot form. Each action has one
owner. For example,
Red #53 has the standard stride, a hesitation, a snap release, the showman’s follow-through
and alternating fist pumps at full time.
A crossover or protected dribble keeps its own hand path, even for a player with a hesitation.
The tired run and established finishes also keep their existing timing.

| Choice | What to watch | Red v Blue example in the combined preview |
| --- | --- | --- |
| Glide | Reduced rise and lower heel recovery | Seed 7, #45 near tick 5469 |
| Drive | Forward lean and a higher heel after push-off | Seed 7, #3 near tick 364 |
| Low | Early push and a deeper shoulder drop | Seed 7, #42 near tick 3693 |
| Hang | High hesitation and a late downward push | Seed 3, #53 near tick 1124 |
| Power | Deeper knee bend on a board and on the separate jump-ball takeoff | Seed 3, #13 near tick 1402 |
| Spring | Coil low before a contest | Seed 3, #3 near tick 8769 |
| Spark | Alternate left and right fist pumps | Seed 3, #53 at full time |

The existing running drill uses the same stride choice and the shooting drill keeps its shot form.
The court uses a twelve-frame cycle and the small practice figure uses six beats. Neither changes
world speed, shot odds or the match clock. The ordinary bounce still hits the floor at frame index
6. Rebounds keep both wrists fixed and contests return to the base pose at contact. The frame
cache already keys on the entire look. No save data or random draw is added.

Test the changes of action in continuous play as well as the individual poses
([#285](https://github.com/ch-leon/big-coach-basketball/issues/285)). In Red v Blue
seed 1, watch #19 slide at tick 957, hang from a reverse finish at 2869 and bring
down the board at 6735. In seed 5, follow #13's throw to the right at 8939. Start
about 20 ticks early to see the approach. The previous grip, planted shoulder and
stage of the turn affect the drawing between actions. The ball still changes hands
on the match clock. For the tight change of grip, watch #9 bring the ball in on
the reverse in seed 3 at 6913. Follow #42 out of a screen in seed 7 at 8174 and
#52 off the floor in the same match at 10369. In Big Prawns v Blowflies seed 1,
watch #15 finish the pass back to the free thrower at 2696.

For comparison, open `/src/match/hoops/view/review.html?player=2&frame=3`. The final label
is the favourite dunk. Before that, the selector
lists stride, handle, shot, action and reaction. Compare the rows with the same player in each direction.
The screen brace in #245 uses build and the rebound uses the power signature.
Practice coverage beyond the existing drills and physical device checks remain open in #223.

### The opening tip (#282, 29 December 2026)

Both centres load and rise on the toss clock. Until the match awards the tap,
the reach and camera reveal nothing about the winner. At the award the winner
touches the ball with one hand. The other centre drops away. The first pass
starts at the touch and finishes in the guard's hands as the centres land.
Keep one ball through the toss, the pass and the catch, including on a seek.
Keep the touch visible at 15 frames per second. Frame centre court until
contact, including when stepping, then follow the pass over the other guard.
Rewinding from the first dribble must show the same shoulder and catch.
The simulation still owns the tip, pass, possession and clock.

Check both ends with the feed covered. Big Prawns v Blowflies seed 7 has #54
Kelridge winning for the home side. Red v Blue seed 2 has #24 Wesden winning
for the visitors. Watch at normal speed and step through ticks 17–24.

### Two-handed rebounds (#220, #223, 26 December 2026)

A player close enough to jump faces the incoming miss through the landing. The open hands
close around the existing ball anchor on frame index 3, 45% of the way through the fall.
The winner pulls it past the cheek and plants both feet wide on frame 5 before tucking it
on frame 6. The power variation lowers the hips while keeping both wrists and feet in place.
A long chase stays on the floor. The opening toss uses the separate jump-ball action.
The recorded rebound tick still determines possession. A pass or whistle ends the brace.

On a late pickup the chaser bends down with both hands open. The ball stays loose
until the award. The winner closes both hands low and rises into the tuck. Check
seed 1172 at 11756–11785 for Red #31 collecting at 11781. In seed 6 a teammate
gets there first at 10988. Seed 1 shows a quick outlet at 4310 and a whistle
interrupting a catch at 9515. At 7948 the same seed has a low recovery off a block.
A late award can also follow an airborne catch. In seed 11 at 3602, the ball stays
tucked from the jump through the award, including on a seek. Keep the original
chaser, approach, landing spot and clock in the drawing snapshot while the player
holds that rebound. Nothing feeds back into possession or scoring (28 December 2026).

In Red v Blue, compare the two power recoveries after blocks in seed 3 (Red #13 at ticks
1399–1411 and Blue #52 at 1530–1542). Red #19 takes an offensive board at 3920 and passes
at 3927. Check seed 2 at 1470 for a foul and seed 7 at 564–596 for Red #53 chasing the
long miss and collecting it at 584. Compare the standard and power rows in the art viewer
through frame indices 2–6.

For a direct seek into a miss, the snapshot carries the chaser's distance from the landing point
at each elapsed tick of the fall. The view checks the same early reach window at any playback
speed. Getting close only after that window means chasing the loose ball on the floor. Compare
Red v Blue seed 7, ticks 1683–1689, with the recovery at 1690. The distances are transient view
data and do not feed the contest, the recorded rebound or the career save.

The winner faces back along the flight even when seeking into a nearly vertical catch.
The held snapshot keeps that same line through the landing, including a late pickup off
the floor. Compare live play with a direct seek at seed 2 tick 8124, seed 5 tick 3871
and seed 7 tick 584. A new flight clears the direction.

### Staying in front and getting beaten (#219, #232, 27 December 2026)

Leon asked for individual lateral footwork and desperate recoveries. In open play the
lead shoe opens into the direction of travel and the other closes the gap. Glide guards
spread both arms. Drive guards sit lower and alternate a high and low hand with direction.
Tired guards carry their hands lower and sink into each step. They can rest when stopped.

The guard's heading carries the plant into the turn, even with the driver closer than
half a metre. Near vertical, he leads with the shoulder towards the attacking end.
Compare Red 42 in seed 1 at ticks 945–949 and Blue 48 in seed 6 at 3912–3916,
both live and stepping from a direct seek.

Only a revealed blow-by lets the assigned defender lose his balance. The picture reads
the same marking assignment as the drive, including a switch. One player throws his
hands higher, another catches his weight on a wider base. He plants, turns and leans into
his own running stride if moving. Low legs delay the upper-body recovery. His shoes still
cover the same ground. A pass or shot ends this immediately so help and contests have
priority. The marker, reveal tick and speed are view data only. A contained drive or a
crossover alone earns no stumble. No extra miss, contact, steal or fall is inferred.

### Creating room on a drive (#256, 28 December 2026)

Implemented for review from [#129](https://github.com/ch-leon/big-coach-basketball/issues/129)
and [#256](https://github.com/ch-leon/big-coach-basketball/issues/256). The view reads the
same drive, marker, shot and release as before. The moves spend no match time and add
no event, hit, fall, change in shot chance or career data.

- A revealed blow-by records the driver, the two positions and the distance to help in
  `recovery.approach`. These drawing references go away with the recovery. The guard
  must be within 1.45 m, the next defender at least four body radii off, with time for
  one full bounce before a forced shot. A low dribble with 4.4 m to the hoop can sell
  a false lane and cross back in 0.45 s. The actual marker reaches low, steadies and
  pushes off on his own recovery steps. A hang dribble with 4.8 m can turn through
  all six facings in 0.6 s, keeping the ball protected around the hip. A shorter drive,
  close help, standard handle or tight clock leaves the usual dribble in place.
- The shooter's recorded approach must point towards the basket. On a pull-up at
  least 4.5 m out he can brake, rock back on the other foot and rise into his own shot.
  A running jumper within 4.25 m can become a one-handed floater. With half a second
  to get both feet into a blow-by, a low dribbler gathering within 2.25 m can bring
  the ball low across his waist and scoop it up beside his head. A return pass ends
  the drive. A hurried pickup, lob or dunk keeps its own action.
- Compare Red v Blue seed 1 at 260 (contained), 945–954 (Blue 3 crosses Red 42),
  965–972 (scoop misses), 1104–1111 (scoop goes in), 3654 (ordinary short make),
  8599–8606 (step-back misses) and 9863–9870 (step-back goes in). In seed 3 see
  6088–6095 and 8768–8775 for a floater made and missed. In seed 5 see Red 42's
  scoop blocked at 246–256 and Blue 44 coming off the bench for a spin at 5272–5284.
  In seed 74 the clock leaves Red 31 too little time for a full turn at 9025.

### Defensive box-outs (#220, 27 December 2026)

A defender on a box-out job backs up to the assigned opponent only when that opponent
is crashing or chasing within 1.25 m. The defender must be within the short zone, with
the basket within 60° of the direction away from the opponent. The snapshot includes
the current matchup after switches and the defender’s speed for replay. Runners keep
running. At sliding speed the feet shuffle, and at rest both shoes stay planted.

The defender sets wide for the first 0.25 s of the shot, braces low and opens to the
ball 0.15 s after it comes off the rim. Power players sit wider and lower. Spring
players come up higher on the turn. The pose ends by the two-handed catch window
and never moves either player, awards possession or delays the winner’s jump.
A block has its own recovery.

Watch Red #31 in Red v Blue seed 7 at ticks 555, 557 and 567, then the loose ball
pickup at 584. At the other end Blue #24 sets at 2577, braces at 2580 and turns
at 2593. Red #18 shows the power variation at 6429. Compare all three box-out rows
in the art viewer at frame indices 0, 3 and 6.

### Defending the release · 27 December 2026

Implemented for review under [#213](https://github.com/ch-leon/big-coach-basketball/issues/213)
and [#219](https://github.com/ch-leon/big-coach-basketball/issues/219). The camera shows
the defender applying pressure in the shot calculation. At release, a recorded block or foul
identifies that defender. Open shots and free throws have no invented challenge.

- On the break both players must be travelling towards the hoop, with a trailing defender
  gaining at least a body radius before the gather. He takes a running jump with one arm
  extended. A defender already protecting the rim sets his feet and goes up with both hands.
  Away from the rim he brakes, reaches high and comes back down sooner.
- The gather gives away no result. A defender can arrive or leave as the shooter goes up.
  The picture keeps the shooter’s approach in `snapshot.takeoff` separately from
  `snapshot.challenge`. The first gather tick, position, heading and speed let a replay
  start on the same foot even if the shooter started unguarded. On a lob the approach
  comes from the pass and the gather starts at the catch.
- The defender faces the release through the landing. On a block, his open hand meets
  the ball 120 ms after release, or on the last live tick when the horn comes sooner.
  The deflection starts at the fingers even on a high lob
  near the top of the screen. **BLOCK!** appears a tick later if time allows. The live
  rebound decides possession. A failed challenge can end in a clean dunk.
- When perspective puts a real block just beyond the open fingers, carry the
  jump up or across by at most 24 world px per axis. Keep both arm segments and
  the release point fixed. Compare the fingertip line with the 3.5 px ball
  radius just before contact, at 120 ms and just after. Red v Blue seeds 166
  (5332) and 815 (6822) exercise a long reach and a high lob respectively.
- A held shooting pose and a blocking hand get painted on the requested frame even when
  other players have used the usual three new pictures. This applies to makes, misses
  and blocked releases alike. Red v Blue seed 3 at 1399 exercises a busy release.
- A blocked lob carries its own descent through the plant. Compare seed 1 from the catch
  at 10267 to the block at 10274 and the grounded recovery at 10286, live and after a seek.
- Tick history drives the same read after a seek. Existing shot odds, decisions, scores and
  match speed stay intact. For review use Red v Blue seeds 11 (tick 5736), 32 (1152),
  3 (1399) and 11 (10290) for the break, opposite lob, standing block and jumper.

### Following the ball through traffic · 27 December 2026

Implemented for review under [#221](https://github.com/ch-leon/big-coach-basketball/issues/221).
Use the centre of the ball in the frame actually on screen. For a carry this is the painted
grip after lift, rotation and pixel snapping. For a loose ball use its sprite after the camera
has limited the height of a high pass or shot.

- A nearby player only becomes translucent where their drawing covers the ball. A reaching
  hand stays visible across the near edge. When the arm folds over a held ball, draw the
  leather after the forearm and before the fingers. The ball keeps its radius and centre.
- On a strip the outside hand scoops the ball past the free arm. When a defender
  turns away after a strip or interception, soften the part of his own kit covering
  the grip. Keep his number visible over the upper edge and his fingers on the ball.
  Check Red v Blue seed 3 at ticks 221–230 and seed 4 at 6766–6775.
- Soften only the patch of foreground glass, frame or support in the way. Keep both rim
  halves and the net in their original order so a ball passing behind the basket stays
  distinguishable from a make. Keep the possession ring and existing camera movement.
- Rebuild the affected patch from the original picture every frame. A seek, change of
  possession or new match must clear the previous patch immediately. The effect has no
  timer, trail or extra ball. It works in reduced motion and at accelerated playback.

Review Red v Blue at 32/4890 for the glass, 11/10120 for the support and 11/5736
for the overlap on a block. Follow the first rebound or pass after each shot.

Player labels must clear both the live ball and the hoop. They are part of the page, not the
canvas ([the words over the court](basketball-art.md#the-words-over-the-court-calloutsts)), so
their drawn size is their measured size at any density. A call waits for its own displayed
tick, including when the next snapshot has arrived early, and the next call replaces it then.
A rebound has no label, so a block's word stays through the pickup. The player, points, sound, match lab feed and commentary
follow the [picture clock](basketball-art.md#the-picture-clock), including at a period end.
Compare Red v Blue 9 at 157–169, 53 at 8849–8910 and 1972 at 11447–11508. The event
record, score and game clock remain the simulation’s own.
