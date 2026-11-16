# The fib study: the numbers

Read 2026-11-16 by `cockpit/research/concepts/fib/read.js` from 167207 legs (internal and swing CHoCHs) on 63 markets: the other 10 (BRENTOIL, CL, COPPER, GOLD, HYPE, LIGHTER, MON, NATGAS, SILVER, XYZ100) start inside the sealed year. The tables read the internal legs. Each cell: the value, its 95 percent interval from whole days resampled, the count. R in the order's risk. Y1 to 3 describe, Y4 checks, Y5 sealed.

## The come back to the 0.5 before the 1 breaks (internal legs)

| Timeframe | Years | Legs | Reached the 0.5, percent | Twin reached, percent |
|---|---|---|---|---|
| 1h | Y1 to 3 | 65738 | 95.2 | 89.5 |
| 1h | Y4 | 38840 | 95.5 | 90.4 |
| 4h | Y1 to 3 | 14856 | 95.3 | 95.2 |
| 4h | Y4 | 8897 | 95.8 | 95.2 |
| 1d | Y1 to 3 | 2440 | 92.1 | 96.9 |
| 1d | Y4 | 1597 | 94.1 | 97.5 |
| 1w | Y1 to 3 | 340 | 86.8 | 91.2 |
| 1w | Y4 | 230 | 83.0 | 96.4 |

## How the limit at the 0.5 ended (E1, the stop beyond the 1, target -0.236, internal legs, years 1 to 4)

| Timeframe | Target | Stop | Still open after 36 hours | Not filled | Open, percent of filled |
|---|---|---|---|---|---|
| 1h | 32350 | 54174 | 9400 | 3731 | 9.8 |
| 4h | 5132 | 8966 | 7821 | 762 | 35.7 |
| 1d | 166 | 533 | 2950 | 100 | 80.8 |
| 1w | 1 | 10 | 466 | 9 | 97.7 |

## The internal leg that is also a swing leg (swingToo: the swing bias flips the leg's way on that timeframe or a lower one)

| Timeframe | Legs | Also a swing leg, percent |
|---|---|---|
| 1h | 104578 | 7.1 |
| 4h | 23753 | 51.4 |
| 1d | 4037 | 97.4 |
| 1w | 570 | 99.8 |

## Every entry method

