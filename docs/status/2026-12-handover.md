# Handover: match words and the review of the live game (31 December 2026)

For whoever picks this up next, person or agent. It was written when the live
game was `main` at `9d535545`.

## Where things stand

| Work | State | Where |
| --- | --- | --- |
| Big crisp words for the big plays | **Merged and live**, 30 December | [#297](https://github.com/ch-leon/big-coach-basketball/pull/297), closing [#296](https://github.com/ch-leon/big-coach-basketball/issues/296). Undo with `git revert 9d535545` |
| Leftovers from that work | **Not started.** Three small items, labelled `triage` | [#298](https://github.com/ch-leon/big-coach-basketball/issues/298) |
| Review of the live game | **Finished.** No game code changed | [What to do next](2026-12-whats-next.md) |
| Seven small fixes before a first season | **Built**, 31 December, after the owner's yes to N2 | [#301](https://github.com/ch-leon/big-coach-basketball/issues/301) |
| The rest of what the review proposes | **Nothing built, no issues filed.** Waits on the owner's answers to the other questions | [The questions](2026-12-whats-next.md#for-the-owner-to-decide) |
| The winning bench's turn before the cheer | **Someone else's work**, checks green, a draft the owner asked not to merge yet | [#299](https://github.com/ch-leon/big-coach-basketball/pull/299) |

## What to do next

1. Get the owner's answers to the questions still open: N3 to N6.
2. The first list of small fixes is built ([#301](https://github.com/ch-leon/big-coach-basketball/issues/301)). For a late winner the full-time card now
   waits 3.2 seconds in a club match, so **#299 has more room for the bench's turn** than the 1.6 seconds it was drawn for.
3. The owner plays a full season on a phone ([#104](https://github.com/ch-leon/big-coach-basketball/issues/104)). Write down
   what annoyed them and reorder the rest from that.
4. Then [#114](https://github.com/ch-leon/big-coach-basketball/issues/114), with the match stopping for a last shot as its first
   piece. [Its design](../specs/basketball-clipboard.md) is written.
   After it, [#120](https://github.com/ch-leon/big-coach-basketball/issues/120), starting with a balance run on rival signings.

If the order changes, update [#129](https://github.com/ch-leon/big-coach-basketball/issues/129) and the
[roadmap](../hub/roadmap.md) in the same change. Only one piece of work that changes match results goes at a time.

## Where the small fixes are

The first seven are built ([#301](https://github.com/ch-leon/big-coach-basketball/issues/301)). The last two, for before anyone else gets the link, are not.

| Fix | Start here |
| --- | --- |
| Money pop-up over TIP OFF | `src/ui/weekStart.ts`: a tap while the money counts calls `showReceipt()`. The pop-up then stays for `receiptHold` (4 seconds) unless it is tapped away or the screen changes, and a match opening does not count as a screen change |
| Late winner | `fullTimeBeat` in `src/match/club/fullTime.ts`; the bench's run is `benchRush` in `src/match/hoops/view/ending.ts` |
| The whole finish | `REEL` in `src/match/hoops/highlights/moments.ts`: `closingShare` caps the late plays and a miss counts only inside `lastShots` |
| Say it's the grand final | The tip-off card is `src/match/hoops/view/scoutCard.ts`, made in `src/scenes/clubMatch.ts`. The match lab uses the same card |
| Your side on the scoreboard | `src/match/hoops/view/scoreboard.ts` |
| Report label | `resultTag` in `src/ui/screens/matchReport.ts` |
| Shared surnames | a new club's players are dealt by `src/content/career/openingAllocation.ts` from the fixed list in `players.v1.ts` beside it |
| iPhone tip | `whenTutorialDone` in `src/ui/tutorial.ts` is asked before the guide has started, so it shows at once |
| Icon | `scripts/gen-icons.mjs`; the unused drawing is in `docs/design/big-coach/assets/family/` |

## Things worth knowing

- **Words over the court** are page elements, not drawn on the game canvas: `src/match/hoops/view/callouts.ts`. The rules and the reasons are in
  [the art spec](../specs/basketball-art.md). That spec also records that they replaced the earlier one-headline rule.
- **A long simulated career** comes from `scripts/soak.ts`. The [staff money report](2026-12-staff-money.md) has a command to copy. Its simulated
  coaches don't let anyone go to make room for a better player, so be careful what you conclude about signings.
- **A whole season in a browser** is `npm run e2e:club`. Run it before merging anything that changes a week, a match or a season's end.
- **A scripted coach is not a person.** Several first findings in the review were wrong because of what the script never did, or because
  too few careers were run. Try the claim by hand, or with more seeds, before writing it down.

## Not checked

- A real phone, for the match words or for anything in the review. The iPhone home screen and saved-data points need one before
  the link goes to anyone else.
- Sound. Nobody has listened to it for this review.
- The review's own scripts were throwaway and are not in the repository. Its method and sample sizes are in the review.
