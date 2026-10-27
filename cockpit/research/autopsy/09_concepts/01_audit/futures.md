# The traded price: Kraken perpetuals against spot (item s0.5, redone as s0.5b)

Written 2026-10-26 21:52 Berlin (16:52 New York) by `01_audit/futures_compare2.py` from the candles `01_audit/futures.py` fetched. Commit 72924f8, seed 20261026, data fingerprint 3e6ce17667b155bc. The first reading of 2026-10-26 19:07 Berlin (14:07 New York) by `futures_compare.py` is quoted beside the corrected one, its minute by minute table is kept at the end.

## What was wrong in the first reading

The first reading took the level of a take from found.json, a spot level, and asked whether the futures wick reached that spot level in the same minute. The perpetual trades at a basis of 0.04 to 0.15 percent of price (the close median per coin in the minute table below), so its own box high or low sits elsewhere and a spot level is not a level the trader sees. It found 72.90 percent of 155 takes differing, which measured the basis, not the trader's view. The right question is whether the trader, who trades the perpetual, sees the same take: the same level built on the perpetual's own candles, touched in the same window at about the same minute.

## The corrected method

The same 360 coin days (24 whole UTC days a coin, seed 20261026, the plan of `futures.py`), 360 of them with futures candles and 349 with spot candles too (the 11 others are BNB days before Kraken listed BNB spot on 2025-04-22, they hold no take). On each series the killzone boxes of Asia, London, New York AM and New York PM are built from that series' own 1m candles: the box high is the highest 1m high inside the window and the box low the lowest 1m low, which is what the 5m box of `engine/killzone-setups.js sessionBoxes` holds, on the New York clock with the real US calendar. Both series are filled the same way: an empty minute is a quiet market and holds the previous close (the futures API returns such minutes itself, with volume 0, spot is filled here). Then for every box high and low and every later window of the same day (the ten windows of section 4.6, the last one cut at the end of the UTC day, 20:00 New York in summer and 19:00 in winter, 02:00 and 01:00 Berlin) the first 1m wick that reaches the level is found on each series, an exact touch being a touch and the level dead for good after it. A take is a window in which at least one series touches the level. A take differs when one series touches inside the window and the other does not (the other was dead before the window, or never reached it inside the window), or when both touch and the touch minutes are more than 5 minutes apart. 2 and 10 minutes are reported beside it. The share of differing takes over all takes is judged against 1, 2 and 3 percent, the rule being 2 percent (rules.md, section 5). A control reads the spot level on both series, the first reading's question asked the corrected way.

A day is thin when spot traded fewer than half of its 1,440 minutes. 127 of the 349 days are thin and are counted in all and apart.

## The takes

