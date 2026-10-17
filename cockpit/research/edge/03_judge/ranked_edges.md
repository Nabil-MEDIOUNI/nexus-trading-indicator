# The judge: ranked edges (D142, stage 4)

122 results of the tracks judged, 4 accepted by J1 to J5 (the rules at the top of `judge.js`, fingerprinted in the ledger as `edge-judge`). R without fees, and after the fee of 0.05 percent round trip and slippage of 0.02 percent a side. Consistency: the share of positive test years (walk forward, years with at least 10 trades).

## Accepted, ranked

| # | Track | Result | Trades | Won | R a trade | After fees | Random | Consistency | Longest losing run |
|---|---|---|---|---|---|---|---|---|---|
| 1 | B_ict | B7c Judas swing over the London high in New York AM target R2 | 162 | 46% | +0.35 | +0.23 | 37% +0.08 | 83% | 7 |
| 2 | B_ict | B7c Judas swing over the London high in New York AM target R1.5 | 162 | 52% | +0.29 | +0.17 | 44% +0.10 | 100% | 6 |
| 3 | B_ict | B7d Judas swing under the London low in New York AM target R1.5 | 227 | 48% | +0.21 | +0.08 | 41% +0.02 | 100% | 11 |
| 4 | B_ict | B7d Judas swing under the London low in New York AM target R2 | 227 | 40% | +0.17 | +0.05 | 35% +0.01 | 100% | 12 |

## Rejected, with the reason

