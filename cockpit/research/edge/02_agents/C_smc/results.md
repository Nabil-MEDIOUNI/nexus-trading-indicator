# Track C, SMC and supply and demand: results

Rebuilt by `lib/regen.js` from the result files of `track.js` (the master dataset, 15 coins, 2017 to 2026). Each result in the shared format, the random baseline beside it, the walk forward table in the JSON. R without fees and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side.

## C1 inside a 5m order block with the 4H bias target R1.5

**Hypothesis:** A 5m demand or supply zone holds price in the 4H direction.

**Rule:** The close inside a standing 5m order block (zone kind 2 of this timeframe), the 4H swing bias set: enter with the bias at the close, stop past the extreme of the last six candles. Target R1.5.

**Result:** 269403 trades, 42% won, +0.06R (-1.74R after fees), longest losing run 36. **Random baseline:** 269401 trades, 42% won, +0.05R (-1.74R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 12353 | 48% | +0.21 |
| 2018 | 11947 | 44% | +0.10 |
| 2019 | 10111 | 43% | +0.07 |
| 2020 | 16204 | 42% | +0.06 |
| 2021 | 44103 | 42% | +0.05 |
| 2022 | 31472 | 43% | +0.07 |
| 2023 | 26953 | 42% | +0.06 |
| 2024 | 37035 | 41% | +0.03 |
| 2025 | 42930 | 42% | +0.04 |
| 2026 | 36295 | 41% | +0.03 |

By coin group: A 198235 trades, 42% won, +0.06R (-1.66R after fees), longest losing run 27 and B 71168 trades, 42% won, +0.06R (-1.97R after fees), longest losing run 24.
By window: Asia 47600 at 42% +0.06R, after London 57514 at 42% +0.06R, New York PM 29032 at 42% +0.05R, after New York PM 49701 at 42% +0.06R, New York AM 16951 at 42% +0.05R, London 37308 at 43% +0.07R, NY midday 31297 at 43% +0.06R.

## C1 inside a 5m order block with the 4H bias target R2

**Hypothesis:** A 5m demand or supply zone holds price in the 4H direction.

**Rule:** The close inside a standing 5m order block (zone kind 2 of this timeframe), the 4H swing bias set: enter with the bias at the close, stop past the extreme of the last six candles. Target R2.

**Result:** 239301 trades, 37% won, +0.11R (-1.71R after fees), longest losing run 37. **Random baseline:** 239296 trades, 37% won, +0.11R (-1.71R after fees), longest losing run 25

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 10750 | 43% | +0.29 |
| 2018 | 10472 | 38% | +0.15 |
| 2019 | 8909 | 37% | +0.11 |
| 2020 | 14519 | 38% | +0.13 |
| 2021 | 39066 | 37% | +0.10 |
| 2022 | 28254 | 37% | +0.12 |
| 2023 | 24007 | 37% | +0.11 |
| 2024 | 32939 | 36% | +0.08 |
| 2025 | 38416 | 37% | +0.10 |
| 2026 | 31969 | 35% | +0.06 |

By coin group: A 174599 trades, 37% won, +0.10R (-1.63R after fees), longest losing run 38 and B 64702 trades, 38% won, +0.13R (-1.93R after fees), longest losing run 28.
By window: Asia 41821 at 37% +0.11R, after London 51017 at 37% +0.10R, New York PM 25684 at 36% +0.09R, after New York PM 43917 at 37% +0.11R, New York AM 15369 at 37% +0.10R, NY midday 27976 at 37% +0.12R, London 33517 at 38% +0.13R.

## C1 inside a 5m order block with the 4H bias target R3

**Hypothesis:** A 5m demand or supply zone holds price in the 4H direction.

**Rule:** The close inside a standing 5m order block (zone kind 2 of this timeframe), the 4H swing bias set: enter with the bias at the close, stop past the extreme of the last six candles. Target R3.

**Result:** 203166 trades, 30% won, +0.20R (-1.65R after fees), longest losing run 50. **Random baseline:** 203164 trades, 32% won, +0.23R (-1.62R after fees), longest losing run 33

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 8716 | 36% | +0.43 |
| 2018 | 8669 | 31% | +0.23 |
| 2019 | 7744 | 31% | +0.22 |
| 2020 | 12352 | 31% | +0.23 |
| 2021 | 33030 | 30% | +0.19 |
| 2022 | 24275 | 31% | +0.22 |
| 2023 | 20894 | 31% | +0.21 |
| 2024 | 27994 | 29% | +0.17 |
| 2025 | 32560 | 30% | +0.19 |
| 2026 | 26932 | 28% | +0.12 |

By coin group: A 146983 trades, 30% won, +0.18R (-1.57R after fees), longest losing run 65 and B 56183 trades, 31% won, +0.24R (-1.85R after fees), longest losing run 43.
By window: Asia 34960 at 31% +0.22R, after London 43443 at 30% +0.19R, New York PM 21712 at 29% +0.16R, after New York PM 37004 at 30% +0.20R, New York AM 13336 at 30% +0.17R, NY midday 24061 at 30% +0.20R, London 28650 at 31% +0.23R.

## C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R1.5

**Hypothesis:** The first mitigation of a 1H demand or supply zone in the Daily direction, confirmed by a 5m change of character, pays.

**Rule:** The nearest 1H order block on the bias side within its own height of the close, the candle before further away, a 5m CHoCH in the bias direction: enter at the close, stop past the zone's far edge. Target R1.5.

**Result:** 10770 trades, 40% won, +0.01R (-0.10R after fees), longest losing run 20. **Random baseline:** 10770 trades, 42% won, +0.03R (-0.07R after fees), longest losing run 15

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 305 | 35% | -0.14 |
| 2018 | 458 | 42% | +0.06 |
| 2019 | 654 | 41% | -0.01 |
| 2020 | 953 | 39% | -0.03 |
| 2021 | 1206 | 43% | +0.08 |
| 2022 | 1382 | 38% | -0.05 |
| 2023 | 1387 | 40% | -0.01 |
| 2024 | 1450 | 40% | +0.01 |
| 2025 | 1626 | 41% | +0.03 |
| 2026 | 1349 | 42% | +0.03 |

By coin group: A 7213 trades, 40% won, -0.00R (-0.11R after fees), longest losing run 17 and B 3557 trades, 41% won, +0.03R (-0.07R after fees), longest losing run 14.
By window: after London 2349 at 40% +0.01R, London 1423 at 41% +0.02R, New York PM 1198 at 41% +0.03R, after New York PM 1938 at 39% -0.02R, Asia 1879 at 41% +0.02R, NY midday 1349 at 39% -0.03R, New York AM 634 at 41% +0.02R.

## C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R2

**Hypothesis:** The first mitigation of a 1H demand or supply zone in the Daily direction, confirmed by a 5m change of character, pays.

**Rule:** The nearest 1H order block on the bias side within its own height of the close, the candle before further away, a 5m CHoCH in the bias direction: enter at the close, stop past the zone's far edge. Target R2.

**Result:** 10536 trades, 35% won, +0.03R (-0.07R after fees), longest losing run 21. **Random baseline:** 10534 trades, 36% won, +0.04R (-0.07R after fees), longest losing run 17

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 301 | 31% | -0.10 |
| 2018 | 448 | 38% | +0.12 |
| 2019 | 642 | 36% | +0.03 |
| 2020 | 935 | 34% | +0.01 |
| 2021 | 1181 | 38% | +0.12 |
| 2022 | 1357 | 32% | -0.04 |
| 2023 | 1351 | 34% | -0.01 |
| 2024 | 1420 | 34% | +0.02 |
| 2025 | 1586 | 36% | +0.06 |
| 2026 | 1315 | 36% | +0.07 |

By coin group: A 7059 trades, 35% won, +0.02R (-0.09R after fees), longest losing run 19 and B 3477 trades, 36% won, +0.05R (-0.04R after fees), longest losing run 17.
By window: after London 2303 at 35% +0.02R, London 1395 at 36% +0.06R, New York PM 1174 at 36% +0.06R, after New York PM 1889 at 34% +0.01R, Asia 1833 at 35% +0.04R, NY midday 1319 at 33% -0.03R, New York AM 623 at 38% +0.11R.

## C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R3

**Hypothesis:** The first mitigation of a 1H demand or supply zone in the Daily direction, confirmed by a 5m change of character, pays.

**Rule:** The nearest 1H order block on the bias side within its own height of the close, the candle before further away, a 5m CHoCH in the bias direction: enter at the close, stop past the zone's far edge. Target R3.

**Result:** 10265 trades, 28% won, +0.05R (-0.05R after fees), longest losing run 28. **Random baseline:** 10265 trades, 30% won, +0.06R (-0.04R after fees), longest losing run 28

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 296 | 25% | -0.09 |
| 2018 | 435 | 30% | +0.12 |
| 2019 | 620 | 30% | +0.07 |
| 2020 | 914 | 28% | +0.02 |
| 2021 | 1145 | 31% | +0.16 |
| 2022 | 1331 | 27% | -0.00 |
| 2023 | 1311 | 26% | -0.01 |
| 2024 | 1383 | 27% | +0.03 |
| 2025 | 1546 | 29% | +0.08 |
| 2026 | 1284 | 30% | +0.11 |

By coin group: A 6880 trades, 28% won, +0.04R (-0.07R after fees), longest losing run 28 and B 3385 trades, 29% won, +0.08R (-0.01R after fees), longest losing run 26.
By window: after London 2244 at 28% +0.05R, London 1353 at 29% +0.11R, New York PM 1142 at 30% +0.10R, after New York PM 1837 at 28% +0.02R, Asia 1793 at 29% +0.06R, NY midday 1296 at 26% -0.05R, New York AM 600 at 31% +0.15R.

## C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R1.5

**Hypothesis:** A change of character printed inside a 1H S/R channel in the 1H swing direction leaves the channel.

**Rule:** The close inside a 1H S/R channel, a 5m CHoCH in the 1H swing direction: enter at the close, stop past the channel's far edge (the nearest edge against the trade), else the extreme of six candles. Target R1.5.

**Result:** 38761 trades, 42% won, +0.04R (-0.18R after fees), longest losing run 26. **Random baseline:** 38761 trades, 42% won, +0.04R (-0.18R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 939 | 39% | -0.03 |
| 2018 | 1512 | 43% | +0.07 |
| 2019 | 2181 | 42% | +0.05 |
| 2020 | 3100 | 41% | +0.03 |
| 2021 | 4720 | 42% | +0.04 |
| 2022 | 5072 | 43% | +0.06 |
| 2023 | 4885 | 43% | +0.07 |
| 2024 | 5345 | 42% | +0.06 |
| 2025 | 6131 | 40% | +0.01 |
| 2026 | 4876 | 41% | +0.03 |

By coin group: A 26749 trades, 42% won, +0.04R (-0.20R after fees), longest losing run 18 and B 12012 trades, 42% won, +0.05R (-0.13R after fees), longest losing run 16.
By window: Asia 7102 at 42% +0.06R, London 5578 at 42% +0.04R, New York PM 3989 at 40% -0.01R, NY midday 4349 at 42% +0.04R, after London 8488 at 41% +0.02R, after New York PM 7112 at 43% +0.06R, New York AM 2143 at 44% +0.09R.

## C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R2

**Hypothesis:** A change of character printed inside a 1H S/R channel in the 1H swing direction leaves the channel.

**Rule:** The close inside a 1H S/R channel, a 5m CHoCH in the 1H swing direction: enter at the close, stop past the channel's far edge (the nearest edge against the trade), else the extreme of six candles. Target R2.

**Result:** 36932 trades, 36% won, +0.06R (-0.15R after fees), longest losing run 28. **Random baseline:** 36932 trades, 35% won, +0.04R (-0.18R after fees), longest losing run 27

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 904 | 33% | -0.01 |
| 2018 | 1434 | 37% | +0.11 |
| 2019 | 2056 | 35% | +0.05 |
| 2020 | 2958 | 35% | +0.04 |
| 2021 | 4510 | 35% | +0.06 |
| 2022 | 4858 | 36% | +0.09 |
| 2023 | 4662 | 37% | +0.09 |
| 2024 | 5103 | 36% | +0.08 |
| 2025 | 5830 | 34% | +0.03 |
| 2026 | 4617 | 35% | +0.06 |

By coin group: A 25411 trades, 35% won, +0.05R (-0.18R after fees), longest losing run 22 and B 11521 trades, 36% won, +0.09R (-0.09R after fees), longest losing run 19.
By window: Asia 6704 at 36% +0.07R, London 5312 at 36% +0.07R, New York PM 3799 at 34% +0.00R, NY midday 4203 at 36% +0.07R, after London 8086 at 35% +0.04R, after New York PM 6766 at 36% +0.08R, New York AM 2062 at 38% +0.14R.

## C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R3

**Hypothesis:** A change of character printed inside a 1H S/R channel in the 1H swing direction leaves the channel.

**Rule:** The close inside a 1H S/R channel, a 5m CHoCH in the 1H swing direction: enter at the close, stop past the channel's far edge (the nearest edge against the trade), else the extreme of six candles. Target R3.

**Result:** 34451 trades, 28% won, +0.10R (-0.11R after fees), longest losing run 36. **Random baseline:** 34450 trades, 28% won, +0.10R (-0.12R after fees), longest losing run 27

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 846 | 27% | +0.07 |
| 2018 | 1327 | 29% | +0.15 |
| 2019 | 1906 | 27% | +0.07 |
| 2020 | 2793 | 27% | +0.08 |
| 2021 | 4233 | 28% | +0.11 |
| 2022 | 4507 | 28% | +0.12 |
| 2023 | 4357 | 29% | +0.15 |
| 2024 | 4753 | 29% | +0.14 |
| 2025 | 5416 | 26% | +0.04 |
| 2026 | 4313 | 27% | +0.09 |

By coin group: A 23650 trades, 28% won, +0.09R (-0.14R after fees), longest losing run 32 and B 10801 trades, 28% won, +0.13R (-0.05R after fees), longest losing run 30.
By window: Asia 6217 at 28% +0.12R, London 4960 at 28% +0.13R, New York PM 3556 at 27% +0.05R, NY midday 3992 at 28% +0.12R, after London 7529 at 27% +0.06R, after New York PM 6275 at 28% +0.11R, New York AM 1922 at 31% +0.20R.

## C4 5m CHoCH with the 1H swing, target the equal highs or lows target R2

**Hypothesis:** Equal highs and lows draw price: the same trigger as B3 reaches them more often than a fixed target of the same distance.

**Rule:** A 5m CHoCH with the 1H swing bias in a killzone: enter at the close, stop past the leg's start, the target just before the nearest standing equal highs (a buy) or equal lows (a sell) of 15m when at least 1.5R away. Target R2.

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

## C4 5m CHoCH with the 1H swing, target the equal highs or lows target equal highs or lows

**Hypothesis:** Equal highs and lows draw price: the same trigger as B3 reaches them more often than a fixed target of the same distance.

**Rule:** A 5m CHoCH with the 1H swing bias in a killzone: enter at the close, stop past the leg's start, the target just before the nearest standing equal highs (a buy) or equal lows (a sell) of 15m when at least 1.5R away. Target equal highs or lows.

**Result:** 24372 trades, 19% won, +0.19R (-0.13R after fees), longest losing run 51. **Random baseline:** 24368 trades, 19% won, +0.12R (-0.19R after fees), longest losing run 56

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 578 | 20% | +0.17 |
| 2018 | 1157 | 19% | +0.39 |
| 2019 | 1386 | 16% | +0.01 |
| 2020 | 1912 | 19% | +0.16 |
| 2021 | 2579 | 18% | +0.05 |
| 2022 | 3239 | 19% | +0.17 |
| 2023 | 3391 | 19% | +0.19 |
| 2024 | 3406 | 19% | +0.28 |
| 2025 | 3724 | 18% | +0.15 |
| 2026 | 3000 | 19% | +0.27 |

By coin group: A 17309 trades, 18% won, +0.18R (-0.10R after fees), longest losing run 43 and B 7063 trades, 19% won, +0.21R (-0.21R after fees), longest losing run 35.
By window: London 11680 at 18% +0.21R, New York PM 8542 at 18% +0.14R, New York AM 4150 at 23% +0.21R.

## C5 1H Liquidity Swings level taken then 5m CHoCH against target R1.5

**Hypothesis:** A 1H Liquidity Swings level taken and rejected reverses.

**Rule:** In the last six candles the high reached within 0.05 percent of the nearest 1H Liquidity Swings level above (or the low the one below), and a 5m CHoCH against it on this candle: enter at the close, stop past the extreme of those candles. Target R1.5.

**Result:** 4443 trades, 41% won, +0.01R (-0.13R after fees), longest losing run 14. **Random baseline:** 4443 trades, 41% won, +0.01R (-0.12R after fees), longest losing run 14

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 100 | 44% | +0.09 |
| 2018 | 154 | 41% | +0.02 |
| 2019 | 243 | 44% | +0.08 |
| 2020 | 280 | 42% | +0.05 |
| 2021 | 470 | 39% | -0.02 |
| 2022 | 558 | 40% | -0.02 |
| 2023 | 681 | 42% | +0.04 |
| 2024 | 629 | 38% | -0.05 |
| 2025 | 645 | 44% | +0.10 |
| 2026 | 683 | 37% | -0.07 |

By coin group: A 3134 trades, 41% won, +0.02R (-0.12R after fees), longest losing run 13 and B 1309 trades, 39% won, -0.03R (-0.16R after fees), longest losing run 17.
By window: after London 915 at 42% +0.04R, after New York PM 754 at 41% +0.02R, London 495 at 39% -0.02R, New York PM 550 at 36% -0.11R, Asia 676 at 42% +0.04R, NY midday 689 at 39% -0.04R, New York AM 364 at 46% +0.15R.

## C5 1H Liquidity Swings level taken then 5m CHoCH against target R2

**Hypothesis:** A 1H Liquidity Swings level taken and rejected reverses.

**Rule:** In the last six candles the high reached within 0.05 percent of the nearest 1H Liquidity Swings level above (or the low the one below), and a 5m CHoCH against it on this candle: enter at the close, stop past the extreme of those candles. Target R2.

**Result:** 4383 trades, 35% won, +0.02R (-0.12R after fees), longest losing run 24. **Random baseline:** 4383 trades, 36% won, +0.05R (-0.09R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 98 | 36% | +0.04 |
| 2018 | 152 | 37% | +0.09 |
| 2019 | 237 | 39% | +0.10 |
| 2020 | 275 | 37% | +0.09 |
| 2021 | 464 | 34% | +0.01 |
| 2022 | 552 | 33% | -0.02 |
| 2023 | 676 | 36% | +0.03 |
| 2024 | 618 | 33% | -0.02 |
| 2025 | 637 | 36% | +0.08 |
| 2026 | 674 | 32% | -0.06 |

By coin group: A 3083 trades, 35% won, +0.04R (-0.10R after fees), longest losing run 16 and B 1300 trades, 33% won, -0.03R (-0.16R after fees), longest losing run 17.
By window: after London 903 at 36% +0.06R, after New York PM 741 at 34% -0.00R, London 487 at 33% -0.00R, New York PM 545 at 28% -0.16R, Asia 665 at 37% +0.11R, NY midday 684 at 34% -0.01R, New York AM 358 at 39% +0.13R.

## C5 1H Liquidity Swings level taken then 5m CHoCH against target R3

**Hypothesis:** A 1H Liquidity Swings level taken and rejected reverses.

**Rule:** In the last six candles the high reached within 0.05 percent of the nearest 1H Liquidity Swings level above (or the low the one below), and a 5m CHoCH against it on this candle: enter at the close, stop past the extreme of those candles. Target R3.

**Result:** 4322 trades, 28% won, +0.04R (-0.10R after fees), longest losing run 24. **Random baseline:** 4322 trades, 27% won, +0.02R (-0.12R after fees), longest losing run 22

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 98 | 29% | +0.04 |
| 2018 | 149 | 28% | +0.07 |
| 2019 | 235 | 34% | +0.18 |
| 2020 | 268 | 29% | +0.06 |
| 2021 | 461 | 26% | +0.02 |
| 2022 | 548 | 26% | -0.01 |
| 2023 | 665 | 31% | +0.15 |
| 2024 | 612 | 26% | -0.02 |
| 2025 | 628 | 28% | +0.08 |
| 2026 | 658 | 25% | -0.07 |

By coin group: A 3038 trades, 28% won, +0.05R (-0.09R after fees), longest losing run 18 and B 1284 trades, 26% won, +0.01R (-0.12R after fees), longest losing run 19.
By window: after London 888 at 28% +0.07R, after New York PM 725 at 25% -0.07R, London 478 at 27% +0.04R, New York PM 539 at 23% -0.15R, Asia 654 at 32% +0.22R, NY midday 682 at 28% +0.01R, New York AM 356 at 33% +0.18R.

## C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R1.5

**Hypothesis:** Buying in discount and selling in premium of the previous day's range improves the trigger.

**Rule:** As B3, kept only when a buy's close is under the previous day's middle (dayPos under 0.5) or a sell's above it. Target R1.5.

**Result:** 6357 trades, 40% won, +0.01R (-0.48R after fees), longest losing run 16. **Random baseline:** 6357 trades, 40% won, +0.00R (-0.49R after fees), longest losing run 13

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 185 | 39% | -0.01 |
| 2018 | 320 | 39% | -0.02 |
| 2019 | 348 | 38% | -0.05 |
| 2020 | 504 | 39% | -0.02 |
| 2021 | 740 | 45% | +0.13 |
| 2022 | 797 | 41% | +0.03 |
| 2023 | 810 | 39% | -0.03 |
| 2024 | 837 | 41% | +0.02 |
| 2025 | 995 | 39% | -0.01 |
| 2026 | 821 | 40% | -0.01 |

By coin group: A 4483 trades, 41% won, +0.01R (-0.19R after fees), longest losing run 16 and B 1874 trades, 40% won, +0.00R (-1.19R after fees), longest losing run 10.
By window: London 2855 at 41% +0.02R, New York AM 1107 at 43% +0.07R, New York PM 2395 at 39% -0.04R.

## C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R2

**Hypothesis:** Buying in discount and selling in premium of the previous day's range improves the trigger.

**Rule:** As B3, kept only when a buy's close is under the previous day's middle (dayPos under 0.5) or a sell's above it. Target R2.

**Result:** 6250 trades, 34% won, +0.01R (-0.48R after fees), longest losing run 18. **Random baseline:** 6250 trades, 34% won, +0.01R (-0.48R after fees), longest losing run 16

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 179 | 34% | +0.02 |
| 2018 | 315 | 32% | -0.04 |
| 2019 | 343 | 33% | -0.05 |
| 2020 | 496 | 32% | -0.06 |
| 2021 | 727 | 38% | +0.12 |
| 2022 | 786 | 36% | +0.08 |
| 2023 | 794 | 33% | -0.04 |
| 2024 | 826 | 34% | +0.02 |
| 2025 | 984 | 33% | -0.01 |
| 2026 | 800 | 34% | +0.01 |

By coin group: A 4405 trades, 34% won, +0.02R (-0.18R after fees), longest losing run 16 and B 1845 trades, 33% won, -0.01R (-1.21R after fees), longest losing run 14.
By window: London 2815 at 35% +0.03R, New York AM 1085 at 36% +0.07R, New York PM 2350 at 33% -0.04R.

## C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R3

**Hypothesis:** Buying in discount and selling in premium of the previous day's range improves the trigger.

**Rule:** As B3, kept only when a buy's close is under the previous day's middle (dayPos under 0.5) or a sell's above it. Target R3.

**Result:** 6124 trades, 27% won, +0.03R (-0.47R after fees), longest losing run 23. **Random baseline:** 6124 trades, 29% won, +0.09R (-0.41R after fees), longest losing run 19

| Year | Trades | Won | R a trade |
|---|---|---|---|
| 2017 | 174 | 25% | +0.01 |
| 2018 | 309 | 23% | -0.13 |
| 2019 | 337 | 25% | -0.09 |
| 2020 | 480 | 25% | -0.06 |
| 2021 | 714 | 30% | +0.15 |
| 2022 | 771 | 27% | +0.07 |
| 2023 | 783 | 27% | +0.03 |
| 2024 | 805 | 27% | +0.06 |
| 2025 | 967 | 26% | +0.01 |
| 2026 | 784 | 27% | +0.04 |

By coin group: A 4321 trades, 27% won, +0.04R (-0.16R after fees), longest losing run 22 and B 1803 trades, 26% won, +0.01R (-1.22R after fees), longest losing run 20.
By window: London 2771 at 27% +0.07R, New York AM 1063 at 29% +0.10R, New York PM 2290 at 25% -0.05R.
