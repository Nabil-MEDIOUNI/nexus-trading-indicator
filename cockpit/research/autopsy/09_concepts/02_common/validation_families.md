# The eight families on the validation years (item s2.8, 2026-10-26)

**The result, written as it came: the system of all 98 setups won 41.7 percent at 1.5R on 2727 trades over 582 days (+0.042R a trade, +115.5R in all). Of the 98 setups 0 held, 0 are low trust, 1 failed and 97 were not judged. 0 of 98 pass the Benjamini, Hochberg and Yekutieli correction at 5 percent against the break even rate of 40 percent (0 of them held).** On your trades the system won 41.2 percent on 2126 trades over 541 days.

These conditions were read once on the validation years and can never be reused by stage 6: no rule, threshold or family of the 98 setups may come back as a trade of the map, whatever this read says. The validation answers held or failed and nothing more (`rules.md`), no loss here is studied.

These years were read before by three retired programs (`01_audit/unread.md`): the second round's hold out (1,197 candidates in three reads), the edge judge's walk forward (122 results) and the pre reset program's hold out.

## How it was built

- The base: `02_base/base_l.js` with AUTOPSY_START=2020-07-01, AUTOPSY_END=2022-04-25, ROWS2_DIR session-edge2/v6, ROWS2_EXTRA session-edge2/v7-gap, EDGE_OUT edge/v2, into `%LOCALAPPDATA%/nexus-cockpit/research/concepts/validation-baseL/` (jobs validation-base-1 to 3, exit 0). 12 coins hold candidates. BNB, JTO, JUP have no candles in these years and produce nothing.
- The gap pairs (the early takes of v7-gap) begin 2022-03-01, so they are thin here. No setup of the 98 reads them (the setups use pairs 0, 3, 5, 7, 9, 11 and 13), so no setup lost trades by it.
- The trades: `05_improve/build_found.py` on the setups copy (`concepts/audit/setups_copy/setups.json`, the same MD5 as `04_setups/setups.json`) with AUTOPSY_DATA at the new base and NEXUS_SETUPS_DIR at the copy, the same chain as item s1.6, into `concepts/validation/found_validation.json` (job validation-found). 2727 trades, 0 outside 2020-07-01 to 2022-04-24. Nothing under `04_setups/` was written.
- The judge: this script, `02_common/validation_families.py`. Win at 1.5R means R above 0 (every setup targets 1.5R). Days are Berlin dates of the order. Years apart are Berlin calendar years (2020 from July 1, 2022 to April 24).
- Your trades: entries from 06:00 to 24:00 Berlin and a stop of 3 percent or less. The entry is not priced again 2 minutes after the signal here: each trade keeps the builder's entry at the confirmation's close.
- The p value is one sided binomial against 40 percent, corrected by Benjamini, Hochberg and Yekutieli at 5 percent across the 98 setups, and apart across the 8 families.
- Git commit `72924f8`, found file SHA-256 `065a250913b896a7`, no seed (nothing random).

## The system

| Line | System record | Your trades |
|---|---|---|
| Trades backtested | 2727 | 2126 |
| Winners and losers | 1137 and 1590 | 875 and 1251 |
| Win rate at 1.5R | 41.7 | 41.2 |
| R per trade and total R | +0.042 and +115.5 | +0.029 and +61.5 |
| Distinct days with trades | 582 | 541 |
| Trades the accounts took | 678, 39.7 percent won | 586, 36.5 percent won |
| Accounts passed, failed, still open | 5, 10, 1 | 4, 15, 1 |
| Passes per year | 2.8 | 2.2 |
| Days per pass and per fail | 33.9 and 44.6 | 31.1 and 32.5 |
| Longest losing streak (the record in order) | 23 | 23 |
| Deepest drop in R (the record in order) | 85.5 | 78.0 |
| Account trades per day | 1.02 | 0.88 |
| 2020 | 783 trades, 40.4 percent, +0.009R, 172 days, 1 passed 5 failed | 612 trades, 39.4 percent, -0.016R, 163 days, 1 passed 7 failed |
| 2021 | 1320 trades, 40.9 percent, +0.023R, 306 days, 3 passed 4 failed | 994 trades, 40.3 percent, +0.009R, 278 days, 2 passed 6 failed |
| 2022 | 624 trades, 45.0 percent, +0.126R, 104 days, 1 passed 1 failed | 520 trades, 44.8 percent, +0.120R, 100 days, 1 passed 2 failed |

