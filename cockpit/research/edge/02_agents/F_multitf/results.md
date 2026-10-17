# Track F, multi timeframe: results

Rebuilt by `lib/regen.js` from the result files of `track.js` (the master dataset, 15 coins, 2017 to 2026). Each result in the shared format, the random baseline beside it, the walk forward table in the JSON. R without fees and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side.

## F0 the 5m CHoCH alone in a killzone target R1.5

**Hypothesis:** The base: the trigger with no higher timeframe read.

**Rule:** A 5m CHoCH in a killzone, any direction: enter at the close, stop past the leg's start. Target R1.5.

**Result:** 57824 trades, 42% won, +0.04R (-0.20R after fees), longest losing run 24. **Random baseline:** 57823 trades, 41% won, +0.02R (-0.22R after fees), longest losing run 26

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 1773 | 40% | -0.00 |
| 2018 | 2562 | 42% | +0.05 |
| 2019 | 3184 | 42% | +0.03 |
| 2020 | 4602 | 41% | +0.03 |
| 2021 | 6985 | 42% | +0.05 |
| 2022 | 7414 | 42% | +0.05 |
| 2023 | 7298 | 42% | +0.04 |
| 2024 | 8082 | 43% | +0.06 |
| 2025 | 8606 | 41% | +0.03 |
| 2026 | 7318 | 41% | +0.03 |

By coin group: A 39759 trades, 42% won, +0.05R (-0.19R after fees), longest losing run 24 and B 18065 trades, 41% won, +0.03R (-0.22R after fees), longest losing run 20.
By window: London 26586 at 42% +0.05R, New York PM 20077 at 41% +0.01R, New York AM 11161 at 43% +0.08R.

## F0 the 5m CHoCH alone in a killzone target R2

**Hypothesis:** The base: the trigger with no higher timeframe read.

**Rule:** A 5m CHoCH in a killzone, any direction: enter at the close, stop past the leg's start. Target R2.

**Result:** 54358 trades, 36% won, +0.06R (-0.18R after fees), longest losing run 30. **Random baseline:** 54357 trades, 36% won, +0.04R (-0.20R after fees), longest losing run 23

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 1673 | 35% | +0.05 |
| 2018 | 2397 | 36% | +0.05 |
| 2019 | 2998 | 36% | +0.04 |
| 2020 | 4312 | 35% | +0.04 |
| 2021 | 6581 | 36% | +0.07 |
| 2022 | 6973 | 36% | +0.06 |
| 2023 | 6832 | 36% | +0.06 |
| 2024 | 7638 | 36% | +0.07 |
| 2025 | 8121 | 36% | +0.07 |
| 2026 | 6833 | 36% | +0.06 |

By coin group: A 37269 trades, 36% won, +0.07R (-0.17R after fees), longest losing run 31 and B 17089 trades, 35% won, +0.04R (-0.21R after fees), longest losing run 21.
By window: London 25162 at 36% +0.07R, New York PM 18744 at 35% +0.03R, New York AM 10452 at 37% +0.10R.

## F1 with the 15m internal target R1.5

**Hypothesis:** The 15m internal in the trade's direction helps.

**Rule:** F0 with the 15m internal state equal to the direction. Target R1.5.

**Result:** 31578 trades, 42% won, +0.04R (-0.23R after fees), longest losing run 26. **Random baseline:** 31578 trades, 41% won, +0.02R (-0.25R after fees), longest losing run 23

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 935 | 39% | -0.04 |
| 2018 | 1324 | 43% | +0.07 |
| 2019 | 1747 | 40% | -0.00 |
| 2020 | 2524 | 43% | +0.07 |
| 2021 | 3664 | 42% | +0.04 |
| 2022 | 4139 | 41% | +0.03 |
| 2023 | 4214 | 42% | +0.04 |
| 2024 | 4329 | 44% | +0.10 |
| 2025 | 4636 | 41% | +0.02 |
| 2026 | 4066 | 40% | +0.00 |

