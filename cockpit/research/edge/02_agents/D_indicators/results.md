# Track D, the indicators: results

Rebuilt by `lib/regen.js` from the result files of `track.js` (the master dataset, 15 coins, 2017 to 2026). Each result in the shared format, the random baseline beside it, the walk forward table in the JSON. R without fees and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side.

## D1 the trigger on high volume target R1.5

**Hypothesis:** A change of character on at least 1.5 times the usual volume pays more than one on quiet volume.

**Rule:** B3's trigger with the candle's relative volume at least 1.5. Target R1.5.

**Result:** 11381 trades, 42% won, +0.04R (-0.17R after fees), longest losing run 25. **Random baseline:** 11380 trades, 41% won, +0.02R (-0.18R after fees), longest losing run 15

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 410 | 40% | -0.01 |
| 2018 | 654 | 44% | +0.09 |
| 2019 | 680 | 41% | +0.03 |
| 2020 | 925 | 45% | +0.13 |
| 2021 | 1354 | 41% | +0.02 |
| 2022 | 1427 | 40% | -0.00 |
| 2023 | 1514 | 40% | -0.01 |
| 2024 | 1457 | 45% | +0.11 |
| 2025 | 1500 | 40% | -0.01 |
| 2026 | 1460 | 42% | +0.04 |

By coin group: A 8255 trades, 42% won, +0.05R (-0.16R after fees), longest losing run 20 and B 3126 trades, 40% won, +0.01R (-0.17R after fees), longest losing run 16.
By window: New York PM 4000 at 40% +0.01R, London 5278 at 42% +0.05R, New York AM 2103 at 42% +0.06R.

## D1 the trigger on high volume target R2

**Hypothesis:** A change of character on at least 1.5 times the usual volume pays more than one on quiet volume.

**Rule:** B3's trigger with the candle's relative volume at least 1.5. Target R2.

**Result:** 11237 trades, 35% won, +0.05R (-0.15R after fees), longest losing run 26. **Random baseline:** 11237 trades, 36% won, +0.05R (-0.15R after fees), longest losing run 24

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 404 | 33% | -0.02 |
| 2018 | 640 | 37% | +0.09 |
| 2019 | 673 | 35% | +0.02 |
| 2020 | 916 | 37% | +0.10 |
| 2021 | 1338 | 34% | +0.03 |
| 2022 | 1405 | 35% | +0.03 |
| 2023 | 1501 | 34% | +0.01 |
| 2024 | 1433 | 38% | +0.13 |
| 2025 | 1481 | 35% | +0.04 |
| 2026 | 1446 | 35% | +0.05 |

By coin group: A 8151 trades, 36% won, +0.06R (-0.15R after fees), longest losing run 20 and B 3086 trades, 34% won, +0.02R (-0.16R after fees), longest losing run 15.
By window: New York PM 3946 at 34% +0.01R, London 5221 at 36% +0.07R, New York AM 2070 at 36% +0.06R.

## D1b the trigger on quiet volume target R1.5

**Hypothesis:** The complement of D1.

**Rule:** B3's trigger with the candle's relative volume under 1. Target R1.5.

