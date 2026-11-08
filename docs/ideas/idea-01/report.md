# Idea 1: London reaches an untouched Asia level, the report

Written 2026-11-08 02:51 for the trader, who did not watch the study. Plain words, every number from a command in
`findings.md`. The levels are the skill's: shown, holds on the learning years, leans, not shown, unknown.

## The verdict

**No setup.** Your reversal trade, exactly as you described it, loses on the learning years and on the sealed year.

| | Trades | Won | Needed to break even | R a trade | Random entry after the same moment |
|---|---|---|---|---|---|
| Learning years, 2022 to 6 Nov 2025 | 2,163 | 33.4 percent | 39.5 percent | -0.115 (-0.243 to 0.002) | -0.048 |
| The sealed year, 7 Nov 2025 to 7 Nov 2026, read once | 632 | 33.1 percent | 39.5 percent | -0.062 (-0.207 to 0.092) | -0.082 |

It fails the gate at check 3: none of its 24 neighbours (stop a quarter nearer or farther, other targets from 1.5R to 3R,
the window trimmed) earns above 0R. It is above 0R in 1 of 4 learning years and below the random entry. On the account
(+10 percent before -6 percent, 1 percent risk) it passes 24.4 percent of the runs on the learning years and 28.8 percent
on the sealed year. `VALIDATION.md` has every check.

## What was shown

- **Observation.** London touched an untouched Asia level on 4,494 coin days of the learning years (24 percent of all
  coin days). The event table, the second reading and the cut test agree on every checked day.
- **Observation.** The code reads your trade the way you draw it: 25 of your 27 examples at the line the 5m change of
  character broke, and 20 of 27 found again on the sealed year.
- **Observation.** 1,279 of the 1,441 losers on the learning years followed every rule. Your trade does not lose because
  rules were broken. It loses because the market goes back through the sweep extreme two times in three.
- **Not shown, the continuation.** 49.0 percent of the events are continuation days, close to one half every year. None
  of your ten candidates (a break with the push, daily and 4H bias, 15m and 1H swings, RSI, volume, the previous day's
  level, the Nexus combination, a level beyond) tells them apart at the touch beyond chance. A trade the push's way after
  the first 5m close beyond the level breaks even (3,630 trades, -0.001R). `continuation.md` tells it as a story.

## What leans

- **The 15m change of character.** Entry at its close, stop at the sweep extreme, the level target: +0.046R a trade on
  the learning years (1,215 trades) and +0.109R on the sealed year (299 trades). In both, a random entry after the same
  moment earned almost as much (+0.030R and +0.081R), and neither interval clears 0. So the 15m change of character tells you the market will keep
  moving from there for a while, not which way more than chance. Its best corner (within 30 minutes of the touch, stop at
  half the sweep's distance) passed a screen on 82 trades, under the floor of 100.
- **The losers.** Your trade did a little better when no other coin had touched the same side yet, and when the first 5m
  close after the touch stayed beyond the level. Neither beats the shuffled count.
- **The continuation.** A touch with 1 to 2 times the hour before's volume, and a day or week level 0.5 to 1.5 Asia
  ranges beyond, lean to continuation in all four years, at a third of what chance reaches, or less.

## What is not shown

- Any refinement of your trade (step 5 chose none: no feature passed its test).
- Any continuation trade (0 of 120 variants passed the screen).
- A rule at the touch that tells reversal from continuation by the market: the one that counts (a touch in London's last
  hour says continuation, right 62 percent of the time against 51) comes mostly from the time left in London.

## What is unknown

- The stops at 50 and 150 percent of the sweep's distance and the window edges 15 minutes either way: not played.
- Whether your choice of days beats the code's: the examples cover three weeks only.

## Against the earlier study

The earlier study's best context on the same event earned +0.26R a trade on the learning years and +0.01R on its unseen year.
Your exact trade does not beat it: -0.115R and -0.062R.

## The mistakes made in this study, and what was done

| When | Mistake | What was done |
|---|---|---|
| 2026-11-07 17:55 | the first entry check read the candle's close, 15 of 27 | read again at the line, try 2, counted |
| 2026-11-07 19:15 to 22:55 | hand readings and code disagreed in turn, the stand in stop on the wrong side, a cut test missing the ledger | each fixed in a dated rules section, the cut test 0 differences |
| 2026-11-08 01:44 | numbers written before they were counted (34 of 40 cells) | corrected, every number now printed first |
| 2026-11-08 01:57 | the random minute knew the trigger was coming | drawn from the trade's own moment, steps 3 and 4 run again, the first runs withdrawn |
| 2026-11-08 02:12 | a limit gapped onto the stop made trades lose up to 80R on the fill's risk | the order's risk reported beside, the trade still loses (-0.082R) |
| 2026-11-08 02:31 | no floor on a bucket, a bucket of one event made the shuffled count read nothing | a floor of 30 events, the first run withdrawn |
| 2026-11-08 02:22 | 60 continuation variants counted where there are 120 | all 120 played and counted |
| 2026-11-08 02:49 | the sealed 15m record compared with another variant's learning number (+0.101R) | corrected to the same record, +0.046R |
| several | clock times guessed in headings | read from the clock before every heading |

## Questions for you

The full list is in `progress.md` (1 to 16). The ones that would change the study:

1. **The 15m change of character (12).** Is it a trigger you would trade, or a confirmation? It leans in both periods
   but no better than being in the market after it.
2. **The late touch (14).** Do you take a touch in London's last hour? If not, the event ends at 10:00 Berlin.
3. **Continuation in your words (15).** What do you see on a continuation day that the reading does not?
4. **The stop at the exact extreme (5) and a second sweep (6).** Many losers were stopped by a tick at the extreme, or
   by a second push through it. Would you place the stop beyond the next level instead? That is a new idea in your words.
5. **The Backtest page (16).** Nothing was imported because nothing held. Do you want your trade's 2,163 learning trades
   there anyway, to look at them?