By coin group: A 21958 trades, 42% won, +0.05R (-0.19R after fees), longest losing run 19 and B 9620 trades, 41% won, +0.02R (-0.33R after fees), longest losing run 21.
By window: London 14985 at 42% +0.04R, New York PM 11248 at 41% +0.02R, New York AM 5345 at 43% +0.07R.

## F1 with the 15m internal target R2

**Hypothesis:** The 15m internal in the trade's direction helps.

**Rule:** F0 with the 15m internal state equal to the direction. Target R2.

**Result:** 30485 trades, 36% won, +0.05R (-0.22R after fees), longest losing run 28. **Random baseline:** 30484 trades, 36% won, +0.05R (-0.23R after fees), longest losing run 24

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 912 | 33% | -0.01 |
| 2018 | 1277 | 36% | +0.07 |
| 2019 | 1689 | 35% | +0.02 |
| 2020 | 2433 | 37% | +0.08 |
| 2021 | 3556 | 36% | +0.06 |
| 2022 | 4009 | 35% | +0.05 |
| 2023 | 4053 | 36% | +0.06 |
| 2024 | 4189 | 37% | +0.09 |
| 2025 | 4465 | 36% | +0.06 |
| 2026 | 3902 | 35% | +0.02 |

By coin group: A 21196 trades, 36% won, +0.06R (-0.18R after fees), longest losing run 29 and B 9289 trades, 35% won, +0.04R (-0.32R after fees), longest losing run 22.
By window: London 14534 at 36% +0.06R, New York PM 10818 at 35% +0.03R, New York AM 5133 at 37% +0.09R.

## F2 with the 1H swing target R1.5

**Hypothesis:** The 1H swing bias in the trade's direction helps (B3).

**Rule:** F0 with the 1H swing bias equal to the direction. Target R1.5.