**Result:** 23224 trades, 43% won, +0.06R (-0.23R after fees), longest losing run 21. **Random baseline:** 23224 trades, 41% won, +0.02R (-0.27R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 606 | 38% | -0.04 |
| 2018 | 836 | 43% | +0.08 |
| 2019 | 1191 | 39% | -0.02 |
| 2020 | 1777 | 41% | +0.02 |
| 2021 | 2504 | 43% | +0.06 |
| 2022 | 3083 | 43% | +0.09 |
| 2023 | 3110 | 43% | +0.07 |
| 2024 | 3334 | 44% | +0.10 |
| 2025 | 3727 | 43% | +0.07 |
| 2026 | 3056 | 42% | +0.06 |

By coin group: A 15639 trades, 42% won, +0.06R (-0.19R after fees), longest losing run 18 and B 7585 trades, 43% won, +0.08R (-0.32R after fees), longest losing run 17.
By window: London 10846 at 42% +0.06R, New York AM 3805 at 46% +0.15R, New York PM 8573 at 42% +0.04R.

## D1b the trigger on quiet volume target R2

**Hypothesis:** The complement of D1.

**Rule:** B3's trigger with the candle's relative volume under 1. Target R2.

**Result:** 22737 trades, 37% won, +0.09R (-0.21R after fees), longest losing run 39. **Random baseline:** 22737 trades, 36% won, +0.05R (-0.25R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 596 | 34% | +0.02 |
| 2018 | 825 | 37% | +0.10 |
| 2019 | 1169 | 33% | -0.01 |
| 2020 | 1754 | 36% | +0.06 |
| 2021 | 2466 | 36% | +0.08 |
| 2022 | 3012 | 37% | +0.11 |
| 2023 | 3039 | 37% | +0.09 |
| 2024 | 3255 | 38% | +0.12 |
| 2025 | 3644 | 37% | +0.09 |
| 2026 | 2977 | 37% | +0.09 |

By coin group: A 15325 trades, 36% won, +0.08R (-0.16R after fees), longest losing run 28 and B 7412 trades, 37% won, +0.10R (-0.31R after fees), longest losing run 20.
By window: London 10643 at 36% +0.09R, New York AM 3707 at 40% +0.19R, New York PM 8387 at 35% +0.05R.

## D2 the trigger with the EMA 8 and 14 aligned target R1.5

**Hypothesis:** The trigger pays more when the close is on the right side of both EMAs with the fast over the slow.

**Rule:** B3's trigger with the 5m EMA state equal to the direction. Target R1.5.

**Result:** 22403 trades, 42% won, +0.05R (-0.29R after fees), longest losing run 25. **Random baseline:** 22403 trades, 41% won, +0.01R (-0.33R after fees), longest losing run 20

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 734 | 41% | +0.03 |
| 2018 | 968 | 44% | +0.09 |
| 2019 | 1212 | 39% | -0.03 |
| 2020 | 1743 | 43% | +0.08 |
| 2021 | 2468 | 42% | +0.05 |
| 2022 | 2915 | 42% | +0.04 |
| 2023 | 2972 | 41% | +0.02 |
| 2024 | 3029 | 44% | +0.10 |
| 2025 | 3383 | 42% | +0.05 |
| 2026 | 2979 | 43% | +0.06 |

By coin group: A 15654 trades, 42% won, +0.05R (-0.24R after fees), longest losing run 21 and B 6749 trades, 42% won, +0.05R (-0.41R after fees), longest losing run 18.
By window: London 10255 at 42% +0.05R, New York PM 8188 at 41% +0.02R, New York AM 3960 at 44% +0.10R.

## D2 the trigger with the EMA 8 and 14 aligned target R2

**Hypothesis:** The trigger pays more when the close is on the right side of both EMAs with the fast over the slow.

**Rule:** B3's trigger with the 5m EMA state equal to the direction. Target R2.

**Result:** 21821 trades, 36% won, +0.07R (-0.27R after fees), longest losing run 40. **Random baseline:** 21819 trades, 35% won, +0.03R (-0.32R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 712 | 36% | +0.07 |
| 2018 | 937 | 37% | +0.10 |
| 2019 | 1185 | 34% | +0.00 |
| 2020 | 1708 | 37% | +0.10 |
| 2021 | 2409 | 36% | +0.07 |
| 2022 | 2845 | 36% | +0.07 |
| 2023 | 2899 | 35% | +0.02 |
| 2024 | 2956 | 37% | +0.11 |
| 2025 | 3282 | 37% | +0.09 |
| 2026 | 2888 | 37% | +0.08 |

By coin group: A 15258 trades, 36% won, +0.07R (-0.22R after fees), longest losing run 28 and B 6563 trades, 36% won, +0.07R (-0.39R after fees), longest losing run 23.
By window: London 10016 at 37% +0.09R, New York PM 7969 at 35% +0.03R, New York AM 3836 at 38% +0.14R.

## D2b the trigger against the EMA 8 and 14 target R1.5

**Hypothesis:** The complement of D2: the trigger that fires while the EMAs still point the other way (an early turn).

**Rule:** B3's trigger with the 5m EMA state opposite to the direction. Target R1.5.

**Result:** 31 trades, 48% won, +0.21R (-0.15R after fees), longest losing run 9. **Random baseline:** 31 trades, 32% won, -0.19R (-0.55R after fees), longest losing run 6

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 3 | 67% | +0.67 |
| 2018 | 1 | 100% | +1.50 |
| 2019 | 2 | 50% | +0.25 |
| 2020 | 4 | 50% | +0.25 |
| 2021 | 2 | 50% | +0.25 |
| 2022 | 5 | 100% | +1.50 |
| 2023 | 3 | 33% | -0.17 |
| 2024 | 6 | 33% | -0.17 |
| 2025 | 3 | 0% | -1.00 |
| 2026 | 2 | 0% | -1.00 |

By coin group: A 20 trades, 55% won, +0.37R (-0.06R after fees), longest losing run 4 and B 11 trades, 36% won, -0.09R (-0.31R after fees), longest losing run 5.
By window: London 14 at 43% +0.07R, New York PM 12 at 67% +0.67R, New York AM 5 at 20% -0.50R.

## D2b the trigger against the EMA 8 and 14 target R2

**Hypothesis:** The complement of D2: the trigger that fires while the EMAs still point the other way (an early turn).

**Rule:** B3's trigger with the 5m EMA state opposite to the direction. Target R2.

**Result:** 31 trades, 39% won, +0.16R (-0.20R after fees), longest losing run 9. **Random baseline:** 31 trades, 26% won, -0.23R (-0.58R after fees), longest losing run 6

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 3 | 33% | +0.00 |
| 2018 | 1 | 100% | +2.00 |
| 2019 | 2 | 0% | -1.00 |
| 2020 | 4 | 50% | +0.50 |
| 2021 | 2 | 50% | +0.50 |
| 2022 | 5 | 80% | +1.40 |
| 2023 | 3 | 33% | +0.00 |
| 2024 | 6 | 33% | +0.00 |
| 2025 | 3 | 0% | -1.00 |
| 2026 | 2 | 0% | -1.00 |

By coin group: A 20 trades, 40% won, +0.20R (-0.23R after fees), longest losing run 4 and B 11 trades, 36% won, +0.09R (-0.13R after fees), longest losing run 5.
By window: London 14 at 36% +0.07R, New York PM 12 at 50% +0.50R, New York AM 5 at 20% -0.40R.

## D3 the trigger from an RSI extreme target R1.5

**Hypothesis:** A buy after the 5m RSI was under 30 in the last twelve candles, a sell after it was over 70, pays more.

**Rule:** B3's trigger with the 5m RSI having been under 30 (a buy) or over 70 (a sell) within the last twelve candles. Target R1.5.

**Result:** 4200 trades, 40% won, -0.00R (-0.14R after fees), longest losing run 23. **Random baseline:** 4200 trades, 41% won, +0.02R (-0.12R after fees), longest losing run 18

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 102 | 41% | +0.03 |
| 2018 | 170 | 40% | -0.01 |
| 2019 | 183 | 41% | +0.02 |
| 2020 | 244 | 39% | -0.03 |
| 2021 | 446 | 40% | +0.00 |
| 2022 | 581 | 39% | -0.02 |
| 2023 | 614 | 39% | -0.03 |
| 2024 | 688 | 43% | +0.07 |
| 2025 | 658 | 38% | -0.04 |
| 2026 | 514 | 41% | +0.03 |

By coin group: A 2955 trades, 41% won, +0.01R (-0.14R after fees), longest losing run 16 and B 1245 trades, 39% won, -0.03R (-0.14R after fees), longest losing run 13.
By window: New York PM 1120 at 41% +0.02R, New York AM 856 at 43% +0.07R, London 2224 at 39% -0.04R.

## D3 the trigger from an RSI extreme target R2

**Hypothesis:** A buy after the 5m RSI was under 30 in the last twelve candles, a sell after it was over 70, pays more.

**Rule:** B3's trigger with the 5m RSI having been under 30 (a buy) or over 70 (a sell) within the last twelve candles. Target R2.

**Result:** 4182 trades, 34% won, +0.00R (-0.14R after fees), longest losing run 25. **Random baseline:** 4182 trades, 36% won, +0.04R (-0.10R after fees), longest losing run 13

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 101 | 38% | +0.11 |
| 2018 | 170 | 34% | -0.01 |
| 2019 | 182 | 31% | -0.11 |
| 2020 | 244 | 35% | +0.03 |
| 2021 | 443 | 34% | +0.01 |
| 2022 | 579 | 32% | -0.05 |
| 2023 | 610 | 34% | +0.01 |
| 2024 | 683 | 36% | +0.06 |
| 2025 | 657 | 32% | -0.04 |
| 2026 | 513 | 35% | +0.04 |

By coin group: A 2944 trades, 35% won, +0.03R (-0.13R after fees), longest losing run 20 and B 1238 trades, 32% won, -0.05R (-0.17R after fees), longest losing run 24.
By window: New York PM 1115 at 34% +0.00R, New York AM 848 at 37% +0.07R, London 2219 at 33% -0.03R.

## D4 the trigger with the 15m RSI on the right side of 50 target R1.5

**Hypothesis:** The trigger with the 15m RSI above 50 for a buy and under 50 for a sell pays more.

**Rule:** B3's trigger with the 15m RSI on the direction's side of 50 (read from the 15m table at the last 15m candle closed). Target R1.5.

**Result:** 10842 trades, 42% won, +0.05R (-0.06R after fees), longest losing run 21. **Random baseline:** 10842 trades, 41% won, +0.01R (-0.10R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 275 | 45% | +0.11 |
| 2018 | 457 | 44% | +0.10 |
| 2019 | 624 | 42% | +0.03 |
| 2020 | 879 | 42% | +0.04 |
| 2021 | 1024 | 42% | +0.05 |
| 2022 | 1311 | 40% | +0.01 |
| 2023 | 1594 | 42% | +0.05 |
| 2024 | 1541 | 45% | +0.12 |
| 2025 | 1696 | 40% | -0.01 |
| 2026 | 1441 | 44% | +0.08 |

By coin group: A 7460 trades, 42% won, +0.05R (-0.06R after fees), longest losing run 25 and B 3382 trades, 42% won, +0.05R (-0.06R after fees), longest losing run 13.
By window: London 5464 at 43% +0.08R, New York AM 2149 at 43% +0.06R, New York PM 3229 at 41% -0.00R.

## D4 the trigger with the 15m RSI on the right side of 50 target R2

**Hypothesis:** The trigger with the 15m RSI above 50 for a buy and under 50 for a sell pays more.

**Rule:** B3's trigger with the 15m RSI on the direction's side of 50 (read from the 15m table at the last 15m candle closed). Target R2.

**Result:** 10626 trades, 37% won, +0.08R (-0.03R after fees), longest losing run 35. **Random baseline:** 10626 trades, 35% won, +0.01R (-0.10R after fees), longest losing run 20

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 271 | 40% | +0.17 |
| 2018 | 454 | 39% | +0.18 |
| 2019 | 615 | 36% | +0.04 |
| 2020 | 864 | 36% | +0.03 |
| 2021 | 1007 | 36% | +0.08 |
| 2022 | 1282 | 36% | +0.06 |
| 2023 | 1562 | 36% | +0.05 |
| 2024 | 1508 | 40% | +0.16 |
| 2025 | 1656 | 34% | +0.00 |
| 2026 | 1407 | 39% | +0.12 |

By coin group: A 7321 trades, 37% won, +0.08R (-0.02R after fees), longest losing run 27 and B 3305 trades, 36% won, +0.07R (-0.04R after fees), longest losing run 19.
By window: London 5385 at 37% +0.10R, New York AM 2085 at 37% +0.08R, New York PM 3156 at 36% +0.04R.

## D5 the 15m trigger with the 1H EMA aligned target R1.5

**Hypothesis:** A 15m change of character with the 1H EMA state in its direction pays.

**Rule:** A 15m CHoCH in a killzone with the 1H swing and the 1H EMA state both in its direction: enter at the close, stop past the 15m leg's start. Target R1.5.

**Result:** 5848 trades, 43% won, +0.06R (-0.03R after fees), longest losing run 17. **Random baseline:** 5848 trades, 41% won, +0.02R (-0.08R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 167 | 49% | +0.20 |
| 2018 | 244 | 43% | +0.06 |
| 2019 | 350 | 41% | +0.00 |
| 2020 | 481 | 44% | +0.09 |
| 2021 | 506 | 41% | +0.02 |
| 2022 | 705 | 42% | +0.04 |
| 2023 | 890 | 42% | +0.05 |
| 2024 | 831 | 46% | +0.15 |
| 2025 | 888 | 40% | +0.00 |
| 2026 | 786 | 45% | +0.11 |

By coin group: A 4000 trades, 43% won, +0.08R (-0.03R after fees), longest losing run 13 and B 1848 trades, 42% won, +0.04R (-0.04R after fees), longest losing run 28.
By window: London 2914 at 44% +0.09R, New York PM 1873 at 41% +0.01R, New York AM 1061 at 44% +0.09R.

## D5 the 15m trigger with the 1H EMA aligned target R2

**Hypothesis:** A 15m change of character with the 1H EMA state in its direction pays.

**Rule:** A 15m CHoCH in a killzone with the 1H swing and the 1H EMA state both in its direction: enter at the close, stop past the 15m leg's start. Target R2.

**Result:** 5771 trades, 38% won, +0.10R (+0.00R after fees), longest losing run 21. **Random baseline:** 5771 trades, 37% won, +0.05R (-0.04R after fees), longest losing run 17

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 165 | 44% | +0.26 |
| 2018 | 244 | 39% | +0.14 |
| 2019 | 345 | 35% | +0.00 |
| 2020 | 475 | 38% | +0.12 |
| 2021 | 501 | 36% | +0.08 |
| 2022 | 695 | 37% | +0.08 |
| 2023 | 881 | 37% | +0.07 |
| 2024 | 817 | 41% | +0.19 |
| 2025 | 871 | 34% | -0.01 |
| 2026 | 777 | 40% | +0.15 |

By coin group: A 3944 trades, 38% won, +0.11R (+0.00R after fees), longest losing run 17 and B 1827 trades, 37% won, +0.07R (-0.00R after fees), longest losing run 31.
By window: London 2892 at 38% +0.11R, New York PM 1838 at 37% +0.07R, New York AM 1041 at 38% +0.10R.

## D5 the 15m trigger with the 1H EMA aligned target R3

**Hypothesis:** A 15m change of character with the 1H EMA state in its direction pays.

**Rule:** A 15m CHoCH in a killzone with the 1H swing and the 1H EMA state both in its direction: enter at the close, stop past the 15m leg's start. Target R3.

**Result:** 5663 trades, 32% won, +0.13R (+0.04R after fees), longest losing run 22. **Random baseline:** 5663 trades, 31% won, +0.06R (-0.03R after fees), longest losing run 23

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 162 | 38% | +0.36 |
| 2018 | 237 | 32% | +0.20 |
| 2019 | 341 | 30% | +0.05 |
| 2020 | 468 | 34% | +0.21 |
| 2021 | 493 | 29% | +0.10 |
| 2022 | 679 | 29% | +0.07 |
| 2023 | 865 | 32% | +0.12 |
| 2024 | 803 | 34% | +0.21 |
| 2025 | 851 | 29% | +0.01 |
| 2026 | 764 | 35% | +0.20 |

By coin group: A 3866 trades, 33% won, +0.16R (+0.07R after fees), longest losing run 20 and B 1797 trades, 30% won, +0.07R (-0.01R after fees), longest losing run 32.
By window: London 2847 at 31% +0.14R, New York PM 1793 at 33% +0.11R, New York AM 1023 at 33% +0.14R.
