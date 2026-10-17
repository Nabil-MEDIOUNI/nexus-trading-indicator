# Phase 1: what each killzone does (v1, 2026-10-17)

98,343 killzones and pairs labelled on 15 coins over four years. These numbers are the 71,471 of the three training years (the
check year is kept for phase 5). Tables in `v1/`: `pairs.csv`, `chains.csv`, `chains_short.csv`, `after.csv`, `extremes.csv`,
`strong.json`. Every row is in `v1/labeled_days.csv` (25 MB, not in git, rebuilt by `study.js` from the labelling run).

## What happens

- **Against the session before it, each killzone splits in thirds:** London on Asia: nothing taken 34 percent, continuation 34,
  reversal 29, both sides 3. New York AM on London: 37, 32, 28, 3. New York PM on New York AM: 37, 33, 28, 3.
- **After a sweep, continuation is more common than reversal in every scenario** (about 50 to 57 percent against 40 to 50).
- **But the reversal happens more often at the real levels than at random levels of the same distance**: 5 to 10 points more in
  15 of the 40 scenarios, each in at least 2 of the 3 years. Those 15 are the strong scenarios (P1), all reversals. No
  continuation beat random.
- **The strongest:** New York PM when New York AM's high was taken before the open and PM reaches AM's low first, 48 percent
  reversal against 38 random. New York AM on London's low after London's low was taken before, 49 against 40. London on Asia
  when one side was taken before London and London reaches it again, 44 to 46 against 37 to 38.
- **The hour after a killzone keeps its direction 43 to 52 percent of the time:** a coin flip.
- **The day's high and low:** Asia makes 28 percent of them, London 7 to 8, New York AM 6 to 7, New York PM 8 to 10, and 43 to
  45 percent come outside the killzones.
- **Weekdays and weekends** read alike (the reversal within a few points either way).
- **Daily chains** (London, then New York AM, then New York PM): no chain holds more than 5 percent of days. The most common is
  London continuing and both New York sessions taking nothing (4.9 percent).

## What it means

A sweep alone does not say reversal. The edge is that real session levels turn price more often than random prices do, by 5 to
10 points. The next phases ask which structure, level and entry turn that into R.
