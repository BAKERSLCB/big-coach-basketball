# Club money with paid staff (29 December 2026)

Issue [#116](https://github.com/ch-leon/big-coach-basketball/issues/116), [spec](../specs/basketball-staff.md). **Real wages, half fees and
limited places leave club money where it was.** Five spending styles played 30 five-season careers each on `0facd6d4` (before) and
`d8cda740` (after), on the same seeds, 61 to 90: 300 careers. Normal, with rival games on quick scores.

| Mean per career | Wins before | Wins after | Change [95% range] | Closing cash before | after |
| --- | ---: | ---: | --- | ---: | ---: |
| Balanced | 49.4 | 48.0 | -1.4 [-3.6, 0.7] | $149,600 | $170,400 |
| Building first | 46.9 | 48.2 | 1.3 [-0.5, 3.1] | $157,000 | $150,800 |
| Cap upgrade first | 49.0 | 46.6 | -2.4 [-4.9, 0.2] | $113,900 | $113,400 |
| Conservative | 47.7 | 46.7 | -0.9 [-2.9, 0.9] | $208,000 | $193,300 |
| Recruitment first | 48.7 | 48.7 | 0.0 [-1.7, 1.8] | $183,800 | $178,800 |

- **Cash is level.** The mean close is $76,400 in season one, up from $67,600, because fees are lower, and $161,700 in season
  five against $162,500.
- **No runaway cash.** The most any club closed a season with was 69% of its payroll, against 70% before. The line is 100%.
- **No club stuck.** No run reported a problem, and no club went a season unable to buy anything.
- **Building first is not behind.** It was 2.5 wins behind balanced on these seeds [-4.1, -0.8] and is now level: 0.2 [-1.7, 2.1].
  That is a comparison of simulated coaches, not a promise: [#161](https://github.com/ch-leon/big-coach-basketball/issues/161) still owns it.
- **Two of 150 clubs were sacked, against none.** One conservative and one cap-first club ran out of the board's patience in seasons four and five, with
  $105,000 and $50,000 in the bank. Two against none is within luck, and neither was short of money. Watch it in #161.
- **Cap upgrade first may be a little worse off**: its range only just takes in zero.

It does not cover Easy or Hard, a sixth season, or the Practice Coach.

```bash
npx vite-node scripts/soak.ts -- --personas strategies --career-mode league --climb --quick-rivals --difficulties normal \
  --seasons 5 --first-seed 61 --seeds 30 --jobs 4 --json staff.json --report staff.md
```
