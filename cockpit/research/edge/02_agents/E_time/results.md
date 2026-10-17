# Track E, time: results

Rebuilt by `lib/regen.js` from the result files of `track.js` (the master dataset, 15 coins, 2017 to 2026). Each result in the shared format, the random baseline beside it, the walk forward table in the JSON. R without fees and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side.

## E1 the trigger in every window target R1.5

**Hypothesis:** The 5m change of character with the 1H swing pays differently by window, hour and weekday; the killzones pay most.

**Rule:** A 5m CHoCH with the 1H swing bias, any window: enter at the close, stop past the leg's start. Read the by window and weekday lines. Target R1.5.

**Result:** 88262 trades, 42% won, +0.04R (-0.14R after fees), longest losing run 47. **Random baseline:** 88261 trades, 41% won, +0.02R (-0.17R after fees), longest losing run 20

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 2721 | 43% | +0.07 |
| 2018 | 3882 | 44% | +0.10 |
| 2019 | 4603 | 43% | +0.07 |
| 2020 | 6824 | 41% | +0.03 |
| 2021 | 11045 | 42% | +0.05 |
| 2022 | 11670 | 42% | +0.04 |
| 2023 | 10778 | 42% | +0.05 |
| 2024 | 12480 | 43% | +0.07 |
| 2025 | 13383 | 41% | +0.02 |
| 2026 | 10876 | 41% | +0.02 |

By coin group: A 60444 trades, 42% won, +0.05R (-0.13R after fees), longest losing run 50 and B 27818 trades, 42% won, +0.04R (-0.18R after fees), longest losing run 19.
By window: Asia 15167 at 42% +0.03R, London 12968 at 42% +0.05R, NY midday 9739 at 42% +0.05R, New York AM 4662 at 45% +0.12R, New York PM 9550 at 41% +0.03R, after London 19897 at 41% +0.01R, after New York PM 16279 at 43% +0.07R.

## E1 the trigger in every window target R2

**Hypothesis:** The 5m change of character with the 1H swing pays differently by window, hour and weekday; the killzones pay most.

**Rule:** A 5m CHoCH with the 1H swing bias, any window: enter at the close, stop past the leg's start. Read the by window and weekday lines. Target R2.

**Result:** 80265 trades, 36% won, +0.06R (-0.13R after fees), longest losing run 51. **Random baseline:** 80261 trades, 36% won, +0.04R (-0.15R after fees), longest losing run 25

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 2460 | 37% | +0.10 |
| 2018 | 3504 | 37% | +0.11 |
| 2019 | 4220 | 37% | +0.08 |
| 2020 | 6280 | 35% | +0.05 |
| 2021 | 10113 | 35% | +0.05 |
| 2022 | 10634 | 36% | +0.06 |
| 2023 | 9753 | 36% | +0.05 |
| 2024 | 11274 | 37% | +0.09 |
| 2025 | 12165 | 35% | +0.03 |
| 2026 | 9862 | 35% | +0.04 |

By coin group: A 54750 trades, 36% won, +0.06R (-0.12R after fees), longest losing run 49 and B 25515 trades, 35% won, +0.05R (-0.17R after fees), longest losing run 25.
By window: Asia 13656 at 36% +0.06R, London 11856 at 36% +0.07R, NY midday 8953 at 36% +0.05R, after London 18038 at 34% +0.02R, New York PM 8761 at 35% +0.03R, after New York PM 14790 at 37% +0.09R, New York AM 4211 at 39% +0.15R.

## E2 after London when London reversed target R1.5

**Hypothesis:** After a London reversal the move continues in the afternoon window.

**Rule:** The window after London (05:00 to 09:30 New York), London reversed against Asia: the trigger in the direction of London's close (the sign of the London range's position: a buy when London's low was taken and it closed back up). Target R1.5.

**Result:** 2753 trades, 39% won, -0.02R (-0.30R after fees), longest losing run 24. **Random baseline:** 2753 trades, 41% won, +0.01R (-0.27R after fees), longest losing run 13

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 87 | 40% | +0.01 |
| 2018 | 100 | 49% | +0.22 |
| 2019 | 121 | 41% | +0.03 |
| 2020 | 201 | 30% | -0.24 |
| 2021 | 311 | 36% | -0.09 |
| 2022 | 360 | 41% | +0.02 |
| 2023 | 417 | 36% | -0.09 |
| 2024 | 355 | 47% | +0.18 |
| 2025 | 429 | 40% | -0.01 |
| 2026 | 372 | 36% | -0.10 |