The span is 663 days (1.82 years). The losing streak and the drop are read on every trade of the record in order, not only on those the accounts took.

## The families

| Family | Setups | Trades (takes) | Won | Win rate | R a trade | Days | Verdict | BHY | Your trades | Yours win | Yours verdict | 2020 | 2021 | 2022 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| After NY PM: NY PM high or low reversal | 21 | 655 (434) | 301 | 46.0 | +0.149 | 249 | failed | yes | 326 | 46.3 | failed | 41.1 (231) | 42.7 (309) | 64.3 (115) |
| NY midday: NY AM high or low reversal | 16 | 409 (289) | 160 | 39.1 | -0.022 | 190 | failed | no | 409 | 39.1 | failed | 28.5 (130) | 42.9 (168) | 45.9 (111) |
| London: Asia high or low break | 9 | 192 (181) | 56 | 29.2 | -0.271 | 143 | failed | no | 192 | 29.2 | failed | 30.2 (63) | 30.6 (85) | 25.0 (44) |
| After London: London high or low reversal | 31 | 957 (626) | 404 | 42.2 | +0.055 | 327 | failed | no | 957 | 42.2 | failed | 46.3 (216) | 41.2 (476) | 40.8 (265) |
| Asia: yesterday's NY PM high or low break | 5 | 199 (184) | 84 | 42.2 | +0.055 | 124 | failed | no | 0 | none | not judged | 40.0 (50) | 44.8 (116) | 36.4 (33) |
| London: Asia high or low reversal | 6 | 160 (123) | 72 | 45.0 | +0.125 | 98 | failed | no | 160 | 45.0 | failed | 52.2 (46) | 41.0 (83) | 45.2 (31) |
| NY PM: NY AM high or low reversal | 3 | 82 (68) | 32 | 39.0 | -0.024 | 59 | not judged | no | 82 | 39.0 | not judged | 30.8 (26) | 34.9 (43) | 69.2 (13) |
| Asia: yesterday high or low reversal | 7 | 73 (48) | 28 | 38.4 | -0.041 | 35 | not judged | no | 0 | none | not judged | 61.9 (21) | 32.5 (40) | 16.7 (12) |

A family's trades are all its setups' trades. One take can sit in two setups of a family, the takes in brackets count it once. The two Asia families trade from 02:00 to 06:00 Berlin (20:00 to 24:00 New York), outside your hours, so they have no trades of yours.

## The 98 setups

97 of 98 setups are not judged: the validation is 1.82 years against the four learning years, the most trades of a setup here are 197 (F96) and the most days 152 (F96), and only 1 of 98 reach both 30 trades and 80 days. They go to the new weeks (`rules.md`). 5 setups have no trade at all here.

Held 0, low trust 0, failed 1, not judged 97. On your trades: held 0, low trust 0, failed 1, not judged 97. Of the 1 judged, 0 won 70 percent or more and 0 won 80 percent or more (reported, never selected for).

