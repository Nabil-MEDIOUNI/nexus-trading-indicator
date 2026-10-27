# Today's score: the eight families and their 98 setups on your trades

Item s0.8 of the program, written 2026-10-26 by `09_concepts/01_audit/score.py` at commit 72924f8 on found.json (SHA-256 6733db0c85d2) and setups.json (SHA-256 0ab87d0207b9). The raw per trade file is `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/score.json`.

How a trade was re priced. The entry is the open of the 1m Kraken candle 2 minutes after the signal's close (1 and 5 minutes beside it, and 0 for the open of the candle right after the close). The stop and the target are the ones found.json set. The stop counts on a touch to the tick and fills at the stop price, the target on a trade through by one tick, a 1m candle touching both is a stop, no time exit, after 43,200 minutes no result. R is the exit minus the entry over the entry minus the stop, both in the trade's direction. Your trades are the ones whose entry minute is from 06:00 to 24:00 Berlin (00:00 to 18:00 New York, one hour later in the clock change weeks) with a stop within 3 percent of the entry. The account rules come from `06_picks/accounts.py` simulate: one trade at a time, the day stopped after 1R lost from midnight Berlin, pass at +10, floor at 6 under the start. Passes per year divide the passes by the years the set holds.

The learning years are 2022-04-25 to 2026-04-25. found.json holds them from 2022-10-25 only, so the first six months of the learning years are not in found.json and year 1 below is its second half. The used up months are 2026-04-25 to 2026-10-25.

The check on the signal: the found entry equals the 1m close of the signal's last minute on 7,516 of 11,306 trades, there is no 1m candle in that minute on 3,757 (Kraken writes a 1m candle only when a trade happened, the thin coins have gaps) and the close differs on 33. The replay at 0 minutes ends the trade the way found.json did (stop or target) on 11,203 of 11,306. When the entry minute has no candle the next candle's open is the entry: at the 2 minute delay 7,196 entries on the minute, 2,159 entries 1 to 2 minutes later, 1,951 entries 3 to 60 minutes later. At the 2 minute delay 8,873 yours, 2,189 not yours: the entry is before 06:00 Berlin, 116 not yours: the stop is beyond 3 percent, 61 skipped: the target was already passed at the entry, 51 skipped: the stop was already reached at the entry, 16 skipped: no 1m candle within an hour of the entry minute. The stop and the target stay where found.json set them, so a 2 minute move toward the stop shrinks the risk and inflates R: 104 of your winners show more than 3R, 586R in all, and the win rate does not depend on it.

## The system, all 98 setups first come first served, 2 minute delay

| Line | Learning (3.5 years held) | Used up months | Year 1 (half) | Year 2 | Year 3 | Year 4 |
|---|---|---|---|---|---|---|
| Trades backtested (your trades) | 7,708 | 1,165 | 971 | 2,186 | 2,088 | 2,463 |
| Winners and losers | 4,735 and 2,973 | 503 and 662 | 584 and 387 | 1,362 and 824 | 1,289 and 799 | 1,500 and 963 |
| Win rate at 1.5R, percent | 61.4 | 43.2 | 60.1 | 62.3 | 61.7 | 60.9 |
| R per trade and total R | 0.56 and 4342.9 | 0.13 and 150.1 | 0.53 and 518.5 | 0.56 and 1223.0 | 0.61 and 1269.4 | 0.54 and 1332.0 |
| Distinct days with trades | 1,144 | 173 | 155 | 334 | 324 | 331 |
| Trades taken by the account | 1,450 (56.0 percent won, 651.3R) | 198 (43.4 percent won, 32.0R) | 201 (55.7 percent won, 95.1R) | 417 (55.2 percent won, 155.7R) | 408 (52.9 percent won, 141.7R) | 425 (59.8 percent won, 257.8R) |
| Accounts passed, failed, still open | 55, 1, 1 | 3, 2, 1 | 8, 0, 1 | 15, 0, 1 | 13, 1, 1 | 18, 0, 1 |
| Passes per year | 15.7 | 6.0 | 16.1 | 15.0 | 13.0 | 18.0 |
| Days per pass and days per fail | 22.9 and 13.5 | 43.8 and 25.2 | 21.6 and none | 24.1 and none | 25.7 and 18.1 | 20.3 and none |
| Longest losing streak | 8 | 10 | 5 | 5 | 8 | 5 |
| Deepest drop in R from a high | 11.2 | 16.0 | 5.0 | 7.6 | 11.2 | 6.6 |
| Trades per day (calendar day, day with a trade) | 1.13, 1.27 | 1.08, 1.14 | 1.10, 1.30 | 1.14, 1.25 | 1.12, 1.26 | 1.16, 1.28 |

