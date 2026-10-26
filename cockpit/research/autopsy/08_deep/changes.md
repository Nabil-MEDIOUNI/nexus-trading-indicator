# The changes of round 1 (stage 5)

Written 2026-10-25 20:55 Berlin by `08_deep/changes.py`. The rules and the ten changes with their three values: `00_rules.md`, "Stage 5, round 1: the changes", written before this ran. The eight families' trades on the four years (7144 trades, 5246 in the learning set, 1898 in the hold out), each with its own setup's stop, target and entry, one trade per coin at a time, the account rules of the trader. The shuffled control: the same change on outcomes shuffled inside each window, side and year of the learning set. Passes per year: the learning set holds three years of weeks.

**Before any change (the learning set):** 4496 trades at 58.0 percent, +0.451R a trade, by year 991 at 58.1 / 1114 at 58.5 / 1078 at 58.8 / 1313 at 56.9, accounts 62 passed and 1 failed (20.7 passes a year). On shuffled outcomes: 56.7 percent, 6 passed and 0 failed.

| Change | Value | Trades | Won | Lift | Shuffled lift | Trades kept | R a trade | By year | Passes | Fails | Passes a year | Shuffled passes a year | Holds |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Trade only when the 4H EMA is between its lines | one form | 1334 | 61.9 | +3.9 | +2.0 | 0.30 | +0.548 | 286 at 61.5 / 327 at 61.2 / 330 at 62.4 / 391 at 62.4 | 32 | 1 | 10.7 | 20.3 | no |
| 2. No entry when the turn closed within a few minutes of the take | within 15 minutes | 4112 | 57.7 | -0.3 | +1.1 | 0.91 | +0.442 | 889 at 58.5 / 1027 at 59.1 / 990 at 57.1 / 1206 at 56.4 | 56 | 1 | 18.7 | 19.7 | no |
| 2. No entry when the turn closed within a few minutes of the take | within 30 minutes | 3557 | 58.2 | +0.2 | +2.7 | 0.79 | +0.456 | 779 at 59.2 / 868 at 58.6 / 865 at 59.1 / 1045 at 56.5 | 53 | 1 | 17.7 | 19.3 | no |
| 2. No entry when the turn closed within a few minutes of the take | within 45 minutes | 2876 | 58.4 | +0.4 | +3.4 | 0.64 | +0.461 | 620 at 58.5 / 710 at 59.2 / 722 at 60.1 / 824 at 56.3 | 48 | 4 | 16.0 | 20.0 | no |
| 3. No entry when the take candle itself closed straight back inside the level | one form | 2960 | 58.5 | +0.5 | +0.2 | 0.66 | +0.462 | 628 at 58.8 / 732 at 59.0 / 732 at 59.0 / 868 at 57.4 | 49 | 2 | 16.3 | 20.7 | no |
| 4. Trade only when the 4H moves | 4H ATR at least 1.4 percent | 3538 | 57.9 | -0.1 | -0.4 | 0.79 | +0.448 | 833 at 58.5 / 692 at 57.1 / 919 at 59.6 / 1094 at 56.6 | 59 | 5 | 19.7 | 20.0 | no |
| 4. Trade only when the 4H moves | 4H ATR at least 1.8 percent | 2618 | 57.8 | -0.3 | +0.3 | 0.58 | +0.444 | 656 at 58.1 / 446 at 55.6 / 695 at 60.6 / 821 at 56.3 | 50 | 2 | 16.7 | 20.0 | no |
| 4. Trade only when the 4H moves | 4H ATR at least 2.45 percent | 1334 | 59.4 | +1.3 | +2.5 | 0.30 | +0.484 | 362 at 55.5 / 212 at 56.1 / 386 at 64.8 / 374 at 59.4 | 34 | 1 | 11.3 | 19.3 | no |
| 5. Room ahead, no 4H FVG near in the trade's direction | no 4H FVG within 3.6 percent | 3494 | 59.0 | +1.0 | +0.6 | 0.78 | +0.475 | 797 at 59.0 / 855 at 59.6 / 859 at 60.0 / 983 at 57.6 | 58 | 1 | 19.3 | 20.3 | no |
| 5. Room ahead, no 4H FVG near in the trade's direction | no 4H FVG within 8.8 percent | 2459 | 59.9 | +1.9 | +1.3 | 0.55 | +0.498 | 561 at 61.9 / 603 at 60.4 / 620 at 59.4 / 675 at 58.4 | 49 | 0 | 16.3 | 20.0 | no |
| 5. Room ahead, no 4H FVG near in the trade's direction | no 4H FVG within 18.7 percent | 1417 | 60.6 | +2.6 | +0.7 | 0.32 | +0.516 | 318 at 61.6 / 309 at 62.1 / 341 at 59.2 / 449 at 59.9 | 35 | 2 | 11.7 | 19.3 | no |
| 6. The sweep took equal highs or lows | one form | 523 | 59.3 | +1.2 | +3.9 | 0.12 | +0.482 | 105 at 61.9 / 126 at 58.7 / 141 at 61.0 / 151 at 56.3 | 19 | 0 | 6.3 | 19.3 | no |
| 7. A fresh 1H turn | the 1H changed character within 1 candles | 1021 | 58.4 | +0.3 | -1.1 | 0.23 | +0.459 | 237 at 58.2 / 259 at 60.2 / 238 at 58.4 / 287 at 56.8 | 27 | 0 | 9.0 | 19.3 | no |
| 7. A fresh 1H turn | the 1H changed character within 6 candles | 2220 | 58.9 | +0.8 | +0.1 | 0.49 | +0.472 | 512 at 57.8 / 579 at 58.7 / 518 at 61.4 / 611 at 57.8 | 45 | 2 | 15.0 | 20.3 | no |
| 7. A fresh 1H turn | the 1H changed character within 13 candles | 3368 | 58.7 | +0.6 | +0.0 | 0.75 | +0.467 | 759 at 58.5 / 849 at 59.5 / 785 at 60.6 / 975 at 56.5 | 58 | 0 | 19.3 | 20.3 | no |
| 8. A level at the back | the nearest level behind within 0.3R | 1192 | 58.3 | +0.3 | +0.8 | 0.27 | +0.458 | 259 at 61.8 / 275 at 61.5 / 272 at 57.7 / 386 at 54.1 | 30 | 0 | 10.0 | 19.0 | no |
| 8. A level at the back | the nearest level behind within 1.0R | 2515 | 58.3 | +0.3 | +1.4 | 0.56 | +0.457 | 555 at 59.1 / 599 at 59.8 / 608 at 59.0 / 753 at 55.9 | 50 | 1 | 16.7 | 20.3 | no |
| 8. A level at the back | the nearest level behind within 1.4R | 3473 | 58.1 | +0.1 | +2.4 | 0.77 | +0.453 | 786 at 58.5 / 846 at 58.3 / 810 at 58.8 / 1031 at 57.1 | 56 | 2 | 18.7 | 20.7 | no |
| 9. Enter at the leg's start | position in the swing leg at most 0.002 | 1285 | 59.7 | +1.7 | +4.4 | 0.29 | +0.492 | 285 at 59.3 / 344 at 58.4 / 325 at 60.6 / 331 at 60.4 | 30 | 0 | 10.0 | 20.3 | no |
| 9. Enter at the leg's start | position in the swing leg at most 0.27 | 2376 | 59.9 | +1.9 | +4.0 | 0.53 | +0.497 | 528 at 58.1 / 597 at 60.6 / 583 at 60.7 / 668 at 59.9 | 37 | 0 | 12.3 | 21.0 | no |
| 9. Enter at the leg's start | position in the swing leg at most 0.92 | 3445 | 58.5 | +0.4 | -0.7 | 0.77 | +0.462 | 754 at 57.6 / 856 at 59.9 / 837 at 59.4 / 998 at 57.1 | 51 | 2 | 17.0 | 19.7 | no |
| 10. Take the next level instead of 1.5R | the next level when at least 1.5R away, else 1.5R | 4496 | 56.1 | -1.9 | -1.7 | 1.00 | +0.547 | 991 at 56.8 / 1114 at 56.2 / 1078 at 57.1 / 1313 at 54.8 | 63 | 5 | 21.0 | 20.7 | no |
| 10. Take the next level instead of 1.5R | the next level when at least 2.0R away, else 1.5R | 4496 | 56.5 | -1.5 | -1.4 | 1.00 | +0.542 | 991 at 57.2 / 1114 at 56.7 / 1078 at 57.1 / 1313 at 55.2 | 62 | 3 | 20.7 | 20.3 | no |
| 10. Take the next level instead of 1.5R | the next level when at least 3.0R away, else 1.5R | 4496 | 57.1 | -1.0 | -0.8 | 1.00 | +0.538 | 991 at 57.6 / 1114 at 57.3 / 1078 at 57.8 / 1313 at 55.9 | 63 | 4 | 21.0 | 20.7 | no |

Held alone: none.