| Setup | Family | Learning n, win | Trades | Won | Win rate | R a trade | Days | Verdict | p | BHY | Yours n, win | 2020 | 2021 | 2022 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 | After NY PM: NY PM high or low reversal | 203, 58.1 | 23 | 13 | 56.5 | +0.413 | 22 | not judged | 0.081 | no | 12, 50.0 | 71.4 (7) | 50.0 (6) | 50.0 (10) |
| F2 | NY midday: NY AM high or low reversal | 180, 61.1 | 19 | 8 | 42.1 | +0.053 | 19 | not judged | 0.51 | no | 19, 42.1 | 22.2 (9) | 42.9 (7) | 100.0 (3) |
| F3 | London: Asia high or low break | 153, 58.8 | 56 | 16 | 28.6 | -0.286 | 54 | not judged | 0.97 | no | 56, 28.6 | 25.0 (16) | 33.3 (27) | 23.1 (13) |
| F4 | After London: London high or low reversal | 165, 60.6 | 14 | 7 | 50.0 | +0.250 | 11 | not judged | 0.31 | no | 14, 50.0 | 50.0 (8) | 66.7 (3) | 33.3 (3) |
| F5 | After London: London high or low reversal | 163, 60.7 | 44 | 17 | 38.6 | -0.034 | 42 | not judged | 0.63 | no | 44, 38.6 | 33.3 (15) | 44.4 (18) | 36.4 (11) |
| F6 | Asia: yesterday's NY PM high or low break | 164, 61.6 | 28 | 4 | 14.3 | -0.643 | 23 | not judged | 1 | no | 0, none | 8.3 (12) | 18.2 (11) | 20.0 (5) |
| F7 | NY midday: NY AM high or low reversal | 159, 62.3 | 37 | 14 | 37.8 | -0.054 | 33 | not judged | 0.67 | no | 37, 37.8 | 23.5 (17) | 40.0 (10) | 60.0 (10) |
| F8 | After London: London high or low reversal | 154, 58.4 | 33 | 20 | 60.6 | +0.515 | 31 | not judged | 0.013 | no | 33, 60.6 | 50.0 (2) | 57.1 (14) | 64.7 (17) |
| F9 | NY midday: NY AM high or low reversal | 163, 67.5 | 36 | 15 | 41.7 | +0.042 | 35 | not judged | 0.48 | no | 36, 41.7 | 40.0 (10) | 38.9 (18) | 50.0 (8) |
| F10 | NY midday: NY AM high or low reversal | 152, 59.9 | 34 | 13 | 38.2 | -0.044 | 34 | not judged | 0.65 | no | 34, 38.2 | 40.0 (10) | 37.5 (16) | 37.5 (8) |
| F11 | London: Asia high or low reversal | 149, 63.1 | 20 | 9 | 45.0 | +0.125 | 19 | not judged | 0.4 | no | 20, 45.0 | 62.5 (8) | 16.7 (6) | 50.0 (6) |
| F12 | After London: London high or low reversal | 138, 60.9 | 23 | 14 | 60.9 | +0.522 | 21 | not judged | 0.035 | no | 23, 60.9 | 100.0 (7) | 50.0 (12) | 25.0 (4) |
| F13 | NY midday: NY AM high or low reversal | 137, 62.0 | 27 | 13 | 48.1 | +0.204 | 24 | not judged | 0.25 | no | 27, 48.1 | 42.9 (7) | 50.0 (8) | 50.0 (12) |
| F14 | NY midday: NY AM high or low reversal | 155, 56.1 | 22 | 6 | 27.3 | -0.318 | 20 | not judged | 0.93 | no | 22, 27.3 | 18.2 (11) | 37.5 (8) | 33.3 (3) |
| F15 | London: Asia high or low break | 136, 63.2 | 27 | 9 | 33.3 | -0.167 | 26 | not judged | 0.82 | no | 27, 33.3 | 33.3 (12) | 27.3 (11) | 50.0 (4) |
| F16 | After NY PM: NY PM high or low reversal | 155, 59.4 | 24 | 9 | 37.5 | -0.062 | 21 | not judged | 0.67 | no | 11, 36.4 | 28.6 (14) | 33.3 (3) | 57.1 (7) |
| F17 | After London: London high or low reversal | 143, 58.0 | 33 | 13 | 39.4 | -0.015 | 31 | not judged | 0.59 | no | 33, 39.4 | 35.3 (17) | 50.0 (12) | 25.0 (4) |
| F18 | After London: London high or low reversal | 146, 58.9 | 35 | 13 | 37.1 | -0.071 | 34 | not judged | 0.69 | no | 35, 37.1 | 27.3 (11) | 42.9 (14) | 40.0 (10) |
| F19 | NY PM: NY AM high or low reversal | 140, 61.4 | 56 | 20 | 35.7 | -0.107 | 47 | not judged | 0.78 | no | 56, 35.7 | 30.0 (20) | 35.5 (31) | 60.0 (5) |
| F20 | After NY PM: NY PM high or low reversal | 157, 56.7 | 11 | 7 | 63.6 | +0.591 | 11 | not judged | 0.099 | no | 6, 66.7 | 66.7 (3) | 60.0 (5) | 66.7 (3) |
| F21 | London: Asia high or low reversal | 140, 60.0 | 34 | 13 | 38.2 | -0.044 | 31 | not judged | 0.65 | no | 34, 38.2 | 66.7 (3) | 32.0 (25) | 50.0 (6) |
| F22 | London: Asia high or low reversal | 130, 56.9 | 48 | 26 | 54.2 | +0.354 | 43 | not judged | 0.033 | no | 48, 54.2 | 64.7 (17) | 47.8 (23) | 50.0 (8) |
| F23 | London: Asia high or low break | 157, 63.1 | 27 | 6 | 22.2 | -0.444 | 26 | not judged | 0.98 | no | 27, 22.2 | 42.9 (7) | 12.5 (16) | 25.0 (4) |
| F24 | Asia: yesterday's NY PM high or low break | 126, 58.7 | 59 | 29 | 49.2 | +0.229 | 30 | not judged | 0.097 | no | 0, none | 46.7 (15) | 53.1 (32) | 41.7 (12) |
| F25 | London: Asia high or low reversal | 142, 57.7 | 14 | 8 | 57.1 | +0.429 | 11 | not judged | 0.15 | no | 14, 57.1 | 50.0 (4) | 57.1 (7) | 66.7 (3) |
| F26 | After NY PM: NY PM high or low reversal | 141, 54.6 | 34 | 17 | 50.0 | +0.250 | 25 | not judged | 0.16 | no | 29, 51.7 | 45.5 (11) | 46.7 (15) | 62.5 (8) |
| F27 | London: Asia high or low break | 139, 55.4 | 28 | 8 | 28.6 | -0.286 | 27 | not judged | 0.93 | no | 28, 28.6 | 25.0 (8) | 33.3 (12) | 25.0 (8) |
| F28 | After London: London high or low reversal | 140, 55.7 | 17 | 8 | 47.1 | +0.176 | 15 | not judged | 0.36 | no | 17, 47.1 | 66.7 (6) | 100.0 (1) | 30.0 (10) |
| F29 | London: Asia high or low break | 122, 60.7 | 45 | 15 | 33.3 | -0.167 | 36 | not judged | 0.86 | no | 45, 33.3 | 33.3 (15) | 38.9 (18) | 25.0 (12) |
| F30 | After NY PM: NY PM high or low reversal | 139, 58.3 | 17 | 6 | 35.3 | -0.118 | 16 | not judged | 0.74 | no | 11, 27.3 | 62.5 (8) | 12.5 (8) | 0.0 (1) |
| F31 | After London: London high or low reversal | 123, 62.6 | 53 | 25 | 47.2 | +0.179 | 34 | not judged | 0.18 | no | 53, 47.2 | 33.3 (9) | 56.2 (32) | 33.3 (12) |
| F32 | After London: London high or low reversal | 132, 59.8 | 26 | 10 | 38.5 | -0.038 | 26 | not judged | 0.64 | no | 26, 38.5 | 16.7 (6) | 23.1 (13) | 85.7 (7) |
| F33 | After London: London high or low reversal | 109, 68.8 | 18 | 8 | 44.4 | +0.111 | 16 | not judged | 0.44 | no | 18, 44.4 | 66.7 (3) | 50.0 (6) | 33.3 (9) |
| F34 | After London: London high or low reversal | 127, 59.1 | 18 | 5 | 27.8 | -0.306 | 17 | not judged | 0.91 | no | 18, 27.8 | 25.0 (4) | 42.9 (7) | 14.3 (7) |
| F35 | NY midday: NY AM high or low reversal | 115, 60.9 | 36 | 14 | 38.9 | -0.028 | 24 | not judged | 0.62 | no | 36, 38.9 | 33.3 (12) | 40.0 (15) | 44.4 (9) |
| F36 | After NY PM: NY PM high or low reversal | 128, 63.3 | 39 | 14 | 35.9 | -0.103 | 36 | not judged | 0.75 | no | 15, 20.0 | 18.2 (11) | 38.9 (18) | 50.0 (10) |
| F37 | After NY PM: NY PM high or low reversal | 141, 55.3 | 19 | 11 | 57.9 | +0.447 | 16 | not judged | 0.088 | no | 11, 54.5 | 56.2 (16) | 66.7 (3) | none (0) |
| F38 | After NY PM: NY PM high or low reversal | 153, 54.2 | 30 | 12 | 40.0 | +0.000 | 28 | not judged | 0.57 | no | 20, 40.0 | 33.3 (9) | 38.9 (18) | 66.7 (3) |
| F39 | After NY PM: NY PM high or low reversal | 158, 53.8 | 18 | 9 | 50.0 | +0.250 | 16 | not judged | 0.26 | no | 13, 61.5 | 54.5 (11) | 33.3 (6) | 100.0 (1) |
| F40 | Asia: yesterday's NY PM high or low break | 120, 60.8 | 39 | 17 | 43.6 | +0.090 | 34 | not judged | 0.38 | no | 0, none | 71.4 (7) | 40.9 (22) | 30.0 (10) |
| F41 | After London: London high or low reversal | 147, 62.6 | 42 | 15 | 35.7 | -0.107 | 37 | not judged | 0.76 | no | 42, 35.7 | 50.0 (4) | 36.4 (22) | 31.2 (16) |
| F42 | After London: London high or low reversal | 145, 59.3 | 31 | 10 | 32.3 | -0.194 | 25 | not judged | 0.86 | no | 31, 32.3 | 33.3 (3) | 29.2 (24) | 50.0 (4) |
| F43 | After London: London high or low reversal | 149, 59.1 | 20 | 9 | 45.0 | +0.125 | 18 | not judged | 0.4 | no | 20, 45.0 | 100.0 (1) | 35.7 (14) | 60.0 (5) |
| F44 | NY midday: NY AM high or low reversal | 150, 58.0 | 45 | 22 | 48.9 | +0.222 | 39 | not judged | 0.14 | no | 45, 48.9 | 30.0 (10) | 61.1 (18) | 47.1 (17) |
| F45 | After London: London high or low reversal | 136, 60.3 | 40 | 17 | 42.5 | +0.062 | 30 | not judged | 0.43 | no | 40, 42.5 | 50.0 (10) | 34.8 (23) | 57.1 (7) |
| F46 | After London: London high or low reversal | 130, 59.2 | 22 | 11 | 50.0 | +0.250 | 16 | not judged | 0.23 | no | 22, 50.0 | 100.0 (1) | 53.8 (13) | 37.5 (8) |
| F47 | After London: London high or low reversal | 130, 65.4 | 21 | 8 | 38.1 | -0.048 | 17 | not judged | 0.65 | no | 21, 38.1 | 50.0 (2) | 55.6 (9) | 20.0 (10) |
| F48 | After NY PM: NY PM high or low reversal | 138, 60.9 | 48 | 28 | 58.3 | +0.458 | 30 | not judged | 0.0078 | no | 16, 50.0 | 52.6 (19) | 62.5 (24) | 60.0 (5) |
| F49 | After London: London high or low reversal | 131, 61.1 | 23 | 8 | 34.8 | -0.130 | 18 | not judged | 0.76 | no | 23, 34.8 | 33.3 (3) | 66.7 (9) | 9.1 (11) |
| F50 | After NY PM: NY PM high or low reversal | 126, 61.9 | 40 | 22 | 55.0 | +0.375 | 35 | not judged | 0.039 | no | 24, 54.2 | 62.5 (8) | 60.0 (25) | 28.6 (7) |
| F51 | After London: London high or low reversal | 132, 59.1 | 32 | 9 | 28.1 | -0.297 | 25 | not judged | 0.94 | no | 32, 28.1 | 33.3 (9) | 23.1 (13) | 30.0 (10) |
| F52 | After London: London high or low reversal | 127, 61.4 | 13 | 5 | 38.5 | -0.038 | 10 | not judged | 0.65 | no | 13, 38.5 | 50.0 (2) | 0.0 (4) | 57.1 (7) |
| F53 | After London: London high or low reversal | 129, 56.6 | 26 | 10 | 38.5 | -0.038 | 25 | not judged | 0.64 | no | 26, 38.5 | 33.3 (3) | 44.4 (18) | 20.0 (5) |
| F54 | After London: London high or low reversal | 138, 55.8 | 37 | 15 | 40.5 | +0.014 | 33 | not judged | 0.54 | no | 37, 40.5 | 100.0 (4) | 29.2 (24) | 44.4 (9) |
| F55 | After London: London high or low reversal | 124, 58.9 | 25 | 8 | 32.0 | -0.200 | 23 | not judged | 0.85 | no | 25, 32.0 | 50.0 (8) | 9.1 (11) | 50.0 (6) |
| F56 | After London: London high or low reversal | 133, 61.7 | 21 | 7 | 33.3 | -0.167 | 20 | not judged | 0.8 | no | 21, 33.3 | 20.0 (5) | 27.3 (11) | 60.0 (5) |
| F57 | After NY PM: NY PM high or low reversal | 132, 57.6 | 34 | 15 | 44.1 | +0.103 | 32 | not judged | 0.37 | no | 28, 46.4 | 30.8 (13) | 61.1 (18) | 0.0 (3) |
| F58 | After NY PM: NY PM high or low reversal | 149, 54.4 | 46 | 27 | 58.7 | +0.467 | 27 | not judged | 0.008 | no | 10, 60.0 | 50.0 (16) | 55.6 (18) | 75.0 (12) |
| F59 | NY midday: NY AM high or low reversal | 115, 60.9 | 36 | 14 | 38.9 | -0.028 | 24 | not judged | 0.62 | no | 36, 38.9 | 33.3 (12) | 40.0 (15) | 44.4 (9) |
| F60 | After London: London high or low reversal | 93, 67.7 | 15 | 9 | 60.0 | +0.500 | 15 | not judged | 0.095 | no | 15, 60.0 | 66.7 (6) | 57.1 (7) | 50.0 (2) |
| F61 | After London: London high or low reversal | 92, 67.4 | 15 | 9 | 60.0 | +0.500 | 15 | not judged | 0.095 | no | 15, 60.0 | 66.7 (6) | 57.1 (7) | 50.0 (2) |
| F62 | London: Asia high or low break | 4, 25.0 | 0 | 0 | none | none | 0 | not judged | 1 | no | 0, none | none (0) | none (0) | none (0) |
| F63 | After NY PM: NY PM high or low reversal | 160, 46.9 | 33 | 14 | 42.4 | +0.061 | 23 | not judged | 0.45 | no | 23, 56.5 | 38.5 (13) | 26.7 (15) | 100.0 (5) |
| F64 | After NY PM: NY PM high or low reversal | 2, 100.0 | 1 | 0 | 0.0 | -1.000 | 1 | not judged | 1 | no | 0, none | none (0) | none (0) | 0.0 (1) |
| F65 | After NY PM: NY PM high or low reversal | 160, 46.9 | 33 | 14 | 42.4 | +0.061 | 23 | not judged | 0.45 | no | 23, 56.5 | 38.5 (13) | 26.7 (15) | 100.0 (5) |
| F66 | After London: London high or low reversal | 55, 63.6 | 7 | 1 | 14.3 | -0.643 | 7 | not judged | 0.97 | no | 7, 14.3 | 25.0 (4) | none (0) | 0.0 (3) |
| F67 | Asia: yesterday high or low reversal | 73, 61.6 | 19 | 8 | 42.1 | +0.053 | 15 | not judged | 0.51 | no | 0, none | 75.0 (4) | 36.4 (11) | 25.0 (4) |
| F68 | Asia: yesterday high or low reversal | 72, 61.1 | 15 | 8 | 53.3 | +0.333 | 14 | not judged | 0.21 | no | 0, none | 75.0 (4) | 50.0 (10) | 0.0 (1) |
| F69 | After NY PM: NY PM high or low reversal | 67, 50.7 | 20 | 5 | 25.0 | -0.375 | 17 | not judged | 0.95 | no | 11, 36.4 | 0.0 (3) | 21.4 (14) | 66.7 (3) |
| F70 | After NY PM: NY PM high or low reversal | 67, 50.7 | 20 | 5 | 25.0 | -0.375 | 17 | not judged | 0.95 | no | 11, 36.4 | 0.0 (3) | 21.4 (14) | 66.7 (3) |
| F71 | After NY PM: NY PM high or low reversal | 93, 44.1 | 21 | 11 | 52.4 | +0.310 | 14 | not judged | 0.17 | no | 12, 83.3 | 33.3 (9) | 50.0 (4) | 75.0 (8) |
| F72 | London: Asia high or low break | 18, 61.1 | 3 | 1 | 33.3 | -0.167 | 3 | not judged | 0.78 | no | 3, 33.3 | 0.0 (2) | 100.0 (1) | none (0) |
| F73 | After London: London high or low reversal | 177, 58.8 | 26 | 14 | 53.8 | +0.346 | 23 | not judged | 0.11 | no | 26, 53.8 | 36.4 (11) | 71.4 (7) | 62.5 (8) |
| F74 | London: Asia high or low reversal | 57, 75.4 | 22 | 8 | 36.4 | -0.091 | 22 | not judged | 0.71 | no | 22, 36.4 | 28.6 (7) | 45.5 (11) | 25.0 (4) |
| F75 | London: Asia high or low reversal | 57, 75.4 | 22 | 8 | 36.4 | -0.091 | 22 | not judged | 0.71 | no | 22, 36.4 | 28.6 (7) | 45.5 (11) | 25.0 (4) |
| F76 | After London: London high or low reversal | 175, 58.3 | 26 | 14 | 53.8 | +0.346 | 23 | not judged | 0.11 | no | 26, 53.8 | 36.4 (11) | 71.4 (7) | 62.5 (8) |
| F77 | NY PM: NY AM high or low reversal | 24, 70.8 | 13 | 6 | 46.2 | +0.154 | 13 | not judged | 0.43 | no | 13, 46.2 | 33.3 (3) | 33.3 (6) | 75.0 (4) |
| F78 | Asia: yesterday high or low reversal | 73, 61.6 | 17 | 5 | 29.4 | -0.265 | 12 | not judged | 0.87 | no | 0, none | 50.0 (4) | 33.3 (9) | 0.0 (4) |
| F79 | NY PM: NY AM high or low reversal | 24, 70.8 | 13 | 6 | 46.2 | +0.154 | 13 | not judged | 0.43 | no | 13, 46.2 | 33.3 (3) | 33.3 (6) | 75.0 (4) |
| F80 | NY midday: NY AM high or low reversal | 127, 63.8 | 53 | 19 | 35.8 | -0.104 | 35 | not judged | 0.77 | no | 53, 35.8 | 21.4 (14) | 41.7 (24) | 40.0 (15) |
| F81 | NY midday: NY AM high or low reversal | 128, 63.3 | 53 | 19 | 35.8 | -0.104 | 35 | not judged | 0.77 | no | 53, 35.8 | 21.4 (14) | 41.7 (24) | 40.0 (15) |
| F82 | After London: London high or low reversal | 34, 67.6 | 4 | 2 | 50.0 | +0.250 | 4 | not judged | 0.52 | no | 4, 50.0 | none (0) | 33.3 (3) | 100.0 (1) |
| F83 | Asia: yesterday high or low reversal | 16, 68.8 | 14 | 4 | 28.6 | -0.286 | 12 | not judged | 0.88 | no | 0, none | 50.0 (4) | 14.3 (7) | 33.3 (3) |
| F84 | Asia: yesterday high or low reversal | 31, 48.4 | 1 | 1 | 100.0 | +1.500 | 1 | not judged | 0.4 | no | 0, none | 100.0 (1) | none (0) | none (0) |
| F85 | After NY PM: NY PM high or low reversal | 139, 62.6 | 72 | 31 | 43.1 | +0.076 | 50 | not judged | 0.34 | no | 20, 25.0 | 31.8 (22) | 40.0 (40) | 80.0 (10) |
| F86 | After NY PM: NY PM high or low reversal | 139, 62.6 | 72 | 31 | 43.1 | +0.076 | 50 | not judged | 0.34 | no | 20, 25.0 | 31.8 (22) | 40.0 (40) | 80.0 (10) |
| F87 | NY midday: NY AM high or low reversal | 20, 45.0 | 3 | 1 | 33.3 | -0.167 | 3 | not judged | 0.78 | no | 3, 33.3 | none (0) | 50.0 (2) | 0.0 (1) |
| F88 | Asia: yesterday high or low reversal | 27, 59.3 | 7 | 2 | 28.6 | -0.286 | 6 | not judged | 0.84 | no | 0, none | 50.0 (4) | 0.0 (3) | none (0) |
| F89 | NY midday: NY AM high or low reversal | 19, 47.4 | 5 | 1 | 20.0 | -0.500 | 5 | not judged | 0.92 | no | 5, 20.0 | 25.0 (4) | 0.0 (1) | none (0) |
| F90 | London: Asia high or low break | 56, 62.5 | 6 | 1 | 16.7 | -0.583 | 6 | not judged | 0.95 | no | 6, 16.7 | 33.3 (3) | none (0) | 0.0 (3) |
| F91 | NY midday: NY AM high or low reversal | 9, 44.4 | 0 | 0 | none | none | 0 | not judged | 1 | no | 0, none | none (0) | none (0) | none (0) |
| F92 | NY midday: NY AM high or low reversal | 19, 42.1 | 3 | 1 | 33.3 | -0.167 | 3 | not judged | 0.78 | no | 3, 33.3 | none (0) | 50.0 (2) | 0.0 (1) |
| F93 | NY midday: NY AM high or low reversal | 5, 20.0 | 0 | 0 | none | none | 0 | not judged | 1 | no | 0, none | none (0) | none (0) | none (0) |
| F94 | Asia: yesterday high or low reversal | 4, 100.0 | 0 | 0 | none | none | 0 | not judged | 1 | no | 0, none | none (0) | none (0) | none (0) |
| F95 | Asia: yesterday's NY PM high or low break | 98, 52.0 | 72 | 33 | 45.8 | +0.146 | 65 | not judged | 0.19 | no | 0, none | 43.8 (16) | 47.1 (51) | 40.0 (5) |
| F96 | After London: London high or low reversal | 511, 45.8 | 197 | 83 | 42.1 | +0.053 | 152 | failed | 0.29 | no | 197, 42.1 | 57.1 (35) | 38.1 (118) | 40.9 (44) |
| F97 | Asia: yesterday's NY PM high or low break | 28, 42.9 | 1 | 1 | 100.0 | +1.500 | 1 | not judged | 0.4 | no | 0, none | none (0) | none (0) | 100.0 (1) |
| F98 | London: Asia high or low break | 0, 0.0 | 0 | 0 | none | none | 0 | not judged | 1 | no | 0, none | none (0) | none (0) | none (0) |

Every setup's numbers with its years and your trades are in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/validation/validation_judge.json`. The independent recount is `02_common/validation_families_check.py`.
