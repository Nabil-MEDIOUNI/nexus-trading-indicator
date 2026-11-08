# Idea 3: the ledger, every question asked and its answer

Read before every round. A closed question is not asked again without new data. The scoreboard is `scoreboard.md`,
the rules before each run are in `rules.md`, the trades on the Backtest page come from `post2.py`.

## Closed

| Question | Answer with its numbers | Where |
|---|---|---|
| Does the trader's 5m trade (the line, the stop at the extreme) pay on every event? | No. 33.7 percent, -0.086R, 38 accounts passed and 51 failed, 2019 to 2026 | `scoreboard.md` B0 |
| Is the stop the problem of the 5m trade? | Partly. A stop 1 ATR past the extreme lifts it to 39.6 percent, still -0.079R | `round-p3-1.md` |
| Does a limit waiting for the price to come back pay (the 5m line, the 15m line, the Asia level)? | No, on every timeframe and side. The trades that come back are the weak ones | rounds 1, 2, p3-3 |
| Does moving the stop to the entry at +1R help? | No, it costs more winners than it saves (G1 +0.258 to +0.173R on the racer) | `round-5.md` |
| Does a 15m change of character within 60 minutes pay as a reversal (G1)? | Yes, 41.5 percent at 2R, +0.173R, 14 passed and 5 failed, but it finds 3 of the 23 locked winners | `scoreboard.md` |
| Does continuation after a fake move pay (C5)? | Yes, 50.3 percent at 2R, +0.485R, 15 passed and 0 failed, the skips chosen walk-forward | `report-phase3.md` |
| Do G1 and C1 clash on the same coin and day? | 23 days, never holding a trade at the same time | `rules.md` 10:33 |
| Do coin filters chosen on 2022 to 2025 hold on 2019 to 2021? | No (the round 3 finalists failed) | `judge.md` |
| Where does the trader put the stop? | 0.01 to 0.08R past the sweep extreme on 24 of 26 drawn trades, the same as B0 | `cards-locked.md` |
| Where does the trader put the target? | On a level the story points to (Asia side, PDH, PDL, a 5m or 15m swing point, a gap) at 1.04 to 2.03R, else 1.5R | `cards-locked.md` |
| What separates the trader's drawn days from the others in the same weeks? | The days: on the drawn days the same 5m trade won 16 of 20 (+26.7R), on the 11 days not drawn it won 1 (-9.0R). 9 of the 11 were longs. The trader drew each trade at its 5m change of character, the outcome not known (the trader, 2026-11-08) | `cards-locked.md`, 2026-11-08 |
| Which story did the 11 undrawn days of 17 Oct to 7 Nov tell? | Continuation on 6 (LINK 17 Oct, BNB and JUP 21 Oct, ATOM 22 Oct, JUP and LTC 24 Oct): the push fired first and won 1.5R, before the 5m reversal trigger came and lost. Reversal on 1 (ALGO 26 Oct, +1.2R in 6 minutes). Choppy on 4 (ADA 17 Oct, LTC 17 Oct, DOGE 2 Nov, JTO 3 Nov): no drawing. The 7 are drawn and locked on the Reviews page, named "Claude, after the day", counted apart on the scoreboard | `cards.js b0`, `play3.py CX15`, 2026-11-08 |
| Does the first story to form decide the side (round 5)? | It picks a side, but on every touch it is a coin flip: D1 40.1 percent at 1.5R, +0.005R, 781 trades a year. The 5m reversal when it forms first: 36.2 percent, +0.001R | `scoreboard.md` D1 to D3 |
| Does a combination of 24 facts per story pick the winners (round 6)? | Barely: the push 42.8 against 42.1 percent, the reversal 40.9 against 36.1, better in 2 and 3 of 5 test years | `model.py`, 2026-11-08 |
| Do the facts never tested before help alone (phase 4 rounds 1 to 4: RSI regimes, volume against its time of day, absorption, the regime, the draw, displacement, SMT, EMAs, a gap)? | Not walk-forward on any path. Over every year: absorption at the touch lifts the continuation to 46 to 47 percent at 2R (about 24 trades a year), every reversal is better when the daily trend runs the push`s way | `context.js`, `wf2.js` skip and take, 2026-11-08 |
| Do pairs of facts (AND) help (round 5)? | CX2 to 40.8 percent at 2R, +0.187R, better in 4 of 5 test years. The 5m reversal from -0.081R to 0.000R, the pair chosen most: a retrace first with the higher timeframe on the trade`s side | `wf2.js pairs` |
| Is there a 5m reversal that pays? | B0RD: the 5m trade when London retraced first and the daily swing points the trade`s way: 238 trades (30 a year), 44.1 percent, +0.167R, 4 accounts passed and 0 failed, above 0R in 6 of 8 years. It finds 1 of the trader`s 23 locked winners | `derive.js`, `scoreboard.md` |
| G1, C5 and B0RD as one decision, one trade per coin and day | 140 trades a year, 44.7 percent, +0.265R, 32 accounts passed and 5 failed, at 0.5 percent 15 and 0 | round 6 |
| What does every touch do (phase 5, 8,004 touches 2019 to 2026)? | Half an Asia range back first (a reversal day) 30.0 percent, half a range further first (continuation) 45.7, neither (chop) 24.3, steady every year | `discovery.md` |
| Where do the 5m reversal`s losers come from? | 55 percent fall on continuation days (the trade wins 19.2 percent there), 25 percent on chop (28.8), 20 percent on reversal days (57.6) | `discovery.md` section 6 |
| What tells a reversal day? | No single fact moves the reversal share far from 30 percent (the best 35.7). The 15m change of character forms on 56.5 percent of reversal days and 19.1 of continuation days. The first 5m change of character comes at a median 37 minutes on reversal days, 58 on continuation days. The sweep goes a median 1.2 ATR past the level on reversal days. The first level reached back: the previous 4H high or low or the London open (88 percent together) | `discovery.md` section 2 |
| What tells a chop day? | A wide Asia: an Asia range 2 times its median or more is chop 45.7 percent of the time, under 0.75 times only 10.4 | `discovery.md` section 5 |
| Why does the 5m reversal lose 42 percent even on reversal days (516 losers)? | Stopped deep then the target 39 percent (a second sweep, a median 1.27R past the stop), stopped by a little then the target 27 percent (0.22R past), went 1R or more but the target was further 18 percent (best 1.29R, target 1.75R), against in full 10, filled late 5 | `discovery-trigger.md` A |
| Does the day show at the 5m trigger? | Yes, far more than at the touch: the 15m RSI 50 to 60 on the trade`s side 77.6 percent reversal days (116 trades), the 5m swing with the trade 68.7 (131), the 5m EMAs with it 62.8 (218), a push under 0.5 ATR 52.5 (628), the trigger within 30 minutes 48.9 (988). Against: the trigger 61 to 120 minutes after 18.1 (1,043), the 5m RSI under 40 on the trade`s side 11.0 (601). Even there the trade wins 33 to 39 percent: the stop at the extreme meets the second sweep | `discovery-trigger.md` B |
| Phase 6 categories that hold walk-forward | The 5m reversal as a market at the trigger`s close, the stop 0.25 ATR past the extreme (RVM), K8 a retrace first with the daily on the trade`s side: 50.6 percent, +0.201R, 6 passed and 1 failed on the test years. The continuation at the first close: K1 a fake move first and K2 absorption at the touch, at 2R 42.3 percent, +0.240R, 17 passed and 2 failed, at 1.5R 50.9 percent. RVM alone finds 18 of the 23 locked winners | `categories.js`, `round` rows P6 s2 and s3 |
| The book of idea 3 (BOOKR: G1, C5, the 5m reversal K8, the continuation after absorption, one trade per coin and day) | Test years 2022 to 2026: 206 trades a year, 46.6 percent, +0.287R, 30 accounts passed and 4 failed at 1 percent, 14 and 0 at 0.5. Above 0R in all 8 years. On the Backtest page (`post3.py`, 1,276 trades) | `book.js`, 2026-11-08 |
| Does the geometry`s stop help G1? | No: 0.25 ATR past the extreme lowers G1 to +0.06R, the target moves away with the risk | P6 s5 |
| Does the book do better on the coins that held before (phase 7 item 5)? | No: keeping each test year only the coins above 0R on the years before leaves 176 trades a year, 46.5 percent, +0.290R, 24 accounts passed and 2 failed against the whole book's 206, 46.6, +0.287R, 30 and 4. Every coin is above 0R over 2019 to 2026, SOL the weakest (+0.045R), ATOM and LINK the best (+0.47R, +0.43R) | `book2.js`, 2026-11-08 |
| Does a risk per category help (phase 7 item 6)? | No: 1 percent on the categories above the book on the years before (C5, absorption), 0.5 percent on the others (G1, the 5m reversal) gives 21 passed and 2 failed against 30 and 4 at 1 percent on all | `book2.js` |

## Open

| Question | Next step |
|---|---|
| What tells the trader's drawn days (16 of 20 won) from the undrawn days of the same weeks (1 of 11)? | The trader's answer (2026-11-08): the undrawn days are for the system to figure out. The cards of the 11 against the 20, fact by fact, then the same facts on every year |
| Does the first story to form decide (the push first means continuation, the 5m change of character first means reversal)? | Round 5: one decision at the touch, every year, the scoreboard and both sets of locked trades |
| Where must the stop sit on the reversal days so the second sweep does not take it, and where does price first turn back (the target)? | Phase 5 next: the deepest point after the trigger and the first level back, by reversal day |
| What makes the 60 percent losers of every path lose? | A card for every trade of every path, one cause each from a fixed list, counted per path |
| The four paths (5m and 15m, reversal and continuation) as one decision at the touch | After the causes are counted |