| Set | Days | Takes | Both within 5 min | Both over 5 min apart | Spot only | Futures only | Differ (5 min) | Share at 2 min | Share at 5 min | Share at 10 min |
|---|---|---|---|---|---|---|---|---|---|---|
| BTC | 24 | 131 | 105 | 16 | 6 | 4 | 26 | 25.95% | 19.85% | 15.27% |
| ETH | 24 | 130 | 96 | 19 | 9 | 6 | 34 | 33.85% | 26.15% | 24.62% |
| SOL | 24 | 135 | 98 | 19 | 8 | 10 | 37 | 31.11% | 27.41% | 25.19% |
| XRP | 24 | 131 | 93 | 18 | 11 | 9 | 38 | 36.64% | 29.01% | 25.95% |
| DOGE | 24 | 154 | 81 | 23 | 24 | 26 | 73 | 51.95% | 47.40% | 46.10% |
| LTC | 24 | 140 | 98 | 19 | 12 | 11 | 42 | 36.43% | 30.00% | 25.71% |
| ADA | 24 | 138 | 103 | 17 | 10 | 8 | 35 | 36.23% | 25.36% | 23.91% |
| ALGO | 24 | 149 | 53 | 44 | 24 | 28 | 96 | 71.14% | 64.43% | 57.72% |
| BNB | 13 | 79 | 53 | 12 | 7 | 7 | 26 | 40.51% | 32.91% | 27.85% |
| DOT | 24 | 135 | 84 | 34 | 11 | 6 | 51 | 48.15% | 37.78% | 30.37% |
| JUP | 24 | 141 | 57 | 47 | 20 | 17 | 84 | 67.38% | 59.57% | 51.77% |
| ATOM | 24 | 127 | 73 | 32 | 10 | 12 | 54 | 56.69% | 42.52% | 33.86% |
| CRV | 24 | 160 | 62 | 45 | 27 | 26 | 98 | 66.25% | 61.25% | 53.75% |
| LINK | 24 | 147 | 100 | 21 | 15 | 11 | 47 | 36.73% | 31.97% | 29.25% |
| JTO | 24 | 167 | 51 | 42 | 39 | 35 | 116 | 76.65% | 69.46% | 65.87% |
| All | 349 | 2064 | 1207 | 408 | 233 | 216 | 857 | 48.79% | 41.52% | 37.02% |
| All, days not thin | 222 | 1253 | 892 | 183 | 99 | 79 | 361 | 35.83% | 28.81% | 25.30% |
| All, thin days | 127 | 811 | 315 | 225 | 134 | 137 | 496 | 68.80% | 61.16% | 55.12% |
| Control, spot level on both series | 349 | 2035 | 1220 | 410 | 218 | 187 | 815 | 48.21% | 40.05% | 34.50% |

Where both series touched, the minutes were 1 apart at the median and 28 at the 90th percentile, and 682 of 1615 both takes touched in the very same minute. Of the 233 spot only takes the futures level was already dead before the window in 93, of the 216 futures only takes the spot level was dead before in 65.

Coverage per coin on the sampled days:

| Coin | Days | Days missing | Days without spot | Thin days | Spot traded minutes | Futures traded minutes | Levels | Median gap of the futures level to the spot level | Median absolute gap |
|---|---|---|---|---|---|---|---|---|---|
| BTC | 24 | 0 | 0 | 0 | 34399 | 30763 | 192 | 0.026% | 0.045% |
| ETH | 24 | 0 | 0 | 0 | 32859 | 31255 | 192 | 0.043% | 0.060% |
| SOL | 24 | 0 | 0 | 1 | 28684 | 25154 | 192 | 0.000% | 0.062% |
| XRP | 24 | 0 | 0 | 3 | 26899 | 23615 | 192 | 0.012% | 0.053% |
| DOGE | 24 | 0 | 0 | 6 | 22741 | 18052 | 192 | 0.038% | 0.080% |
| LTC | 24 | 0 | 0 | 1 | 24851 | 16482 | 192 | 0.014% | 0.046% |
| ADA | 24 | 0 | 0 | 4 | 23571 | 21485 | 192 | 0.019% | 0.073% |
| ALGO | 24 | 0 | 0 | 12 | 16210 | 6360 | 192 | 0.020% | 0.142% |
| BNB | 24 | 0 | 11 | 3 | 11160 | 17782 | 104 | 0.003% | 0.049% |
| DOT | 24 | 0 | 0 | 6 | 22215 | 17372 | 192 | -0.015% | 0.073% |
| JUP | 24 | 0 | 0 | 22 | 9331 | 8022 | 192 | -0.017% | 0.134% |
| ATOM | 24 | 0 | 0 | 17 | 14642 | 12327 | 192 | -0.015% | 0.073% |
| CRV | 24 | 0 | 0 | 22 | 8749 | 13457 | 192 | 0.033% | 0.128% |
| LINK | 24 | 0 | 0 | 6 | 21286 | 20746 | 192 | 0.035% | 0.069% |
| JTO | 24 | 0 | 0 | 24 | 2682 | 2789 | 192 | 0.032% | 0.246% |

### By level