| Track | Result | Trades | Won | R a trade | After fees | Why |
|---|---|---|---|---|---|---|
| D_indicators | D5 the 15m trigger with the 1H EMA aligned target R3 | 5663 | 32% | +0.13 | +0.04 | J2: random 31% and 0.06R against 32% and 0.13R |
| B_ict | B7c Judas swing over the London high in New York AM target R3 | 162 | 36% | +0.37 | +0.25 | J3: the last year -0.03R on 32 |
| B_ict | B8 CRT on 1d target R2 | 352 | 43% | +0.13 | +0.07 | J3: 4 of 7 test years positive. J3: the last year -0.05R on 38 |
| B_ict | B8 CRT on 1d target R1.5 | 352 | 47% | +0.12 | +0.06 | J3: 4 of 7 test years positive. J3: the last year -0.07R on 38 |
| B_ict | B7c Judas swing over the London high in New York AM target londonLowDist | 70 | 34% | +0.26 | +0.10 | J3: 0 of 1 test years positive |
| D_indicators | D5 the 15m trigger with the 1H EMA aligned target R2 | 5771 | 38% | +0.10 | +0.00 | J2: random 37% and 0.05R against 38% and 0.10R |
| B_ict | B8 CRT on 1d target other side of the inside candle | 186 | 34% | +0.08 | +0.00 | J2: random 37% and 0.31R against 34% and 0.08R. J3: 4 of 7 test years positive |
| E_time | E5 the midday window after New York AM reversed target R2 | 678 | 38% | +0.12 | -0.01 | J3: 4 of 7 test years positive. J3: the last year -0.03R on 77. J4: -0.01R after fees |
| B_ict | B7d Judas swing under the London low in New York AM target londonHighDist | 81 | 33% | +0.13 | -0.03 | J2: random 43% and 0.49R against 33% and 0.13R. J4: -0.03R after fees |
| B_ict | B7d Judas swing under the London low in New York AM target R3 | 226 | 30% | +0.07 | -0.05 | J2: random 30% and 0.13R against 30% and 0.07R. J3: 3 of 6 test years positive. J4: -0.05R after fees |
| D_indicators | D2b the trigger against the EMA 8 and 14 target R1.5 | 31 | 48% | +0.21 | -0.15 | J4: -0.15R after fees |
| E_time | E5 the midday window after New York AM reversed target R1.5 | 679 | 44% | +0.10 | -0.03 | J2: random 41% and 0.01R against 44% and 0.10R. J3: the last year -0.03R on 77. J4: -0.03R after fees |
| F_multitf | F8 the 15m trigger with the 4H swing target R3 | 11435 | 31% | +0.10 | -0.01 | J2: random 31% and 0.05R against 31% and 0.10R. J4: -0.01R after fees |
| D_indicators | D2b the trigger against the EMA 8 and 14 target R2 | 31 | 39% | +0.16 | -0.20 | J4: -0.20R after fees |
| B_ict | B7a Judas swing over the Asia high in London target asiaLowDist | 298 | 23% | +0.13 | -0.06 | J2: random 25% and 0.05R against 23% and 0.13R. J3: the last year -0.43R on 39. J4: -0.06R after fees |
| F_multitf | F9 the 5m trigger in the 4H leg's discount or premium target R2 | 319 | 38% | +0.12 | -0.12 | J4: -0.12R after fees |
| D_indicators | D5 the 15m trigger with the 1H EMA aligned target R1.5 | 5848 | 43% | +0.06 | -0.03 | J2: random 41% and 0.02R against 43% and 0.06R. J4: -0.03R after fees |
| F_multitf | F9 the 5m trigger in the 4H leg's discount or premium target R1.5 | 319 | 44% | +0.11 | -0.14 | J2: random 41% and 0.02R against 44% and 0.11R. J4: -0.14R after fees |
| D_indicators | D4 the trigger with the 15m RSI on the right side of 50 target R2 | 10626 | 37% | +0.08 | -0.03 | J2: random 35% and 0.01R against 37% and 0.08R. J4: -0.03R after fees |
| B_ict | B7b Judas swing under the Asia low in London target R2 | 371 | 34% | +0.02 | -0.15 | J2: random 38% and 0.11R against 34% and 0.02R. J3: 3 of 7 test years positive. J4: -0.15R after fees |
| B_ict | B7a Judas swing over the Asia high in London target R3 | 339 | 26% | +0.02 | -0.16 | J2: random 29% and 0.11R against 26% and 0.02R. J3: 4 of 7 test years positive. J4: -0.16R after fees |
| B_ict | B7b Judas swing under the Asia low in London target R1.5 | 382 | 41% | +0.03 | -0.15 | J2: random 40% and -0.02R against 41% and 0.03R. J3: 3 of 7 test years positive. J4: -0.15R after fees |
| B_ict | B7b Judas swing under the Asia low in London target asiaHighDist | 284 | 25% | +0.01 | -0.19 | J3: 3 of 7 test years positive. J4: -0.19R after fees |
| B_ict | B7b Judas swing under the Asia low in London target R3 | 367 | 25% | -0.00 | -0.18 | J2: random 31% and 0.16R against 25% and -0.00R. J4: -0.18R after fees |
| B_ict | B1a PDH swept then 5m CHoCH down target pdlDist | 1165 | 19% | +0.04 | -0.11 | J2: random 22% and 0.20R against 19% and 0.04R. J3: 4 of 7 test years positive. J3: the last year -0.12R on 135. J4: -0.11R after fees |
| B_ict | B7a Judas swing over the Asia high in London target R2 | 343 | 33% | -0.03 | -0.20 | J2: random 36% and 0.07R against 33% and -0.03R. J3: 4 of 7 test years positive. J4: -0.20R after fees |
| B_ict | B7a Judas swing over the Asia high in London target R1.5 | 348 | 38% | -0.06 | -0.24 | J2: random 43% and 0.07R against 38% and -0.06R. J3: 1 of 7 test years positive. J3: the last year -0.03R on 49. J4: -0.24R after fees |
| B_ict | B8 CRT on 4h target other side of the inside candle | 2383 | 29% | +0.12 | -0.09 | J2: random 30% and 0.04R against 29% and 0.12R. J3: the last year -0.07R on 256. J4: -0.09R after fees |
| C_smc | C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R3 | 10265 | 28% | +0.05 | -0.05 | J2: random 30% and 0.06R against 28% and 0.05R. J4: -0.05R after fees |
| F_multitf | F8 the 15m trigger with the 4H swing target R2 | 11764 | 37% | +0.06 | -0.05 | J2: random 36% and 0.02R against 37% and 0.06R. J4: -0.05R after fees |
| B_ict | B1a PDH swept then 5m CHoCH down target R3 | 1286 | 26% | -0.01 | -0.15 | J2: random 28% and 0.07R against 26% and -0.01R. J3: 3 of 7 test years positive. J3: the last year -0.05R on 152. J4: -0.15R after fees |
| B_ict | B1a PDH swept then 5m CHoCH down target R1.5 | 1286 | 40% | -0.01 | -0.15 | J2: random 42% and 0.04R against 40% and -0.01R. J3: 3 of 7 test years positive. J4: -0.15R after fees |
| B_ict | B2a P4H swept then 5m CHoCH down target p4lDist | 15573 | 28% | +0.16 | -0.04 | J2: random 28% and 0.12R against 28% and 0.16R. J4: -0.04R after fees |
| D_indicators | D4 the trigger with the 15m RSI on the right side of 50 target R1.5 | 10842 | 42% | +0.05 | -0.06 | J2: random 41% and 0.01R against 42% and 0.05R. J4: -0.06R after fees |
| B_ict | B1b PDL swept then 5m CHoCH up target R3 | 1313 | 26% | -0.05 | -0.17 | J2: random 29% and 0.08R against 26% and -0.05R. J3: 3 of 7 test years positive. J3: the last year -0.43R on 139. J4: -0.17R after fees |
| B_ict | B1b PDL swept then 5m CHoCH up target R1.5 | 1313 | 39% | -0.05 | -0.17 | J2: random 42% and 0.05R against 39% and -0.05R. J3: 1 of 7 test years positive. J3: the last year -0.33R on 139. J4: -0.17R after fees |
| C_smc | C5 1H Liquidity Swings level taken then 5m CHoCH against target R3 | 4322 | 28% | +0.04 | -0.10 | J2: random 27% and 0.02R against 28% and 0.04R. J3: 4 of 7 test years positive. J3: the last year -0.07R on 658. J4: -0.10R after fees |
| B_ict | B1b PDL swept then 5m CHoCH up target R2 | 1313 | 32% | -0.06 | -0.19 | J2: random 36% and 0.04R against 32% and -0.06R. J3: 2 of 7 test years positive. J3: the last year -0.33R on 139. J4: -0.19R after fees |
| B_ict | B1a PDH swept then 5m CHoCH down target R2 | 1286 | 32% | -0.06 | -0.20 | J2: random 36% and 0.06R against 32% and -0.06R. J3: 1 of 7 test years positive. J4: -0.20R after fees |
| C_smc | C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R2 | 10536 | 35% | +0.03 | -0.07 | J2: random 36% and 0.04R against 35% and 0.03R. J4: -0.07R after fees |
| B_ict | B1b PDL swept then 5m CHoCH up target pdhDist | 1163 | 20% | -0.09 | -0.21 | J2: random 22% and 0.10R against 20% and -0.09R. J3: 2 of 7 test years positive. J3: the last year -0.60R on 130. J4: -0.21R after fees |
| B_ict | B2a P4H swept then 5m CHoCH down target R3 | 22076 | 29% | +0.12 | -0.05 | J2: random 29% and 0.12R against 29% and 0.12R. J4: -0.05R after fees |
| B_ict | B6 Silver Bullet 10 to 11 New York target R3 | 5910 | 30% | +0.13 | -0.09 | J2: random 30% and 0.07R against 30% and 0.13R. J4: -0.09R after fees |
| C_smc | C5 1H Liquidity Swings level taken then 5m CHoCH against target R2 | 4383 | 35% | +0.02 | -0.12 | J2: random 36% and 0.05R against 35% and 0.02R. J3: 4 of 7 test years positive. J3: the last year -0.06R on 674. J4: -0.12R after fees |
| F_multitf | F8 the 15m trigger with the 4H swing target R1.5 | 12029 | 42% | +0.04 | -0.07 | J2: random 41% and 0.00R against 42% and 0.04R. J3: 4 of 7 test years positive. J4: -0.07R after fees |
| B_ict | B8 CRT on 4h target R2 | 7300 | 35% | +0.04 | -0.09 | J2: random 35% and 0.03R against 35% and 0.04R. J3: 3 of 7 test years positive. J3: the last year -0.04R on 765. J4: -0.09R after fees |
| C_smc | C5 1H Liquidity Swings level taken then 5m CHoCH against target R1.5 | 4443 | 41% | +0.01 | -0.13 | J2: random 41% and 0.01R against 41% and 0.01R. J3: 3 of 7 test years positive. J3: the last year -0.07R on 683. J4: -0.13R after fees |
| D_indicators | D3 the trigger from an RSI extreme target R2 | 4182 | 34% | +0.00 | -0.14 | J2: random 36% and 0.04R against 34% and 0.00R. J4: -0.14R after fees |
| D_indicators | D3 the trigger from an RSI extreme target R1.5 | 4200 | 40% | -0.00 | -0.14 | J2: random 41% and 0.02R against 40% and -0.00R. J3: 3 of 7 test years positive. J4: -0.14R after fees |
| B_ict | B8 CRT on 4h target R1.5 | 7357 | 41% | +0.02 | -0.11 | J2: random 41% and 0.02R against 41% and 0.02R. J3: 4 of 7 test years positive. J3: the last year -0.04R on 775. J4: -0.11R after fees |
| E_time | E4 New York AM after a quiet London target R2 | 2463 | 39% | +0.15 | -0.20 | J2: random 36% and 0.07R against 39% and 0.15R. J3: the last year -0.01R on 330. J4: -0.20R after fees |
| C_smc | C2 first return into a 1H order block with the Daily bias and a 5m CHoCH target R1.5 | 10770 | 40% | +0.01 | -0.10 | J2: random 42% and 0.03R against 40% and 0.01R. J3: 4 of 7 test years positive. J4: -0.10R after fees |
| B_ict | B6 Silver Bullet 10 to 11 New York target R2 | 5950 | 37% | +0.09 | -0.13 | J2: random 36% and 0.05R against 37% and 0.09R. J4: -0.13R after fees |
| E_time | E4 New York AM after a quiet London target R1.5 | 2467 | 45% | +0.13 | -0.22 | J2: random 42% and 0.04R against 45% and 0.13R. J3: the last year -0.00R on 331. J4: -0.22R after fees |
| F_multitf | F4 the full top down target R3 | 7055 | 30% | +0.14 | -0.14 | J2: random 29% and 0.05R against 30% and 0.14R. J4: -0.14R after fees |
| B_ict | B6 Silver Bullet 10 to 11 New York target R1.5 | 5979 | 43% | +0.07 | -0.15 | J2: random 42% and 0.03R against 43% and 0.07R. J4: -0.15R after fees |
| B_ict | B2a P4H swept then 5m CHoCH down target R2 | 22647 | 36% | +0.09 | -0.08 | J2: random 36% and 0.08R against 36% and 0.09R. J4: -0.08R after fees |
| E_time | E3 after London when London continued target R2 | 5757 | 34% | +0.00 | -0.19 | J2: random 36% and 0.06R against 34% and 0.00R. J3: 3 of 7 test years positive. J3: the last year -0.00R on 750. J4: -0.19R after fees |
| E_time | E2 after London when London reversed target R2 | 2708 | 34% | +0.00 | -0.28 | J2: random 36% and 0.06R against 34% and 0.00R. J3: 2 of 7 test years positive. J3: the last year -0.12R on 364. J4: -0.28R after fees |
| E_time | E3 after London when London continued target R1.5 | 5870 | 40% | -0.00 | -0.20 | J2: random 41% and 0.02R against 40% and -0.00R. J3: 3 of 7 test years positive. J3: the last year -0.03R on 766. J4: -0.20R after fees |
| B_ict | B2a P4H swept then 5m CHoCH down target R1.5 | 22944 | 43% | +0.07 | -0.10 | J2: random 42% and 0.05R against 43% and 0.07R. J4: -0.10R after fees |
| F_multitf | F4 the full top down target R2 | 7448 | 37% | +0.09 | -0.18 | J2: random 35% and 0.02R against 37% and 0.09R. J4: -0.18R after fees |
| E_time | E2 after London when London reversed target R1.5 | 2753 | 39% | -0.02 | -0.30 | J2: random 41% and 0.01R against 39% and -0.02R. J3: 2 of 7 test years positive. J3: the last year -0.10R on 372. J4: -0.30R after fees |
| D_indicators | D1 the trigger on high volume target R2 | 11237 | 35% | +0.05 | -0.15 | J2: random 36% and 0.05R against 35% and 0.05R. J4: -0.15R after fees |
| B_ict | B2b P4L swept then 5m CHoCH up target R3 | 21132 | 27% | +0.04 | -0.12 | J2: random 27% and 0.03R against 27% and 0.04R. J3: 4 of 7 test years positive. J3: the last year -0.02R on 2642. J4: -0.12R after fees |
| E_time | E6 after New York PM target R2 | 22505 | 36% | +0.06 | -0.12 | J2: random 35% and 0.04R against 36% and 0.06R. J4: -0.12R after fees |
| D_indicators | D1 the trigger on high volume target R1.5 | 11381 | 42% | +0.04 | -0.17 | J2: random 41% and 0.02R against 42% and 0.04R. J3: 4 of 7 test years positive. J4: -0.17R after fees |
| B_ict | B2b P4L swept then 5m CHoCH up target p4hDist | 14026 | 27% | +0.04 | -0.15 | J2: random 29% and 0.06R against 27% and 0.04R. J3: 3 of 7 test years positive. J3: the last year -0.05R on 1827. J4: -0.15R after fees |
| F_multitf | F4 the full top down target R1.5 | 7693 | 43% | +0.06 | -0.21 | J2: random 42% and 0.03R against 43% and 0.06R. J4: -0.21R after fees |
| E_time | E7 Asia target R2 | 20691 | 36% | +0.06 | -0.13 | J2: random 35% and 0.03R against 36% and 0.06R. J4: -0.13R after fees |
| E_time | E6 after New York PM target R1.5 | 22942 | 42% | +0.05 | -0.13 | J2: random 41% and 0.01R against 42% and 0.05R. J4: -0.13R after fees |
| B_ict | B2b P4L swept then 5m CHoCH up target R2 | 21703 | 34% | +0.02 | -0.14 | J2: random 35% and 0.03R against 34% and 0.02R. J3: 4 of 7 test years positive. J3: the last year -0.03R on 2714. J4: -0.14R after fees |
| C_smc | C4 5m CHoCH with the 1H swing, target the equal highs or lows target equal highs or lows | 24372 | 19% | +0.19 | -0.13 | J2: random 19% and 0.12R against 19% and 0.19R. J4: -0.13R after fees |
| F_multitf | F3 with the 4H and Daily swing target R2 | 20718 | 36% | +0.07 | -0.14 | J2: random 36% and 0.05R against 36% and 0.07R. J4: -0.14R after fees |
| C_smc | C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R3 | 34451 | 28% | +0.10 | -0.11 | J2: random 28% and 0.10R against 28% and 0.10R. J4: -0.11R after fees |
| E_time | E7 Asia target R1.5 | 21081 | 42% | +0.04 | -0.15 | J2: random 42% and 0.03R against 42% and 0.04R. J3: the last year -0.01R on 2870. J4: -0.15R after fees |
| B_ict | B2b P4L swept then 5m CHoCH up target R1.5 | 22027 | 40% | +0.00 | -0.16 | J2: random 41% and 0.01R against 40% and 0.00R. J3: 4 of 7 test years positive. J3: the last year -0.08R on 2746. J4: -0.16R after fees |
| F_multitf | F3 with the 4H and Daily swing target R1.5 | 21416 | 42% | +0.05 | -0.16 | J2: random 41% and 0.02R against 42% and 0.05R. J4: -0.16R after fees |
| F_multitf | F7 after a 4H change of character (fresh) target R3 | 15407 | 28% | +0.06 | -0.20 | J2: random 29% and 0.05R against 28% and 0.06R. J4: -0.20R after fees |
| B_ict | B5 inside a 1H FVG with the Daily bias target R3 | 69886 | 28% | +0.09 | -0.11 | J2: random 28% and 0.08R against 28% and 0.09R. J4: -0.11R after fees |
| F_multitf | F7 after a 4H change of character (fresh) target R2 | 15864 | 35% | +0.04 | -0.22 | J2: random 35% and 0.03R against 35% and 0.04R. J4: -0.22R after fees |
| F_multitf | F6 the 1H swing with and the 1H internal against (the pullback) target R3 | 14756 | 29% | +0.11 | -0.24 | J2: random 29% and 0.06R against 29% and 0.11R. J4: -0.24R after fees |
| C_smc | C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R2 | 36932 | 36% | +0.06 | -0.15 | J2: random 35% and 0.04R against 36% and 0.06R. J4: -0.15R after fees |
| F_multitf | F7 after a 4H change of character (fresh) target R1.5 | 16177 | 41% | +0.03 | -0.24 | J2: random 41% and 0.02R against 41% and 0.03R. J4: -0.24R after fees |
| D_indicators | D1b the trigger on quiet volume target R2 | 22737 | 37% | +0.09 | -0.21 | J2: random 36% and 0.05R against 37% and 0.09R. J4: -0.21R after fees |
| F_multitf | F6 the 1H swing with and the 1H internal against (the pullback) target R2 | 15083 | 36% | +0.08 | -0.26 | J2: random 36% and 0.04R against 36% and 0.08R. J4: -0.26R after fees |
| B_ict | B3 5m CHoCH with the 1H swing in a killzone target R3 | 32671 | 29% | +0.11 | -0.18 | J2: random 29% and 0.06R against 29% and 0.11R. J4: -0.18R after fees |
| F_multitf | F5 against the Daily and 4H (the counter trend turn) target R2 | 20668 | 35% | +0.03 | -0.23 | J2: random 35% and 0.03R against 35% and 0.03R. J3: 4 of 7 test years positive. J3: the last year -0.02R on 2595. J4: -0.23R after fees |
| F_multitf | F6 the 1H swing with and the 1H internal against (the pullback) target R1.5 | 15323 | 43% | +0.06 | -0.27 | J2: random 41% and 0.03R against 43% and 0.06R. J4: -0.27R after fees |
| C_smc | C3 5m CHoCH inside a 1H S/R channel with the 1H swing target R1.5 | 38761 | 42% | +0.04 | -0.18 | J2: random 42% and 0.04R against 42% and 0.04R. J4: -0.18R after fees |
| D_indicators | D1b the trigger on quiet volume target R1.5 | 23224 | 43% | +0.06 | -0.23 | J2: random 41% and 0.02R against 43% and 0.06R. J4: -0.23R after fees |
| F_multitf | F5 against the Daily and 4H (the counter trend turn) target R1.5 | 21397 | 41% | +0.02 | -0.25 | J2: random 41% and 0.02R against 41% and 0.02R. J3: 4 of 7 test years positive. J3: the last year -0.05R on 2682. J4: -0.25R after fees |
| C_smc | C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R3 | 6124 | 27% | +0.03 | -0.47 | J2: random 29% and 0.09R against 27% and 0.03R. J4: -0.47R after fees |
| E_time | E1 the trigger in every window target R2 | 80265 | 36% | +0.06 | -0.13 | J2: random 36% and 0.04R against 36% and 0.06R. J4: -0.13R after fees |
| C_smc | C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R2 | 6250 | 34% | +0.01 | -0.48 | J2: random 34% and 0.01R against 34% and 0.01R. J3: 4 of 7 test years positive. J4: -0.48R after fees |
| C_smc | C6 5m CHoCH with the 1H swing from discount or premium of the previous day's range target R1.5 | 6357 | 40% | +0.01 | -0.48 | J2: random 40% and 0.00R against 40% and 0.01R. J3: 3 of 7 test years positive. J3: the last year -0.01R on 821. J4: -0.48R after fees |
| F_multitf | F1 with the 15m internal target R2 | 30485 | 36% | +0.05 | -0.22 | J2: random 36% and 0.05R against 36% and 0.05R. J4: -0.22R after fees |
| B_ict | B3 5m CHoCH with the 1H swing in a killzone target R2 | 34378 | 36% | +0.08 | -0.22 | J2: random 36% and 0.04R against 36% and 0.08R. J4: -0.22R after fees |
| C_smc | C4 5m CHoCH with the 1H swing, target the equal highs or lows target R2 | 34378 | 36% | +0.08 | -0.22 | J2: random 36% and 0.04R against 36% and 0.08R. J4: -0.22R after fees |
| F_multitf | F2 with the 1H swing target R2 | 34378 | 36% | +0.08 | -0.22 | J2: random 36% and 0.04R against 36% and 0.08R. J4: -0.22R after fees |
| B_ict | B5 inside a 1H FVG with the Daily bias target R2 | 78318 | 35% | +0.06 | -0.14 | J2: random 35% and 0.05R against 35% and 0.06R. J4: -0.14R after fees |
| D_indicators | D2 the trigger with the EMA 8 and 14 aligned target R2 | 21821 | 36% | +0.07 | -0.27 | J2: random 35% and 0.03R against 36% and 0.07R. J4: -0.27R after fees |
| F_multitf | F1 with the 15m internal target R1.5 | 31578 | 42% | +0.04 | -0.23 | J2: random 41% and 0.02R against 42% and 0.04R. J4: -0.23R after fees |
| F_multitf | F0 the 5m CHoCH alone in a killzone target R2 | 54358 | 36% | +0.06 | -0.18 | J2: random 36% and 0.04R against 36% and 0.06R. J4: -0.18R after fees |
| E_time | E1 the trigger in every window target R1.5 | 88262 | 42% | +0.04 | -0.14 | J2: random 41% and 0.02R against 42% and 0.04R. J4: -0.14R after fees |
| D_indicators | D2 the trigger with the EMA 8 and 14 aligned target R1.5 | 22403 | 42% | +0.05 | -0.29 | J2: random 41% and 0.01R against 42% and 0.05R. J4: -0.29R after fees |
| B_ict | B3 5m CHoCH with the 1H swing in a killzone target R1.5 | 35517 | 42% | +0.06 | -0.23 | J2: random 42% and 0.04R against 42% and 0.06R. J4: -0.23R after fees |
| F_multitf | F2 with the 1H swing target R1.5 | 35517 | 42% | +0.06 | -0.23 | J2: random 42% and 0.04R against 42% and 0.06R. J4: -0.23R after fees |
| F_multitf | F0 the 5m CHoCH alone in a killzone target R1.5 | 57824 | 42% | +0.04 | -0.20 | J2: random 41% and 0.02R against 42% and 0.04R. J4: -0.20R after fees |
| B_ict | B5 inside a 1H FVG with the Daily bias target R1.5 | 84164 | 42% | +0.04 | -0.17 | J2: random 41% and 0.03R against 42% and 0.04R. J4: -0.17R after fees |
| G_crosscoin | G3 the other coin entered at BTC's 5m CHoCH target R2 | 68533 | 39% | +0.18 | -0.25 | J2: random 37% and 0.10R against 39% and 0.18R. J4: -0.25R after fees |
| G_crosscoin | G3 the other coin entered at BTC's 5m CHoCH target R1.5 | 68904 | 46% | +0.14 | -0.29 | J2: random 42% and 0.05R against 46% and 0.14R. J4: -0.29R after fees |
| C_smc | C1 inside a 5m order block with the 4H bias target R3 | 203166 | 30% | +0.20 | -1.65 | J2: random 32% and 0.23R against 30% and 0.20R. J4: -1.65R after fees |
| C_smc | C1 inside a 5m order block with the 4H bias target R2 | 239301 | 37% | +0.11 | -1.71 | J2: random 37% and 0.11R against 37% and 0.11R. J4: -1.71R after fees |
| B_ict | B4 inside a 5m FVG with the 4H bias target R3 | 364250 | 29% | +0.14 | -1.46 | J2: random 31% and 0.21R against 29% and 0.14R. J4: -1.46R after fees |
| C_smc | C1 inside a 5m order block with the 4H bias target R1.5 | 269403 | 42% | +0.06 | -1.74 | J2: random 42% and 0.05R against 42% and 0.06R. J4: -1.74R after fees |
| B_ict | B4 inside a 5m FVG with the 4H bias target R2 | 470465 | 35% | +0.06 | -1.44 | J2: random 37% and 0.11R against 35% and 0.06R. J4: -1.44R after fees |
| B_ict | B4 inside a 5m FVG with the 4H bias target R1.5 | 568018 | 41% | +0.03 | -1.40 | J2: random 42% and 0.05R against 41% and 0.03R. J4: -1.40R after fees |