By coin group: A 1964 trades, 39% won, -0.03R (-0.35R after fees), longest losing run 21 and B 789 trades, 40% won, +0.01R (-0.18R after fees), longest losing run 17.
By window: after London 2753 at 39% -0.02R.

## E2 after London when London reversed target R2

**Hypothesis:** After a London reversal the move continues in the afternoon window.

**Rule:** The window after London (05:00 to 09:30 New York), London reversed against Asia: the trigger in the direction of London's close (the sign of the London range's position: a buy when London's low was taken and it closed back up). Target R2.

**Result:** 2708 trades, 34% won, +0.00R (-0.28R after fees), longest losing run 29. **Random baseline:** 2708 trades, 36% won, +0.06R (-0.22R after fees), longest losing run 25

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 87 | 36% | +0.07 |
| 2018 | 98 | 45% | +0.35 |
| 2019 | 119 | 32% | -0.05 |
| 2020 | 201 | 26% | -0.22 |
| 2021 | 309 | 31% | -0.08 |
| 2022 | 353 | 36% | +0.07 |
| 2023 | 406 | 31% | -0.09 |
| 2024 | 349 | 42% | +0.26 |
| 2025 | 422 | 33% | -0.00 |
| 2026 | 364 | 30% | -0.12 |

By coin group: A 1936 trades, 33% won, -0.01R (-0.34R after fees), longest losing run 21 and B 772 trades, 35% won, +0.04R (-0.15R after fees), longest losing run 17.
By window: after London 2708 at 34% +0.00R.

## E3 after London when London continued target R1.5

**Hypothesis:** After London continued through Asia the afternoon continues the same way.

**Rule:** The window after London, London continued: the trigger in the direction London broke (a buy after the Asia high was taken, a sell after the low). Target R1.5.