| Set | Days | Takes | Both within 5 min | Both over 5 min apart | Spot only | Futures only | Differ (5 min) | Share at 2 min | Share at 5 min | Share at 10 min |
|---|---|---|---|---|---|---|---|---|---|---|
| Asia high | 251 | 284 | 154 | 54 | 37 | 39 | 130 | 52.11% | 45.77% | 41.90% |
| Asia low | 257 | 288 | 168 | 53 | 35 | 32 | 120 | 46.53% | 41.67% | 35.07% |
| London high | 273 | 292 | 172 | 65 | 28 | 27 | 120 | 48.63% | 41.10% | 37.67% |
| London low | 279 | 294 | 190 | 64 | 19 | 21 | 104 | 43.88% | 35.37% | 28.91% |
| New York AM high | 227 | 262 | 139 | 32 | 51 | 40 | 123 | 54.96% | 46.95% | 43.89% |
| New York AM low | 244 | 269 | 158 | 42 | 37 | 32 | 111 | 49.44% | 41.26% | 35.32% |
| New York PM high | 193 | 193 | 110 | 60 | 13 | 10 | 83 | 49.74% | 43.01% | 39.38% |
| New York PM low | 182 | 182 | 116 | 38 | 13 | 15 | 66 | 44.51% | 36.26% | 34.62% |

### By window of the take (Berlin, New York)

| Set | Days | Takes | Both within 5 min | Both over 5 min apart | Spot only | Futures only | Differ (5 min) | Share at 2 min | Share at 5 min | Share at 10 min |
|---|---|---|---|---|---|---|---|---|---|---|
| Gap before London, 06:00 to 08:00 Berlin, 00:00 to 02:00 New York | 218 | 226 | 130 | 56 | 15 | 25 | 96 | 50.00% | 42.48% | 35.40% |
| London, 08:00 to 11:00 Berlin, 02:00 to 05:00 New York | 115 | 121 | 66 | 23 | 19 | 13 | 55 | 51.24% | 45.45% | 42.15% |
| After London, 11:00 to 15:30 Berlin, 05:00 to 09:30 New York | 323 | 534 | 327 | 130 | 35 | 42 | 207 | 46.82% | 38.76% | 32.77% |
| New York AM, 15:30 to 17:00 Berlin, 09:30 to 11:00 New York | 99 | 116 | 72 | 7 | 19 | 18 | 44 | 42.24% | 37.93% | 36.21% |
| Before Lunch, 17:00 to 18:00 Berlin, 11:00 to 12:00 New York | 256 | 321 | 199 | 51 | 34 | 37 | 122 | 45.79% | 38.01% | 33.33% |
| New York Lunch, 18:00 to 19:00 Berlin, 12:00 to 13:00 New York | 104 | 115 | 47 | 13 | 31 | 24 | 68 | 66.96% | 59.13% | 54.78% |
| Before PM, 19:00 to 19:30 Berlin, 13:00 to 13:30 New York | 34 | 38 | 15 | 2 | 10 | 11 | 23 | 68.42% | 60.53% | 57.89% |
| New York PM, 19:30 to 22:00 Berlin, 13:30 to 16:00 New York | 109 | 140 | 83 | 20 | 24 | 13 | 57 | 47.14% | 40.71% | 37.14% |
| After New York PM, 22:00 to 02:00 Berlin, 16:00 to 20:00 New York | 311 | 453 | 268 | 106 | 46 | 33 | 185 | 47.90% | 40.84% | 37.97% |

### By year

| Set | Days | Takes | Both within 5 min | Both over 5 min apart | Spot only | Futures only | Differ (5 min) | Share at 2 min | Share at 5 min | Share at 10 min |
|---|---|---|---|---|---|---|---|---|---|---|
| 2022 | 43 | 295 | 117 | 75 | 51 | 52 | 178 | 67.46% | 60.34% | 55.25% |
| 2023 | 58 | 334 | 184 | 77 | 38 | 35 | 150 | 52.40% | 44.91% | 40.72% |
| 2024 | 110 | 626 | 400 | 104 | 64 | 58 | 226 | 43.61% | 36.10% | 32.27% |
| 2025 | 105 | 616 | 371 | 125 | 62 | 58 | 245 | 46.75% | 39.77% | 34.42% |
| 2026 | 33 | 193 | 135 | 27 | 18 | 13 | 58 | 37.31% | 30.05% | 26.42% |

