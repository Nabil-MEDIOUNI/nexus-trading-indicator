# A11: the real Claude's score on the translation set

Run on 2026-11-25 with `python cockpit/tools/test-world/translation-score.py`, the real local Claude, through the server's
own way of asking (simulator_conditions.ask and proposal). Each answer judged by what it finds on a 90 day test world of
two markets (tools/test-world/translation-judge.js), never by its words.

**Score: 10 of 12 judged by what they find, and 5 of 5 statements the engine has no fact for refused (15 of 17 counted together).** The set has no drawing yet: they come with A3, so a11-001 is not done. About 18 seconds an answer (one took 131 s).

| Id | Part | His words | Verdict | Why |
|---|---|---|---|---|
| c1 | context | The swing structure of the daily, the 4H and the 1H sets the direction | same | the same windows on a buy and on a sell |
| c2 | context | I trade in the killzones: London, NY AM and NY PM | same | the same windows |
| c3 | context | A session's high or low was taken, the liquidity is taken | same | the same windows |
| c4 | context | Equal highs or lows are liquidity | same | the same windows |
| c5 | context | The EMAs confirm the direction | same | the same windows |
| p1 | point of interest | An untouched Asia level, a level that was not taken yet | same | the same windows |
| p2 | point of interest | The previous day's high or low | same | the same windows |
| p3 | point of interest | The previous 4H high or low | miss | 15,476 windows against 18,240 on a buy |
| p4 | point of interest | A fair value gap the price has not filled | miss | 37,787 windows against 40,320 on a buy |
| p5 | point of interest | The fib 0.5 of the 1H or 4H internal leg | same | CANNOT, as it should |
| p6 | point of interest | A well tested level | same | CANNOT, as it should |
| e1 | entry | A closed 5m CHoCH or BOS in the direction is the trigger | same | the same windows |
| e2 | entry | The 15m closed back above the level | same | CANNOT, as it should |
| s1 | stop | The stop goes beyond the swing that started the leg | same | the same price at 600 closes |
| t1 | target | The target is the next well tested level, between 1R and 3R | same | CANNOT, as it should |
| t2 | target | The target is the opposite session's high or low | same | CANNOT, as it should |
| i1 | invalidation | The trade is off once the killzone is over | same | called off at the same closes |

## The two misses

- **p4, a real miss.** Claude checks for any 5m gap and leaves out "the price has not filled" (the gap's `touched: no`).
  The fix is in the prompt: say that a gap's `touched` field carries "filled" and "not filled". Taken into Chapter 3's
  translation work.
- **p3, two readings.** Claude takes the 4H candle's high as passed when a 5m candle's high goes over it, the set when the
  price closes over it. His words fit both. This is the kind of fork A3 shows on the idea card for him to pick, not a
  translation error to fix. The set keeps its reading until he picks.

## Against yesterday

Phase 13a (2026-11-24) found 12 of the 17 checkable by the reader. Today 12 of 12 checkable were judged by behaviour, 10
of them the same, and all 5 that ask a fact the engine has not were refused honestly. A2's fib now exists as a level, but
not inside a check, so p5 stays CANNOT: a step reaching a fib level is for A1's shape 2.