**Result:** 35517 trades, 42% won, +0.06R (-0.23R after fees), longest losing run 25. **Random baseline:** 35517 trades, 42% won, +0.04R (-0.25R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 1085 | 40% | +0.01 |
| 2018 | 1577 | 44% | +0.10 |
| 2019 | 1931 | 40% | -0.00 |
| 2020 | 2797 | 42% | +0.05 |
| 2021 | 4126 | 43% | +0.07 |
| 2022 | 4585 | 42% | +0.06 |
| 2023 | 4636 | 42% | +0.05 |
| 2024 | 4910 | 44% | +0.10 |
| 2025 | 5303 | 42% | +0.05 |
| 2026 | 4567 | 42% | +0.05 |

By coin group: A 24607 trades, 42% won, +0.06R (-0.21R after fees), longest losing run 20 and B 10910 trades, 43% won, +0.06R (-0.27R after fees), longest losing run 22.
By window: London 16435 at 42% +0.06R, New York PM 12784 at 41% +0.03R, New York AM 6298 at 44% +0.11R.

## F2 with the 1H swing target R2

**Hypothesis:** The 1H swing bias in the trade's direction helps (B3).

**Rule:** F0 with the 1H swing bias equal to the direction. Target R2.

**Result:** 34378 trades, 36% won, +0.08R (-0.22R after fees), longest losing run 43. **Random baseline:** 34378 trades, 36% won, +0.04R (-0.25R after fees), longest losing run 23

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 1051 | 35% | +0.05 |
| 2018 | 1530 | 37% | +0.10 |
| 2019 | 1881 | 34% | -0.00 |
| 2020 | 2725 | 36% | +0.07 |
| 2021 | 4009 | 36% | +0.07 |
| 2022 | 4428 | 36% | +0.08 |
| 2023 | 4491 | 36% | +0.06 |
| 2024 | 4735 | 38% | +0.12 |
| 2025 | 5129 | 36% | +0.08 |
| 2026 | 4399 | 37% | +0.08 |

By coin group: A 23825 trades, 36% won, +0.08R (-0.20R after fees), longest losing run 36 and B 10553 trades, 36% won, +0.08R (-0.26R after fees), longest losing run 22.
By window: London 15973 at 36% +0.08R, New York PM 12348 at 35% +0.04R, New York AM 6057 at 38% +0.14R.

## F3 with the 4H and Daily swing target R1.5

**Hypothesis:** The 4H and Daily swing both in the trade's direction help more than the 1H alone.

**Rule:** F0 with the 4H and Daily swing bias equal to the direction. Target R1.5.

**Result:** 21416 trades, 42% won, +0.05R (-0.16R after fees), longest losing run 33. **Random baseline:** 21416 trades, 41% won, +0.02R (-0.20R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 672 | 44% | +0.09 |
| 2018 | 918 | 45% | +0.12 |
| 2019 | 1238 | 44% | +0.10 |
| 2020 | 1538 | 44% | +0.09 |
| 2021 | 2637 | 43% | +0.08 |
| 2022 | 2862 | 42% | +0.05 |
| 2023 | 2685 | 41% | +0.01 |
| 2024 | 2906 | 42% | +0.06 |
| 2025 | 3337 | 41% | +0.01 |
| 2026 | 2623 | 42% | +0.05 |

By coin group: A 14783 trades, 43% won, +0.06R (-0.19R after fees), longest losing run 23 and B 6633 trades, 42% won, +0.05R (-0.10R after fees), longest losing run 20.
By window: London 9887 at 43% +0.06R, New York PM 7795 at 41% +0.01R, New York AM 3734 at 45% +0.11R.

## F3 with the 4H and Daily swing target R2

**Hypothesis:** The 4H and Daily swing both in the trade's direction help more than the 1H alone.

**Rule:** F0 with the 4H and Daily swing bias equal to the direction. Target R2.

**Result:** 20718 trades, 36% won, +0.07R (-0.14R after fees), longest losing run 37. **Random baseline:** 20718 trades, 36% won, +0.05R (-0.17R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 651 | 39% | +0.15 |
| 2018 | 889 | 38% | +0.14 |
| 2019 | 1189 | 38% | +0.11 |
| 2020 | 1493 | 37% | +0.10 |
| 2021 | 2566 | 37% | +0.10 |
| 2022 | 2774 | 37% | +0.09 |
| 2023 | 2594 | 34% | +0.01 |
| 2024 | 2807 | 36% | +0.08 |
| 2025 | 3246 | 35% | +0.03 |
| 2026 | 2509 | 37% | +0.08 |

By coin group: A 14290 trades, 37% won, +0.09R (-0.16R after fees), longest losing run 27 and B 6428 trades, 35% won, +0.04R (-0.10R after fees), longest losing run 20.
By window: London 9608 at 37% +0.09R, New York PM 7510 at 35% +0.03R, New York AM 3600 at 38% +0.13R.

## F4 the full top down target R1.5

**Hypothesis:** Weekly, Daily, 4H and 1H swing all in the trade's direction is the cleanest trend trade.

**Rule:** F0 with the Weekly, Daily, 4H and 1H swing bias equal to the direction. Target R1.5.

**Result:** 7693 trades, 43% won, +0.06R (-0.21R after fees), longest losing run 24. **Random baseline:** 7693 trades, 42% won, +0.03R (-0.24R after fees), longest losing run 17

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 377 | 46% | +0.14 |
| 2018 | 147 | 48% | +0.21 |
| 2019 | 453 | 40% | -0.00 |
| 2020 | 552 | 42% | +0.06 |
| 2021 | 1066 | 42% | +0.05 |
| 2022 | 934 | 44% | +0.11 |
| 2023 | 999 | 41% | +0.02 |
| 2024 | 987 | 43% | +0.07 |
| 2025 | 1209 | 41% | +0.04 |
| 2026 | 969 | 43% | +0.06 |

By coin group: A 5229 trades, 43% won, +0.06R (-0.25R after fees), longest losing run 16 and B 2464 trades, 42% won, +0.06R (-0.11R after fees), longest losing run 12.
By window: London 3592 at 42% +0.06R, New York PM 2758 at 41% +0.03R, New York AM 1343 at 45% +0.14R.

## F4 the full top down target R2

**Hypothesis:** Weekly, Daily, 4H and 1H swing all in the trade's direction is the cleanest trend trade.

**Rule:** F0 with the Weekly, Daily, 4H and 1H swing bias equal to the direction. Target R2.

**Result:** 7448 trades, 37% won, +0.09R (-0.18R after fees), longest losing run 27. **Random baseline:** 7448 trades, 35% won, +0.02R (-0.25R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 364 | 41% | +0.22 |
| 2018 | 142 | 40% | +0.20 |
| 2019 | 438 | 34% | +0.00 |
| 2020 | 536 | 36% | +0.07 |
| 2021 | 1037 | 35% | +0.06 |
| 2022 | 906 | 39% | +0.15 |
| 2023 | 967 | 35% | +0.03 |
| 2024 | 958 | 38% | +0.12 |
| 2025 | 1176 | 37% | +0.09 |
| 2026 | 924 | 37% | +0.09 |

By coin group: A 5063 trades, 37% won, +0.10R (-0.22R after fees), longest losing run 19 and B 2385 trades, 36% won, +0.07R (-0.10R after fees), longest losing run 19.
By window: London 3500 at 37% +0.10R, New York PM 2655 at 35% +0.05R, New York AM 1293 at 39% +0.16R.

## F4 the full top down target R3

**Hypothesis:** Weekly, Daily, 4H and 1H swing all in the trade's direction is the cleanest trend trade.

**Rule:** F0 with the Weekly, Daily, 4H and 1H swing bias equal to the direction. Target R3.

**Result:** 7055 trades, 30% won, +0.14R (-0.14R after fees), longest losing run 39. **Random baseline:** 7055 trades, 29% won, +0.05R (-0.23R after fees), longest losing run 20

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 341 | 35% | +0.36 |
| 2018 | 138 | 30% | +0.19 |
| 2019 | 415 | 30% | +0.10 |
| 2020 | 511 | 28% | +0.07 |
| 2021 | 980 | 28% | +0.10 |
| 2022 | 858 | 32% | +0.24 |
| 2023 | 930 | 29% | +0.09 |
| 2024 | 915 | 31% | +0.21 |
| 2025 | 1093 | 27% | +0.03 |
| 2026 | 874 | 31% | +0.17 |

By coin group: A 4787 trades, 30% won, +0.15R (-0.19R after fees), longest losing run 23 and B 2268 trades, 29% won, +0.13R (-0.05R after fees), longest losing run 23.
By window: London 3346 at 30% +0.15R, New York PM 2501 at 28% +0.08R, New York AM 1208 at 33% +0.25R.

## F5 against the Daily and 4H (the counter trend turn) target R1.5

**Hypothesis:** A 5m CHoCH against the Daily and 4H is the early turn and pays worse, unless it comes right after a sweep (B1, B2).

**Rule:** F0 with the 4H and Daily swing bias opposite to the direction. Target R1.5.

**Result:** 21397 trades, 41% won, +0.02R (-0.25R after fees), longest losing run 32. **Random baseline:** 21397 trades, 41% won, +0.02R (-0.24R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 705 | 37% | -0.08 |
| 2018 | 870 | 42% | +0.04 |
| 2019 | 1148 | 38% | -0.05 |
| 2020 | 1563 | 39% | -0.02 |
| 2021 | 2602 | 39% | -0.02 |
| 2022 | 2900 | 42% | +0.06 |
| 2023 | 2727 | 44% | +0.09 |
| 2024 | 2837 | 41% | +0.03 |
| 2025 | 3363 | 42% | +0.05 |
| 2026 | 2682 | 38% | -0.05 |

By coin group: A 14714 trades, 41% won, +0.03R (-0.15R after fees), longest losing run 32 and B 6683 trades, 40% won, -0.01R (-0.46R after fees), longest losing run 18.
By window: London 9977 at 41% +0.03R, New York PM 7598 at 39% -0.02R, New York AM 3822 at 43% +0.07R.

## F5 against the Daily and 4H (the counter trend turn) target R2

**Hypothesis:** A 5m CHoCH against the Daily and 4H is the early turn and pays worse, unless it comes right after a sweep (B1, B2).

**Rule:** F0 with the 4H and Daily swing bias opposite to the direction. Target R2.

**Result:** 20668 trades, 35% won, +0.03R (-0.23R after fees), longest losing run 54. **Random baseline:** 20666 trades, 35% won, +0.03R (-0.23R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 678 | 32% | -0.07 |
| 2018 | 848 | 34% | +0.00 |
| 2019 | 1110 | 32% | -0.07 |
| 2020 | 1506 | 34% | -0.01 |
| 2021 | 2540 | 33% | -0.01 |
| 2022 | 2795 | 36% | +0.08 |
| 2023 | 2601 | 37% | +0.10 |
| 2024 | 2750 | 36% | +0.05 |
| 2025 | 3245 | 36% | +0.06 |
| 2026 | 2595 | 33% | -0.02 |

By coin group: A 14194 trades, 35% won, +0.04R (-0.13R after fees), longest losing run 38 and B 6474 trades, 34% won, +0.01R (-0.45R after fees), longest losing run 18.
By window: London 9668 at 35% +0.05R, New York PM 7331 at 33% -0.03R, New York AM 3669 at 37% +0.10R.

## F6 the 1H swing with and the 1H internal against (the pullback) target R1.5

**Hypothesis:** The 1H swing in the direction and the 1H internal against it is the pullback inside the trend: the best moment for the trigger.

**Rule:** F0 with the 1H swing equal to the direction and the 1H internal state opposite. Target R1.5.

**Result:** 15323 trades, 43% won, +0.06R (-0.27R after fees), longest losing run 30. **Random baseline:** 15322 trades, 41% won, +0.03R (-0.31R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 423 | 42% | +0.04 |
| 2018 | 670 | 48% | +0.19 |
| 2019 | 848 | 41% | +0.03 |
| 2020 | 1250 | 42% | +0.04 |
| 2021 | 1786 | 43% | +0.08 |
| 2022 | 1991 | 44% | +0.11 |
| 2023 | 2014 | 41% | +0.03 |
| 2024 | 2158 | 44% | +0.09 |
| 2025 | 2339 | 41% | +0.02 |
| 2026 | 1844 | 42% | +0.05 |

By coin group: A 10679 trades, 43% won, +0.06R (-0.18R after fees), longest losing run 21 and B 4644 trades, 43% won, +0.06R (-0.50R after fees), longest losing run 16.
By window: London 7452 at 42% +0.05R, New York PM 4978 at 42% +0.05R, New York AM 2893 at 44% +0.10R.

## F6 the 1H swing with and the 1H internal against (the pullback) target R2

**Hypothesis:** The 1H swing in the direction and the 1H internal against it is the pullback inside the trend: the best moment for the trigger.

**Rule:** F0 with the 1H swing equal to the direction and the 1H internal state opposite. Target R2.

**Result:** 15083 trades, 36% won, +0.08R (-0.26R after fees), longest losing run 30. **Random baseline:** 15083 trades, 36% won, +0.04R (-0.30R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 417 | 36% | +0.07 |
| 2018 | 658 | 41% | +0.21 |
| 2019 | 833 | 35% | +0.02 |
| 2020 | 1233 | 35% | +0.05 |
| 2021 | 1761 | 36% | +0.09 |
| 2022 | 1952 | 38% | +0.12 |
| 2023 | 1986 | 36% | +0.06 |
| 2024 | 2120 | 37% | +0.09 |
| 2025 | 2312 | 35% | +0.04 |
| 2026 | 1811 | 36% | +0.06 |

By coin group: A 10504 trades, 36% won, +0.08R (-0.16R after fees), longest losing run 21 and B 4579 trades, 36% won, +0.07R (-0.49R after fees), longest losing run 21.
By window: London 7328 at 36% +0.08R, New York PM 4907 at 36% +0.06R, New York AM 2848 at 37% +0.10R.

## F6 the 1H swing with and the 1H internal against (the pullback) target R3

**Hypothesis:** The 1H swing in the direction and the 1H internal against it is the pullback inside the trend: the best moment for the trigger.

**Rule:** F0 with the 1H swing equal to the direction and the 1H internal state opposite. Target R3.

**Result:** 14756 trades, 29% won, +0.11R (-0.24R after fees), longest losing run 41. **Random baseline:** 14756 trades, 29% won, +0.06R (-0.28R after fees), longest losing run 30

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 407 | 29% | +0.12 |
| 2018 | 649 | 31% | +0.23 |
| 2019 | 819 | 27% | +0.03 |
| 2020 | 1204 | 28% | +0.07 |
| 2021 | 1717 | 28% | +0.10 |
| 2022 | 1911 | 30% | +0.16 |
| 2023 | 1953 | 29% | +0.11 |
| 2024 | 2068 | 30% | +0.15 |
| 2025 | 2265 | 27% | +0.05 |
| 2026 | 1763 | 28% | +0.09 |

By coin group: A 10273 trades, 29% won, +0.10R (-0.14R after fees), longest losing run 30 and B 4483 trades, 29% won, +0.12R (-0.45R after fees), longest losing run 27.
By window: London 7184 at 28% +0.12R, New York PM 4791 at 28% +0.06R, New York AM 2781 at 30% +0.16R.

## F7 after a 4H change of character (fresh) target R1.5

**Hypothesis:** A trigger in the direction of a 4H change of character printed within the last six 4H candles rides the new 4H leg.

**Rule:** F0 with the 4H internal state equal to the direction and the 4H change of character at most six 4H candles old. Target R1.5.

**Result:** 16177 trades, 41% won, +0.03R (-0.24R after fees), longest losing run 27. **Random baseline:** 16177 trades, 41% won, +0.02R (-0.24R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 454 | 38% | -0.06 |
| 2018 | 727 | 40% | +0.00 |
| 2019 | 883 | 39% | -0.03 |
| 2020 | 1273 | 40% | -0.01 |
| 2021 | 1853 | 41% | +0.01 |
| 2022 | 2176 | 42% | +0.05 |
| 2023 | 2113 | 41% | +0.02 |
| 2024 | 2311 | 43% | +0.07 |
| 2025 | 2292 | 40% | +0.00 |
| 2026 | 2095 | 43% | +0.06 |

By coin group: A 11175 trades, 41% won, +0.02R (-0.28R after fees), longest losing run 20 and B 5002 trades, 41% won, +0.03R (-0.14R after fees), longest losing run 15.
By window: New York PM 6035 at 40% -0.01R, London 7260 at 41% +0.03R, New York AM 2882 at 44% +0.09R.

## F7 after a 4H change of character (fresh) target R2

**Hypothesis:** A trigger in the direction of a 4H change of character printed within the last six 4H candles rides the new 4H leg.

**Rule:** F0 with the 4H internal state equal to the direction and the 4H change of character at most six 4H candles old. Target R2.

**Result:** 15864 trades, 35% won, +0.04R (-0.22R after fees), longest losing run 37. **Random baseline:** 15864 trades, 35% won, +0.03R (-0.23R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 445 | 32% | -0.06 |
| 2018 | 712 | 33% | -0.02 |
| 2019 | 870 | 34% | -0.01 |
| 2020 | 1250 | 33% | -0.01 |
| 2021 | 1819 | 34% | +0.01 |
| 2022 | 2130 | 36% | +0.07 |
| 2023 | 2069 | 36% | +0.06 |
| 2024 | 2265 | 36% | +0.07 |
| 2025 | 2261 | 35% | +0.04 |
| 2026 | 2043 | 37% | +0.09 |

By coin group: A 10958 trades, 35% won, +0.04R (-0.27R after fees), longest losing run 29 and B 4906 trades, 35% won, +0.05R (-0.12R after fees), longest losing run 18.
By window: New York PM 5900 at 34% -0.00R, London 7137 at 35% +0.05R, New York AM 2827 at 37% +0.11R.

## F7 after a 4H change of character (fresh) target R3

**Hypothesis:** A trigger in the direction of a 4H change of character printed within the last six 4H candles rides the new 4H leg.

**Rule:** F0 with the 4H internal state equal to the direction and the 4H change of character at most six 4H candles old. Target R3.

**Result:** 15407 trades, 28% won, +0.06R (-0.20R after fees), longest losing run 46. **Random baseline:** 15407 trades, 29% won, +0.05R (-0.21R after fees), longest losing run 25

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 435 | 27% | +0.00 |
| 2018 | 685 | 25% | -0.04 |
| 2019 | 853 | 26% | -0.02 |
| 2020 | 1214 | 26% | -0.00 |
| 2021 | 1776 | 28% | +0.09 |
| 2022 | 2064 | 28% | +0.09 |
| 2023 | 2022 | 28% | +0.08 |
| 2024 | 2184 | 29% | +0.10 |
| 2025 | 2202 | 27% | +0.03 |
| 2026 | 1972 | 29% | +0.12 |

By coin group: A 10644 trades, 27% won, +0.05R (-0.26R after fees), longest losing run 29 and B 4763 trades, 28% won, +0.10R (-0.07R after fees), longest losing run 31.
By window: New York PM 5704 at 27% +0.02R, London 6972 at 27% +0.07R, New York AM 2731 at 30% +0.14R.

## F8 the 15m trigger with the 4H swing target R1.5

**Hypothesis:** The 15m change of character with the 4H swing is a cleaner trend entry than the 5m.

**Rule:** A 15m CHoCH in a killzone with the 4H swing bias in its direction: enter at the 15m close, stop past the 15m leg's start. Target R1.5.

**Result:** 12029 trades, 42% won, +0.04R (-0.07R after fees), longest losing run 23. **Random baseline:** 12029 trades, 41% won, +0.00R (-0.11R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 291 | 45% | +0.11 |
| 2018 | 512 | 46% | +0.16 |
| 2019 | 771 | 46% | +0.13 |
| 2020 | 1019 | 44% | +0.07 |
| 2021 | 1122 | 38% | -0.05 |
| 2022 | 1499 | 40% | -0.02 |
| 2023 | 1666 | 42% | +0.02 |
| 2024 | 1726 | 42% | +0.04 |
| 2025 | 1849 | 40% | -0.01 |
| 2026 | 1574 | 45% | +0.10 |

By coin group: A 8291 trades, 42% won, +0.04R (-0.07R after fees), longest losing run 22 and B 3738 trades, 41% won, +0.03R (-0.07R after fees), longest losing run 15.
By window: London 5874 at 43% +0.07R, New York AM 2316 at 41% +0.02R, New York PM 3839 at 41% -0.00R.

## F8 the 15m trigger with the 4H swing target R2

**Hypothesis:** The 15m change of character with the 4H swing is a cleaner trend entry than the 5m.

**Rule:** A 15m CHoCH in a killzone with the 4H swing bias in its direction: enter at the 15m close, stop past the 15m leg's start. Target R2.

**Result:** 11764 trades, 37% won, +0.06R (-0.05R after fees), longest losing run 27. **Random baseline:** 11764 trades, 36% won, +0.02R (-0.09R after fees), longest losing run 21

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 286 | 41% | +0.17 |
| 2018 | 500 | 42% | +0.24 |
| 2019 | 753 | 41% | +0.18 |
| 2020 | 993 | 37% | +0.05 |
| 2021 | 1105 | 32% | -0.06 |
| 2022 | 1468 | 35% | +0.02 |
| 2023 | 1625 | 36% | +0.04 |
| 2024 | 1685 | 37% | +0.08 |
| 2025 | 1813 | 34% | -0.01 |
| 2026 | 1536 | 39% | +0.13 |

By coin group: A 8103 trades, 37% won, +0.07R (-0.04R after fees), longest losing run 21 and B 3661 trades, 35% won, +0.04R (-0.06R after fees), longest losing run 18.
By window: London 5767 at 37% +0.09R, New York AM 2244 at 36% +0.04R, New York PM 3753 at 36% +0.03R.

## F8 the 15m trigger with the 4H swing target R3

**Hypothesis:** The 15m change of character with the 4H swing is a cleaner trend entry than the 5m.

**Rule:** A 15m CHoCH in a killzone with the 4H swing bias in its direction: enter at the 15m close, stop past the 15m leg's start. Target R3.

**Result:** 11435 trades, 31% won, +0.10R (-0.01R after fees), longest losing run 29. **Random baseline:** 11434 trades, 31% won, +0.05R (-0.05R after fees), longest losing run 23

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 278 | 36% | +0.28 |
| 2018 | 483 | 36% | +0.29 |
| 2019 | 733 | 36% | +0.24 |
| 2020 | 965 | 31% | +0.06 |
| 2021 | 1081 | 26% | -0.04 |
| 2022 | 1418 | 29% | +0.05 |
| 2023 | 1573 | 31% | +0.10 |
| 2024 | 1646 | 31% | +0.11 |
| 2025 | 1772 | 28% | +0.01 |
| 2026 | 1486 | 34% | +0.18 |

By coin group: A 7869 trades, 32% won, +0.12R (+0.01R after fees), longest losing run 33 and B 3566 trades, 29% won, +0.05R (-0.05R after fees), longest losing run 24.
By window: London 5624 at 31% +0.12R, New York AM 2172 at 31% +0.08R, New York PM 3639 at 31% +0.07R.

## F9 the 5m trigger in the 4H leg's discount or premium target R1.5

**Hypothesis:** A buy in the lower half of the live 4H leg and a sell in the upper half pays more than the trigger anywhere in the leg.

**Rule:** F2 with the 4H leg position under 0.5 for a buy and over 0.5 for a sell (read from the 4H table at the last 4H candle closed is not in the 5m row; the 5m row's own leg position stands in for it here, and the 4H read is track F's next question). Target R1.5.

**Result:** 319 trades, 44% won, +0.11R (-0.14R after fees), longest losing run 7. **Random baseline:** 319 trades, 41% won, +0.02R (-0.22R after fees), longest losing run 9

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 32 | 47% | +0.17 |
| 2018 | 30 | 43% | +0.08 |
| 2019 | 24 | 29% | -0.27 |
| 2020 | 23 | 48% | +0.20 |
| 2021 | 20 | 50% | +0.25 |
| 2022 | 37 | 35% | -0.12 |
| 2023 | 46 | 48% | +0.20 |
| 2024 | 35 | 46% | +0.14 |
| 2025 | 44 | 39% | -0.03 |
| 2026 | 28 | 61% | +0.52 |

By coin group: A 216 trades, 42% won, +0.04R (-0.21R after fees), longest losing run 8 and B 103 trades, 50% won, +0.24R (+0.02R after fees), longest losing run 4.
By window: London 133 at 46% +0.15R, New York PM 121 at 44% +0.10R, New York AM 65 at 42% +0.04R.

## F9 the 5m trigger in the 4H leg's discount or premium target R2

**Hypothesis:** A buy in the lower half of the live 4H leg and a sell in the upper half pays more than the trigger anywhere in the leg.

**Rule:** F2 with the 4H leg position under 0.5 for a buy and over 0.5 for a sell (read from the 4H table at the last 4H candle closed is not in the 5m row; the 5m row's own leg position stands in for it here, and the 4H read is track F's next question). Target R2.

**Result:** 319 trades, 38% won, +0.12R (-0.12R after fees), longest losing run 9. **Random baseline:** 319 trades, 33% won, -0.01R (-0.25R after fees), longest losing run 11

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 32 | 34% | +0.03 |
| 2018 | 30 | 40% | +0.20 |
| 2019 | 24 | 17% | -0.50 |
| 2020 | 23 | 48% | +0.43 |
| 2021 | 20 | 35% | +0.05 |
| 2022 | 37 | 35% | +0.05 |
| 2023 | 46 | 46% | +0.30 |
| 2024 | 35 | 31% | -0.06 |
| 2025 | 44 | 34% | +0.02 |
| 2026 | 28 | 54% | +0.61 |

By coin group: A 216 trades, 34% won, +0.01R (-0.24R after fees), longest losing run 14 and B 103 trades, 45% won, +0.34R (+0.12R after fees), longest losing run 5.
By window: London 133 at 38% +0.15R, New York PM 121 at 36% +0.05R, New York AM 65 at 40% +0.18R.
