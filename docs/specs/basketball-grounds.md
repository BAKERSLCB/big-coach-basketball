# Basketball grounds and facilities

**24 December 2026 · The home court's buildings and arenas (§1), and what they are worth in a match, are built
([#86](https://github.com/ch-leon/big-coach-basketball/issues/86), [#87](https://github.com/ch-leon/big-coach-basketball/issues/87)); the rest is design.** [Whole game plan](../plans/2026-12-basketball-whole-game.md).
Numbers marked *(start)* are for testing.

## 1. The home court

It replaces the grandstand and the club pitch. It is always there, stands at the head of the
grounds, and the club's home matches are played in it.

| Level | Name | On the grounds | In the match |
|---|---|---|---|
| 0 | Tin Shed | Corrugated iron, one door, a ute out the front | Folding chairs, one flickering light, a low roof |
| 1 | School Gym | Brick, high windows, a bike rack | Benches on the far side, a borrowed scoreboard |
| 2 | Leisure Centre | Glass front, a car park, banners | Stands on both sides, a canteen queue |
| 3 | The Arena | Full stadium, floodlights, a forecourt | Full tiers, spotlights at tip-off, sponsor boards |

- It does what the grandstand did: gate money and Snags. Prices start at the grandstand's.
- **Home edge.** A full home court is worth up to 3 points of win share *(start)* at level 3, less
  at lower levels and with empty seats. It never applies at a neutral venue. The harness measures it.
- Away matches use the host's level: league 1 clubs mostly 0 and 1, league 2 mostly 1 and 2, league 3 2 and 3.
- As built: `src/systems/homeCourt.ts` picks the level and how full it is. Your crowd is the gate; a
  rival's level is fixed by its league and name, two clubs in three having the likelier one, and its
  crowd is 45% to 95% *(start)*. The spotlights fade in the first two seconds, and the shed's light
  stays steady for anyone with reduced motion on.
- The arena art takes a level and a crowd share. It changes no roll. The home edge goes on the team sheet.
- **The home edge, as built** ([#87](https://github.com/ch-leon/big-coach-basketball/issues/87)). The hosts' sheet carries `homeEdge`:
  0.25, 0.5, 0.75 or 1 for the court's level (`COURT_EDGE`). Half of it is the building, and half is how full it is, so an upgrade counts
  before the crowd has grown into it. At 1 the hosts' shots go in 0.6 points of % more often and the visitors'
  free throws 5 less. Over 13,000 even matches each way that is worth 2.1 ± 0.5 points of win share, and 0.5 of a point on the
  margin (`balance/homeEdge.json`). At a neutral venue, or with the gates shut, there is none. Matches between two rivals that nobody watches have none either.
- The Stamina drill, The Stairwell of Regret, moves here from the Team Gym: they run the stands.

### How the coach recognises the hall during play

28 December 2026 · Implemented for [#228](https://github.com/ch-leon/big-coach-basketball/issues/228),
building on [the first sideline pass](https://github.com/ch-leon/big-coach-basketball/pull/236).
The far wall can be outside the camera on a phone. Look at either key and the strip outside the lines.

| Hall | At playing zoom | Further back |
|---|---|---|
| Tin Shed | Heel marks on worn timber, scraps of safety tape on lino | Rusted iron, guarded extractors, a WIPE FEET notice and mismatched folding chairs |
| School Gym | Window panes reflected in varnish, green and gold stripes | Padded walls, open-book pennants and retractable timber bleachers |
| Leisure Centre | Pale maple, paired teal chevrons and a tiled edge | A glazed gallery, home and visitor sections and a striped canteen awning |
| The Arena | Alternating parquet panels, brass inlay and LED sponsor boards | Five tiers, moulded seats and fixed banks of lights above the club banner and title rail |

The committee’s HOME OF HARD KNOCKS sign stays above even a cheering back row. In the Arena
it moves to the wall behind the far basket, leaving the long wall free for verified titles and retired shirts.
The school’s own pennants show books. They record no achievements.

The Leisure Centre’s last five back-row tickets place those same supporters at the canteen rail.
Each appears only when their own ticket is taken. A closed gate leaves the counter and every seat
empty. Neutral games use mixed sections. The floor, empty furniture, signs and light reflections are
painted once on entry and reused during play. The [supporters](basketball-art.md#arena-reactions)
stay separate. All marks are fixed, with no added wear cost, attendance, home advantage or motion.

### Whose floor and which titles

28 December 2026 · Implemented for [#229](https://github.com/ch-leon/big-coach-basketball/issues/229).

The home club owns the centre circle. Visit Ballina and you get a prawn. Host them and
you get your winged bolt. Each of the 24 clubs has a drawing tied to its permanent ID,
inked in its home colours even when its players wear a change strip. A rename changes
the accessible name on the score strip and the paper. Both show the same drawings as
the court. Red and Blue in the lab and unknown clubs get plain shields. A neutral game
shows both competitors on the strip and in the paper, with a plain court and no home honours.

In the Tin Shed the paint is worn through. The School Gym lends the club a pennant rail.
The Leisure Centre lays the mark under varnish. The Arena adds brass inlay and hangs the
club banner below the lights. The four latest titles hang beside the basket on the long
wall, with the competition initials and season. MORE counts the older ones. Open the hosts’
titles on the Monday Back Page to read every recorded season and competition in full,
even when the camera crops the wall. With no wins, the space stays empty.

`src/systems/clubTitles.ts` reads the following evidence without changing the save.

- A league needs its completed final or the archived champion and matching final result.
  The saved division ID keeps a Local League win in the Local League after promotion.
- The Open Cup needs a settled honour receipt for the winner of a played final.
- The Champions Series needs a completed best-of-three or the recorded two wins in the
  closed season. The Concrete Classic needs the coach’s saved first place and three wins.

Where both fixture and archive survive, count the win once. A rival’s wins outside the
coach’s league can only be shown while the save retains evidence. A minor premiership,
a trial and an old flag without a dated result earn no banner. The first ten metres of
the long wall stay free for [retired shirts](https://github.com/ch-leon/big-coach-basketball/issues/121).
The [Cup keepsake](https://github.com/ch-leon/big-coach-basketball/issues/210) and
[practice grounds](https://github.com/ch-leon/big-coach-basketball/issues/231) are separate.

## 2. The other eleven

One currency or drill each, as in the [club loop](club-loop-stage-1.md), plus one effect the coach
notices. Stats still grow only through XP and drills, up to each player's ceiling.

| Place | Makes or trains | What the coach notices, by level |
|---|---|---|
| Outdoor Court (was Training Paddock) | Electrolytes; Speed, Handling | Hosts the 3x3 |
| Shooting Cage (replaces Team Gym) | Electrolytes; Shooting | The shooting drill, moved from the Coach's Office |
| Weights Room | Electrolytes; Strength | |
| Film Room (was Video Room) | Smarts; Hoops IQ | Scout report: 1 their main scorer, 2 their plan, 3 what they do when behind |
| Coach's Office | Smarts; weekly morale, as now | Live calls on offer: 2 with none, then 4, 6 and 8 |
| Physio Centre | Ice baths | Starting legs after a busy week: +3, +6, +9 *(start)* |
| Medical Bay | | Injuries heal sooner, as now |
| Canteen | Snags | Morale, as now |
| Academy | Smarts | Recruit quality, as now; the height range narrows from 10 cm to 7, 5 and 2 |
| Scout Office | Smarts; recruit quality, as now | Imports on the list: 1 with none, then 2, 3 and 4 |
| Sponsor Board | Snags | 3, 5 or 8 sign spaces; signed sponsors' boards show courtside |

**Levels have to be worth buying.** A drill trains up to 3 players today at every level. It becomes
3, 4 and 5 by the building's level *(start)*, so level 3 trains a whole five. In the rugby game a
development-first coach won 2.4 fewer games over five seasons than a balanced one
([evidence](../status/2026-12-spending-strategies.md)), measured with coaches who never ran a drill. The
[basketball check](../status/2026-12-basketball-money.md) has them drill.

**Every Build card says one thing in plain words**, for example "Level 2: the scout report shows how
they play". If a level has nothing to say, it should not be for sale.

**As built** ([#88](https://github.com/ch-leon/big-coach-basketball/issues/88)). `src/systems/facilityLevels.ts`
holds the sentence for each level, and a test fails if a level has none or repeats another's. Three rows wait
for their own features: live calls, imports and growing juniors. The 3x3 is
[#109](https://github.com/ch-leon/big-coach-basketball/issues/109).

- **Drills** take 3, 4 or 5 players by the building's level, and 2 in the Tin Shed, which has no level to buy.
- **The Shooting Cage** keeps the saved id `teamGym`. It opens after the first home game, with the Coach's
  Office, where it was round 8: Shooting could be trained from there before the drill moved.
- **Morale**: the Canteen and the Coach's Office each give 1, 2 and 3 morale a week by level. They gave 1, 1.6
  and 2.2, which rounding made the same at levels 2 and 3 for most players.
- **The Film Room's part of the scout report** shows in the club as soon as it is built, on the next-match card and the
  rival's page. The Analyst adds only what the Film Room does not: the matchup, and who should guard their star
  ([staff](basketball-staff.md) §2).
- **Legs** (`src/systems/legs.ts`): a player who plays 80% of a match or more starts his next one, within a
  week, at 91 instead of 100. The Physio Centre gives back 3, 6 or 9. Over 120 matches each, 51% of
  starters pass 80% on a tight rotation, 26% on standard and 2% on deep. A whole five at 91 won 44.9% of 2,000
  even matches, against 47.6% fresh (standard error 1.1 each), so it nudges a result and does not decide it.
  It applies to your club only; rival sides always start fresh.
- **The scout report** shows heights and areas with no Film Room. Two lines were measured over 5,600 matches
  and left out, because neither predicted enough to act on: a deeper bench was worth 0.23 points of margin
  (standard error 0.14), and being ahead in Shooting 0.54 (0.40).
- **Drill scenes** ([#89](https://github.com/ch-leon/big-coach-basketball/issues/89)): Chase the Ute on the road
  by the outdoor court, Hot Potato on it, Shoot It Past the Bins in the cage, the Stairwell of Regret up the
  stand, Pause It There, Gaz in the Film Room, Milk Crate Max-Out in the Weights Room and Ice baths at the
  Physio Centre. Each runs 3.3 seconds, can be skipped and has room for five.
- **Sponsors' signs** go up at home games in the order they signed: five along the far sideline, then the far
  baseline. The Tin Shed and School Gym have no other hoardings.

## 3. Layout

- The home court sits where the grandstand and pitch were, about twice the size of any other building.
- The other eleven use the existing plots.
- Players are seen where they train: shooting in the cage, running the stands.
- Matchday changes the place: cars, a queue, lights, and an away bus.

## 4. Open

- Whether each level needs new art for all eleven, or only the home court in milestone 1.
  *Recommendation:* only the home court; the others keep their three existing sizes with basketball props.
- Whether you can walk inside the home court between matches. *Recommendation:* not planned.