**Result:** 5870 trades, 40% won, -0.00R (-0.20R after fees), longest losing run 23. **Random baseline:** 5870 trades, 41% won, +0.02R (-0.17R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 156 | 50% | +0.23 |
| 2018 | 266 | 45% | +0.13 |
| 2019 | 278 | 45% | +0.12 |
| 2020 | 441 | 41% | +0.02 |
| 2021 | 693 | 36% | -0.10 |
| 2022 | 712 | 37% | -0.07 |
| 2023 | 729 | 41% | +0.03 |
| 2024 | 865 | 39% | -0.04 |
| 2025 | 964 | 41% | +0.02 |
| 2026 | 766 | 39% | -0.03 |

By coin group: A 3973 trades, 40% won, +0.00R (-0.20R after fees), longest losing run 17 and B 1897 trades, 39% won, -0.01R (-0.20R after fees), longest losing run 14.
By window: after London 5870 at 40% -0.00R.

## E3 after London when London continued target R2

**Hypothesis:** After London continued through Asia the afternoon continues the same way.

**Rule:** The window after London, London continued: the trigger in the direction London broke (a buy after the Asia high was taken, a sell after the low). Target R2.

**Result:** 5757 trades, 34% won, +0.00R (-0.19R after fees), longest losing run 29. **Random baseline:** 5757 trades, 36% won, +0.06R (-0.14R after fees), longest losing run 13

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 154 | 45% | +0.32 |
| 2018 | 257 | 37% | +0.12 |
| 2019 | 274 | 38% | +0.11 |
| 2020 | 435 | 36% | +0.05 |
| 2021 | 684 | 31% | -0.07 |
| 2022 | 701 | 29% | -0.14 |
| 2023 | 713 | 35% | +0.03 |
| 2024 | 845 | 33% | -0.02 |
| 2025 | 944 | 34% | +0.03 |
| 2026 | 750 | 33% | -0.00 |

By coin group: A 3897 trades, 34% won, +0.01R (-0.19R after fees), longest losing run 19 and B 1860 trades, 33% won, -0.02R (-0.20R after fees), longest losing run 15.
By window: after London 5757 at 34% +0.00R.

## E4 New York AM after a quiet London target R1.5

**Hypothesis:** When London took neither side of Asia, New York AM expands and the trigger pays more there.

**Rule:** New York AM, London did nothing: the trigger, any direction. Target R1.5.

**Result:** 2467 trades, 45% won, +0.13R (-0.22R after fees), longest losing run 12. **Random baseline:** 2467 trades, 42% won, +0.04R (-0.31R after fees), longest losing run 12

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 75 | 45% | +0.13 |
| 2018 | 113 | 51% | +0.28 |
| 2019 | 151 | 54% | +0.34 |
| 2020 | 169 | 44% | +0.11 |
| 2021 | 261 | 51% | +0.26 |
| 2022 | 349 | 44% | +0.09 |
| 2023 | 349 | 42% | +0.05 |
| 2024 | 335 | 53% | +0.32 |
| 2025 | 334 | 38% | -0.06 |
| 2026 | 331 | 40% | -0.00 |

By coin group: A 1764 trades, 46% won, +0.15R (-0.26R after fees), longest losing run 12 and B 703 trades, 43% won, +0.08R (-0.13R after fees), longest losing run 11.
By window: New York AM 2467 at 45% +0.13R.

## E4 New York AM after a quiet London target R2

**Hypothesis:** When London took neither side of Asia, New York AM expands and the trigger pays more there.

**Rule:** New York AM, London did nothing: the trigger, any direction. Target R2.

**Result:** 2463 trades, 39% won, +0.15R (-0.20R after fees), longest losing run 15. **Random baseline:** 2463 trades, 36% won, +0.07R (-0.28R after fees), longest losing run 14

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 75 | 39% | +0.17 |
| 2018 | 113 | 44% | +0.33 |
| 2019 | 151 | 48% | +0.39 |
| 2020 | 168 | 39% | +0.15 |
| 2021 | 261 | 41% | +0.23 |
| 2022 | 349 | 36% | +0.08 |
| 2023 | 347 | 36% | +0.09 |
| 2024 | 335 | 45% | +0.35 |
| 2025 | 334 | 34% | +0.02 |
| 2026 | 330 | 34% | -0.01 |

By coin group: A 1760 trades, 39% won, +0.16R (-0.24R after fees), longest losing run 13 and B 703 trades, 38% won, +0.12R (-0.09R after fees), longest losing run 11.
By window: New York AM 2463 at 39% +0.15R.

## E5 the midday window after New York AM reversed target R1.5

**Hypothesis:** After New York AM reversed London's move, midday continues the reversal.

**Rule:** The window between New York AM and PM, New York AM reversed: the trigger in the direction of the reversal (a buy when the London low was taken by New York AM, a sell when the high). Target R1.5.

**Result:** 679 trades, 44% won, +0.10R (-0.03R after fees), longest losing run 13. **Random baseline:** 679 trades, 41% won, +0.01R (-0.12R after fees), longest losing run 12

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 13 | 46% | +0.05 |
| 2018 | 19 | 37% | -0.08 |
| 2019 | 39 | 49% | +0.22 |
| 2020 | 43 | 33% | -0.19 |
| 2021 | 71 | 41% | +0.02 |
| 2022 | 76 | 45% | +0.11 |
| 2023 | 117 | 44% | +0.08 |
| 2024 | 90 | 50% | +0.25 |
| 2025 | 134 | 49% | +0.22 |
| 2026 | 77 | 39% | -0.03 |

By coin group: A 481 trades, 44% won, +0.08R (-0.05R after fees), longest losing run 11 and B 198 trades, 46% won, +0.15R (+0.00R after fees), longest losing run 7.
By window: NY midday 679 at 44% +0.10R.

## E5 the midday window after New York AM reversed target R2

**Hypothesis:** After New York AM reversed London's move, midday continues the reversal.

**Rule:** The window between New York AM and PM, New York AM reversed: the trigger in the direction of the reversal (a buy when the London low was taken by New York AM, a sell when the high). Target R2.

**Result:** 678 trades, 38% won, +0.12R (-0.01R after fees), longest losing run 13. **Random baseline:** 678 trades, 35% won, +0.00R (-0.13R after fees), longest losing run 13

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 13 | 31% | -0.22 |
| 2018 | 19 | 32% | -0.10 |
| 2019 | 39 | 46% | +0.38 |
| 2020 | 43 | 30% | -0.13 |
| 2021 | 71 | 32% | -0.03 |
| 2022 | 76 | 39% | +0.15 |
| 2023 | 116 | 38% | +0.12 |
| 2024 | 90 | 46% | +0.37 |
| 2025 | 134 | 40% | +0.19 |
| 2026 | 77 | 32% | -0.03 |

By coin group: A 481 trades, 37% won, +0.09R (-0.04R after fees), longest losing run 11 and B 197 trades, 40% won, +0.20R (+0.05R after fees), longest losing run 7.
By window: NY midday 678 at 38% +0.12R.

## E6 after New York PM target R1.5

**Hypothesis:** After New York PM the trigger pays less (the day is done) except on weekends, when the Asian evening carries the move.

**Rule:** The window after New York PM: the trigger, read weekdays against weekends. Target R1.5.

**Result:** 22942 trades, 42% won, +0.05R (-0.13R after fees), longest losing run 31. **Random baseline:** 22941 trades, 41% won, +0.01R (-0.16R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 728 | 41% | +0.02 |
| 2018 | 988 | 44% | +0.09 |
| 2019 | 1232 | 42% | +0.05 |
| 2020 | 1875 | 40% | -0.01 |
| 2021 | 2714 | 45% | +0.13 |
| 2022 | 3073 | 44% | +0.10 |
| 2023 | 2852 | 41% | +0.03 |
| 2024 | 3158 | 43% | +0.07 |
| 2025 | 3407 | 39% | -0.02 |
| 2026 | 2915 | 40% | +0.00 |

By coin group: A 15894 trades, 42% won, +0.05R (-0.14R after fees), longest losing run 27 and B 7048 trades, 42% won, +0.04R (-0.11R after fees), longest losing run 17.
By window: after New York PM 22942 at 42% +0.05R.

## E6 after New York PM target R2

**Hypothesis:** After New York PM the trigger pays less (the day is done) except on weekends, when the Asian evening carries the move.

**Rule:** The window after New York PM: the trigger, read weekdays against weekends. Target R2.

**Result:** 22505 trades, 36% won, +0.06R (-0.12R after fees), longest losing run 30. **Random baseline:** 22502 trades, 35% won, +0.04R (-0.14R after fees), longest losing run 25

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 718 | 33% | -0.01 |
| 2018 | 969 | 37% | +0.12 |
| 2019 | 1208 | 36% | +0.06 |
| 2020 | 1843 | 33% | -0.02 |
| 2021 | 2668 | 38% | +0.13 |
| 2022 | 3005 | 38% | +0.15 |
| 2023 | 2803 | 35% | +0.02 |
| 2024 | 3092 | 37% | +0.09 |
| 2025 | 3343 | 33% | -0.01 |
| 2026 | 2856 | 35% | +0.03 |

By coin group: A 15583 trades, 36% won, +0.06R (-0.13R after fees), longest losing run 27 and B 6922 trades, 36% won, +0.06R (-0.09R after fees), longest losing run 20.
By window: after New York PM 22505 at 36% +0.06R.

## E7 Asia target R1.5

**Hypothesis:** In Asia the trigger pays least (the accumulation range).

**Rule:** The Asia window: the trigger. Target R1.5.

**Result:** 21081 trades, 42% won, +0.04R (-0.15R after fees), longest losing run 25. **Random baseline:** 21081 trades, 42% won, +0.03R (-0.16R after fees), longest losing run 15

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 699 | 42% | +0.04 |
| 2018 | 876 | 44% | +0.10 |
| 2019 | 1111 | 47% | +0.18 |
| 2020 | 1573 | 42% | +0.05 |
| 2021 | 2314 | 42% | +0.04 |
| 2022 | 2649 | 42% | +0.05 |
| 2023 | 2773 | 43% | +0.07 |
| 2024 | 2935 | 41% | +0.03 |
| 2025 | 3281 | 38% | -0.04 |
| 2026 | 2870 | 40% | -0.01 |

By coin group: A 14547 trades, 42% won, +0.04R (-0.15R after fees), longest losing run 22 and B 6534 trades, 41% won, +0.01R (-0.16R after fees), longest losing run 16.
By window: Asia 21081 at 42% +0.04R.

## E7 Asia target R2

**Hypothesis:** In Asia the trigger pays least (the accumulation range).

**Rule:** The Asia window: the trigger. Target R2.

**Result:** 20691 trades, 36% won, +0.06R (-0.13R after fees), longest losing run 32. **Random baseline:** 20691 trades, 35% won, +0.03R (-0.15R after fees), longest losing run 24

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 687 | 36% | +0.07 |
| 2018 | 869 | 38% | +0.14 |
| 2019 | 1081 | 43% | +0.27 |
| 2020 | 1553 | 37% | +0.09 |
| 2021 | 2271 | 35% | +0.06 |
| 2022 | 2611 | 36% | +0.08 |
| 2023 | 2711 | 36% | +0.07 |
| 2024 | 2879 | 35% | +0.04 |
| 2025 | 3220 | 33% | -0.03 |
| 2026 | 2809 | 34% | +0.00 |

By coin group: A 14263 trades, 36% won, +0.06R (-0.12R after fees), longest losing run 28 and B 6428 trades, 35% won, +0.04R (-0.14R after fees), longest losing run 20.
By window: Asia 20691 at 36% +0.06R.