## The two readings side by side

| Reading | Question | Takes | Differ | Share |
|---|---|---|---|---|
| First, `futures_compare.py` | does the futures wick reach the spot level of a family take in the same minute, or earlier | 155 | 119 | 72.90% |
| Control, `futures_compare2.py` | the spot box level on both series, first touch per window, 5 minutes | 2035 | 815 | 40.05% |
| Corrected, `futures_compare2.py` | each series' own box level, first touch per window, 5 minutes | 2064 | 857 | 41.52% |
| Corrected, days not thin | the same on the 222 days where spot traded at least half of the minutes | 1253 | 361 | 28.81% |

The first reading's number came almost entirely from the basis: the two 'differ' counts of the first reading (not reached in the minute, reached earlier) are what a level shifted by the basis must produce. The corrected reading builds the level where the trader's chart would draw it.

## The verdict

The rule (rules.md, section 5): the learning years move to perpetual candles only above 2 percent of takes differing, and with the trader's word. The share of takes that differ is 41.52 percent of 2064 takes on 349 coin days (48.79 percent at 2 minutes, 37.02 at 10). Against the three bars reported: 1 percent: above, 2 percent: above, 3 percent: above. On the days that are not thin it is 28.81 percent of 1253 takes.

The share is above the 2 percent bar, far less than the first reading said but still above it. The measurement is made, nothing moves by itself: any move of the learning years to perpetual candles where they exist waits for the trader's word. Spot runs meanwhile. The numbers per coin show where the two series part: the coins with thin spot candles differ most, the liquid coins least.

## The fetch of the eight coins

The item said eight coins (ETH, SOL, XRP, LTC, DOT, JUP, LINK, JTO) had no futures candles. The raw folder and the job's records say otherwise: `futures-fetch.err` is empty, `futures-fetch.out` ends with 360 of 360 fetched and 0 failed, and every coin has 24 files of about 140,000 bytes, each with 1,440 candles inside its day (checked file by file before this reading, 0 bad files). The eight coins are exactly the last eight in the alphabetical order the fetch ran in (DOT, ETH, JTO, JUP, LINK, LTC, SOL, XRP), so the folder was read while the fetch was still running (18:55 to 19:01 Berlin, 13:55 to 14:01 New York). The second fetch (job futures-fetch2, the same plan, a file kept only when it parses and holds candles) kept 360 files, fetched 0 again (0 of them unreadable before), 0 failed. 0 of the 360 sampled coin days are missing in this reading, so the API has candles for every sampled coin day.

## Minute by minute (the first reading's table, kept)

Every minute both sides have a traded candle. The difference is the absolute difference in percent of the spot price. The wick columns count the minutes where the futures high stands more than 0.05 percent above the spot high (futures high above) and where the spot high stands more than 0.05 percent above the futures high (spot high above), and the same for the lows.

