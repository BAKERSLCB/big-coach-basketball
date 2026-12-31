# Features

Last updated: 2026-12-29

What is in the basketball game today. The rugby league game's list, up to the point the
two games parted, is in [nrl-sim](https://github.com/ch-leon/nrl-sim/blob/main/docs/hub/features.md).
What comes next is on the [roadmap](roadmap.md).

## The club

- **A League career, start to finish.** Three leagues of eight clubs: Local, Championship and
  Premier. New clubs start in Local. A finals title opens the next league. Seasons, finals, the
  off-season and the next season all run, with saves that carry over.
- **An opening that starts with a match.** Name the club, see the Tin Shed, tap Play Week and coach a short
  first match at home. Mick says what a call is at the first stop, once. Then two more guided taps: build an
  Outdoor Court and sign a player ([#101](https://github.com/ch-leon/big-coach-basketball/issues/101)).
- **Squads of 10 to 12.** Point guard, shooting guard, small forward, power forward and centre. Every
  player has a height and six stats: Speed, Strength, Stamina, Handling, Shooting and Hoops IQ.
- **Facilities** on the club grounds, with an Outdoor Court, Weights Room, Film Room and more, three
  levels each.
- **A home court that grows with the club**, from the Tin Shed to the School Gym, the Leisure Centre and
  The Arena. Home games are played in it, in front of the crowd you drew. Away games are in the
  other club's court.
- **Drills, kit bag, missions, mini missions, sponsors, outreach days and supporters** from the club
  loop, in basketball words.
- **Weekly event cards**: 52 basketball stories about the building, the squad and the town, each with two or
  three answers, and a word from Mick. None comes round twice in a season.
- **Recruiting, contracts, the salary cap, staff, the board and club finances.** Salaries are set so a squad
  of 12 presses against the cap. Signing a free agent costs half a year's wage up front. A new career on
  Normal opens with $90,000.
- **Coaching staff** with one job each: the Skills Coach doubles match XP, the Analyst says who should guard their
  star, and the Welfare Manager halves the trouble. Each costs a fee and a wage out of every paid match, and a Local club has
  room for two. [Staff](../specs/basketball-staff.md).
- **The Open Cup**, open to all 24 clubs. The club from the lower league hosts, so Arena sides have to visit the Tin
  Shed. Beat a club from a higher league and it is a giant-killing: 60 more supporters and the front page. Cups you
  win stand in the corner of your home court.
- **The Concrete Classic**, a free 3x3 in Week 2. Send four men and pick Inside, Outside or Fast, or stay home. They come
  back with XP and heavy legs, and a title brings 60 supporters.
- **The All-Star weekend**, week 16: send a man in the league's top eight to the dunk contest or the three-point
  shootout and coach him through it.
- **Pre-season trial games** before the league. No draws anywhere: tied games go to overtime.
- **Season averages, league leaders and awards night.** Every player in your league has a season on record, rivals included.

## Match day

- **Pick a starting five and a bench of five**, an offence (inside, balanced, perimeter, run and gun or
  motion) and a defence (man, zone or press).
- **Share out the minutes.** Matchday ▸ Minutes has a starter, a backup and one bar for each position.
  Slide the bar, tap two men to swap them, take a preset, or tap "Do it for me". Each man shows the legs he
  is likely to finish on. The match plays to it, give or take tired legs, foul trouble
  and a blowout ([#94](https://github.com/ch-leon/big-coach-basketball/issues/94)).
- **Plans that beat plans.** Shooting, running and ball movement beat a zone, a zone smothers a side that
  goes inside, running beats a press and a press upsets ball movement. Each is worth about 4 to 6 wins in
  100. A press costs tired legs.
- **Watch the match from the club**, in both clubs' colours, or skip to the end. Skipped, simulated
  and watched matches use the same engine and give the same result.
- **Box score** after every match, with points, rebounds, assists, steals, blocks, threes, turnovers
  and fouls for each player.

## The match itself

Its features are in the [match spec](../specs/basketball-live-match.md) and can be watched on their
own in the [match lab](https://ch-leon.github.io/big-coach-basketball/#hooplab).

## Not in the game

Card Week, Roguelite, one-on-one challenges, Grand Final Week and the BIFF fights came out with the
rugby league match. So did weather, draws and match specials, and rugby league's set plays.
A career from the rugby league game does not open here.

## Recently added

- **Close games to the horn.** When it is within three points with 30 seconds left, Highlights
  stops cutting and plays it out. If your bench runs on for a late winner, the full-time card waits
  until they have had their moment. The card before the tip says which match it is, with a gold strip
  for a grand final or a Cup final. A star marks your club on the scoreboard, home or away, and team
  fouls are dots beside the word. In a new career nobody else has a surname from your squad
  ([#301](https://github.com/ch-leon/big-coach-basketball/issues/301)).

- **THREE!** The big plays now get big words: threes, dunks, blocks, and-ones, foul-outs
  and the shot clock, with the player's name underneath. Orange is good news for your side,
  blue isn't. Steals, twos and fouls get a small tag over the player, and the scoreboard,
  commentary and banners use the club's own lettering
  ([#296](https://github.com/ch-leon/big-coach-basketball/issues/296)).

- **At the rim.** On a one-handed slam, two-handed finish or windmill,
  the dunker brings his elbow forward with the ball. Follow the bend in
  his arm as he takes the ring and swings underneath
  ([#213](https://github.com/ch-leon/big-coach-basketball/issues/213)).

- **The first tap.** Follow both centres off the floor. One hand gets to
  the ball first and taps it straight to the guard. The name of the winner
  appears above the play so you can still see the touch
  ([#282](https://github.com/ch-leon/big-coach-basketball/issues/282)).

- **Watch the elbows from the front.** A defender keeps the high hand up through
  a slide. A runner plants before changing shoulders, and a passer follows the
  ball with both hands. Watch the shooting arm beside the face, the turn on a
  reverse dunk and the elbows coming down with a two-handed rebound
  ([#285](https://github.com/ch-leon/big-coach-basketball/issues/285)).

- **Ready for the rebound.** Players beside the key tuck their elbows as the shooter
  gathers. Watch Red #53 turn back on defence after a make. His shooting wrist stays
  up for a beat while his free arm swings with his stride
  ([#283](https://github.com/ch-leon/big-coach-basketball/issues/283)).

- **Watch the hand all the way to the ring.** A dunk can miss. The scorer lands,
  nods to the teammate who made the pass and heads back. A chase-down block,
  a decisive steal or a lob for the lead gets its own moment. Ordinary baskets
  keep moving ([#232](https://github.com/ch-leon/big-coach-basketball/issues/232)).

- **See who’s coming back on.** At a timeout your five gather round the coach’s
  board. A tired guard catches his breath and a reserve you’ve sent for gets up.
  Make a call or play on straight away ([#227](https://github.com/ch-leon/big-coach-basketball/issues/227)).

- **See the play before the call.** The block, its sound and its caption follow the
  reaching hand. Routine scores keep the name and points on one line. Highlights stay for the payoff of
  the coach’s call and show the right score at the break. The clip counter and coaching
  question fit the same controls ([#214](https://github.com/ch-leon/big-coach-basketball/issues/214)).

- **Come back to your call.** Leave a match just after a call or a change of plan
  and Highlights still shows how the play turns out. A break you already answered
  stays answered ([#191](https://github.com/ch-leon/big-coach-basketball/issues/191)).

- **Taking a charge and chasing a loose ball.** A defender can skid onto one hip, plant
  a hand and get back up. Watch a player dive after a loose pass, tuck it in and find
  the outlet. On a close foul in the air the shooter can land on one foot and steady
  himself ([#257](https://github.com/ch-leon/big-coach-basketball/issues/257)).

- **Highlights follow the stop.** Watch a stop at the rim through the scramble for the
  rebound, or see the pass that a defender tipped before stealing it. A defensive play
  can make the reel even if the next shot misses
  ([#259](https://github.com/ch-leon/big-coach-basketball/issues/259)).

- **Watch the net.** A jumper spins back and pulls the net down. A dunk bends
  the ring and snaps the cords back faster. Even on an and-one the ball drops
  through before it comes back to the line. Follow a miss off the iron to the
  player who gets two hands on it
  ([#213](https://github.com/ch-leon/big-coach-basketball/issues/213),
  [#220](https://github.com/ch-leon/big-coach-basketball/issues/220)).

- **Follow the ball in a crowd.** A small patch of the backboard, support or player in
  front softens around the ball. You can see the reaching fingers, and the front of the
  rim still crosses a shot on its way through
  ([#221](https://github.com/ch-leon/big-coach-basketball/issues/221)).

- **Wrong foot, open lane.** Watch a guard sell the drive one way and cross back as his
  marker reaches. Another turns his back to protect the bounce. A pull-up can become
  a step-back, and a runner can float the ball over help or scoop it up from the hip
  ([#256](https://github.com/ch-leon/big-coach-basketball/issues/256)).

- **Follow a change at the table.** Even when the whole five come off, each player
  has room to walk back to the seat their replacement left. Watch someone foul out
  and glance back in disbelief as the new player runs on
  ([#158](https://github.com/ch-leon/big-coach-basketball/issues/158)).

- **Watch the bench after a block.** One reserve gets up for a look. If the defence
  keeps the ball, the rest follow, the coach points up court and the fans get to
  their feet. Look for the home koala and the travelling fans’ hand-drawn team bus
  ([#230](https://github.com/ch-leon/big-coach-basketball/issues/230)).

- **Watch the open player.** A cutter glances back and reaches out in stride. A teammate
  on the wing can put a hand up and still get ignored. Watch a defender point out the
  roller, or catch a thumbs-up for the passer on the way back after a basket
  ([#258](https://github.com/ch-leon/big-coach-basketball/issues/258)).

- **Defending the shot.** A defender chasing a break reaches from behind. A big waiting at the rim
  goes straight up with both hands. On a jumper the defender brakes with one hand high.
  Watch the ball leave the fingertips before **BLOCK!** appears over the player.
  Rewind a blocked lob and the shooter still takes off facing the same way
  ([#213](https://github.com/ch-leon/big-coach-basketball/issues/213),
  [#219](https://github.com/ch-leon/big-coach-basketball/issues/219)).

- **Watch the defender’s hands.** A low swipe takes the dribble, two hands secure a clean
  interception and an open hand tips a pass loose. Step through a replay to see the defender
  draw the ball in before turning up court
  ([#219](https://github.com/ch-leon/big-coach-basketball/issues/219),
  [#154](https://github.com/ch-leon/big-coach-basketball/issues/154)).

- **Boxing out.** Watch a defender get between the basket and a nearby opponent,
  sit low with feet wide and turn for the miss. Power players brace deeper and
  spring players open up higher ([#220](https://github.com/ch-leon/big-coach-basketball/issues/220)).

- **Watch the defender’s feet.** One guard spreads his arms and glides across the lane.
  Another sits low with one hand high. Beat them off the dribble and watch the first
  wrong step, the plant and the dash back. Tired legs take longer to turn
  ([#219](https://github.com/ch-leon/big-coach-basketball/issues/219),
  [#232](https://github.com/ch-leon/big-coach-basketball/issues/232)).

- **A 3x3 before the season.** Week 2 has the Concrete Classic: eight clubs, three quick games and a short report. It is a run for
  the men who don't get one ([#109](https://github.com/ch-leon/big-coach-basketball/issues/109)).
- **Week 2 keeps your place.** If you open Events straight after the first match, the coach waits
  for your decision before guiding you back to Build
  ([#101](https://github.com/ch-leon/big-coach-basketball/issues/101)).
- **The shirt goes with the player.** Your captain can wear 42 in practice, off the bench,
  at All-Star night and lifting the trophy. The visiting team can field their own 42.
  New signings keep a free shirt or take the next one available. ([#199](https://github.com/ch-leon/big-coach-basketball/issues/199))
- **Meet your starting five.** See who got the call after an injury, which shirt each player wears
  and who leads the team. Tap **Their five** to check the opposition or **Tip off** to start straight
  away ([#226](https://github.com/ch-leon/big-coach-basketball/issues/226)).
- **Recruit by need.** Recruit says the two things your side is shortest of against the clubs in your league:
  shooting, size, ball handling, defence at the rim or depth, each with its number and its place. Every free
  agent shows what he adds there, whose minutes he takes, any promise signing him would break, and
  whether he suits the plan you play
  ([#107](https://github.com/ch-leon/big-coach-basketball/issues/107)).
- **Two hands to the pass.** Watch the receiver stretch for it, bring it into his chest and set his feet for
  a quick shot, a dribble or the next pass ([#218](https://github.com/ch-leon/big-coach-basketball/issues/218)).
- **Eyes on the ring.** Watch the first bounce before each free throw. A compact shooter
  leans in for a look. A player with a high release straightens up
  ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **Recognise a player in motion.** Look for the runner who glides up court, the guard who hangs
  on the high bounce and the teammate who celebrates a win with two fist pumps. The stride
  follows the player into training ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **See how they take it.** One shooter leaves his wrist up, another gives a single nod. Watch
  a hothead unclench his fists after a miss. Tired shoulders sink, and players bring their own
  gestures to the bench and Shoot Past the Bins
  ([#222](https://github.com/ch-leon/big-coach-basketball/issues/222),
  [#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **Set plays for every club.** Take up to three of the six into a match on Matchday ▸ Game plan, where each says whether it suits
  your five. Call a timeout and you can pick the one to run next. Every rival has plays of its own
  ([#123](https://github.com/ch-leon/big-coach-basketball/issues/123)).
- **Weekly practice.** Pick one offence, defence or set play at Training ▸ Practice and the team gets sharper at it, while the rest
  slowly fades. Leave it alone and they work through your game plan. Rivals practise too
  ([#290](https://github.com/ch-leon/big-coach-basketball/issues/290)).
- **A stronger screen.** Watch the big shorten his steps and fold his arms in. A stocky player
  sinks lower and sets a wider base before the roll ([#212](https://github.com/ch-leon/big-coach-basketball/issues/212)).
- **Watch the pick and roll.** On a ball screen or Up High, the big man braces and opens a hand when he cuts.
  Watch the two defenders turn to their new men on a switch
  ([#212](https://github.com/ch-leon/big-coach-basketball/issues/212)).
- **Spot a runner on the break.** Some players glide upright with their hands low. Others lean
  forward and kick their heels up. Look for the same stride in the chase drill
  ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **Watch the change of hand.** On a sharp turn the ball handler plants, drops a shoulder and bounces the ball
  across to the other hand. Runners swing from the shoulder in time with the opposite foot.
  Watch for the free arm shielding the ball in traffic and longer strides on an open break
  ([#217](https://github.com/ch-leon/big-coach-basketball/issues/217)).
- **Two hands on the rebound.** Watch the winner take a miss above the head, pull it in
  beside the cheek and land wide with the ball tucked in. Power rebounders sit deeper
  to protect it ([#220](https://github.com/ch-leon/big-coach-basketball/issues/220),
  [#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **See who earned the finish.** Beat the buzzer for the win and the bench runs on.
  Lose a final and the tired players gather round a teammate on the bench. Win it
  and the match captain lifts the trophy in the kit he wore that day. The team stays
  together in the season review, even after a transfer
  ([#235](https://github.com/ch-leon/big-coach-basketball/issues/235)).
- **The Cup has some bite.** The club from the lower league hosts, a win over a club from a higher league makes the front
  page and brings 60 more supporters, and the cups you win stand in your home court
  ([#108](https://github.com/ch-leon/big-coach-basketball/issues/108)).
- **Four courts you can recognise from the sideline.** Look for the Shed’s worn safety tape,
  the School Gym’s green and gold stripes, the Leisure Centre’s canteen queue and the Arena’s
  parquet under lights. The old HOME OF HARD KNOCKS sign survives every upgrade
  ([#228](https://github.com/ch-leon/big-coach-basketball/issues/228)).
  Look for your winged bolt at centre court, on the score strip and on the Monday Back Page.
  Rivals have their own marks. The hosts hang their latest four titles, and you can unfold
  their full list of recorded wins in the paper
  ([#229](https://github.com/ch-leon/big-coach-basketball/issues/229)).
- **A home crowd that helps.** Your side shoots a touch better at home, and visitors miss a few more free throws. The bigger and fuller the
  court, the more it helps: a full Arena is worth about 2 more wins in every 100 matches. The same goes for rivals at their place
  ([#87](https://github.com/ch-leon/big-coach-basketball/issues/87)).
- **Two import spots.** Your scouts now list imports: better and taller than the usual free agents, 15% dearer, and
  signed one season at a time. No squad can hold more than two, rivals included. Recruit, Squad and a rival's
  page show the count and who has the spots, and a better Scout Office lists more of them. A career already
  going gets them when its next season starts
  ([#105](https://github.com/ch-leon/big-coach-basketball/issues/105)).
- **Recognise your players.** A guard covering centre keeps his build and shoes. A junior who grows past
  190 or 202 cm stands taller on his card, at training and on the court. Replays use the height recorded that day
  ([#200](https://github.com/ch-leon/big-coach-basketball/issues/200)).
- **Celebrate in character.** Look for a planted chest tap or an open-armed skip alongside the
  fist pumps. A substitute no longer inherits the last scorer’s celebration
  ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **Spot a shooter by the finish.** Some tuck the ball in and snap the wrist forward. Others stand tall
  and leave the shooting hand up. Watch the same finish in Shoot Past the Bins
  ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)).
- **Juniors who might grow.** About half of the men who arrive aged 17 to 19 have height still to come, up to 10 cm.
  The card shows a range that is always true, and a better Academy narrows it. They grow between
  seasons and are done by 21. Men already in a career keep their height; new juniors can grow
  ([#106](https://github.com/ch-leon/big-coach-basketball/issues/106)).
- **A favourite dunk.** Watch one player favour the two-handed hammer while another turns
  for a reverse. Flips are rare in regular matches. The dunk reel and All-Star contest keep
  all eight finishes ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223),
  [#232](https://github.com/ch-leon/big-coach-basketball/issues/232)).
- **See the chase on a fast break.** The camera follows the ball and the nearest chasing defender, with room
  ahead for the pass and the runners’ feet clear of the commentary when they fit
  ([#216](https://github.com/ch-leon/big-coach-basketball/issues/216)).
- **Matches are easier to play on a phone.** Every button in a match is big enough for a finger, and none hides under the
  home bar. With the phone set to reduce motion, sparks, trails and the jumping crowd stop too. There are fewer
  short hitches when everyone moves at once ([#43](https://github.com/ch-leon/big-coach-basketball/issues/43)).
- **The court fills the screen.** The score is top left, Coach is bottom left with your calls, and pause, speed and Skip are bottom right. You set
  offence and defence before the tip, between quarters and in a timeout, with your five's fouls and legs beside them and a line on what each choice does.
  Sound, slow motion and how to watch are in Settings, and behind pause with Save and exit ([#291](https://github.com/ch-leon/big-coach-basketball/issues/291)).
- **Matches open in Highlights.** About a minute and a half, or two when it is close, stopping for you at the breaks and once a half when they are
  on a run. Full match and Result only are in Settings and behind pause, and your choice is kept. Play Week no longer stops for a decision that can
  wait or a mission offer running out; both are still marked on the dock ([#100](https://github.com/ch-leon/big-coach-basketball/issues/100)).
- **Timeouts and coach's calls, in the match.** A timeout stops the clock, rests legs a little, ends a run and lets the
  coach change his plan and five. Eight calls, from *Go inside* to *Foul to stop the clock*, lean on the next few possessions. The Coach button
  holds them all. The Coach's Office sets how many both coaches get, and the rival's coach uses his. Highlights stop
  for you at each break and once a half when they are on a run, then show what your call did ([#97](https://github.com/ch-leon/big-coach-basketball/issues/97)).
- **Who guards whom.** Put your best defender on their star, on the Game plan or in a timeout, and he scores less: the bigger
  the star, the more it matters. The man your stopper leaves gets an easier night. You can keep two men on one of theirs, and the rival's coach may move his stopper on to
  your hot man ([#112](https://github.com/ch-leon/big-coach-basketball/issues/112)).
- **Promised minutes and moods.** You sign or renew a man as a Starter, a Rotation man or a Prospect. A bigger role
  costs less and wants more of the match. Keep the promise or his mood drops, and he asks more next time.
  Minutes warns you before you break one
  ([#96](https://github.com/ch-leon/big-coach-basketball/issues/96)).
- **The rotation board.** Matchday ▸ Minutes: who backs up whom, and how long each man plays. The match plays to it:
  over many matches a man averages within half a minute of what you set. Tired legs, foul trouble, injuries and
  blowouts still come first ([#95](https://github.com/ch-leon/big-coach-basketball/issues/95),
  [#94](https://github.com/ch-leon/big-coach-basketball/issues/94)).
- **Rivals change their plan when they are losing.** A club that is 8 or more points down at a break comes out
  with its other plan, and the commentary says so. A level 3 Film Room tells you what it will be before the tip
  ([#90](https://github.com/ch-leon/big-coach-basketball/issues/90)).
- **Men get hurt in the match.** A hurt man limps until play stops, goes off and is replaced, and the
  result says who it was and when. The other clubs' matches, which nobody watches, now end with the
  scores and upsets a real match would give. Your own side can also
  change plan at a break; the club has no screen for that yet
  ([#93](https://github.com/ch-leon/big-coach-basketball/issues/93)).
- **The All-Star weekend.** In week 16 a man in the league's top eight may go to the dunk contest or the
  three-point shootout. You pick every dunk from three, or where the money rack goes and how fast he shoots, with
  the odds in words. Win for supporters, morale and a line on his record. He misses a Cup game that week
  ([#110](https://github.com/ch-leon/big-coach-basketball/issues/110)).
- **Shot chart.** The match report, and the match lab's full-time card, show every shot of the match on a half court: a dot went
  in, a cross missed. Pick a side or one player, and read how they shot from each part of the floor
  ([#32](https://github.com/ch-leon/big-coach-basketball/issues/32)).
- **A junior’s first basket.** Record shows the original club and season of a new
  Academy or emergency junior’s first field goal in competition. It follows the
  player to the next club. A trial basket or a free throw leaves it open.
  Watch a teammate point the scorer out before the inbound. The back page
  names the scorer and the passer even if you skipped the basket.
  ([#121](https://github.com/ch-leon/big-coach-basketball/issues/121), [#234](https://github.com/ch-leon/big-coach-basketball/issues/234))
- **Season stats and awards night.** A player's page shows his season averages and shooting percentages. SEASON has a
  Leaders tab: the league's best in points, rebounds, assists, steals and blocks, the rival clubs' men beside yours.
  After the grand final, awards night names six winners, one at a time, with the numbers that won it
  ([#111](https://github.com/ch-leon/big-coach-basketball/issues/111)).
- **Tired men, a real bench and slow motion.** Tired players stand with their hands on their knees and trudge
  back. The bench is the five who are really off the court, and they walk on and off when you change them.
  A shot for the lead in the last minute, or on the buzzer, plays in slow motion with the camera close; the 🎬
  button turns that off ([#28](https://github.com/ch-leon/big-coach-basketball/issues/28),
  [#27](https://github.com/ch-leon/big-coach-basketball/issues/27),
  [#30](https://github.com/ch-leon/big-coach-basketball/issues/30)).
- **One good signing shows.** A starter 20 points better than the man he replaces is worth 4 to 7 more wins in 100,
  whatever his position. The ball finds the better shooter more often, a fitter man stays on longer, and
  a better stat shows in a man's own box score
  ([#92](https://github.com/ch-leon/big-coach-basketball/issues/92)).
- **The Monday back page.** Every career match report opens with a headline and a few sentences on the
  match, every one of them true. The match lab has it too, on the full-time card's Paper tab
  ([#39](https://github.com/ch-leon/big-coach-basketball/issues/39),
  [#149](https://github.com/ch-leon/big-coach-basketball/issues/149)).
- **Light singlets keep their colour.** They take dark numbers, so a yellow side reads as yellow
  ([#134](https://github.com/ch-leon/big-coach-basketball/issues/134)).
- **Small fixes.** The season review's Season button always closes it, and See all changes is about this game
  ([#145](https://github.com/ch-leon/big-coach-basketball/issues/145),
  [#136](https://github.com/ch-leon/big-coach-basketball/issues/136)).
- **Two sides anyone can tell apart.** When two kits are too close, for colour-blind players too,
  the visitors change, in the lab and in your club's matches. The lab's clubs now wear their own colours
  ([#41](https://github.com/ch-leon/big-coach-basketball/issues/41)).
- **Matches read better on a phone.** Both sides' names show whole on the scoreboard, a dunk
  and its AND ONE! are one call, the dunk reel plays when it opens, and the highlights always have
  the basket that won an overtime
  ([#64](https://github.com/ch-leon/big-coach-basketball/issues/64),
  [#82](https://github.com/ch-leon/big-coach-basketball/issues/82),
  [#66](https://github.com/ch-leon/big-coach-basketball/issues/66)).
- **The club game is on the web.** The [public site](https://ch-leon.github.io/big-coach-basketball/) opens the
  club game, and the match lab and dunk reel keep their own links
  ([#103](https://github.com/ch-leon/big-coach-basketball/issues/103)).
- **Club life speaks basketball.** Every sponsor, mission, mini mission, outreach day and piece of gear
  now reads as basketball: Buzzer FM is the local radio, the club that finishes first wins the Top of the
  Ladder Shield, and Dunks & Duds and Kev's Last Pair have basketball shoes in their pictures
  ([#99](https://github.com/ch-leon/big-coach-basketball/issues/99)).
- **Rival clubs with a way of playing.** The 23 clubs in the three leagues are the Bin Chickens, the
  Road Trains and the rest, each with a named coach, an offence, a defence and a rotation it keeps all
  season, and a squad picked to suit. You learn how a club plays by meeting it, or from a level 2
  Film Room. Lose a finals match or a close one and that club can become your main rival, and the game keeps
  the score between you. Careers already going get the new clubs' names
  ([#90](https://github.com/ch-leon/big-coach-basketball/issues/90)).
- **Your club plays basketball.** A new career starts with basketball players, plays a whole season of
  basketball matches you can watch, and rolls into the next one
  ([#85](https://github.com/ch-leon/big-coach-basketball/issues/85)).
- **The home court has four levels.** Each has its own building on the grounds and its own arena on
  match day, with folding chairs in the Tin Shed and spotlights in The Arena
  ([#86](https://github.com/ch-leon/big-coach-basketball/issues/86)).
- **Every building level does something you notice.** Bigger drills, a sharper scout report, fresher
  legs after a big game and your sponsors' signs beside the court, and each Build card says what the next
  level changes ([#88](https://github.com/ch-leon/big-coach-basketball/issues/88)).
- **Drills look like basketball.** The Shooting Cage has a hoop, the Stairwell is the home court's stand, the
  film is of a basketball play, and up to five of your players are in the picture
  ([#89](https://github.com/ch-leon/big-coach-basketball/issues/89)).