Beside the card: the system's win rate at 1.5R and passes per year at every delay and with the two other fills.

| Variant | Learning win rate | Learning passes per year | Used up win rate | Used up passes per year |
|---|---|---|---|---|
| 0 minute delay, 7,786 trades | 61.5 | 16.9 | 43.2 | 6.0 |
| 1 minute delay, 7,734 trades | 61.4 | 15.7 | 43.3 | 6.0 |
| 2 minute delay, 7,708 trades | 61.4 | 15.7 | 43.2 | 6.0 |
| 5 minute delay, 7,630 trades | 61.3 | 15.1 | 43.1 | 6.0 |
| 2 minutes, the stop at the worse of its price and the touching candle's open | 61.4 | 14.9 | 43.2 | 6.0 |
| 2 minutes, the target on a touch | 61.4 | 15.7 | 43.2 | 6.0 |

## The families, each on its own trades, 2 minute delay

Learning years first, the used up months in the last columns. Win rates at 1 and 5 minutes beside the 2 minute card. Low trust marks 55 to 60 percent.

| Family | Trades | Win 2m | Win 1m | Win 5m | R/trade | Total R | Days | Pass, fail, open | Passes/yr | Streak | Drop R | Used: trades | Used: win | Used: pass, fail |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| After NY PM: NY PM high or low reversal | 1,103 | 58.7 (low trust) | 58.7 | 58.1 | 0.53 | 589.7 | 445 | 16, 0, 1 | 4.6 | 8 | 13.1 | 215 | 36.7 | 0, 2 |
| NY midday: NY AM high or low reversal | 1,448 | 62.6 | 62.7 | 62.5 | 0.56 | 817.7 | 540 | 21, 0, 1 | 6.0 | 5 | 5.9 | 180 | 46.1 | 1, 0 |
| London: Asia high or low break | 620 | 61.9 | 62.1 | 61.9 | 0.62 | 384.1 | 390 | 21, 2, 1 | 6.0 | 8 | 9.9 | 108 | 48.1 | 0, 0 |
| After London: London high or low reversal | 3,806 | 61.0 | 61.0 | 60.9 | 0.54 | 2068.0 | 827 | 29, 4, 1 | 8.3 | 8 | 13.4 | 554 | 43.7 | 1, 1 |
| Asia: yesterday's NY PM high or low break | 3 | 66.7 | 66.7 | 50.0 | 0.69 | 2.1 | 3 | 0, 0, 1 | 0.0 | 1 | 1.0 | 0 | none | 0, 0 |
| London: Asia high or low reversal | 569 | 64.1 | 64.1 | 64.7 | 0.62 | 352.3 | 287 | 12, 0, 1 | 3.4 | 6 | 6.1 | 82 | 42.7 | 0, 0 |
| NY PM: NY AM high or low reversal | 158 | 68.4 | 67.5 | 68.6 | 0.82 | 129.1 | 103 | 7, 0, 1 | 2.0 | 6 | 6.0 | 26 | 46.2 | 0, 1 |
| Asia: yesterday high or low reversal | 1 | 100.0 | 100.0 | 100.0 | 0.08 | 0.1 | 1 | 0, 0, 1 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |

Below the 80 day bar in your hours: Asia: yesterday's NY PM high or low break with 3 trades on 3 days, Asia: yesterday high or low reversal with 1 trades on 1 days. The Asia window runs 02:00 to 06:00 Berlin (20:00 to 24:00 New York), before your hours, so the Asia families are not yours and stay learning only.

Year by year, the win rate at 1.5R and passes per year of each family (year 1 is its second half).

