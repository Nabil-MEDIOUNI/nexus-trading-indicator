# Track A, the killzone behaviour: results

Written by `track.js` from the master dataset, 2017 to 2026, 15 coins. Each row: a window, the last killzone before it and what that killzone did against the session before it (the second round's labels). `upPct` the share of windows closing above their open, `sameDirectionAsWindowBefore` the share whose direction equals the window before, `tookPrevHigh/Low` the share that traded beyond the window before's high or low, the mean range in percent. Under 30 cases is low confidence. The killzones against the sessions before them, with the random baseline, are in `research/session-edge2/v2/i3/behaviour.csv` (D139).

| Window | Killzone before | It did | n | Up % | Same direction as the window before % | Took its high % | Took its low % | Both % | Range % |
|---|---|---|---|---|---|---|---|---|---|
| after London | London | nothing | 12188 | 49 | 49 | 60 | 61 | 25 | 2.95 |
| after London | London | continuation | 11920 | 49 | 46 | 50 | 48 | 13 | 3.16 |
| after London | London | reversal | 10192 | 49 | 49 | 54 | 56 | 19 | 2.86 |
| after London | London | both | 974 | 52 | 46 | 41 | 41 | 6 | 3.31 |
| after London | none | - | 676 | 49 | 46 | 46 | 47 | 8 | 2.75 |
| after New York PM | New York PM | nothing | 13750 | 53 | 47 | 62 | 56 | 25 | 2.70 |
| after New York PM | New York PM | continuation | 10706 | 53 | 44 | 51 | 45 | 13 | 3.08 |
| after New York PM | New York PM | reversal | 9917 | 51 | 48 | 55 | 50 | 17 | 2.75 |
| after New York PM | New York PM | both | 942 | 48 | 51 | 39 | 39 | 5 | 3.07 |
| after New York PM | none | - | 184 | 55 | 51 | 56 | 44 | 12 | 3.13 |
| after New York PM | New York AM | continuation | 95 | 51 | 44 | 54 | 40 | 9 | 2.27 |
| after New York PM | New York AM | nothing | 70 | 41 | 48 | 49 | 50 | 13 | 2.48 |
| after New York PM | London | continuation | 66 | 62 | 48 | 52 | 42 | 8 | 2.48 |
| after New York PM | New York AM | reversal | 65 | 57 | 42 | 58 | 49 | 17 | 1.85 |
| after New York PM | London | reversal | 44 | 52 | 49 | 55 | 43 | 14 | 3.32 |
| after New York PM | London | nothing | 43 | 49 | 31 | 63 | 51 | 26 | 2.44 |
| Asia | none | - | 36112 | 49 | 46 | 53 | 51 | 17 | 3.39 |
| London | none | - | 35337 | 50 | 49 | 34 | 33 | 3 | 2.25 |
| New York AM | London | nothing | 11969 | 49 | 48 | 35 | 38 | 5 | 2.11 |
| New York AM | London | continuation | 11631 | 49 | 47 | 35 | 37 | 5 | 2.23 |
| New York AM | London | reversal | 9972 | 49 | 48 | 35 | 39 | 6 | 2.12 |
| New York AM | London | both | 940 | 49 | 51 | 34 | 36 | 5 | 2.24 |
| New York AM | none | - | 324 | 45 | 54 | 37 | 43 | 5 | 2.76 |
| New York PM | New York AM | nothing | 14844 | 52 | 48 | 41 | 40 | 6 | 2.23 |
| New York PM | New York AM | continuation | 10040 | 50 | 49 | 41 | 38 | 6 | 2.21 |
| New York PM | New York AM | reversal | 8766 | 50 | 49 | 41 | 42 | 6 | 2.17 |
| New York PM | New York AM | both | 873 | 48 | 52 | 37 | 41 | 4 | 1.94 |
| New York PM | none | - | 319 | 60 | 49 | 42 | 39 | 6 | 2.53 |
| New York PM | London | continuation | 238 | 47 | 44 | 45 | 41 | 7 | 1.97 |
| New York PM | London | nothing | 183 | 45 | 47 | 39 | 44 | 4 | 2.06 |
| New York PM | London | reversal | 177 | 45 | 47 | 41 | 44 | 8 | 2.09 |
| NY midday | New York AM | nothing | 14869 | 49 | 49 | 56 | 56 | 19 | 2.50 |
| NY midday | New York AM | continuation | 10103 | 51 | 48 | 46 | 45 | 8 | 2.64 |
| NY midday | New York AM | reversal | 8790 | 49 | 49 | 49 | 47 | 11 | 2.47 |
| NY midday | New York AM | both | 880 | 56 | 49 | 37 | 40 | 3 | 2.55 |
| NY midday | none | - | 315 | 39 | 58 | 43 | 48 | 10 | 3.15 |
| NY midday | London | continuation | 237 | 54 | 52 | 46 | 39 | 6 | 2.16 |
| NY midday | London | reversal | 191 | 53 | 40 | 41 | 44 | 6 | 2.14 |
| NY midday | London | nothing | 177 | 49 | 55 | 38 | 50 | 8 | 2.14 |

## What it says

Read on 2026-10-17 from the 26 cells with 300 cases or more: no window's direction leans more than six points from a coin flip given the killzone before it and what it did, and no window follows the window before it more than 58 percent of the time (New York midday after no killzone, 315 cases, the only cell over 55). The one shape that stands out is range, not direction: after a New York PM that took neither side of New York AM, the night takes the PM's high 62 percent and its low 56 percent of the time, both sides 25 percent (13,750 cases), a range expansion in no particular direction. After a New York PM that continued, the night runs the same way only 44 percent of the time (10,706 cases): a mild pull back. Weekends read like weekdays. The killzones against the session before them, with the random baseline, remain the second round's finding: the session levels reverse 5 to 10 points more often than random ranges, in about 45 percent of the cases where one is reached. For trading, these are the scenarios of track E (the trigger in each window and after each killzone label).