| Timeframe | Method | Stop | Target | Years | Win rate | Chance | R a trade | Twin R a trade |
|---|---|---|---|---|---|---|---|---|
| 1h | B 15m retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 34.9 (33.6 to 36.2), 12335 | 36.1 | -0.013 (-0.050 to 0.024), 12335 | +0.030 (0.005 to 0.057), 20439 |
| 1h | B 15m retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 36.4 (34.2 to 38.8), 7861 | 35.6 | +0.029 (-0.039 to 0.101), 7861 | +0.048 (0.015 to 0.082), 13374 |
| 1h | B 5m retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 35.0 (34.1 to 36.0), 24244 | 33.8 | +0.061 (0.030 to 0.091), 24244 | +0.091 (0.074 to 0.108), 42226 |
| 1h | B 5m retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 34.6 (33.0 to 36.2), 15694 | 33.3 | +0.064 (0.013 to 0.115), 15694 | +0.088 (0.064 to 0.110), 27337 |
| 1h | E1 limit at 0.5 | beyond 1 | t236 | Y1 to 3 | 37.1 (36.5 to 37.7), 54306 | 40.7 | -0.089 (-0.103 to -0.074), 54306 | -0.171 (-0.176 to -0.165), 268510 |
| 1h | E1 limit at 0.5 | beyond 1 | t236 | Y4 | 37.9 (36.8 to 39.0), 32218 | 40.6 | -0.066 (-0.092 to -0.038), 32218 | -0.167 (-0.174 to -0.160), 161769 |
| 1h | E1 limit at 0.5 | beyond 1 | t618 | Y1 to 3 | 27.4 (26.8 to 28.0), 51588 | 31.1 | -0.121 (-0.140 to -0.101), 51588 | -0.171 (-0.178 to -0.164), 263297 |
| 1h | E1 limit at 0.5 | beyond 1 | t618 | Y4 | 28.3 (27.1 to 29.4), 30573 | 31.0 | -0.089 (-0.125 to -0.055), 30573 | -0.169 (-0.178 to -0.160), 158340 |
| 1h | E2 15m CHoCH market | beyond 1 | t236 | Y1 to 3 | 36.3 (35.2 to 37.4), 15406 | 37.8 | -0.050 (-0.080 to -0.019), 15406 | +0.003 (-0.014 to 0.018), 44340 |
| 1h | E2 15m CHoCH market | beyond 1 | t236 | Y4 | 37.5 (35.5 to 39.5), 8906 | 37.8 | -0.012 (-0.067 to 0.043), 8906 | +0.018 (-0.002 to 0.038), 24685 |
| 1h | E2 15m CHoCH market | beyond 1 | t618 | Y1 to 3 | 32.8 (31.9 to 33.8), 23125 | 34.7 | -0.075 (-0.102 to -0.047), 23125 | -0.025 (-0.038 to -0.011), 70737 |
| 1h | E2 15m CHoCH market | beyond 1 | t618 | Y4 | 33.6 (31.8 to 35.4), 13314 | 34.7 | -0.053 (-0.106 to 0.001), 13314 | -0.013 (-0.031 to 0.005), 40240 |
| 1h | E2 15m CHoCH market | beyond the retracement | t236 | Y1 to 3 | 26.8 (26.1 to 27.5), 26294 | 25.5 | +0.053 (0.022 to 0.087), 26294 | +0.074 (0.058 to 0.092), 73341 |
| 1h | E2 15m CHoCH market | beyond the retracement | t236 | Y4 | 28.1 (26.6 to 29.5), 15566 | 25.8 | +0.088 (0.027 to 0.152), 15566 | +0.101 (0.079 to 0.124), 42474 |
| 1h | E2 15m CHoCH market | beyond the retracement | t618 | Y1 to 3 | 23.5 (22.7 to 24.2), 26449 | 22.8 | +0.021 (-0.017 to 0.058), 26449 | +0.037 (0.021 to 0.054), 85092 |
| 1h | E2 15m CHoCH market | beyond the retracement | t618 | Y4 | 25.0 (23.5 to 26.5), 15971 | 23.2 | +0.083 (0.013 to 0.158), 15971 | +0.083 (0.061 to 0.105), 50530 |
| 1h | E2 5m CHoCH market | beyond 1 | t236 | Y1 to 3 | 37.1 (36.2 to 37.9), 25977 | 37.8 | -0.022 (-0.046 to 0.001), 25977 | +0.031 (0.020 to 0.043), 91451 |
| 1h | E2 5m CHoCH market | beyond 1 | t236 | Y4 | 38.6 (37.1 to 40.1), 15601 | 37.6 | +0.036 (-0.005 to 0.079), 15601 | +0.057 (0.043 to 0.071), 54605 |
| 1h | E2 5m CHoCH market | beyond 1 | t618 | Y1 to 3 | 31.7 (31.0 to 32.6), 34575 | 33.2 | -0.055 (-0.079 to -0.030), 34575 | +0.009 (-0.002 to 0.020), 127194 |
| 1h | E2 5m CHoCH market | beyond 1 | t618 | Y4 | 33.4 (32.0 to 34.8), 20691 | 33.1 | +0.006 (-0.041 to 0.054), 20691 | +0.031 (0.016 to 0.046), 76183 |
| 1h | E2 5m CHoCH market | beyond the retracement | t236 | Y1 to 3 | 24.5 (23.9 to 25.1), 32126 | 22.5 | +0.120 (0.087 to 0.153), 32126 | +0.137 (0.122 to 0.152), 115514 |
| 1h | E2 5m CHoCH market | beyond the retracement | t236 | Y4 | 25.9 (24.8 to 27.0), 19371 | 22.4 | +0.179 (0.125 to 0.235), 19371 | +0.170 (0.154 to 0.188), 69905 |
| 1h | E2 5m CHoCH market | beyond the retracement | t618 | Y1 to 3 | 21.2 (20.5 to 21.8), 27603 | 19.8 | +0.082 (0.045 to 0.121), 27603 | +0.117 (0.103 to 0.131), 116050 |
| 1h | E2 5m CHoCH market | beyond the retracement | t618 | Y4 | 23.3 (22.0 to 24.6), 16654 | 19.7 | +0.216 (0.144 to 0.289), 16654 | +0.143 (0.125 to 0.162), 70523 |
| 1h | E3 15m come back to its FVG | beyond 1 | t236 | Y1 to 3 | 34.9 (32.1 to 38.0), 1116 | 38.5 | -0.108 (-0.185 to -0.027), 1116 | -0.039 (-0.092 to 0.020), 2823 |
| 1h | E3 15m come back to its FVG | beyond 1 | t236 | Y4 | 31.9 (27.8 to 36.2), 680 | 38.2 | -0.170 (-0.285 to -0.055), 680 | -0.153 (-0.224 to -0.080), 1762 |
| 1h | E3 15m come back to its FVG | beyond 1 | t618 | Y1 to 3 | 31.3 (28.9 to 33.7), 1754 | 35.2 | -0.137 (-0.203 to -0.066), 1754 | -0.058 (-0.100 to -0.016), 5045 |
| 1h | E3 15m come back to its FVG | beyond 1 | t618 | Y4 | 29.7 (26.6 to 33.1), 1092 | 35.0 | -0.190 (-0.281 to -0.094), 1092 | -0.132 (-0.186 to -0.077), 3322 |
| 1h | E3 15m come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 24.5 (22.4 to 26.7), 1880 | 26.7 | -0.099 (-0.180 to -0.014), 1880 | -0.073 (-0.130 to -0.015), 4631 |
| 1h | E3 15m come back to its FVG | beyond the retracement | t236 | Y4 | 23.2 (20.4 to 26.2), 1198 | 26.4 | -0.158 (-0.265 to -0.049), 1198 | -0.093 (-0.166 to -0.024), 3001 |
| 1h | E3 15m come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 21.9 (20.1 to 23.8), 2107 | 23.9 | -0.081 (-0.166 to 0.008), 2107 | -0.089 (-0.139 to -0.039), 6297 |
| 1h | E3 15m come back to its FVG | beyond the retracement | t618 | Y4 | 20.7 (18.3 to 23.4), 1342 | 23.7 | -0.155 (-0.271 to -0.031), 1342 | -0.121 (-0.180 to -0.062), 4095 |
| 1h | E3 5m come back to its FVG | beyond 1 | t236 | Y1 to 3 | 34.6 (32.2 to 37.1), 1834 | 38.9 | -0.119 (-0.187 to -0.055), 1834 | -0.109 (-0.143 to -0.076), 6365 |
| 1h | E3 5m come back to its FVG | beyond 1 | t236 | Y4 | 33.2 (30.2 to 36.4), 1189 | 38.3 | -0.123 (-0.208 to -0.031), 1189 | -0.032 (-0.076 to 0.014), 4164 |
| 1h | E3 5m come back to its FVG | beyond 1 | t618 | Y1 to 3 | 30.1 (28.3 to 32.0), 2630 | 34.3 | -0.132 (-0.190 to -0.076), 2630 | -0.144 (-0.174 to -0.115), 9527 |
| 1h | E3 5m come back to its FVG | beyond 1 | t618 | Y4 | 30.4 (27.7 to 32.9), 1626 | 33.5 | -0.095 (-0.178 to -0.004), 1626 | -0.085 (-0.128 to -0.040), 6064 |
| 1h | E3 5m come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 20.3 (18.7 to 22.1), 2645 | 23.8 | -0.146 (-0.220 to -0.067), 2645 | -0.110 (-0.151 to -0.069), 8650 |
| 1h | E3 5m come back to its FVG | beyond the retracement | t236 | Y4 | 20.6 (18.4 to 22.9), 1577 | 22.8 | -0.101 (-0.205 to 0.011), 1577 | -0.081 (-0.133 to -0.026), 5572 |
| 1h | E3 5m come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 17.4 (15.9 to 19.1), 2557 | 20.7 | -0.149 (-0.230 to -0.066), 2557 | -0.152 (-0.190 to -0.111), 9718 |
| 1h | E3 5m come back to its FVG | beyond the retracement | t618 | Y4 | 18.9 (16.7 to 21.2), 1475 | 20.2 | -0.061 (-0.180 to 0.054), 1475 | -0.082 (-0.134 to -0.026), 6220 |
| 1h | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y1 to 3 | 42.4 (39.5 to 45.4), 1193 | 44.8 | -0.054 (-0.120 to 0.012), 1193 | -0.068 (-0.106 to -0.031), 4602 |
| 1h | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y4 | 36.9 (32.6 to 41.4), 792 | 44.5 | -0.174 (-0.269 to -0.072), 792 | -0.055 (-0.100 to -0.009), 2867 |
| 1h | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y1 to 3 | 33.0 (30.4 to 35.6), 1784 | 37.4 | -0.116 (-0.185 to -0.044), 1784 | -0.121 (-0.149 to -0.091), 8170 |
| 1h | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y4 | 29.6 (26.3 to 33.1), 1128 | 36.8 | -0.199 (-0.292 to -0.105), 1128 | -0.085 (-0.124 to -0.046), 5117 |
| 1h | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y1 to 3 | 47.1 (45.7 to 48.5), 5768 | 45.9 | +0.030 (-0.003 to 0.059), 5768 | +0.045 (0.027 to 0.062), 20829 |
| 1h | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y4 | 47.6 (45.4 to 49.9), 3548 | 46.1 | +0.038 (-0.005 to 0.085), 3548 | +0.075 (0.052 to 0.097), 12555 |
| 1h | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y1 to 3 | 39.2 (38.2 to 40.1), 18393 | 39.6 | -0.013 (-0.040 to 0.012), 18393 | +0.024 (0.012 to 0.035), 65361 |
| 1h | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y4 | 40.6 (38.9 to 42.2), 10967 | 39.5 | +0.026 (-0.017 to 0.070), 10967 | +0.036 (0.020 to 0.052), 39395 |
| 4h | B 15m retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 31.3 (29.5 to 33.2), 7316 | 34.0 | -0.072 (-0.126 to -0.017), 7316 | -0.020 (-0.059 to 0.023), 11447 |
| 4h | B 15m retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 33.7 (30.2 to 37.3), 4875 | 33.1 | +0.023 (-0.088 to 0.146), 4875 | +0.008 (-0.045 to 0.061), 7597 |
| 4h | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 34.1 (31.3 to 37.2), 2546 | 38.2 | -0.101 (-0.177 to -0.022), 2546 | -0.129 (-0.198 to -0.052), 3610 |
| 4h | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 36.7 (32.0 to 41.8), 1722 | 37.7 | -0.030 (-0.164 to 0.105), 1722 | -0.044 (-0.139 to 0.054), 2508 |
| 4h | E1 limit at 0.5 | beyond 1 | t236 | Y1 to 3 | 35.7 (34.1 to 37.4), 8805 | 40.6 | -0.119 (-0.162 to -0.076), 8805 | -0.197 (-0.214 to -0.181), 57939 |
| 4h | E1 limit at 0.5 | beyond 1 | t236 | Y4 | 37.5 (34.2 to 40.7), 5293 | 40.5 | -0.074 (-0.153 to 0.011), 5293 | -0.228 (-0.251 to -0.205), 34930 |
| 4h | E1 limit at 0.5 | beyond 1 | t618 | Y1 to 3 | 22.5 (21.0 to 24.2), 7677 | 31.0 | -0.273 (-0.324 to -0.222), 7677 | -0.244 (-0.264 to -0.224), 54665 |
| 4h | E1 limit at 0.5 | beyond 1 | t618 | Y4 | 24.6 (21.7 to 27.7), 4596 | 31.0 | -0.207 (-0.302 to -0.104), 4596 | -0.284 (-0.312 to -0.256), 32968 |
| 4h | E2 15m CHoCH market | beyond 1 | t236 | Y1 to 3 | 34.1 (31.8 to 36.1), 4810 | 37.5 | -0.111 (-0.166 to -0.056), 4810 | -0.010 (-0.041 to 0.020), 22523 |
| 4h | E2 15m CHoCH market | beyond 1 | t236 | Y4 | 35.7 (31.8 to 39.8), 2823 | 37.9 | -0.075 (-0.175 to 0.030), 2823 | -0.050 (-0.091 to -0.009), 13235 |
| 4h | E2 15m CHoCH market | beyond 1 | t618 | Y1 to 3 | 26.4 (24.5 to 28.4), 5683 | 32.5 | -0.230 (-0.286 to -0.175), 5683 | -0.062 (-0.091 to -0.033), 29059 |
| 4h | E2 15m CHoCH market | beyond 1 | t618 | Y4 | 28.2 (24.9 to 32.1), 3436 | 33.0 | -0.182 (-0.288 to -0.076), 3436 | -0.108 (-0.147 to -0.069), 17066 |
| 4h | E2 15m CHoCH market | beyond the retracement | t236 | Y1 to 3 | 20.6 (19.2 to 21.9), 7312 | 20.3 | +0.005 (-0.064 to 0.077), 7312 | +0.067 (0.031 to 0.103), 32367 |
| 4h | E2 15m CHoCH market | beyond the retracement | t236 | Y4 | 21.1 (19.1 to 23.2), 4595 | 20.8 | -0.025 (-0.122 to 0.082), 4595 | +0.057 (0.009 to 0.103), 19187 |
| 4h | E2 15m CHoCH market | beyond the retracement | t618 | Y1 to 3 | 16.4 (15.0 to 17.8), 5287 | 17.7 | -0.103 (-0.187 to -0.013), 5287 | +0.046 (0.005 to 0.086), 29384 |
| 4h | E2 15m CHoCH market | beyond the retracement | t618 | Y4 | 17.5 (15.2 to 19.8), 3386 | 18.1 | -0.065 (-0.196 to 0.072), 3386 | +0.035 (-0.017 to 0.089), 17753 |
| 4h | E2 1h CHoCH market | beyond 1 | t236 | Y1 to 3 | 30.2 (27.5 to 33.0), 2116 | 36.7 | -0.229 (-0.299 to -0.156), 2116 | -0.126 (-0.173 to -0.075), 6807 |
| 4h | E2 1h CHoCH market | beyond 1 | t236 | Y4 | 31.2 (26.9 to 36.2), 1211 | 36.6 | -0.204 (-0.316 to -0.079), 1211 | -0.116 (-0.182 to -0.049), 3608 |
| 4h | E2 1h CHoCH market | beyond 1 | t618 | Y1 to 3 | 27.0 (24.6 to 29.6), 2927 | 33.8 | -0.278 (-0.345 to -0.212), 2927 | -0.149 (-0.191 to -0.110), 10926 |
| 4h | E2 1h CHoCH market | beyond 1 | t618 | Y4 | 28.2 (24.0 to 32.5), 1660 | 33.8 | -0.244 (-0.350 to -0.124), 1660 | -0.113 (-0.169 to -0.056), 5952 |
| 4h | E2 1h CHoCH market | beyond the retracement | t236 | Y1 to 3 | 22.6 (20.9 to 24.3), 5616 | 25.0 | -0.167 (-0.234 to -0.100), 5616 | -0.087 (-0.131 to -0.039), 16349 |
| 4h | E2 1h CHoCH market | beyond the retracement | t236 | Y4 | 23.7 (21.1 to 26.5), 3253 | 25.5 | -0.160 (-0.257 to -0.050), 3253 | -0.045 (-0.106 to 0.017), 8807 |
| 4h | E2 1h CHoCH market | beyond the retracement | t618 | Y1 to 3 | 18.9 (17.2 to 20.6), 5211 | 22.3 | -0.252 (-0.321 to -0.182), 5211 | -0.143 (-0.185 to -0.100), 18493 |
| 4h | E2 1h CHoCH market | beyond the retracement | t618 | Y4 | 20.2 (17.6 to 22.9), 3109 | 23.0 | -0.209 (-0.321 to -0.094), 3109 | -0.061 (-0.119 to -0.001), 10084 |
| 4h | E3 15m come back to its FVG | beyond 1 | t236 | Y1 to 3 | 32.7 (27.2 to 38.3), 330 | 37.5 | -0.135 (-0.279 to 0.028), 330 | -0.049 (-0.141 to 0.056), 1617 |
| 4h | E3 15m come back to its FVG | beyond 1 | t236 | Y4 | 29.0 (22.5 to 35.8), 238 | 38.3 | -0.231 (-0.400 to -0.045), 238 | -0.026 (-0.152 to 0.096), 1057 |
| 4h | E3 15m come back to its FVG | beyond 1 | t618 | Y1 to 3 | 29.2 (24.4 to 34.3), 401 | 32.5 | -0.128 (-0.282 to 0.026), 401 | -0.049 (-0.147 to 0.050), 2104 |
| 4h | E3 15m come back to its FVG | beyond 1 | t618 | Y4 | 24.6 (18.8 to 30.6), 293 | 33.3 | -0.312 (-0.480 to -0.141), 293 | -0.109 (-0.227 to 0.014), 1342 |
| 4h | E3 15m come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 18.5 (15.1 to 22.3), 550 | 21.0 | -0.161 (-0.341 to 0.031), 550 | -0.017 (-0.138 to 0.104), 2317 |
| 4h | E3 15m come back to its FVG | beyond the retracement | t236 | Y4 | 16.4 (12.3 to 20.8), 391 | 21.3 | -0.309 (-0.478 to -0.120), 391 | -0.125 (-0.260 to 0.009), 1459 |
| 4h | E3 15m come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 16.4 (12.4 to 20.3), 420 | 17.6 | -0.064 (-0.303 to 0.183), 420 | +0.017 (-0.112 to 0.153), 2230 |
| 4h | E3 15m come back to its FVG | beyond the retracement | t618 | Y4 | 13.5 (9.8 to 17.5), 312 | 18.6 | -0.297 (-0.503 to -0.062), 312 | -0.156 (-0.313 to 0.012), 1378 |
| 4h | E3 1h come back to its FVG | beyond 1 | t236 | Y1 to 3 | 30.5 (22.0 to 39.8), 131 | 36.1 | -0.225 (-0.440 to 0.019), 131 | -0.090 (-0.327 to 0.177), 365 |
| 4h | E3 1h come back to its FVG | beyond 1 | t236 | Y4 | 34.0 (23.4 to 46.2), 94 | 37.1 | -0.173 (-0.432 to 0.120), 94 | +0.194 (-0.097 to 0.506), 207 |
| 4h | E3 1h come back to its FVG | beyond 1 | t618 | Y1 to 3 | 31.6 (24.5 to 39.4), 196 | 33.9 | -0.141 (-0.343 to 0.071), 196 | -0.172 (-0.358 to 0.024), 622 |
| 4h | E3 1h come back to its FVG | beyond 1 | t618 | Y4 | 31.8 (23.0 to 41.1), 129 | 33.6 | -0.128 (-0.380 to 0.164), 129 | +0.124 (-0.124 to 0.389), 378 |
| 4h | E3 1h come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 24.8 (19.8 to 29.8), 298 | 25.1 | -0.019 (-0.238 to 0.216), 298 | -0.001 (-0.229 to 0.242), 780 |
| 4h | E3 1h come back to its FVG | beyond the retracement | t236 | Y4 | 24.8 (18.4 to 32.0), 202 | 25.3 | -0.142 (-0.379 to 0.127), 202 | +0.141 (-0.152 to 0.451), 428 |
| 4h | E3 1h come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 20.0 (14.9 to 24.7), 280 | 21.8 | -0.126 (-0.376 to 0.129), 280 | -0.205 (-0.391 to 0.007), 928 |
| 4h | E3 1h come back to its FVG | beyond the retracement | t618 | Y4 | 20.2 (14.3 to 26.4), 208 | 23.9 | -0.177 (-0.414 to 0.104), 208 | +0.163 (-0.149 to 0.516), 546 |
| 4h | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y1 to 3 | 46.2 (38.7 to 54.2), 171 | 44.7 | +0.035 (-0.132 to 0.203), 171 | -0.012 (-0.126 to 0.100), 824 |
| 4h | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y4 | 48.7 (38.7 to 58.9), 113 | 44.9 | +0.077 (-0.144 to 0.301), 113 | -0.089 (-0.216 to 0.029), 531 |
| 4h | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y1 to 3 | 31.2 (24.3 to 38.2), 186 | 36.2 | -0.141 (-0.328 to 0.056), 186 | -0.080 (-0.192 to 0.044), 1100 |
| 4h | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y4 | 29.1 (19.8 to 39.5), 127 | 36.7 | -0.211 (-0.463 to 0.049), 127 | -0.211 (-0.338 to -0.079), 709 |
| 4h | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y1 to 3 | 47.6 (44.1 to 51.0), 999 | 47.5 | -0.002 (-0.075 to 0.071), 999 | +0.024 (-0.021 to 0.071), 4341 |
| 4h | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y4 | 49.1 (43.9 to 54.5), 633 | 47.8 | +0.028 (-0.083 to 0.141), 633 | +0.015 (-0.043 to 0.074), 2667 |
| 4h | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y1 to 3 | 35.4 (33.0 to 38.0), 2960 | 39.3 | -0.106 (-0.168 to -0.046), 2960 | -0.016 (-0.045 to 0.016), 14179 |
| 4h | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y4 | 36.5 (32.3 to 40.9), 1826 | 39.2 | -0.073 (-0.176 to 0.043), 1826 | -0.026 (-0.067 to 0.016), 8477 |
| 1d | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 24.7 (20.6 to 29.1), 1047 | 33.1 | -0.266 (-0.399 to -0.123), 1047 | -0.300 (-0.415 to -0.171), 1719 |
| 1d | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 21.7 (15.3 to 29.0), 742 | 32.9 | -0.369 (-0.552 to -0.137), 742 | -0.172 (-0.295 to -0.040), 1256 |
| 1d | B 4h retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 25.6 (19.5 to 32.3), 266 | 39.4 | -0.393 (-0.544 to -0.230), 266 | -0.466 (-0.685 to -0.232), 359 |
| 1d | B 4h retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 31.6 (20.1 to 43.2), 174 | 38.8 | -0.249 (-0.499 to 0.003), 174 | -0.138 (-0.358 to 0.133), 266 |
| 1d | E1 limit at 0.5 | beyond 1 | t236 | Y1 to 3 | 26.1 (20.3 to 32.5), 417 | 40.5 | -0.355 (-0.498 to -0.198), 417 | -0.465 (-0.520 to -0.413), 5795 |
| 1d | E1 limit at 0.5 | beyond 1 | t236 | Y4 | 20.2 (13.5 to 29.6), 282 | 40.5 | -0.501 (-0.682 to -0.271), 282 | -0.519 (-0.586 to -0.449), 3779 |
| 1d | E1 limit at 0.5 | beyond 1 | t618 | Y1 to 3 | 9.9 (6.3 to 14.0), 344 | 31.0 | -0.681 (-0.798 to -0.544), 344 | -0.653 (-0.708 to -0.598), 5168 |
| 1d | E1 limit at 0.5 | beyond 1 | t618 | Y4 | 7.4 (3.1 to 14.3), 244 | 30.9 | -0.762 (-0.908 to -0.541), 244 | -0.675 (-0.744 to -0.603), 3418 |
| 1d | E2 1h CHoCH market | beyond 1 | t236 | Y1 to 3 | 21.9 (15.8 to 29.1), 260 | 35.4 | -0.487 (-0.640 to -0.327), 260 | -0.374 (-0.473 to -0.268), 2065 |
| 1d | E2 1h CHoCH market | beyond 1 | t236 | Y4 | 13.6 (7.2 to 22.1), 184 | 35.7 | -0.637 (-0.831 to -0.385), 184 | -0.395 (-0.510 to -0.266), 1341 |
| 1d | E2 1h CHoCH market | beyond 1 | t618 | Y1 to 3 | 13.1 (8.4 to 18.4), 274 | 29.7 | -0.659 (-0.781 to -0.510), 274 | -0.457 (-0.559 to -0.357), 2375 |
| 1d | E2 1h CHoCH market | beyond 1 | t618 | Y4 | 7.3 (3.5 to 13.3), 193 | 29.5 | -0.767 (-0.907 to -0.581), 193 | -0.481 (-0.601 to -0.357), 1530 |
| 1d | E2 1h CHoCH market | beyond the retracement | t236 | Y1 to 3 | 10.3 (8.0 to 13.0), 902 | 17.5 | -0.464 (-0.596 to -0.316), 902 | -0.335 (-0.427 to -0.240), 4842 |
| 1d | E2 1h CHoCH market | beyond the retracement | t236 | Y4 | 8.7 (5.5 to 12.5), 574 | 17.3 | -0.575 (-0.736 to -0.395), 574 | -0.288 (-0.405 to -0.158), 3079 |
| 1d | E2 1h CHoCH market | beyond the retracement | t618 | Y1 to 3 | 4.7 (3.0 to 6.8), 510 | 15.2 | -0.748 (-0.852 to -0.632), 510 | -0.457 (-0.573 to -0.336), 3710 |
| 1d | E2 1h CHoCH market | beyond the retracement | t618 | Y4 | 6.5 (3.1 to 10.9), 336 | 15.0 | -0.682 (-0.840 to -0.494), 336 | -0.406 (-0.541 to -0.262), 2361 |
| 1d | E2 4h CHoCH market | beyond 1 | t236 | Y1 to 3 | 21.2 (12.3 to 31.6), 85 | 38.3 | -0.529 (-0.731 to -0.307), 85 | -0.359 (-0.531 to -0.189), 620 |
| 1d | E2 4h CHoCH market | beyond 1 | t236 | Y4 | 30.5 (14.1 to 47.3), 59 | 36.6 | -0.241 (-0.630 to 0.197), 59 | -0.511 (-0.738 to -0.277), 311 |
| 1d | E2 4h CHoCH market | beyond 1 | t618 | Y1 to 3 | 21.0 (12.6 to 30.3), 105 | 33.0 | -0.489 (-0.692 to -0.261), 105 | -0.422 (-0.583 to -0.256), 790 |
| 1d | E2 4h CHoCH market | beyond 1 | t618 | Y4 | 26.6 (8.3 to 45.7), 64 | 32.3 | -0.338 (-0.801 to 0.165), 64 | -0.606 (-0.766 to -0.434), 415 |
| 1d | E2 4h CHoCH market | beyond the retracement | t236 | Y1 to 3 | 15.1 (11.7 to 18.9), 517 | 23.3 | -0.486 (-0.615 to -0.349), 517 | -0.375 (-0.491 to -0.258), 2091 |
| 1d | E2 4h CHoCH market | beyond the retracement | t236 | Y4 | 14.7 (8.5 to 22.1), 320 | 23.4 | -0.486 (-0.718 to -0.204), 320 | -0.509 (-0.642 to -0.374), 1158 |
| 1d | E2 4h CHoCH market | beyond the retracement | t618 | Y1 to 3 | 11.2 (7.8 to 14.9), 429 | 19.4 | -0.590 (-0.732 to -0.431), 429 | -0.457 (-0.572 to -0.327), 2028 |
| 1d | E2 4h CHoCH market | beyond the retracement | t618 | Y4 | 10.7 (5.4 to 17.9), 289 | 20.4 | -0.572 (-0.831 to -0.212), 289 | -0.604 (-0.708 to -0.496), 1197 |
| 1d | E3 1h come back to its FVG | beyond 1 | t236 | Y1 to 3 | 10.5 (0.0 to 27.8), 19 | 34.4 | -0.777 (-1.000 to -0.416), 19 | -0.284 (-0.766 to 0.308), 134 |
| 1d | E3 1h come back to its FVG | beyond 1 | t236 | Y4 | 14.3 (0.0 to 38.5), 14 | 34.2 | -0.683 (-1.000 to -0.153), 14 | -0.196 (-0.692 to 0.287), 89 |
| 1d | E3 1h come back to its FVG | beyond 1 | t618 | Y1 to 3 | 13.6 (0.0 to 31.6), 22 | 28.3 | -0.656 (-1.000 to -0.221), 22 | -0.517 (-0.846 to -0.106), 144 |
| 1d | E3 1h come back to its FVG | beyond 1 | t618 | Y4 | 0.0 (0.0 to 0.0), 13 | 25.9 | -1.000 (-1.000 to -1.000), 13 | -0.174 (-0.672 to 0.358), 89 |
| 1d | E3 1h come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 8.0 (1.9 to 16.7), 50 | 15.9 | -0.560 (-0.937 to -0.009), 50 | -0.235 (-0.599 to 0.198), 256 |
| 1d | E3 1h come back to its FVG | beyond the retracement | t236 | Y4 | 6.5 (0.0 to 17.2), 31 | 15.8 | -0.597 (-1.000 to 0.162), 31 | -0.092 (-0.702 to 0.634), 172 |
| 1d | E3 1h come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 10.0 (0.0 to 21.4), 30 | 14.5 | -0.481 (-1.000 to 0.262), 30 | -0.361 (-0.775 to 0.152), 204 |
| 1d | E3 1h come back to its FVG | beyond the retracement | t618 | Y4 | 0.0 (0.0 to 0.0), 17 | 12.4 | -1.000 (-1.000 to -1.000), 17 | -0.094 (-0.707 to 0.586), 114 |
| 1d | E3 4h come back to its FVG | beyond 1 | t236 | Y1 to 3 | - | - | - | -0.537 (-1.000 to 0.328), 22 |
| 1d | E3 4h come back to its FVG | beyond 1 | t236 | Y4 | - | - | - | -0.398 (-1.000 to 1.408), 12 |
| 1d | E3 4h come back to its FVG | beyond 1 | t618 | Y1 to 3 | - | - | - | -0.487 (-1.000 to 0.481), 26 |
| 1d | E3 4h come back to its FVG | beyond 1 | t618 | Y4 | - | - | - | -0.444 (-1.000 to 1.026), 17 |
| 1d | E3 4h come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 5 | 27.3 | -1.000 (-1.000 to -1.000), 5 | -0.369 (-1.000 to 0.349), 31 |
| 1d | E3 4h come back to its FVG | beyond the retracement | t236 | Y4 | 0.0 (0.0 to 0.0), 10 | 24.2 | -1.000 (-1.000 to -1.000), 10 | -0.467 (-1.000 to 0.777), 20 |
| 1d | E3 4h come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 7 | 22.6 | -1.000 (-1.000 to -1.000), 7 | -0.556 (-1.000 to 0.291), 31 |
| 1d | E3 4h come back to its FVG | beyond the retracement | t618 | Y4 | 0.0 (0.0 to 0.0), 8 | 19.5 | -1.000 (-1.000 to -1.000), 8 | -0.455 (-1.000 to 0.919), 27 |
| 1d | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 44.8 | -1.000 (-1.000 to -1.000), 1 | -0.226 (-1.000 to 0.644), 28 |
| 1d | E4 limit at the FVG on the 0.5 | beyond 1 | t236 | Y4 | 20.0 (0.0 to 100.0), 5 | 44.4 | -0.590 (-1.000 to 1.049), 5 | -0.137 (-0.870 to 0.964), 15 |
| 1d | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 3 | 39.4 | -1.000 (-1.000 to -1.000), 3 | -0.180 (-1.000 to 0.781), 35 |
| 1d | E4 limit at the FVG on the 0.5 | beyond 1 | t618 | Y4 | 0.0 (0.0 to 0.0), 5 | 34.9 | -1.000 (-1.000 to -1.000), 5 | -1.000 (-1.000 to -1.000), 13 |
| 1d | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y1 to 3 | 53.3 (37.5 to 70.0), 45 | 48.7 | +0.093 (-0.247 to 0.428), 45 | +0.049 (-0.181 to 0.264), 315 |
| 1d | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y4 | 41.9 (23.3 to 59.4), 31 | 48.1 | -0.139 (-0.552 to 0.219), 31 | -0.129 (-0.393 to 0.116), 267 |
| 1d | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y1 to 3 | 27.4 (18.7 to 37.4), 113 | 38.9 | -0.298 (-0.522 to -0.047), 113 | -0.155 (-0.312 to 0.006), 892 |
| 1d | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y4 | 20.0 (8.1 to 34.7), 75 | 38.9 | -0.502 (-0.800 to -0.148), 75 | -0.276 (-0.443 to -0.077), 604 |
| 1w | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 14.1 (3.7 to 27.4), 71 | 26.5 | -0.412 (-0.868 to 0.292), 71 | -0.509 (-0.878 to 0.075), 192 |
| 1w | B 1h retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 11.3 (0.0 to 32.0), 53 | 25.5 | -0.548 (-1.000 to 0.207), 53 | -0.096 (-0.646 to 0.611), 134 |
| 1w | B 4h retracement 0 to 0.5 | beyond 0 | 0.5 | Y1 to 3 | 25.0 (4.0 to 46.4), 32 | 33.9 | -0.347 (-0.910 to 0.244), 32 | -0.594 (-0.883 to -0.177), 110 |
| 1w | B 4h retracement 0 to 0.5 | beyond 0 | 0.5 | Y4 | 16.7 (0.0 to 43.5), 24 | 34.3 | -0.610 (-1.000 to 0.028), 24 | -0.446 (-0.978 to 0.238), 79 |
| 1w | E1 limit at 0.5 | beyond 1 | t236 | Y1 to 3 | 14.3 (0.0 to 42.9), 7 | 40.5 | -0.647 (-1.000 to 0.059), 7 | -0.762 (-0.904 to -0.580), 249 |
| 1w | E1 limit at 0.5 | beyond 1 | t236 | Y4 | 0.0 (0.0 to 0.0), 4 | 40.5 | -1.000 (-1.000 to -1.000), 4 | -0.773 (-0.982 to -0.477), 218 |
| 1w | E1 limit at 0.5 | beyond 1 | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 6 | 30.9 | -1.000 (-1.000 to -1.000), 6 | -0.930 (-1.000 to -0.787), 230 |
| 1w | E1 limit at 0.5 | beyond 1 | t618 | Y4 | 0.0 (0.0 to 0.0), 4 | 30.9 | -1.000 (-1.000 to -1.000), 4 | -1.000 (-1.000 to -1.000), 198 |
| 1w | E2 1h CHoCH market | beyond 1 | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 2 | 19.1 | -1.000 (-1.000 to -1.000), 2 | -0.778 (-0.963 to -0.547), 121 |
| 1w | E2 1h CHoCH market | beyond 1 | t236 | Y4 | - | - | - | -0.348 (-0.852 to 0.281), 104 |
| 1w | E2 1h CHoCH market | beyond 1 | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 3 | 23.5 | -1.000 (-1.000 to -1.000), 3 | -0.862 (-0.982 to -0.666), 119 |
| 1w | E2 1h CHoCH market | beyond 1 | t618 | Y4 | - | - | - | -0.919 (-1.000 to -0.706), 81 |
| 1w | E2 1h CHoCH market | beyond the retracement | t236 | Y1 to 3 | 5.1 (0.0 to 10.9), 39 | 14.2 | -0.809 (-1.000 to -0.550), 39 | -0.709 (-0.892 to -0.458), 339 |
| 1w | E2 1h CHoCH market | beyond the retracement | t236 | Y4 | 0.0 (0.0 to 0.0), 13 | 14.1 | -1.000 (-1.000 to -1.000), 13 | -0.423 (-0.904 to 0.099), 217 |
| 1w | E2 1h CHoCH market | beyond the retracement | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 13 | 14.2 | -1.000 (-1.000 to -1.000), 13 | -0.815 (-0.983 to -0.551), 143 |
| 1w | E2 1h CHoCH market | beyond the retracement | t618 | Y4 | 0.0 (0.0 to 0.0), 5 | 12.2 | -1.000 (-1.000 to -1.000), 5 | -0.855 (-1.000 to -0.462), 99 |
| 1w | E2 4h CHoCH market | beyond 1 | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 29.2 | -1.000 (-1.000 to -1.000), 1 | -0.703 (-1.000 to -0.149), 35 |
| 1w | E2 4h CHoCH market | beyond 1 | t236 | Y4 | 0.0 (0.0 to 0.0), 1 | 34.6 | -1.000 (-1.000 to -1.000), 1 | -0.120 (-1.000 to 0.736), 51 |
| 1w | E2 4h CHoCH market | beyond 1 | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 22.3 | -1.000 (-1.000 to -1.000), 1 | -0.788 (-1.000 to -0.367), 46 |
| 1w | E2 4h CHoCH market | beyond 1 | t618 | Y4 | 50.0 (0.0 to 100.0), 2 | 33.7 | +0.221 (-1.000 to 1.443), 2 | -1.000 (-1.000 to -1.000), 42 |
| 1w | E2 4h CHoCH market | beyond the retracement | t236 | Y1 to 3 | 1.8 (0.0 to 6.1), 56 | 15.3 | -0.937 (-1.000 to -0.783), 56 | -0.749 (-0.933 to -0.484), 336 |
| 1w | E2 4h CHoCH market | beyond the retracement | t236 | Y4 | 3.1 (0.0 to 12.5), 32 | 17.5 | -0.805 (-1.000 to -0.220), 32 | -0.679 (-0.982 to -0.136), 234 |
| 1w | E2 4h CHoCH market | beyond the retracement | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 27 | 13.7 | -1.000 (-1.000 to -1.000), 27 | -0.860 (-0.978 to -0.692), 257 |
| 1w | E2 4h CHoCH market | beyond the retracement | t618 | Y4 | 4.3 (0.0 to 17.6), 23 | 13.1 | -0.577 (-1.000 to 0.716), 23 | -1.000 (-1.000 to -1.000), 160 |
| 1w | E3 1h come back to its FVG | beyond 1 | t236 | Y1 to 3 | - | - | - | -1.000 (-1.000 to -1.000), 9 |
| 1w | E3 1h come back to its FVG | beyond 1 | t236 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 8 |
| 1w | E3 1h come back to its FVG | beyond 1 | t618 | Y1 to 3 | - | - | - | -1.000 (-1.000 to -1.000), 9 |
| 1w | E3 1h come back to its FVG | beyond 1 | t618 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 8 |
| 1w | E3 1h come back to its FVG | beyond the retracement | t236 | Y1 to 3 | - | - | - | -1.000 (-1.000 to -1.000), 22 |
| 1w | E3 1h come back to its FVG | beyond the retracement | t236 | Y4 | 0.0 (0.0 to 0.0), 1 | 9.4 | -1.000 (-1.000 to -1.000), 1 | -1.000 (-1.000 to -1.000), 8 |
| 1w | E3 1h come back to its FVG | beyond the retracement | t618 | Y1 to 3 | - | - | - | -1.000 (-1.000 to -1.000), 10 |
| 1w | E3 1h come back to its FVG | beyond the retracement | t618 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 3 |
| 1w | E3 4h come back to its FVG | beyond 1 | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 26.6 | -1.000 (-1.000 to -1.000), 1 | - |
| 1w | E3 4h come back to its FVG | beyond 1 | t236 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 4 |
| 1w | E3 4h come back to its FVG | beyond 1 | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 20.3 | -1.000 (-1.000 to -1.000), 1 | - |
| 1w | E3 4h come back to its FVG | beyond 1 | t618 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 4 |
| 1w | E3 4h come back to its FVG | beyond the retracement | t236 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 13.2 | -1.000 (-1.000 to -1.000), 1 | -1.000 (-1.000 to -1.000), 4 |
| 1w | E3 4h come back to its FVG | beyond the retracement | t236 | Y4 | 0.0 (0.0 to 0.0), 1 | 16.7 | -1.000 (-1.000 to -1.000), 1 | -1.000 (-1.000 to -1.000), 4 |
| 1w | E3 4h come back to its FVG | beyond the retracement | t618 | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 9.7 | -1.000 (-1.000 to -1.000), 1 | -1.000 (-1.000 to -1.000), 4 |
| 1w | E3 4h come back to its FVG | beyond the retracement | t618 | Y4 | 0.0 (0.0 to 0.0), 1 | 11.2 | -1.000 (-1.000 to -1.000), 1 | -1.000 (-1.000 to -1.000), 4 |
| 1w | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y1 to 3 | - | - | - | -0.665 (-1.000 to 1.011), 6 |
| 1w | E6 the 0.382 before the 0.618 | beyond 1 | t236 | Y4 | - | - | - | +1.020 (1.006 to 1.023), 6 |
| 1w | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y1 to 3 | 100.0 (100.0 to 100.0), 1 | 38.2 | +1.615 (1.615 to 1.615), 1 | -0.346 (-1.000 to 0.846), 16 |
| 1w | E6 the 0.382 before the 0.618 | beyond 1 | t618 | Y4 | - | - | - | -1.000 (-1.000 to -1.000), 7 |

