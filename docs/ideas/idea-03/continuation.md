# Idea 3, step 6: the continuation story

Written 2026-11-08 02:39 on the learning years (2022 to 2025-11-06). The sealed year is not read. The rules are in
`rules.md` 2026-11-08 02:22 and 02:31. Every number is in `continuation-numbers.md`, printed by
`node cockpit/research/ideas/idea-03/continuation.js learning`, `python cockpit/research/ideas/idea-03/strict.py learning
--paths cont-paths-play.jsonl --out cont` and `node cockpit/research/ideas/idea-03/cont-report.js`.

## The story, for a yes or a no

**On the learning years there is no continuation trade to take.** London touched an untouched Asia level on 4,494
coin days. On 2,200 of them (49.0 percent) no 5m change of character against the sweep held to London's close. The day
kept going the push's way, or went nowhere. That share is close to one half in every year (46.7, 47.7, 50.6 and 50.9
percent) and in every coin group (majors 47.2, large 46.1, thin 55.4).

**What you named does not tell the two kinds of day apart.** None of your candidates moves the share of continuation
days by more than chance does:

| Your candidate | What it did | Counts |
|---|---|---|
| A 5m or 15m break with the push in the first 30 minutes | 50.7 percent continuation with a break, 52.7 without | no |
| Daily swing with the push | 49.0 against 48.9 | no |
| 4H swing with the push | 47.7 against 50.2 | no |
| 15m and 1H swings both with the push | 48.1 percent, 1.3 points under the rest | no |
| 15m RSI and 5m RSI at the touch | every bucket within 3 points of the rest, except 5m RSI under 50 on the push's side (142 events, 57.0 percent, interval across 0) | no |
| Touch volume 1 to 2 times the hour before | 56.0 percent, 8.5 points over the rest (3.7 to 13.4), the same way in all four years | no, under the shuffled count |
| The previous day's level taken by the touch | 47.2 against 49.4 | no |
| Daily, 4H and 1H swings all with the push (the Nexus combination) | 46.5 percent, 3.1 points under the rest | no |
| A day or week level 0.5 to 1.5 Asia ranges beyond the level | 52.3 percent, 5.0 points over the rest (1.7 to 8.4), all four years | no, under the shuffled count |

A share counts only when it is clear of 0 from whole days, the same way in all four years, and larger than what
shuffling the kinds among each day's events gives (95th percentile 23.5 points). Touch volume and the level beyond
are clear of 0 in every year, but they are a third of what chance reaches, or less.

**What the reading found on its own is mostly the clock.** One bucket counts: a touch more than 120 minutes into London
is a continuation day 76.2 percent of the time (953 events, 34.6 points over the rest). Most of that is how the kind of
day is defined. A touch in London's last hour leaves little time for a 5m change of character to close before London
ends. The reading saw this before the count that kept it (`rules.md` 02:31). The other leans, each clear of 0 in all four
years and under the shuffled count: a fake move first (58.2 percent), London opening in the third of the box farthest from
the touched level (58.7), four or more coins already at the same side (53.9).

**The continuation trade loses or breaks even.** Two moments the push's way, each with a market entry and a limit back at
the Asia level, stops at the far side of the level, the same targets and windows as the reversal: 120 variants on 7,727
moments. None passes the screen. The plainest one, a market at the first 5m close beyond the level, stop at the far side,
target at the nearest live level of 1R or more:

| Trades | Win rate | Break even | R a trade | Day interval | Random entry | Difference |
|---|---|---|---|---|---|---|
| 3,630 | 43.3 | 40.0 | -0.001 | -0.150 to 0.132 | -0.055 | +0.056 (-0.074 to 0.191) |

By year -0.137, -0.095, +0.104 and +0.121R. The limit back at the level does worse (1,800 fills, 20.9 percent won,
-0.328R a trade). The best difference against the random entry over the 120 variants is 0.149R, under the shuffled
95th percentile of 0.750R.

**Even knowing the day was a continuation day does not make the trade pay.** On the 1,805 continuation days that
gave the market entry at the first close, it reached 1R before its stop 58.0 percent of the time, 1.5R 51.3, 2R 45.0
and 3R 36.4. No target was reached in 6 of 10 cases, and the 1R target lost 0.030R a trade on those very days. The push
that makes a continuation day is often over by the time a 5m candle closes beyond the level.

## The rule at the touch

The only bucket that counts gives this rule: a touch more than 120 minutes into London says continuation, an earlier
touch says reversal.

| Year | Events | Named continuation | Rule right | Always the more common kind |
|---|---|---|---|---|
| 2022 | 1,132 | 233 | 63.3 | 53.3 |
| 2023 | 1,133 | 242 | 64.2 | 52.3 |
| 2024 | 1,163 | 239 | 60.2 | 50.6 |
| 2025 | 1,066 | 239 | 61.0 | 50.9 |

It is right about 62 percent of the time against about 51 for always naming the more common kind. It says little about
the market: a late touch has no room left for your reversal inside London. Inside that bucket the continuation trade
still passes no screen (0 of 120). The market at the first close, stop at the far side, 2R target won 42.6 percent of 678
trades, +0.071R a trade (-0.099 to 0.243), t 0.82, above the random entry by 0.127R (0.010 to 0.248), above 0 in all four
years. That is a lean, not a trade.

## What this means for the idea

- The reversal and the continuation are close to a coin flip at the touch, and nothing the reading sees at the touch,
  apart from the clock, moves it.
- No continuation trade goes to step 7. The step 6 gate is not passed by any variant.
- Two questions for you are in `progress.md` (14 and 15): the late touch, and the touch volume and level beyond.
