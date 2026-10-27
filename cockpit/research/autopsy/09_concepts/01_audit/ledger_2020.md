# The level ledger audit rerun on 2020 data (item s1.3, 2026-10-26)

The audit of 2026-10-25 compared the engine's levels with an independent calculator written from the rules alone
(`research/audit/check/second_calc.py`) and found 0 disagreements on 60 days of 2026. This rerun asks the same question
on 2020 data, the validation and final exam years. The engine's reading is `01_audit/ledger_2020_mine.js`: the session
boxes of `engine/killzone-setups.js`, yesterday's range as `engine/session-edge2.js` builds it, the previous UTC day,
the 4H and week candles as `engine/features.js` reads them, and the first 1m touch from `engine/level-ledger.js`. The
audit's own `mine_levels.js` was never committed, so this script rebuilds it from the same engine modules. The driver is
`01_audit/ledger_2020.py`, every level of every coin day is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/ledger_2020.json`.

A level agrees when both readings give the same price, the same birth and the same first touch minute (searched up to
UTC midnight after the day plus 10 days). Each day gives up to 26 levels: the four sessions, yesterday's range, the
previous UTC day, the six 4H candles and the previous week, each a high and a low.

## The calibration on the 2026 audit day

BTC 2026-10-03: 26 levels compared, 26 agree, 0 differences.

## The days

12 days of 2020 drawn with `random.Random(20261026).sample` over the 366 days of the year, sorted: 2020-01-05, 2020-02-15, 2020-02-28, 2020-03-09, 2020-04-26, 2020-06-30, 2020-07-24, 2020-07-26, 2020-09-05, 2020-10-04, 2020-10-24, 2020-12-10.

5 coins (BTC, ETH, LTC, XRP, ADA), 60 coin days. A coin day is skipped when its UTC day has under 50 percent of
its 1,440 minutes traded. 24 coin days skipped, 36 run on 12 distinct days.

| Coin | Day | Minutes traded | Levels compared | Agree | Differences |
|---|---|---|---|---|---|
| BTC | 2020-01-05 | 1168 | 26 | 26 | 0 |
| BTC | 2020-02-15 | 1252 | 26 | 26 | 0 |
| ETH | 2020-02-15 | 1257 | 26 | 26 | 0 |
| LTC | 2020-02-15 | 726 | 26 | 26 | 0 |
| XRP | 2020-02-15 | 1012 | 26 | 26 | 0 |
| BTC | 2020-02-28 | 1386 | 26 | 26 | 0 |
| ETH | 2020-02-28 | 1288 | 26 | 26 | 0 |
| LTC | 2020-02-28 | 790 | 26 | 26 | 0 |
| XRP | 2020-02-28 | 765 | 26 | 26 | 0 |
| BTC | 2020-03-09 | 1429 | 26 | 26 | 0 |
| ETH | 2020-03-09 | 1374 | 26 | 26 | 0 |
| LTC | 2020-03-09 | 829 | 26 | 26 | 0 |
| XRP | 2020-03-09 | 914 | 26 | 26 | 0 |
| BTC | 2020-04-26 | 1256 | 26 | 26 | 0 |
| ETH | 2020-04-26 | 1109 | 26 | 26 | 0 |
| BTC | 2020-06-30 | 1282 | 26 | 26 | 0 |
| ETH | 2020-06-30 | 885 | 26 | 26 | 0 |
| BTC | 2020-07-24 | 1348 | 26 | 26 | 0 |
| ETH | 2020-07-24 | 1250 | 26 | 26 | 0 |
| BTC | 2020-07-26 | 1343 | 26 | 26 | 0 |
| ETH | 2020-07-26 | 1344 | 26 | 26 | 0 |
| XRP | 2020-07-26 | 823 | 26 | 26 | 0 |
| ADA | 2020-07-26 | 1026 | 26 | 26 | 0 |
| BTC | 2020-09-05 | 1386 | 26 | 26 | 0 |
| ETH | 2020-09-05 | 1376 | 26 | 26 | 0 |
| LTC | 2020-09-05 | 826 | 26 | 26 | 0 |
| XRP | 2020-09-05 | 991 | 26 | 26 | 0 |
| ADA | 2020-09-05 | 867 | 26 | 26 | 0 |
| BTC | 2020-10-04 | 1164 | 26 | 26 | 0 |
| ETH | 2020-10-04 | 912 | 26 | 26 | 0 |
| BTC | 2020-10-24 | 1091 | 26 | 26 | 0 |
| ETH | 2020-10-24 | 825 | 26 | 26 | 0 |
| BTC | 2020-12-10 | 1402 | 26 | 26 | 0 |
| ETH | 2020-12-10 | 1291 | 26 | 26 | 0 |
| LTC | 2020-12-10 | 859 | 26 | 26 | 0 |
| XRP | 2020-12-10 | 1237 | 26 | 26 | 0 |

### Skipped coin days (thin)

| Coin | Day | Minutes traded of 1,440 |
|---|---|---|
| ETH | 2020-01-05 | 710 |
| LTC | 2020-01-05 | 329 |
| XRP | 2020-01-05 | 467 |
| ADA | 2020-01-05 | 101 |
| ADA | 2020-02-15 | 452 |
| ADA | 2020-02-28 | 269 |
| ADA | 2020-03-09 | 418 |
| LTC | 2020-04-26 | 336 |
| XRP | 2020-04-26 | 424 |
| ADA | 2020-04-26 | 289 |
| LTC | 2020-06-30 | 262 |
| XRP | 2020-06-30 | 404 |
| ADA | 2020-06-30 | 455 |
| LTC | 2020-07-24 | 318 |
| XRP | 2020-07-24 | 530 |
| ADA | 2020-07-24 | 510 |
| LTC | 2020-07-26 | 602 |
| LTC | 2020-10-04 | 385 |
| XRP | 2020-10-04 | 604 |
| ADA | 2020-10-04 | 274 |
| LTC | 2020-10-24 | 500 |
| XRP | 2020-10-24 | 346 |
| ADA | 2020-10-24 | 344 |
| ADA | 2020-12-10 | 667 |

## The count

936 levels compared on 36 coin days (12 distinct days), 936 agree on price, birth and first touch minute,
0 differ. The engine listed 936 levels and the independent calculator 936, 0 levels
present on one side only.

## Every difference and its cause

None.

## The verdict

The engine's level rules hold on 2020 data as they did on 2026: 936 of 936 levels agree, 0 differences, on 36 coin days of 12 days of 2020, with the calibration day of 2026 at 26 of 26.