## The atlas's hypotheses on E1 (the limit at the 0.5, the stop beyond the 1, target -0.236)

| Timeframe | Split | Value | Years | Win rate | Chance | R a trade |
|---|---|---|---|---|---|---|
| 1h | H2 the fill's killzone | London | Y1 to 3 | 37.1 (35.2 to 39.0), 6016 | 40.7 | -0.089 (-0.133 to -0.040), 6016 |
| 1h | H2 the fill's killzone | London | Y4 | 38.8 (35.1 to 42.5), 3178 | 40.6 | -0.044 (-0.132 to 0.052), 3178 |
| 1h | H2 the fill's killzone | NY AM | Y1 to 3 | 36.1 (33.4 to 38.8), 2699 | 40.7 | -0.114 (-0.180 to -0.047), 2699 |
| 1h | H2 the fill's killzone | NY AM | Y4 | 34.9 (30.2 to 39.7), 1764 | 40.6 | -0.142 (-0.251 to -0.024), 1764 |
| 1h | H2 the fill's killzone | NY PM | Y1 to 3 | 38.3 (36.5 to 40.1), 5565 | 40.7 | -0.059 (-0.106 to -0.013), 5565 |
| 1h | H2 the fill's killzone | NY PM | Y4 | 37.2 (33.6 to 40.9), 3156 | 40.6 | -0.084 (-0.174 to 0.006), 3156 |
| 1h | H2 the fill's killzone | none | Y1 to 3 | 37.0 (36.3 to 37.7), 40026 | 40.7 | -0.091 (-0.107 to -0.075), 40026 |
| 1h | H2 the fill's killzone | none | Y4 | 38.1 (36.8 to 39.5), 24120 | 40.6 | -0.061 (-0.094 to -0.029), 24120 |
| 1h | H3 the daily and 4H bias at the fill | both against | Y1 to 3 | 37.6 (36.4 to 39.0), 16311 | 40.7 | -0.075 (-0.107 to -0.044), 16311 |
| 1h | H3 the daily and 4H bias at the fill | both against | Y4 | 38.0 (35.7 to 40.4), 10004 | 40.6 | -0.063 (-0.120 to -0.008), 10004 |
| 1h | H3 the daily and 4H bias at the fill | both with | Y1 to 3 | 36.3 (35.0 to 37.7), 16033 | 40.7 | -0.107 (-0.139 to -0.075), 16033 |
| 1h | H3 the daily and 4H bias at the fill | both with | Y4 | 38.0 (35.7 to 40.4), 9634 | 40.6 | -0.063 (-0.124 to -0.006), 9634 |
| 1h | H3 the daily and 4H bias at the fill | mixed | Y1 to 3 | 37.2 (36.4 to 38.0), 21962 | 40.7 | -0.086 (-0.105 to -0.066), 21962 |
| 1h | H3 the daily and 4H bias at the fill | mixed | Y4 | 37.7 (36.3 to 39.1), 12580 | 40.6 | -0.071 (-0.104 to -0.037), 12580 |
| 1h | H3b both with, the fill outside a killzone | no | Y1 to 3 | 37.4 (36.7 to 38.1), 42461 | 40.7 | -0.082 (-0.100 to -0.064), 42461 |
| 1h | H3b both with, the fill outside a killzone | no | Y4 | 37.8 (36.5 to 39.2), 24918 | 40.6 | -0.069 (-0.102 to -0.035), 24918 |
| 1h | H3b both with, the fill outside a killzone | yes | Y1 to 3 | 36.1 (34.6 to 37.5), 11845 | 40.7 | -0.114 (-0.149 to -0.076), 11845 |
| 1h | H3b both with, the fill outside a killzone | yes | Y4 | 38.3 (35.6 to 40.9), 7300 | 40.6 | -0.057 (-0.122 to 0.007), 7300 |
| 1h | H6 the sweep at the 1 | no sweep | Y1 to 3 | 36.9 (36.0 to 37.8), 22885 | 40.8 | -0.094 (-0.115 to -0.072), 22885 |
| 1h | H6 the sweep at the 1 | no sweep | Y4 | 38.0 (36.3 to 39.6), 13035 | 40.6 | -0.064 (-0.103 to -0.026), 13035 |
| 1h | H6 the sweep at the 1 | swept | Y1 to 3 | 37.2 (36.5 to 37.9), 31421 | 40.7 | -0.085 (-0.104 to -0.067), 31421 |
| 1h | H6 the sweep at the 1 | swept | Y4 | 37.8 (36.5 to 39.3), 19183 | 40.6 | -0.067 (-0.099 to -0.034), 19183 |
| 1h | H6 the FVG at the 0.5 | FVG at 0.5 | Y1 to 3 | 37.3 (34.8 to 39.8), 1967 | 40.7 | -0.083 (-0.141 to -0.026), 1967 |
| 1h | H6 the FVG at the 0.5 | FVG at 0.5 | Y4 | 34.5 (31.4 to 38.0), 1292 | 40.6 | -0.149 (-0.231 to -0.068), 1292 |
| 1h | H6 the FVG at the 0.5 | none | Y1 to 3 | 37.1 (36.5 to 37.7), 52339 | 40.7 | -0.089 (-0.104 to -0.074), 52339 |
| 1h | H6 the FVG at the 0.5 | none | Y4 | 38.0 (36.9 to 39.2), 30926 | 40.6 | -0.063 (-0.090 to -0.034), 30926 |
| 1h | H6 the EMA at the fill | against | Y1 to 3 | 36.6 (34.9 to 38.4), 6060 | 40.7 | -0.101 (-0.141 to -0.059), 6060 |
| 1h | H6 the EMA at the fill | against | Y4 | 35.9 (33.2 to 38.7), 3404 | 40.6 | -0.115 (-0.186 to -0.051), 3404 |
| 1h | H6 the EMA at the fill | flat | Y1 to 3 | 36.6 (35.7 to 37.4), 22815 | 40.7 | -0.101 (-0.123 to -0.080), 22815 |
| 1h | H6 the EMA at the fill | flat | Y4 | 36.9 (35.3 to 38.5), 14234 | 40.6 | -0.092 (-0.132 to -0.051), 14234 |
| 1h | H6 the EMA at the fill | with | Y1 to 3 | 37.6 (36.7 to 38.6), 25431 | 40.7 | -0.075 (-0.099 to -0.050), 25431 |
| 1h | H6 the EMA at the fill | with | Y4 | 39.4 (37.7 to 41.1), 14580 | 40.6 | -0.029 (-0.074 to 0.012), 14580 |
| 4h | H2 the fill's killzone | London | Y1 to 3 | 35.8 (31.5 to 40.6), 946 | 40.6 | -0.117 (-0.230 to -0.009), 946 |
| 4h | H2 the fill's killzone | London | Y4 | 37.1 (29.1 to 46.0), 564 | 40.5 | -0.086 (-0.283 to 0.127), 564 |
| 4h | H2 the fill's killzone | NY AM | Y1 to 3 | 36.3 (30.7 to 41.9), 413 | 40.6 | -0.105 (-0.241 to 0.026), 413 |
| 4h | H2 the fill's killzone | NY AM | Y4 | 32.9 (24.4 to 42.1), 216 | 40.5 | -0.189 (-0.403 to 0.034), 216 |
| 4h | H2 the fill's killzone | NY PM | Y1 to 3 | 37.1 (32.4 to 42.1), 682 | 40.6 | -0.086 (-0.197 to 0.041), 682 |
| 4h | H2 the fill's killzone | NY PM | Y4 | 43.1 (34.5 to 51.4), 427 | 40.5 | +0.063 (-0.148 to 0.271), 427 |
| 4h | H2 the fill's killzone | none | Y1 to 3 | 35.5 (33.6 to 37.4), 6764 | 40.6 | -0.124 (-0.173 to -0.079), 6764 |
| 4h | H2 the fill's killzone | none | Y4 | 37.2 (33.6 to 41.1), 4086 | 40.5 | -0.081 (-0.164 to 0.006), 4086 |
| 4h | H3 the daily and 4H bias at the fill | both against | Y1 to 3 | 36.4 (33.6 to 39.1), 2745 | 40.6 | -0.103 (-0.172 to -0.027), 2745 |
| 4h | H3 the daily and 4H bias at the fill | both against | Y4 | 38.3 (33.7 to 43.0), 1689 | 40.5 | -0.055 (-0.165 to 0.057), 1689 |
| 4h | H3 the daily and 4H bias at the fill | both with | Y1 to 3 | 34.9 (32.2 to 37.8), 2412 | 40.6 | -0.140 (-0.214 to -0.067), 2412 |
| 4h | H3 the daily and 4H bias at the fill | both with | Y4 | 33.9 (29.3 to 39.3), 1541 | 40.5 | -0.163 (-0.284 to -0.028), 1541 |
| 4h | H3 the daily and 4H bias at the fill | mixed | Y1 to 3 | 35.8 (33.6 to 37.9), 3648 | 40.6 | -0.118 (-0.169 to -0.064), 3648 |
| 4h | H3 the daily and 4H bias at the fill | mixed | Y4 | 39.6 (35.4 to 43.6), 2063 | 40.5 | -0.024 (-0.128 to 0.083), 2063 |
| 4h | H3b both with, the fill outside a killzone | no | Y1 to 3 | 36.3 (34.5 to 38.2), 6933 | 40.6 | -0.105 (-0.153 to -0.056), 6933 |
| 4h | H3b both with, the fill outside a killzone | no | Y4 | 38.9 (35.6 to 42.3), 4077 | 40.5 | -0.041 (-0.129 to 0.042), 4077 |
| 4h | H3b both with, the fill outside a killzone | yes | Y1 to 3 | 33.5 (30.6 to 36.7), 1872 | 40.6 | -0.173 (-0.250 to -0.091), 1872 |
| 4h | H3b both with, the fill outside a killzone | yes | Y4 | 33.0 (27.9 to 38.3), 1216 | 40.5 | -0.186 (-0.314 to -0.053), 1216 |
| 4h | H6 the sweep at the 1 | no sweep | Y1 to 3 | 39.4 (32.6 to 46.8), 188 | 40.7 | -0.033 (-0.204 to 0.140), 188 |
| 4h | H6 the sweep at the 1 | no sweep | Y4 | 40.2 (30.8 to 50.0), 122 | 40.5 | -0.009 (-0.254 to 0.223), 122 |
| 4h | H6 the sweep at the 1 | swept | Y1 to 3 | 35.7 (33.9 to 37.5), 8617 | 40.6 | -0.121 (-0.166 to -0.078), 8617 |
| 4h | H6 the sweep at the 1 | swept | Y4 | 37.5 (34.4 to 40.9), 5171 | 40.5 | -0.076 (-0.158 to 0.006), 5171 |
| 4h | H6 the FVG at the 0.5 | FVG at 0.5 | Y1 to 3 | 42.9 (36.0 to 49.8), 240 | 40.6 | +0.058 (-0.117 to 0.233), 240 |
| 4h | H6 the FVG at the 0.5 | FVG at 0.5 | Y4 | 39.7 (31.3 to 48.1), 179 | 40.5 | -0.021 (-0.236 to 0.192), 179 |
| 4h | H6 the FVG at the 0.5 | none | Y1 to 3 | 35.5 (33.8 to 37.3), 8565 | 40.6 | -0.124 (-0.167 to -0.080), 8565 |
| 4h | H6 the FVG at the 0.5 | none | Y4 | 37.4 (34.3 to 40.7), 5114 | 40.5 | -0.076 (-0.159 to 0.005), 5114 |
| 4h | H6 the EMA at the fill | against | Y1 to 3 | 31.9 (27.8 to 36.1), 730 | 40.6 | -0.213 (-0.314 to -0.109), 730 |
| 4h | H6 the EMA at the fill | against | Y4 | 37.5 (30.3 to 45.4), 501 | 40.5 | -0.074 (-0.251 to 0.116), 501 |
| 4h | H6 the EMA at the fill | flat | Y1 to 3 | 35.0 (32.7 to 37.4), 3893 | 40.6 | -0.137 (-0.190 to -0.081), 3893 |
| 4h | H6 the EMA at the fill | flat | Y4 | 38.2 (34.2 to 42.3), 2283 | 40.5 | -0.059 (-0.154 to 0.046), 2283 |
| 4h | H6 the EMA at the fill | with | Y1 to 3 | 37.0 (34.8 to 39.5), 4182 | 40.6 | -0.087 (-0.144 to -0.029), 4182 |
| 4h | H6 the EMA at the fill | with | Y4 | 36.9 (32.7 to 41.3), 2509 | 40.5 | -0.088 (-0.194 to 0.017), 2509 |
| 1d | H2 the fill's killzone | London | Y1 to 3 | 25.0 (10.7 to 44.4), 40 | 40.5 | -0.383 (-0.730 to 0.089), 40 |
| 1d | H2 the fill's killzone | London | Y4 | 18.2 (4.0 to 38.1), 22 | 40.5 | -0.551 (-0.897 to -0.090), 22 |
| 1d | H2 the fill's killzone | NY AM | Y1 to 3 | 42.9 (18.8 to 69.2), 14 | 40.5 | +0.058 (-0.620 to 0.710), 14 |
| 1d | H2 the fill's killzone | NY AM | Y4 | 25.0 (0.0 to 50.0), 12 | 40.5 | -0.382 (-1.000 to 0.235), 12 |
| 1d | H2 the fill's killzone | NY PM | Y1 to 3 | 27.5 (12.8 to 42.6), 40 | 40.5 | -0.321 (-0.675 to 0.067), 40 |
| 1d | H2 the fill's killzone | NY PM | Y4 | 17.6 (5.1 to 34.5), 34 | 40.5 | -0.564 (-0.855 to -0.124), 34 |
| 1d | H2 the fill's killzone | none | Y1 to 3 | 25.4 (19.1 to 32.5), 323 | 40.5 | -0.373 (-0.531 to -0.208), 323 |
| 1d | H2 the fill's killzone | none | Y4 | 20.6 (12.9 to 30.0), 214 | 40.5 | -0.492 (-0.681 to -0.257), 214 |
| 1d | H3 the daily and 4H bias at the fill | both against | Y1 to 3 | 26.5 (13.7 to 42.0), 49 | 40.5 | -0.345 (-0.659 to 0.043), 49 |
| 1d | H3 the daily and 4H bias at the fill | both against | Y4 | 7.7 (0.0 to 21.1), 26 | 40.5 | -0.810 (-1.000 to -0.480), 26 |
| 1d | H3 the daily and 4H bias at the fill | both with | Y1 to 3 | 28.9 (21.1 to 37.1), 173 | 40.5 | -0.286 (-0.477 to -0.081), 173 |
| 1d | H3 the daily and 4H bias at the fill | both with | Y4 | 22.7 (13.6 to 34.1), 110 | 40.5 | -0.439 (-0.679 to -0.177), 110 |
| 1d | H3 the daily and 4H bias at the fill | mixed | Y1 to 3 | 23.6 (15.8 to 31.9), 195 | 40.5 | -0.418 (-0.597 to -0.217), 195 |
| 1d | H3 the daily and 4H bias at the fill | mixed | Y4 | 20.5 (11.1 to 33.3), 146 | 40.5 | -0.493 (-0.733 to -0.195), 146 |
| 1d | H3b both with, the fill outside a killzone | no | Y1 to 3 | 24.3 (17.5 to 31.6), 288 | 40.5 | -0.400 (-0.555 to -0.214), 288 |
| 1d | H3b both with, the fill outside a killzone | no | Y4 | 19.1 (11.2 to 29.4), 194 | 40.5 | -0.529 (-0.717 to -0.293), 194 |
| 1d | H3b both with, the fill outside a killzone | yes | Y1 to 3 | 30.2 (21.5 to 40.3), 129 | 40.5 | -0.253 (-0.480 to -0.017), 129 |
| 1d | H3b both with, the fill outside a killzone | yes | Y4 | 22.7 (12.4 to 34.2), 88 | 40.5 | -0.439 (-0.691 to -0.137), 88 |
| 1d | H6 the sweep at the 1 | swept | Y1 to 3 | 26.1 (20.3 to 32.3), 417 | 40.5 | -0.355 (-0.492 to -0.209), 417 |
| 1d | H6 the sweep at the 1 | swept | Y4 | 20.2 (13.1 to 29.4), 282 | 40.5 | -0.501 (-0.677 to -0.274), 282 |
| 1d | H6 the FVG at the 0.5 | FVG at 0.5 | Y1 to 3 | 22.2 (0.0 to 50.0), 9 | 40.5 | -0.451 (-1.000 to 0.372), 9 |
| 1d | H6 the FVG at the 0.5 | FVG at 0.5 | Y4 | 22.2 (0.0 to 100.0), 9 | 40.5 | -0.451 (-1.000 to 1.471), 9 |
| 1d | H6 the FVG at the 0.5 | none | Y1 to 3 | 26.2 (20.3 to 32.4), 408 | 40.5 | -0.352 (-0.492 to -0.203), 408 |
| 1d | H6 the FVG at the 0.5 | none | Y4 | 20.1 (12.9 to 29.1), 273 | 40.5 | -0.503 (-0.682 to -0.268), 273 |
| 1d | H6 the EMA at the fill | against | Y1 to 3 | 21.7 (7.4 to 42.1), 23 | 40.5 | -0.463 (-0.870 to 0.058), 23 |
| 1d | H6 the EMA at the fill | against | Y4 | 11.1 (0.0 to 37.5), 9 | 40.5 | -0.725 (-1.000 to -0.073), 9 |
| 1d | H6 the EMA at the fill | flat | Y1 to 3 | 23.9 (15.9 to 33.2), 201 | 40.5 | -0.410 (-0.605 to -0.196), 201 |
| 1d | H6 the EMA at the fill | flat | Y4 | 15.7 (8.1 to 26.4), 127 | 40.5 | -0.611 (-0.801 to -0.331), 127 |
| 1d | H6 the EMA at the fill | with | Y1 to 3 | 29.0 (21.2 to 37.2), 193 | 40.5 | -0.283 (-0.472 to -0.077), 193 |
| 1d | H6 the EMA at the fill | with | Y4 | 24.7 (14.3 to 37.0), 146 | 40.5 | -0.391 (-0.645 to -0.078), 146 |
| 1w | H2 the fill's killzone | NY PM | Y1 to 3 | 100.0 (100.0 to 100.0), 1 | 40.5 | +1.472 (1.472 to 1.472), 1 |
| 1w | H2 the fill's killzone | none | Y1 to 3 | 0.0 (0.0 to 0.0), 6 | 40.5 | -1.000 (-1.000 to -1.000), 6 |
| 1w | H2 the fill's killzone | none | Y4 | 0.0 (0.0 to 0.0), 4 | 40.5 | -1.000 (-1.000 to -1.000), 4 |
| 1w | H3 the daily and 4H bias at the fill | both with | Y1 to 3 | 20.0 (0.0 to 60.0), 5 | 40.5 | -0.506 (-1.000 to 0.483), 5 |
| 1w | H3 the daily and 4H bias at the fill | both with | Y4 | 0.0 (0.0 to 0.0), 2 | 40.5 | -1.000 (-1.000 to -1.000), 2 |
| 1w | H3 the daily and 4H bias at the fill | mixed | Y1 to 3 | 0.0 (0.0 to 0.0), 2 | 40.5 | -1.000 (-1.000 to -1.000), 2 |
| 1w | H3 the daily and 4H bias at the fill | mixed | Y4 | 0.0 (0.0 to 0.0), 2 | 40.5 | -1.000 (-1.000 to -1.000), 2 |
| 1w | H3b both with, the fill outside a killzone | no | Y1 to 3 | 33.3 (0.0 to 100.0), 3 | 40.5 | -0.176 (-1.000 to 1.472), 3 |
| 1w | H3b both with, the fill outside a killzone | no | Y4 | 0.0 (0.0 to 0.0), 2 | 40.5 | -1.000 (-1.000 to -1.000), 2 |
| 1w | H3b both with, the fill outside a killzone | yes | Y1 to 3 | 0.0 (0.0 to 0.0), 4 | 40.5 | -1.000 (-1.000 to -1.000), 4 |
| 1w | H3b both with, the fill outside a killzone | yes | Y4 | 0.0 (0.0 to 0.0), 2 | 40.5 | -1.000 (-1.000 to -1.000), 2 |
| 1w | H6 the sweep at the 1 | swept | Y1 to 3 | 14.3 (0.0 to 42.9), 7 | 40.5 | -0.647 (-1.000 to 0.059), 7 |
| 1w | H6 the sweep at the 1 | swept | Y4 | 0.0 (0.0 to 0.0), 4 | 40.5 | -1.000 (-1.000 to -1.000), 4 |
| 1w | H6 the FVG at the 0.5 | none | Y1 to 3 | 14.3 (0.0 to 42.9), 7 | 40.5 | -0.647 (-1.000 to 0.059), 7 |
| 1w | H6 the FVG at the 0.5 | none | Y4 | 0.0 (0.0 to 0.0), 4 | 40.5 | -1.000 (-1.000 to -1.000), 4 |
| 1w | H6 the EMA at the fill | flat | Y1 to 3 | 16.7 (0.0 to 50.0), 6 | 40.5 | -0.588 (-1.000 to 0.236), 6 |
| 1w | H6 the EMA at the fill | flat | Y4 | 0.0 (0.0 to 0.0), 1 | 40.5 | -1.000 (-1.000 to -1.000), 1 |
| 1w | H6 the EMA at the fill | with | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 40.5 | -1.000 (-1.000 to -1.000), 1 |
| 1w | H6 the EMA at the fill | with | Y4 | 0.0 (0.0 to 0.0), 3 | 40.5 | -1.000 (-1.000 to -1.000), 3 |