| Coin | Minutes | Close median | Close p95 | High median | High p95 | Low median | Low p95 | Futures high above | Spot high above | Futures low below | Spot low below |
|---|---|---|---|---|---|---|---|---|---|---|---|
| BTC | 34399 | 0.038 | 0.157 | 0.042 | 0.175 | 0.035 | 0.144 | 13609 (39.56%) | 1229 (3.57%) | 2863 (8.32%) | 9001 (26.17%) |
| ETH | 32859 | 0.051 | 0.162 | 0.061 | 0.177 | 0.045 | 0.145 | 18169 (55.29%) | 1032 (3.14%) | 3783 (11.51%) | 11230 (34.18%) |
| SOL | 28684 | 0.048 | 0.221 | 0.054 | 0.234 | 0.046 | 0.220 | 11680 (40.72%) | 3352 (11.69%) | 6692 (23.33%) | 5891 (20.54%) |
| XRP | 26899 | 0.048 | 0.209 | 0.055 | 0.224 | 0.043 | 0.209 | 11927 (44.34%) | 2425 (9.02%) | 4119 (15.31%) | 7874 (29.27%) |
| DOGE | 22741 | 0.069 | 0.434 | 0.080 | 0.437 | 0.063 | 0.436 | 12282 (54.01%) | 2778 (12.22%) | 5105 (22.45%) | 8007 (35.21%) |
| LTC | 24851 | 0.048 | 0.218 | 0.052 | 0.225 | 0.046 | 0.221 | 9011 (36.26%) | 3555 (14.31%) | 5456 (21.95%) | 6419 (25.83%) |
| ADA | 23571 | 0.067 | 0.297 | 0.074 | 0.310 | 0.063 | 0.294 | 12064 (51.18%) | 2915 (12.37%) | 5761 (24.44%) | 8039 (34.11%) |
| ALGO | 16210 | 0.152 | 0.778 | 0.159 | 0.786 | 0.153 | 0.784 | 7804 (48.14%) | 5365 (33.10%) | 5735 (35.38%) | 7330 (45.22%) |
| BNB | 11160 | 0.042 | 0.148 | 0.041 | 0.139 | 0.046 | 0.164 | 3049 (27.32%) | 1690 (15.14%) | 3758 (33.67%) | 1421 (12.73%) |
| DOT | 22215 | 0.081 | 0.432 | 0.087 | 0.440 | 0.081 | 0.440 | 10217 (45.99%) | 4998 (22.50%) | 7319 (32.95%) | 7404 (33.33%) |
| JUP | 9331 | 0.164 | 0.797 | 0.185 | 0.838 | 0.164 | 0.816 | 4973 (53.30%) | 2916 (31.25%) | 3784 (40.55%) | 3949 (42.32%) |
| ATOM | 14642 | 0.098 | 0.421 | 0.104 | 0.437 | 0.100 | 0.428 | 5955 (40.67%) | 4747 (32.42%) | 5991 (40.92%) | 4610 (31.48%) |
| CRV | 8749 | 0.119 | 0.836 | 0.141 | 0.843 | 0.118 | 0.833 | 4391 (50.19%) | 2602 (29.74%) | 3803 (43.47%) | 2712 (31.00%) |
| LINK | 21286 | 0.076 | 0.325 | 0.084 | 0.341 | 0.073 | 0.328 | 11223 (52.72%) | 3200 (15.03%) | 6113 (28.72%) | 7391 (34.72%) |
| JTO | 2682 | 0.278 | 1.666 | 0.312 | 1.710 | 0.299 | 1.666 | 1476 (55.03%) | 959 (35.76%) | 1184 (44.15%) | 1238 (46.16%) |
| ALL | 300279 | 0.061 | 0.364 | 0.068 | 0.381 | 0.057 | 0.373 | 137830 (45.90%) | 43763 (14.57%) | 71466 (23.80%) | 92516 (30.81%) |

## What to keep in mind

- The sample is 349 coin days of about 24 a coin across the four learning years, with 2064 takes, so one take is 0.05 percent of the share.
- First full day of each perpetual: BTC 2022-03-23, ETH 2022-03-23, SOL 2022-03-23, XRP 2022-03-23, DOGE 2022-06-21, LTC 2022-03-23, ADA 2022-03-23, ALGO 2022-07-07, BNB 2023-11-23, DOT 2022-03-23, JUP 2024-02-02, ATOM 2022-03-23, CRV 2022-06-28, LINK 2022-03-23, JTO 2023-12-22. The young coins have no futures candle for part of the learning years.
- A thin spot day holds long runs of filled minutes, so its box sits where the last trade was and its touches come late or never. That is a fact about the research's candles on thin coins, not about the perpetual, and it is why the thin days are shown apart.
- The raw candles are untrusted downloaded data under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/`, never in OneDrive. Every number above is in `compare2.json` beside them, with one row per take and one per control take, the first reading's in `compare.json`.
