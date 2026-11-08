# Idea 1, round 23: the 5m reversal with the 5m and 15m swing as its stop and target

Written by `node cockpit/research/ideas/idea-01/swing23.js` (rules.md 2026-11-08 19:55). Grid m4, the 5m change of character at its close, the trader's floor. 36 cells. A cell holds when above 0R in each period with 50 trades or more.
Cells that hold: 0.


| Stop, target, days | 2019 to 2021 | 2022 to Nov 2025 | The last year | A year, target in R | Holds | Locked winners found |
|---|---|---|---|---|---|---|
| 0.1 ATR past the extreme, fib 15m swing 0, every day | 1378, 31.7 percent, -0.001R | 2913, 31.3 percent, -0.021R | 828, 31.2 percent, -0.045R | 652, 3.13R | no | 16 of 23 |
| 0.1 ATR past the extreme, fib 15m swing 0, straight days | 1098, 29.9 percent, -0.025R | 2335, 29.5 percent, -0.040R | 648, 29.6 percent, -0.083R | 520, 3.30R | no | 11 of 23 |
| 0.1 ATR past the extreme, fib 5m swing 0, every day | 1324, 37.7 percent, -0.040R | 2808, 37.8 percent, -0.028R | 794, 38.7 percent, -0.025R | 628, 2.16R | no | 16 of 23 |
| 0.1 ATR past the extreme, fib 5m swing 0, straight days | 1053, 36.9 percent, -0.049R | 2259, 36.2 percent, -0.046R | 619, 38.6 percent, -0.025R | 501, 2.24R | no | 12 of 23 |
| 0.25 ATR past the extreme, fib 15m swing 0, every day | 1374, 33.1 percent, -0.010R | 2916, 32.3 percent, -0.038R | 830, 31.9 percent, -0.070R | 652, 2.84R | no | 16 of 23 |
| 0.25 ATR past the extreme, fib 15m swing 0, straight days | 1097, 31.2 percent, -0.038R | 2337, 30.6 percent, -0.054R | 648, 30.4 percent, -0.103R | 520, 3.00R | no | 11 of 23 |
| 0.25 ATR past the extreme, fib 5m swing 0, every day | 1317, 39.0 percent, -0.045R | 2809, 39.1 percent, -0.033R | 794, 39.3 percent, -0.040R | 627, 1.97R | no | 16 of 23 |
| 0.25 ATR past the extreme, fib 5m swing 0, straight days | 1050, 38.1 percent, -0.060R | 2259, 37.5 percent, -0.049R | 618, 39.2 percent, -0.038R | 500, 2.04R | no | 12 of 23 |
| 0.5 ATR past the extreme, fib 15m swing 0, every day | 1368, 35.5 percent, -0.001R | 2908, 34.3 percent, -0.042R | 827, 33.5 percent, -0.081R | 650, 2.44R | no | 17 of 23 |
| 0.5 ATR past the extreme, fib 15m swing 0, straight days | 1091, 33.6 percent, -0.020R | 2330, 32.6 percent, -0.051R | 644, 32.3 percent, -0.098R | 518, 2.58R | no | 12 of 23 |
| 0.5 ATR past the extreme, fib 5m swing 0, every day | 1304, 41.0 percent, -0.044R | 2790, 41.6 percent, -0.023R | 788, 40.9 percent, -0.038R | 622, 1.70R | no | 17 of 23 |
| 0.5 ATR past the extreme, fib 5m swing 0, straight days | 1038, 40.2 percent, -0.054R | 2246, 40.2 percent, -0.033R | 612, 41.2 percent, -0.019R | 496, 1.76R | no | 13 of 23 |
| beyond the 15m swing point, 1.2, every day | 277, 39.0 percent, -0.152R | 471, 42.9 percent, -0.063R | 128, 38.3 percent, -0.174R | 112, 1.20R | no | 3 of 23 |
| beyond the 15m swing point, 1.2, straight days | 239, 38.5 percent, -0.162R | 396, 40.4 percent, -0.119R | 100, 38.0 percent, -0.182R | 94, 1.20R | no | 2 of 23 |
| beyond the 15m swing point, 1.5, every day | 263, 32.3 percent, -0.204R | 446, 35.7 percent, -0.116R | 125, 35.2 percent, -0.137R | 106, 1.50R | no | 3 of 23 |
| beyond the 15m swing point, 1.5, straight days | 225, 31.1 percent, -0.234R | 378, 33.3 percent, -0.175R | 99, 35.4 percent, -0.135R | 89, 1.50R | no | 2 of 23 |
| beyond the 15m swing point, 1, every day | 280, 41.8 percent, -0.174R | 477, 47.8 percent, -0.051R | 131, 43.5 percent, -0.140R | 113, 1.00R | no | 4 of 23 |
| beyond the 15m swing point, 1, straight days | 242, 41.3 percent, -0.182R | 401, 45.6 percent, -0.095R | 103, 43.7 percent, -0.138R | 95, 1.00R | no | 3 of 23 |
| beyond the 15m swing point, fib 15m swing 0, every day | 279, 41.2 percent, -0.155R | 474, 42.0 percent, -0.087R | 134, 40.3 percent, -0.120R | 113, 1.60R | no | 5 of 23 |
| beyond the 15m swing point, fib 15m swing 0, straight days | 239, 39.3 percent, -0.196R | 399, 38.8 percent, -0.145R | 106, 40.6 percent, -0.124R | 95, 1.64R | no | 4 of 23 |
| beyond the 15m swing point, fib 5m swing 0, every day | 241, 49.0 percent, -0.169R | 407, 53.1 percent, -0.035R | 115, 45.2 percent, -0.140R | 97, 1.09R | no | 5 of 23 |
| beyond the 15m swing point, fib 5m swing 0, straight days | 206, 48.1 percent, -0.183R | 346, 50.3 percent, -0.078R | 91, 48.4 percent, -0.091R | 82, 1.12R | no | 4 of 23 |
| beyond the 5m swing point, 1.2, every day | 21, 52.4 percent, +0.136R | 24, 37.5 percent, -0.239R | 4, 25.0 percent, -0.635R | 6, 1.20R | no | 0 of 23 |
| beyond the 5m swing point, 1.2, straight days | 20, 50.0 percent, +0.083R | 23, 39.1 percent, -0.206R | 4, 25.0 percent, -0.635R | 6, 1.20R | no | 0 of 23 |
| beyond the 5m swing point, 1.5, every day | 20, 50.0 percent, +0.233R | 23, 30.4 percent, -0.306R | 4, 25.0 percent, -0.560R | 6, 1.50R | no | 0 of 23 |
| beyond the 5m swing point, 1.5, straight days | 19, 47.4 percent, +0.166R | 22, 31.8 percent, -0.274R | 4, 25.0 percent, -0.560R | 6, 1.50R | no | 0 of 23 |
| beyond the 5m swing point, 1, every day | 22, 54.5 percent, +0.075R | 25, 44.0 percent, -0.176R | 4, 50.0 percent, -0.016R | 6, 1.00R | no | 0 of 23 |
| beyond the 5m swing point, 1, straight days | 21, 52.4 percent, +0.031R | 24, 45.8 percent, -0.142R | 4, 50.0 percent, -0.016R | 6, 1.00R | no | 0 of 23 |
| beyond the 5m swing point, fib 15m swing 0, every day | 18, 44.4 percent, -0.265R | 21, 28.6 percent, -0.565R | 2, 0.0 percent, -1.370R | 5, 1.81R | no | 0 of 23 |
| beyond the 5m swing point, fib 15m swing 0, straight days | 17, 41.2 percent, -0.311R | 20, 30.0 percent, -0.544R | 2, 0.0 percent, -1.370R | 5, 1.85R | no | 0 of 23 |
| beyond the 5m swing point, fib 5m swing 0, every day | 18, 44.4 percent, -0.310R | 21, 28.6 percent, -0.565R | 2, 0.0 percent, -1.370R | 5, 1.75R | no | 0 of 23 |
| beyond the 5m swing point, fib 5m swing 0, straight days | 17, 41.2 percent, -0.358R | 20, 30.0 percent, -0.544R | 2, 0.0 percent, -1.370R | 5, 1.79R | no | 0 of 23 |
| the extreme, fib 15m swing 0, every day | 1377, 30.6 percent, -0.008R | 2908, 30.1 percent, -0.037R | 826, 30.4 percent, -0.050R | 651, 3.35R | no | 16 of 23 |
| the extreme, fib 15m swing 0, straight days | 1097, 28.9 percent, -0.023R | 2331, 28.2 percent, -0.057R | 647, 28.7 percent, -0.097R | 519, 3.53R | no | 11 of 23 |
| the extreme, fib 5m swing 0, every day | 1322, 36.5 percent, -0.047R | 2807, 36.5 percent, -0.045R | 795, 38.1 percent, -0.003R | 627, 2.32R | no | 17 of 23 |
| the extreme, fib 5m swing 0, straight days | 1052, 35.9 percent, -0.043R | 2257, 34.8 percent, -0.067R | 620, 37.9 percent, -0.005R | 501, 2.40R | no | 12 of 23 |