## H4: the lower timeframe CHoCH before or after the 0.618 (E2, the stop beyond the 1, target -0.236)

| Timeframe | Lower | 0.618 before the CHoCH | Years | Win rate | Chance | R a trade |
|---|---|---|---|---|---|---|
| 1h | 5m | no | Y1 to 3 | 43.6 (42.2 to 44.9), 8493 | 44.2 | -0.017 (-0.048 to 0.015), 8493 |
| 1h | 5m | no | Y4 | 44.8 (42.4 to 47.4), 5049 | 44.0 | +0.017 (-0.042 to 0.076), 5049 |
| 1h | 5m | yes | Y1 to 3 | 33.9 (33.0 to 34.8), 17484 | 34.7 | -0.024 (-0.052 to 0.004), 17484 |
| 1h | 5m | yes | Y4 | 35.6 (34.0 to 37.2), 10552 | 34.5 | +0.044 (-0.006 to 0.095), 10552 |
| 1h | 15m | no | Y1 to 3 | 43.7 (41.4 to 45.9), 2894 | 44.8 | -0.033 (-0.085 to 0.022), 2894 |
| 1h | 15m | no | Y4 | 45.9 (41.7 to 49.9), 1669 | 44.7 | +0.028 (-0.061 to 0.120), 1669 |
| 1h | 15m | yes | Y1 to 3 | 34.6 (33.5 to 35.7), 12512 | 36.1 | -0.054 (-0.086 to -0.020), 12512 |
| 1h | 15m | yes | Y4 | 35.6 (33.7 to 37.5), 7237 | 36.2 | -0.022 (-0.078 to 0.035), 7237 |
| 4h | 15m | no | Y1 to 3 | 41.6 (38.2 to 45.1), 1518 | 44.5 | -0.069 (-0.138 to 0.006), 1518 |
| 4h | 15m | no | Y4 | 42.2 (36.5 to 47.6), 880 | 44.6 | -0.062 (-0.187 to 0.058), 880 |
| 4h | 15m | yes | Y1 to 3 | 30.6 (28.4 to 32.7), 3292 | 34.3 | -0.131 (-0.194 to -0.066), 3292 |
| 4h | 15m | yes | Y4 | 32.8 (28.9 to 36.8), 1943 | 34.9 | -0.081 (-0.190 to 0.038), 1943 |
| 4h | 1h | no | Y1 to 3 | 43.9 (36.7 to 51.2), 223 | 46.1 | -0.043 (-0.213 to 0.123), 223 |
| 4h | 1h | no | Y4 | 38.4 (28.2 to 48.6), 125 | 45.1 | -0.135 (-0.372 to 0.136), 125 |
| 4h | 1h | yes | Y1 to 3 | 28.6 (26.0 to 31.4), 1893 | 35.6 | -0.251 (-0.323 to -0.180), 1893 |
| 4h | 1h | yes | Y4 | 30.4 (25.8 to 35.3), 1086 | 35.7 | -0.212 (-0.335 to -0.082), 1086 |
| 1d | 1h | no | Y1 to 3 | 45.5 (30.9 to 61.5), 55 | 45.2 | -0.021 (-0.331 to 0.284), 55 |
| 1d | 1h | no | Y4 | 14.0 (4.8 to 24.5), 50 | 44.8 | -0.699 (-0.881 to -0.468), 50 |
| 1d | 1h | yes | Y1 to 3 | 15.6 (10.2 to 22.4), 205 | 32.8 | -0.612 (-0.761 to -0.444), 205 |
| 1d | 1h | yes | Y4 | 13.4 (5.5 to 24.8), 134 | 32.2 | -0.613 (-0.862 to -0.272), 134 |
| 1d | 4h | no | Y1 to 3 | 22.2 (0.0 to 55.6), 9 | 47.5 | -0.534 (-1.000 to 0.160), 9 |
| 1d | 4h | no | Y4 | 75.0 (25.0 to 100.0), 4 | 48.6 | +0.529 (-0.492 to 1.051), 4 |
| 1d | 4h | yes | Y1 to 3 | 21.1 (11.3 to 31.6), 76 | 37.2 | -0.528 (-0.737 to -0.287), 76 |
| 1d | 4h | yes | Y4 | 27.3 (11.5 to 44.4), 55 | 35.7 | -0.297 (-0.710 to 0.185), 55 |
| 1w | 1h | yes | Y1 to 3 | 0.0 (0.0 to 0.0), 2 | 19.1 | -1.000 (-1.000 to -1.000), 2 |
| 1w | 4h | yes | Y1 to 3 | 0.0 (0.0 to 0.0), 1 | 29.2 | -1.000 (-1.000 to -1.000), 1 |
| 1w | 4h | yes | Y4 | 0.0 (0.0 to 0.0), 1 | 34.6 | -1.000 (-1.000 to -1.000), 1 |
