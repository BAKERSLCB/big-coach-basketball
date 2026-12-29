# Weekly practice

**29 December 2026 · Built. The numbers are measured (§5).**
Issue: [#290](https://github.com/ch-leon/big-coach-basketball/issues/290) · [Match spec §6 and §7](basketball-live-match.md#6-tactics) ·
[Tuning reference](basketball-tuning.md#practice)

Drills make players better. Practice makes the team better at what it runs.

## 1. What the coach does

Each week the team practises one thing: an offence, a defence or a set play. There are 14 of them (five, three and six).
Whatever he practises gets **sharper**. Everything else **fades** a little. How sharp each thing is runs from 0 to 100 and is
always on show.

| Sharpness | Word |
|---|---|
| 0 | New to it |
| 1 to 34 | Rusty |
| 35 to 64 | Getting there |
| 65 to 89 | Sharp |
| 90 and over | Second nature |

- **Where.** Training ▸ Practice. It is free: the cost is everything else he could have practised.
- **It stays as he left it.** The choice carries on every week until he changes it. He can't change the pick while a match is on or parked.
  (The game plan itself still can be under a parked match, and practice left alone follows it: [#295](https://github.com/ch-leon/big-coach-basketball/issues/295).)
- **Left alone, the team works through the game plan.** It practises whichever thing in his plan is least sharp. That is the
  setting a career starts on, so nobody who ignores the screen falls behind.
- **It counts this week.** Practice happens before the match, trials included.
- **The Game plan shows it**, and so do the picks at the tip, at a break and in a timeout. Each offence, defence and set play carries its sharpness, so changing the plan on the night has a price
  he can see.

## 2. What it does in a match

Sharpness only ever helps, and nothing at 0 plays exactly as it did before practice existed.

| What is sharp | What happens |
|---|---|
| The offence being run | Better looks: a little more make % on every shot from the floor. Safer passes. |
| The defence being run | The other way for the side with the ball, and a little stronger: worse looks, and more passes picked off |
| A set play | The shot it makes goes in more often |

It follows the plan. Change offence at a break and the side has whatever sharpness it has in the new one, often none.
No dice are added, so a side with no practice plays every seed as before.

## 3. Rivals

Rival clubs practise too, by the same weekly rule, for as many weeks as the player's club has. Each works through its own offence,
defence and set plays, as the player's does when left alone. So the league as a whole gets no easier and no harder, and a coach who never opens the
screen is level with them. A rival's second plan, for when it is well behind, is never practised.

A career saved before practice existed starts with everything at 0 on both sides.

## 4. What makes it a choice

- **Narrow or wide.** Two things practised in turn stay near the top. Five in turn settle around the middle.
- **Now or next month.** The offence that beats next month's zone is worth having sharp by then, and practising it lets this week's plan fade.
- **Steady or surprising.** Swapping plans for each rival still pays, and practice makes it pay a little less.

## 5. Size

60 v 60, against the same side with no practice, shot luck out, ± one standard error. The runs are in the [tuning reference](basketball-tuning.md#practice).

| | Wanted | Measured |
|---|---|---|
| One offence at 100 | 2 to 4 more wins in 100 | +2.8 ± 0.8 |
| One defence at 100 | 2 to 4 | +2.7 ± 0.8 |
| Three set plays at 100 | 1 to 4 | +1.4 ± 0.8 |
| Two things at 95 v everything at 60 | Under 3 | +1.0 ± 0.8 |
| Both sides equally sharp | Every band in the match spec's §12 still met; alley-oops no higher than before practice | No band moved. Alley-oops 2.4 a match with and without |
| Any rival's share of wins in its league, all sharp | 53% or under | The Blowflies, the strongest, 52.9% ± 0.5; 52.5% ± 0.5 with no practice |

## 6. Numbers and code

- `src/data/practice.ts`: what a week adds, what a week takes, the words.
- `src/systems/practice.ts`: the weekly rule, for both the club and its rivals. `practiceGain(state)` is what a week adds for the club;
  a practice coach ([#116](https://github.com/ch-leon/big-coach-basketball/issues/116)) plugs in there and nowhere else.
- `practice.*` knobs in `src/match/hoops/knobs.ts`: what sharpness is worth in a match. The match knows a sheet's sharpness and nothing about weeks.
- The save keeps the pick, the sharpness of each thing and how many weeks have been practised. A save that cannot be read there starts
  practice again and never costs the career.

## 7. Not in this piece

- A practice coach who sharpens faster: #116.
- Rehearsing one play with the two men who will run it: [#208](https://github.com/ch-leon/big-coach-basketball/issues/208). That one is about seeing the pair, and gives no bonus of its own.
- New signings who don't know the plays yet.
