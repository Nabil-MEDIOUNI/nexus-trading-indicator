# Idea 3, phase 2, round p1: every year a judge

Written by `node cockpit/research/ideas/idea-03/yearly.js p1` (2026-11-08T09:26 UTC) on the plays of rounds p1 on 2019 to 7 November 2026. 8012 events, 32 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **0 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## No slice counts. The closest (30 trades a year or more), by the years won

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 of 8 | 5m line | 1 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3683 | 469 | 37.3 | 40 | -0.08 | -0.045 | 24, 28 | 35.2 35.3 37 40.3 38.4 36.3 34.2 39.2 |
| 0 of 8 | 5m line | 1 ATR past the extreme, storyR | the touch in London's first 2 hours | 3200 | 408 | 39.7 | 42 | -0.077 | -0.027 | 21, 24 | 40.3 37.7 39.6 42.4 40 38.9 37.5 40.8 |
| 0 of 8 | 5m line | 1 ATR past the extreme, storyR | every event | 3356 | 427 | 39.6 | 42.1 | -0.079 | -0.032 | 21, 24 | 40.5 36.9 40.3 41.7 39.5 39.4 37.9 40.5 |
| 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, storyR | the touch in London's first 2 hours | 2962 | 377 | 39.5 | 42 | -0.08 | -0.012 | 19, 25 | 38.3 36.6 40 42.5 40.4 38 37.6 40.7 |
| 0 of 8 | 5m line | 1 ATR past the extreme, 1.5R | every event | 3861 | 492 | 37.2 | 40 | -0.081 | -0.047 | 27, 33 | 35.1 35 37.7 40 38 36.7 34.5 38.5 |
| 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, storyR | every event | 3118 | 397 | 39.5 | 42.1 | -0.083 | -0.019 | 18, 23 | 38.5 35.8 40.8 41.8 39.9 38.7 38 40.3 |
| 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3397 | 433 | 37.1 | 40 | -0.083 | -0.028 | 27, 34 | 33.1 34.1 37.6 40 38.6 36.1 34.6 39 |
| 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, 1.5R | every event | 3574 | 455 | 37.1 | 40 | -0.084 | -0.031 | 28, 39 | 33.1 33.7 38.3 39.6 38.1 36.6 34.9 38.3 |
| 0 of 8 | 5m line | 0.5 ATR past the extreme, storyR | the touch in London's first 2 hours | 3379 | 430 | 36.6 | 40 | -0.118 | -0.053 | 14, 22 | 38.8 35.6 36.5 38.9 37.1 34.5 34.5 38.4 |
| 0 of 8 | 5m line | 0.5 ATR past the extreme, storyR | every event | 3544 | 451 | 36.5 | 40.1 | -0.122 | -0.056 | 21, 35 | 39.7 35.3 37 37.9 36.7 35.1 34.4 38 |
| 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, storyR | the touch in London's first 2 hours | 3129 | 398 | 36.3 | 40 | -0.126 | -0.034 | 12, 24 | 36.8 35.1 36.4 39 37.1 33.9 34.3 37.7 |
| 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, storyR | every event | 3294 | 420 | 36.2 | 40 | -0.13 | -0.038 | 14, 27 | 37.9 34.7 37 37.8 36.7 34.6 34.2 37.3 |
| 0 of 8 | 5m line | 0.25 ATR past the extreme, storyR | the touch in London's first 2 hours | 3177 | 405 | 35.3 | 39.1 | -0.133 | -0.077 | 18, 35 | 34.6 36.9 36.5 36 33.6 34.9 34.4 35.9 |
| 0 of 8 | 5m line | 0.25 ATR past the extreme, storyR | every event | 3331 | 424 | 35.4 | 39.2 | -0.133 | -0.077 | 18, 36 | 36 36.2 37 34.9 33.6 35.6 34.8 35.7 |
| 0 of 8 | 5m line | 0.5 ATR past the extreme, 1.5R | every event | 3783 | 482 | 35.2 | 40 | -0.134 | -0.078 | 18, 37 | 37.1 33.1 35.6 37.8 35.5 34.3 33.6 35.5 |
| 0 of 8 | 5m line | 0.5 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3607 | 459 | 35.2 | 40 | -0.134 | -0.078 | 21, 41 | 36.1 33.1 35.1 38.7 35.6 33.4 33.7 35.8 |
| 0 of 8 | 5m line, cancel on a change against | 0.25 ATR past the extreme, storyR | the touch in London's first 2 hours | 2945 | 375 | 35.1 | 39.2 | -0.137 | -0.058 | 13, 32 | 34.7 35.5 36.9 36.1 33.7 34.7 34.3 35 |
| 0 of 8 | 5m line, cancel on a change against | 0.25 ATR past the extreme, storyR | every event | 3099 | 395 | 35.2 | 39.2 | -0.138 | -0.059 | 17, 38 | 36.2 34.8 37.4 35 33.7 35.5 34.8 34.9 |
| 0 of 8 | 5m line | 0.25 ATR past the extreme, 1.5R | every event | 3493 | 445 | 35 | 40 | -0.139 | -0.086 | 13, 30 | 36.6 35.9 35.9 35.6 33.5 34.5 33.7 36.3 |
| 0 of 8 | 5m line | 0.25 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3333 | 424 | 35 | 40 | -0.141 | -0.088 | 18, 36 | 36 36.4 35.4 36.5 33.3 33.6 33.5 36.5 |
| 0 of 8 | 5m line | the extreme, 1.5R | the touch in London's first 2 hours | 2858 | 364 | 35 | 40 | -0.142 | -0.098 | 13, 33 | 35.2 36.4 35.8 32.6 33.6 33.3 34.4 40.3 |
| 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, 1.5R | every event | 3511 | 447 | 34.8 | 40 | -0.144 | -0.059 | 14, 36 | 35.2 31.9 36 37.4 34.8 33.9 33.6 35 |
| 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3336 | 425 | 34.8 | 40 | -0.144 | -0.058 | 12, 31 | 34.1 32.1 35.5 38.4 34.8 32.9 33.8 35.3 |
| 0 of 8 | 5m line | the extreme, 1.5R | every event | 2992 | 381 | 34.9 | 40 | -0.145 | -0.094 | 15, 38 | 35.9 35.8 36 31.6 33.5 34.4 34.4 39.4 |
| 0 of 8 | 5m line, cancel on a change against | 0.25 ATR past the extreme, 1.5R | every event | 3242 | 413 | 34.6 | 40 | -0.15 | -0.069 | 13, 34 | 36.8 33.8 36.1 35 32.9 34.2 33.6 35.8 |
| 0 of 8 | 5m line | the extreme, storyR | every event | 2820 | 359 | 34.6 | 38.8 | -0.151 | -0.094 | 16, 39 | 33.1 35 36.8 31.4 34.4 34.4 33.6 38 |
| 0 of 8 | 5m line, cancel on a change against | 0.25 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3083 | 393 | 34.5 | 40 | -0.152 | -0.07 | 13, 33 | 36.2 34.4 35.6 36 32.7 33.2 33.3 36.1 |
| 0 of 8 | 5m line | the extreme, storyR | the touch in London's first 2 hours | 2690 | 343 | 34.5 | 38.8 | -0.152 | -0.097 | 16, 38 | 32.2 35.7 36.3 32.1 33.9 33.1 33.1 38.8 |
| 0 of 8 | 5m line, cancel on a change against | the extreme, 1.5R | the touch in London's first 2 hours | 2648 | 337 | 34.4 | 40 | -0.158 | -0.082 | 13, 37 | 35 34.8 35.8 31.2 33.8 32.4 33.7 39.7 |
| 0 of 8 | 5m line, cancel on a change against | the extreme, 1.5R | every event | 2781 | 354 | 34.3 | 40 | -0.16 | -0.079 | 13, 40 | 35.8 34.1 36.1 30.3 33.7 33.7 33.7 38.8 |
| 0 of 8 | 5m line, cancel on a change against | the extreme, storyR | every event | 2624 | 334 | 34.3 | 38.9 | -0.161 | -0.075 | 12, 38 | 32.8 33.6 37 30.9 34.9 33.3 33.2 37.4 |
| 0 of 8 | 5m line, cancel on a change against | the extreme, storyR | the touch in London's first 2 hours | 2494 | 318 | 34.1 | 38.9 | -0.163 | -0.077 | 9, 32 | 31.8 34.3 36.5 31.7 34.4 31.8 32.5 38.2 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 39.7 | 0 of 8 | 5m line | 1 ATR past the extreme, storyR | the touch in London's first 2 hours | 3200 | -0.077 | -0.027 |
| 39.6 | 0 of 8 | 5m line | 1 ATR past the extreme, storyR | every event | 3356 | -0.079 | -0.032 |
| 39.5 | 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, storyR | the touch in London's first 2 hours | 2962 | -0.08 | -0.012 |
| 39.5 | 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, storyR | every event | 3118 | -0.083 | -0.019 |
| 37.3 | 1 of 8 | 5m line | 1 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3683 | -0.08 | -0.045 |
| 37.2 | 0 of 8 | 5m line | 1 ATR past the extreme, 1.5R | every event | 3861 | -0.081 | -0.047 |
| 37.1 | 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3397 | -0.083 | -0.028 |
| 37.1 | 0 of 8 | 5m line, cancel on a change against | 1 ATR past the extreme, 1.5R | every event | 3574 | -0.084 | -0.031 |
| 36.6 | 0 of 8 | 5m line | 0.5 ATR past the extreme, storyR | the touch in London's first 2 hours | 3379 | -0.118 | -0.053 |
| 36.5 | 0 of 8 | 5m line | 0.5 ATR past the extreme, storyR | every event | 3544 | -0.122 | -0.056 |
| 36.3 | 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, storyR | the touch in London's first 2 hours | 3129 | -0.126 | -0.034 |
| 36.2 | 0 of 8 | 5m line, cancel on a change against | 0.5 ATR past the extreme, storyR | every event | 3294 | -0.13 | -0.038 |
| 35.4 | 0 of 8 | 5m line | 0.25 ATR past the extreme, storyR | every event | 3331 | -0.133 | -0.077 |
| 35.3 | 0 of 8 | 5m line | 0.25 ATR past the extreme, storyR | the touch in London's first 2 hours | 3177 | -0.133 | -0.077 |
| 35.2 | 0 of 8 | 5m line | 0.5 ATR past the extreme, 1.5R | the touch in London's first 2 hours | 3607 | -0.134 | -0.078 |
