# What to do next: a review of the live game (31 December 2026)

**The numbers** were measured on `9d535545`, the build that was live on 30 and 31 December 2026. **What is good, funny,
dull or worth doing first is opinion**, formed from scripts and still pictures. **The order of work is a proposal and is
Open** until the owner agrees it. Only the first seven small fixes are built, and
[#129](https://github.com/ch-leon/big-coach-basketball/issues/129) is still the build order.

## The short version

The match is already close, quick and good to look at. What is missing is around it:

1. **The coach isn't needed when it matters.** Highlights hardly ever stops for a last shot, and we could not measure
   any gain from live calls.
2. **Nobody else in the league is trying.** Rival clubs sign nobody during a season and barely get stronger from one
   year to the next.
3. **The club hardly celebrates.** A grand final starts like a trial match, a club great leaves in one inbox line, and
   the season ends in small text.
4. **Nobody has played a whole season yet, as far as the project records show.** That test
   ([#104](https://github.com/ch-leon/big-coach-basketball/issues/104)) could reorder everything below.

So: fix the few things that would spoil a first season, play one, then make the coach matter.

## Does coaching matter?

Yes over three seasons, and less than it should in the first. 30 simulated careers for each coach, same seeds, Normal:

| | Does nothing | Does everything |
| --- | ---: | ---: |
| League wins in season one, of 14 | 7.9 | 10.1 |
| Top four in season one | 22 of 30 | 30 of 30 |
| Title in season one | 3 of 30 | 11 of 30 |
| League wins over three seasons, of 42 | 16.9 | 31.9 |
| Sacked by the end of season three | 26 of 30 | 0 of 30 |

"Nothing" plays each week, takes the first answer on every event card and lets contracts run out. "Everything" also
renews, signs, trains, builds, runs drills, picks his best five and sets a game plan.

- **No single club job can be felt in season one.** Training points, buildings with drills, and signings each moved it by
  less than half a win on their own. Preparing for matches stood out, at about one win. Everything a coach does, taken
  together, is worth about two.
- **Getting better is hard to notice.** Until a club is about 20 points clear of its rivals, every five rating points are
  worth about one more win in 14 games (842 simulated seasons, mostly in the first league). The ladder can't show an upgrade
  working, so the match has to.
- **Keeping your players is worth nothing in the first season and about three wins in the third.** Renewing a contract has
  no fee. It is one of the biggest decisions in the game and it is a free tap.
- **A sensible offence and defence is worth about 6 wins in 100**, a little under one a season. We could not show that live
  calls, timeouts or automatic minutes add anything. A scripted coach made those calls, so a sharp person may do better.

## First: small fixes

### Before the owner plays a season

**Built on 31 December 2026, after the owner's yes to N2 ([#301](https://github.com/ch-leon/big-coach-basketball/issues/301)).** The table is what was seen before.

| Fix | What we saw |
| --- | --- |
| **Keep the money pop-up off TIP OFF** | Tap Play Week while the week's money is counting and the pop-up covers the button for about four seconds. If someone has points to spend, a tap there opens his page over the match. |
| **Let a late winner breathe** | The bench already runs on to mob the scorer, but the full-time card covers it 1.6 seconds after the horn. About one match in ten has a winner that late. |
| **Show the whole finish** | In close games Highlights shows about a third of the last minute's clock. In one test, 27 of 152 late scores that levelled it or changed the lead were never shown. Showing everything when it is within 3 with 30 seconds left adds about 23 seconds to a third of matches. |
| **Say it's the grand final** | The tip-off card for a grand final or a Cup final looks the same as a trial's and never says what the match is. |
| **Mark your side on the scoreboard** | The home club is always on the left, so yours swaps sides when you play away. Fouls sit against the score and read like "FO 0". |
| **Stop the report's label printing over itself** | It happens when the result and the round make a long line, such as "Loss by 6, Week 12, round 6". |
| **Fewer shared surnames** | Most players share the same 60 surnames, and 147 of 184 rival clubs had one in common with the coach's squad. Headlines read as if they are about the wrong man. |

**Playing on an iPhone?** Add the game to the home screen before starting a club, and play only from there.
[WebKit's published rules](https://webkit.org/tracking-prevention/) let Safari delete a site's saved data after seven days
of use without a visit. Home screen copies are exempt, but they can't see a club made in Safari, so we expect one added later to
open empty. **We have not tried this on a real iPhone.**

### Before anyone else gets the link

| Fix | What we saw |
| --- | --- |
| **Tell iPhone players the same** | The game's own home screen tip shows before the guide starts instead of after it ends, so most of it is hidden. It doesn't mention saved clubs. |
| **A basketball icon and a proper link** | The live icon is a rugby field with goalposts. A basketball one is already drawn and unused. A shared link has no picture or description. |
| **A "Tell us" button** | A player can't report a problem from the game, and crashes on the public link reach nobody. |

## Then: the big moves, in order

Each one opens with how it could play. **None of that is in the game yet.** The last shot goes first because its stop is
already in the plan, and the end of a close game is where the coach is missed most. Rivals go second because contract day
needs them. Both change match or season results, so they are built one at a time. Moves 3 to 5 change no results and can be
built alongside.

### 1. The last shot is yours ([#114](https://github.com/ch-leon/big-coach-basketball/issues/114))

*One down, nine seconds left, your ball. The match stops and asks who shoots, who screens and where. Then you watch it.*

A coach had the ball late, level or up to three behind, in 111 of 456 matches: three or four times a season. Highlights
stopped in the last minute in only 7 of those.

Build it in two steps. First the match stops and offers the plays and calls the game already has. Choosing the shooter, the
screener and the spot comes after. Alongside the first step, look at what a well-timed call is worth, because today we can't
show it is worth anything. That changes match results, so it needs its own balance run. It is not a bonus for opening the
board, which #114 rules out.

### 2. A league that fights back ([#120](https://github.com/ch-leon/big-coach-basketball/issues/120))

*A rival signs the centre you were saving for. Their coach tells the paper he is sick of your trophy photo.*

Rival signings are switched off in this league. In 27 saved seasons, not one player joined a rival during the year. Premier
rivals' best fives rated about 68 on average every season, while coached clubs' best fives closed theirs at 74 to 94. None of
1,734 inbox messages named another club, though the match report's newspaper story does.

The rule for rivals signing already exists, and turning it back on needs a balance run first. #120 only plans rival answers
late, in Premier. This would start them in the first league.

### 3. Tell me why (follows [#34](https://github.com/ch-leon/big-coach-basketball/issues/34), with [#204](https://github.com/ch-leon/big-coach-basketball/issues/204))

*"You won it on the boards, plus 6. Your threes went cold, minus 5."*

The match lab works this out well. The club's version shows only after a loss, folded shut at the bottom of the report, and
in 19 of 26 losses its first reason was the squad's rating, not the match. Use the lab's reasons, put them at the top, and show
them after wins too.

### 4. Your decisions turn up on your court (new)

*Pick the bucket for the leaking roof and there is a bucket in the corner next home game. Take the mattress money and the sign
says Snooze Dome. After three seasons no two gyms look the same.*

This is the idea someone would tell a friend about. The 52 weekly story cards are the funniest thing in the game and change only
numbers, and a season shows about seven of them. Another 70 player nicknames, a gag for each of the 23 rival clubs and their venue
names are written and never shown. Start with eight cards, for looks only, so results don't move.

### 5. Give the club the match's voice (new)

The big match words work because each is one crisp thing. On five of the 17 club screens measured, more than half the letters are
under 12 pixels, and no club lettering is over 19. The big match words start at 39 to 51 on the same phone. Worst first:

- **Ladder.** The top three of eight clubs fit on a big phone and one on a small phone. Finish 4th, the last finals place, and
  you have to scroll to find yourself.
- **Match report.** About 1,200 pixels of story, box score and shot chart in a slot about 200 tall.
- **End of season.** After a year without a final, two columns of small text, then a form to choose a league even when only one is open.
- **A player's page.** A thumbnail on a mostly empty page, though the same man stands full height before every match.
- **Farewells.** The captain of a club's first title side, there for three titles, retired in one quiet inbox line. He stays in the
  club's History, but nobody says goodbye. The send-off is planned in [#121](https://github.com/ch-leon/big-coach-basketball/issues/121).

### 6. Contract day (part of #120)

*Your best players sit down with you. One wants money, one wants a starting spot, one has an offer. You can't keep them all.*

It needs move 2 first, because today no rival would make the offer.

## Stop, or fold into something bigger

- **Pause the rest of the movement and player-look work** the owner asked for on 26 December: readable screens and rolls
  ([#212](https://github.com/ch-leon/big-coach-basketball/issues/212)), dunks and blocks
  ([#213](https://github.com/ch-leon/big-coach-basketball/issues/213)), dribbling, catching, defensive footwork and rebounding
  ([#217](https://github.com/ch-leon/big-coach-basketball/issues/217) to [#220](https://github.com/ch-leon/big-coach-basketball/issues/220)),
  each player's look ([#222](https://github.com/ch-leon/big-coach-basketball/issues/222)) and signature moves
  ([#223](https://github.com/ch-leon/big-coach-basketball/issues/223)). About 30 of the 53 pull requests merged from 26 to 30
  December were about how players move. It was worth doing and it looks good. Fix what looks broken, and let a played season say what is next.
- **Fold the small rival stories into move 2**: the rematch notebook (#205) and a rival who remembers (#211). On their own, press
  answers (#122), promised minutes (#206), two-man practice (#208), the bench's big night (#209) and the Cup upset revisited (#210) are
  pleasant extras.
- **Wait on the best-of-three final** ([#118](https://github.com/ch-leon/big-coach-basketball/issues/118)) until one final looks like a final.

## Leave alone

The length and pace of Highlights outside the finish, the spread of scores, the slow-motion last shot, the starting-five card, the
Monday back page, the grounds, the drill scenes, awards night and the writing. The basics are sound: 27 coached seasons with no
stuck week, illegal squad or broken save, and nine careers saved on 24 December still open.

## For the owner to decide

| | Question | Recommendation |
| --- | --- | --- |
| **N1** | Pause the rest of the movement and player-look work until a season has been played? | Yes |
| **N2** | Do the first list of small fixes as one batch, then play a season (#104)? | Yes |
| **N3** | Build the last shot (#114) and rivals who fight back (#120) before moods on court (#113) and traits that fire in play (#115), both in milestone 2, and before the rest of milestone 3? | Yes, one at a time, the last shot first |
| **N4** | Turn rival signings on from the first league? | Yes, after a balance run |
| **N5** | When must careers be kept? This is W6 in the [plan](../plans/2026-12-basketball-whole-game.md#working-assumptions). | From the day milestone 1 is signed off, as the plan proposes. Until then an update can wipe a career, and the title screen should say so before anyone else gets the link |
| **N6** | Build moves 3 to 5 alongside, starting with 3? Moves 4 and 5 are new and need issues. | Yes. Contract day waits for move 2 |

## How it was checked

Seven reviews, each run by an AI agent, looked at coaching, matches, screens, long careers, the rugby league game this one came from,
similar games, and what a new player meets. Three more agents then tried to disprove every finding marked important, with their own
seeds, pictures or reading of the code. This page uses their corrected figures.

These claims came up on the way and were wrong. They are listed so nobody repeats them:

- *Coaching between matches does nothing within a season.* It is worth about two wins of 14.
- *Money can't buy better players.* It can, if you let someone go. The salary cap is the usual limit.
- *Staff are worth nothing.* The test coach hired them and never used what they do.

**Limits.** The coaches were scripts. Pictures came from a desktop browser at 844x390 and 667x375, not a phone. Nobody listened to the
sound. Most of the evidence covers three seasons, and only two careers ran to eight. The review's scripts are not in the repository.