| Family | Year 1 | Year 2 | Year 3 | Year 4 | Used up |
|---|---|---|---|---|---|
| After NY PM: NY PM high or low reversal | 55.6 on 117, 2.0/yr | 61.0 on 359, 4.0/yr | 63.4 on 292, 5.0/yr | 53.1 on 335, 5.0/yr | 36.7 on 215, 0.0/yr |
| NY midday: NY AM high or low reversal | 56.5 on 154, 4.0/yr | 63.2 on 448, 7.0/yr | 65.6 on 375, 4.0/yr | 61.6 on 471, 8.0/yr | 46.1 on 180, 2.0/yr |
| London: Asia high or low break | 56.6 on 76, 8.0/yr | 64.5 on 172, 5.0/yr | 60.7 on 168, 6.0/yr | 62.7 on 204, 5.0/yr | 48.1 on 108, 0.0/yr |
| After London: London high or low reversal | 62.1 on 514, 6.0/yr | 61.5 on 1013, 8.0/yr | 59.1 on 1016, 8.0/yr | 61.8 on 1263, 8.0/yr | 43.7 on 554, 2.0/yr |
| Asia: yesterday's NY PM high or low break | none on 0, 0.0/yr | 100.0 on 2, 0.0/yr | none on 0, 0.0/yr | 0.0 on 1, 0.0/yr | none on 0, 0.0/yr |
| London: Asia high or low reversal | 64.1 on 92, 2.0/yr | 61.6 on 151, 2.0/yr | 66.1 on 189, 3.0/yr | 64.2 on 137, 4.0/yr | 42.7 on 82, 0.0/yr |
| NY PM: NY AM high or low reversal | 61.1 on 18, 0.0/yr | 75.6 on 41, 1.0/yr | 64.6 on 48, 2.0/yr | 68.6 on 51, 2.0/yr | 46.2 on 26, 0.0/yr |
| Asia: yesterday high or low reversal | none on 0, 0.0/yr | none on 0, 0.0/yr | none on 0, 0.0/yr | 100.0 on 1, 0.0/yr | none on 0, 0.0/yr |

## The 98 setups, each on its own trades, 2 minute delay, sorted by family

| Key | Family | Trades | Win 2m | Win 1m | Win 5m | R/trade | Total R | Days | Pass, fail, open | Passes/yr | Streak | Drop R | Used: trades | Used: win | Used: pass, fail |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 | After NY PM: NY PM high or low reversal | 89 | 58.4 (low trust) | 58.4 | 57.5 | 0.48 | 42.5 | 76 | 3, 0, 1 | 0.9 | 4 | 4.9 | 9 | 33.3 | 0, 0 |
| F16 | After NY PM: NY PM high or low reversal | 55 | 61.8 | 61.1 | 61.8 | 0.53 | 29.4 | 51 | 3, 0, 1 | 0.9 | 3 | 3.0 | 16 | 18.8 | 0, 1 |
| F20 | After NY PM: NY PM high or low reversal | 77 | 58.4 (low trust) | 58.4 | 58.7 | 1.25 | 96.5 | 70 | 3, 0, 1 | 0.9 | 4 | 4.4 | 26 | 30.8 | 0, 1 |
| F26 | After NY PM: NY PM high or low reversal | 74 | 58.1 (low trust) | 58.1 | 58.9 | 0.45 | 33.5 | 46 | 1, 0, 1 | 0.3 | 3 | 3.0 | 16 | 25.0 | 0, 0 |
| F30 | After NY PM: NY PM high or low reversal | 66 | 59.1 (low trust) | 60.3 | 55.7 | 0.52 | 34.4 | 61 | 2, 0, 1 | 0.6 | 3 | 5.6 | 19 | 42.1 | 0, 0 |
| F36 | After NY PM: NY PM high or low reversal | 37 | 45.9 | 47.4 | 44.4 | 0.12 | 4.6 | 34 | 0, 0, 1 | 0.0 | 3 | 3.2 | 7 | 71.4 | 0, 0 |
| F37 | After NY PM: NY PM high or low reversal | 72 | 59.7 (low trust) | 58.1 | 60.3 | 0.46 | 33.2 | 64 | 3, 0, 1 | 0.9 | 3 | 4.0 | 14 | 21.4 | 0, 0 |
| F38 | After NY PM: NY PM high or low reversal | 59 | 64.4 | 65.0 | 64.3 | 0.55 | 32.3 | 43 | 2, 0, 1 | 0.6 | 5 | 5.0 | 21 | 23.8 | 0, 1 |
| F39 | After NY PM: NY PM high or low reversal | 74 | 59.5 (low trust) | 59.5 | 56.7 | 0.42 | 30.9 | 59 | 2, 0, 1 | 0.6 | 4 | 6.0 | 22 | 27.3 | 0, 0 |
| F48 | After NY PM: NY PM high or low reversal | 49 | 61.2 | 61.2 | 61.2 | 0.61 | 29.8 | 30 | 0, 0, 1 | 0.0 | 5 | 5.0 | 8 | 75.0 | 0, 0 |
| F50 | After NY PM: NY PM high or low reversal | 76 | 65.8 | 65.8 | 67.1 | 0.63 | 47.7 | 69 | 4, 0, 1 | 1.1 | 3 | 3.0 | 3 | 66.7 | 0, 0 |
| F57 | After NY PM: NY PM high or low reversal | 67 | 62.7 | 62.7 | 64.1 | 0.59 | 39.2 | 61 | 2, 0, 1 | 0.6 | 3 | 3.0 | 16 | 37.5 | 0, 0 |
| F58 | After NY PM: NY PM high or low reversal | 45 | 53.3 | 53.3 | 54.5 | 0.40 | 18.0 | 31 | 1, 0, 1 | 0.3 | 3 | 3.6 | 9 | 33.3 | 0, 0 |
| F63 | After NY PM: NY PM high or low reversal | 55 | 56.4 (low trust) | 56.4 | 54.7 | 0.46 | 25.5 | 31 | 1, 0, 1 | 0.3 | 4 | 4.0 | 7 | 57.1 | 0, 0 |
| F64 | After NY PM: NY PM high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F65 | After NY PM: NY PM high or low reversal | 55 | 56.4 (low trust) | 56.4 | 54.7 | 0.46 | 25.5 | 31 | 1, 0, 1 | 0.3 | 4 | 4.0 | 7 | 57.1 | 0, 0 |
| F69 | After NY PM: NY PM high or low reversal | 16 | 62.5 | 62.5 | 62.5 | 0.58 | 9.4 | 11 | 0, 0, 1 | 0.0 | 2 | 2.0 | 2 | 50.0 | 0, 0 |
| F70 | After NY PM: NY PM high or low reversal | 16 | 62.5 | 62.5 | 62.5 | 0.58 | 9.4 | 11 | 0, 0, 1 | 0.0 | 2 | 2.0 | 2 | 50.0 | 0, 0 |
| F71 | After NY PM: NY PM high or low reversal | 43 | 55.8 (low trust) | 55.8 | 54.8 | 0.52 | 22.3 | 31 | 2, 1, 1 | 0.6 | 7 | 8.9 | 1 | 100.0 | 0, 0 |
| F85 | After NY PM: NY PM high or low reversal | 39 | 51.3 | 51.3 | 48.6 | 0.33 | 12.9 | 24 | 0, 0, 1 | 0.0 | 3 | 3.3 | 5 | 60.0 | 0, 0 |
| F86 | After NY PM: NY PM high or low reversal | 39 | 51.3 | 51.3 | 48.6 | 0.33 | 12.9 | 24 | 0, 0, 1 | 0.0 | 3 | 3.3 | 5 | 60.0 | 0, 0 |
| F2 | NY midday: NY AM high or low reversal | 154 | 63.0 | 63.0 | 63.0 | 0.55 | 84.9 | 124 | 5, 0, 1 | 1.4 | 4 | 4.0 | 26 | 50.0 | 0, 0 |
| F7 | NY midday: NY AM high or low reversal | 133 | 63.2 | 63.7 | 62.9 | 0.59 | 78.1 | 114 | 6, 0, 1 | 1.7 | 4 | 4.0 | 23 | 56.5 | 0, 0 |
| F9 | NY midday: NY AM high or low reversal | 136 | 66.9 | 66.9 | 66.9 | 0.61 | 82.5 | 122 | 6, 0, 1 | 1.7 | 4 | 4.7 | 26 | 73.1 | 1, 0 |
| F10 | NY midday: NY AM high or low reversal | 129 | 63.6 | 63.6 | 63.3 | 0.56 | 71.6 | 116 | 6, 0, 1 | 1.7 | 3 | 3.7 | 21 | 38.1 | 0, 0 |
| F13 | NY midday: NY AM high or low reversal | 120 | 63.3 | 63.9 | 63.5 | 0.62 | 74.9 | 99 | 5, 0, 1 | 1.4 | 3 | 3.0 | 16 | 50.0 | 0, 0 |
| F14 | NY midday: NY AM high or low reversal | 126 | 61.9 | 61.9 | 62.4 | 0.56 | 70.0 | 99 | 4, 0, 1 | 1.1 | 5 | 5.0 | 26 | 23.1 | 0, 0 |
| F35 | NY midday: NY AM high or low reversal | 108 | 63.9 | 64.2 | 64.2 | 0.63 | 67.9 | 60 | 3, 0, 1 | 0.9 | 4 | 4.0 | 5 | 0.0 | 0, 0 |
| F44 | NY midday: NY AM high or low reversal | 126 | 61.9 | 61.2 | 61.9 | 0.56 | 70.7 | 116 | 6, 0, 1 | 1.7 | 3 | 3.1 | 20 | 40.0 | 1, 0 |
| F59 | NY midday: NY AM high or low reversal | 108 | 63.9 | 64.2 | 64.2 | 0.63 | 67.9 | 60 | 3, 0, 1 | 0.9 | 4 | 4.0 | 5 | 0.0 | 0, 0 |
| F80 | NY midday: NY AM high or low reversal | 119 | 64.7 | 65.0 | 64.2 | 0.62 | 74.1 | 88 | 5, 0, 1 | 1.4 | 4 | 4.0 | 5 | 60.0 | 0, 0 |
| F81 | NY midday: NY AM high or low reversal | 120 | 64.2 | 64.5 | 63.6 | 0.61 | 73.1 | 89 | 5, 0, 1 | 1.4 | 4 | 4.0 | 5 | 60.0 | 0, 0 |
| F87 | NY midday: NY AM high or low reversal | 19 | 42.1 | 42.1 | 42.1 | 0.05 | 1.0 | 17 | 0, 0, 1 | 0.0 | 4 | 4.0 | 1 | 100.0 | 0, 0 |
| F89 | NY midday: NY AM high or low reversal | 19 | 47.4 | 47.4 | 47.4 | 0.25 | 4.8 | 17 | 0, 0, 1 | 0.0 | 2 | 2.0 | 0 | none | 0, 0 |
| F91 | NY midday: NY AM high or low reversal | 8 | 37.5 | 37.5 | 37.5 | -0.08 | -0.6 | 7 | 0, 0, 1 | 0.0 | 3 | 3.0 | 0 | none | 0, 0 |
| F92 | NY midday: NY AM high or low reversal | 18 | 38.9 | 38.9 | 38.9 | -0.01 | -0.1 | 16 | 0, 0, 1 | 0.0 | 4 | 4.0 | 1 | 100.0 | 0, 0 |
| F93 | NY midday: NY AM high or low reversal | 5 | 20.0 | 20.0 | 20.0 | -0.60 | -3.0 | 5 | 0, 0, 1 | 0.0 | 4 | 4.0 | 0 | none | 0, 0 |
| F3 | London: Asia high or low break | 121 | 61.2 | 61.5 | 61.0 | 0.95 | 114.5 | 107 | 4, 0, 1 | 1.1 | 3 | 4.1 | 16 | 37.5 | 0, 1 |
| F15 | London: Asia high or low break | 117 | 63.2 | 62.7 | 62.7 | 0.55 | 64.7 | 103 | 4, 0, 1 | 1.1 | 7 | 7.0 | 18 | 66.7 | 0, 0 |
| F23 | London: Asia high or low break | 121 | 62.0 | 62.0 | 61.3 | 0.55 | 66.0 | 104 | 5, 0, 1 | 1.4 | 3 | 3.3 | 36 | 66.7 | 1, 0 |
| F27 | London: Asia high or low break | 104 | 62.5 | 62.9 | 61.6 | 0.41 | 43.1 | 97 | 3, 0, 1 | 0.9 | 4 | 4.0 | 27 | 25.9 | 0, 1 |
| F29 | London: Asia high or low break | 95 | 62.1 | 62.9 | 64.5 | 0.71 | 67.7 | 76 | 6, 0, 1 | 1.7 | 3 | 3.0 | 8 | 25.0 | 0, 0 |
| F62 | London: Asia high or low break | 4 | 25.0 | 25.0 | 25.0 | -0.55 | -2.2 | 4 | 0, 0, 1 | 0.0 | 3 | 3.0 | 0 | none | 0, 0 |
| F72 | London: Asia high or low break | 17 | 64.7 | 64.7 | 64.7 | 0.60 | 10.3 | 16 | 0, 0, 1 | 0.0 | 3 | 3.0 | 1 | 0.0 | 0, 0 |
| F90 | London: Asia high or low break | 41 | 61.0 | 61.0 | 61.5 | 0.49 | 20.1 | 38 | 2, 0, 1 | 0.6 | 4 | 4.0 | 2 | 50.0 | 0, 0 |
| F98 | London: Asia high or low break | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F4 | After London: London high or low reversal | 147 | 61.2 | 61.2 | 61.4 | 0.56 | 82.9 | 119 | 6, 0, 1 | 1.7 | 4 | 4.0 | 18 | 55.6 | 0, 0 |
| F5 | After London: London high or low reversal | 141 | 63.1 | 63.1 | 63.3 | 0.61 | 85.5 | 120 | 6, 0, 1 | 1.7 | 4 | 4.0 | 21 | 42.9 | 0, 0 |
| F8 | After London: London high or low reversal | 131 | 62.6 | 62.6 | 61.7 | 0.55 | 72.3 | 118 | 5, 0, 1 | 1.4 | 3 | 4.0 | 21 | 33.3 | 0, 0 |
| F12 | After London: London high or low reversal | 123 | 61.0 | 61.0 | 61.3 | 0.53 | 65.8 | 102 | 5, 0, 1 | 1.4 | 6 | 6.0 | 14 | 57.1 | 0, 0 |
| F17 | After London: London high or low reversal | 117 | 59.0 (low trust) | 59.0 | 59.6 | 0.56 | 65.0 | 105 | 4, 0, 1 | 1.1 | 5 | 5.9 | 24 | 50.0 | 0, 0 |
| F18 | After London: London high or low reversal | 126 | 62.7 | 62.7 | 63.2 | 0.61 | 77.3 | 111 | 6, 0, 1 | 1.7 | 5 | 5.0 | 20 | 35.0 | 0, 0 |
| F28 | After London: London high or low reversal | 116 | 61.2 | 60.7 | 61.7 | 0.54 | 63.2 | 99 | 5, 0, 1 | 1.4 | 3 | 3.8 | 23 | 30.4 | 0, 0 |
| F31 | After London: London high or low reversal | 101 | 65.3 | 65.3 | 65.0 | 0.77 | 77.3 | 58 | 4, 0, 1 | 1.1 | 2 | 2.0 | 20 | 50.0 | 0, 0 |
| F32 | After London: London high or low reversal | 109 | 63.3 | 64.2 | 63.3 | 0.58 | 63.7 | 91 | 4, 0, 1 | 1.1 | 4 | 4.0 | 22 | 40.9 | 0, 0 |
| F33 | After London: London high or low reversal | 100 | 70.0 | 70.0 | 70.0 | 0.82 | 81.7 | 82 | 6, 0, 1 | 1.7 | 3 | 3.0 | 8 | 62.5 | 0, 0 |
| F34 | After London: London high or low reversal | 106 | 63.2 | 63.2 | 62.5 | 0.64 | 68.3 | 87 | 5, 0, 1 | 1.4 | 4 | 4.0 | 20 | 40.0 | 1, 0 |
| F41 | After London: London high or low reversal | 125 | 66.4 | 65.3 | 65.9 | 0.68 | 85.4 | 111 | 6, 0, 1 | 1.7 | 3 | 3.0 | 16 | 37.5 | 0, 0 |
| F42 | After London: London high or low reversal | 121 | 63.6 | 62.8 | 63.4 | 0.59 | 71.4 | 100 | 5, 0, 1 | 1.4 | 4 | 4.0 | 19 | 31.6 | 0, 0 |
| F43 | After London: London high or low reversal | 126 | 64.3 | 64.3 | 63.8 | 0.59 | 74.9 | 106 | 6, 0, 1 | 1.7 | 6 | 6.0 | 16 | 25.0 | 0, 0 |
| F45 | After London: London high or low reversal | 118 | 65.3 | 65.3 | 64.1 | 0.62 | 73.4 | 100 | 5, 0, 0 | 1.4 | 4 | 5.2 | 16 | 31.2 | 0, 1 |
| F46 | After London: London high or low reversal | 122 | 61.5 | 61.5 | 62.0 | 0.53 | 65.2 | 92 | 3, 0, 1 | 0.9 | 4 | 4.5 | 8 | 25.0 | 0, 0 |
| F47 | After London: London high or low reversal | 120 | 67.5 | 67.5 | 67.2 | 0.71 | 84.8 | 92 | 5, 0, 1 | 1.4 | 3 | 3.5 | 8 | 25.0 | 0, 0 |
| F49 | After London: London high or low reversal | 121 | 62.8 | 62.8 | 62.8 | 0.52 | 63.4 | 94 | 5, 0, 1 | 1.4 | 5 | 6.3 | 9 | 44.4 | 0, 0 |
| F51 | After London: London high or low reversal | 115 | 63.5 | 63.5 | 62.8 | 0.57 | 65.5 | 96 | 4, 0, 1 | 1.1 | 4 | 5.2 | 15 | 20.0 | 0, 0 |
| F52 | After London: London high or low reversal | 114 | 65.8 | 65.8 | 65.8 | 0.67 | 76.9 | 94 | 5, 0, 1 | 1.4 | 3 | 3.0 | 12 | 25.0 | 0, 1 |
| F53 | After London: London high or low reversal | 107 | 60.7 | 60.7 | 61.1 | 0.53 | 56.6 | 89 | 3, 0, 1 | 0.9 | 3 | 3.0 | 18 | 22.2 | 0, 0 |
| F54 | After London: London high or low reversal | 112 | 63.4 | 63.4 | 62.5 | 0.60 | 67.5 | 94 | 5, 0, 1 | 1.4 | 4 | 4.2 | 23 | 21.7 | 0, 1 |
| F55 | After London: London high or low reversal | 110 | 62.7 | 62.7 | 62.4 | 0.67 | 74.1 | 95 | 5, 0, 1 | 1.4 | 3 | 3.1 | 13 | 30.8 | 0, 1 |
| F56 | After London: London high or low reversal | 112 | 65.2 | 65.2 | 65.2 | 0.63 | 71.0 | 102 | 5, 0, 1 | 1.4 | 5 | 5.0 | 20 | 45.0 | 0, 0 |
| F60 | After London: London high or low reversal | 80 | 67.5 | 67.5 | 67.5 | 0.69 | 55.4 | 62 | 4, 0, 1 | 1.1 | 4 | 4.0 | 13 | 69.2 | 1, 0 |
| F61 | After London: London high or low reversal | 79 | 67.1 | 67.1 | 67.1 | 0.68 | 53.7 | 61 | 4, 0, 1 | 1.1 | 4 | 4.0 | 13 | 69.2 | 1, 0 |
| F66 | After London: London high or low reversal | 50 | 60.0 | 60.0 | 60.0 | 0.22 | 10.8 | 43 | 0, 0, 1 | 0.0 | 3 | 4.0 | 3 | 100.0 | 0, 0 |
| F73 | After London: London high or low reversal | 143 | 58.7 (low trust) | 58.7 | 58.7 | 0.52 | 74.3 | 111 | 4, 0, 1 | 1.1 | 4 | 4.6 | 32 | 62.5 | 1, 0 |
| F76 | After London: London high or low reversal | 141 | 58.2 (low trust) | 58.2 | 58.2 | 0.50 | 70.9 | 109 | 4, 0, 1 | 1.1 | 4 | 4.6 | 32 | 62.5 | 1, 0 |
| F82 | After London: London high or low reversal | 29 | 69.0 | 69.0 | 69.0 | 0.73 | 21.3 | 25 | 1, 0, 1 | 0.3 | 2 | 2.0 | 5 | 60.0 | 0, 0 |
| F96 | After London: London high or low reversal | 444 | 44.1 | 44.3 | 43.7 | 0.11 | 48.7 | 339 | 6, 4, 1 | 1.7 | 9 | 14.2 | 52 | 55.8 | 1, 0 |
| F6 | Asia: yesterday's NY PM high or low break | 2 | 100.0 | 100.0 | 66.7 | 1.53 | 3.1 | 2 | 0, 0, 1 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F24 | Asia: yesterday's NY PM high or low break | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F40 | Asia: yesterday's NY PM high or low break | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F95 | Asia: yesterday's NY PM high or low break | 1 | 0.0 | 0.0 | 0.0 | -1.00 | -1.0 | 1 | 0, 0, 1 | 0.0 | 1 | 1.0 | 0 | none | 0, 0 |
| F97 | Asia: yesterday's NY PM high or low break | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F11 | London: Asia high or low reversal | 134 | 64.2 | 64.2 | 64.2 | 0.58 | 77.8 | 111 | 5, 0, 1 | 1.4 | 5 | 5.0 | 14 | 50.0 | 0, 0 |
| F21 | London: Asia high or low reversal | 123 | 63.4 | 63.4 | 63.4 | 0.57 | 70.2 | 99 | 5, 0, 1 | 1.4 | 5 | 5.0 | 16 | 31.2 | 0, 0 |
| F22 | London: Asia high or low reversal | 107 | 58.9 (low trust) | 59.3 | 61.0 | 0.53 | 56.6 | 96 | 4, 0, 1 | 1.1 | 3 | 3.0 | 17 | 41.2 | 0, 0 |
| F25 | London: Asia high or low reversal | 117 | 63.2 | 63.2 | 63.2 | 0.58 | 67.6 | 98 | 4, 0, 1 | 1.1 | 6 | 6.0 | 25 | 32.0 | 0, 0 |
| F74 | London: Asia high or low reversal | 44 | 72.7 | 71.7 | 73.3 | 0.91 | 40.1 | 39 | 3, 0, 1 | 0.9 | 2 | 2.0 | 5 | 80.0 | 0, 0 |
| F75 | London: Asia high or low reversal | 44 | 72.7 | 71.7 | 73.3 | 0.91 | 40.1 | 39 | 3, 0, 1 | 0.9 | 2 | 2.0 | 5 | 80.0 | 0, 0 |
| F19 | NY PM: NY AM high or low reversal | 112 | 67.9 | 66.7 | 68.1 | 0.82 | 92.3 | 88 | 5, 0, 1 | 1.4 | 4 | 4.0 | 24 | 41.7 | 0, 1 |
| F77 | NY PM: NY AM high or low reversal | 23 | 69.6 | 69.6 | 69.6 | 0.80 | 18.4 | 18 | 1, 0, 1 | 0.3 | 2 | 2.0 | 1 | 100.0 | 0, 0 |
| F79 | NY PM: NY AM high or low reversal | 23 | 69.6 | 69.6 | 69.6 | 0.80 | 18.4 | 18 | 1, 0, 1 | 0.3 | 2 | 2.0 | 1 | 100.0 | 0, 0 |
| F67 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F68 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F78 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F83 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F84 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F88 | Asia: yesterday high or low reversal | 1 | 100.0 | 100.0 | 100.0 | 0.08 | 0.1 | 1 | 0, 0, 1 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |
| F94 | Asia: yesterday high or low reversal | 0 | none | none | none | none | 0.0 | 0 | 0, 0, 0 | 0.0 | 0 | 0.0 | 0 | none | 0, 0 |

## What changed from the close entry

found.json won 58.7 percent of its 11,306 trades at the signal's close on every hour, which is 61.2 percent on the 9,733 trades of the learning years held and 43.5 percent on the 1,573 of the used up months, and your trades at the 2 minute delay win 61.4 percent of 7,708 on the learning years held (the open right after the close gives 61.5 percent on 7,786), so the delay, your hours and the 3 percent stop limit move the learning rate by +0.2 points and the 58.7 was the learning years and the used up months blended.
Through the account rules the system takes 1,450 of those trades one at a time with the day stop, passes 55 accounts and fails 1 in the learning years held, 15.7 passes per year against the about 50 the aim needs, with a longest losing streak of 8 and a deepest drop of 11.2R.
On the used up months the same trades win 43.2 percent of 1,165, pass 3 and fail 2, and over everything found.json holds the system passes 58 and fails 2 at 14.5 passes per year, the number every later result is compared with.

