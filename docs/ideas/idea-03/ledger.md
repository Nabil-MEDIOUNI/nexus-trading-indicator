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

## Open

| Question | Next step |
|---|---|
| What tells the trader's drawn days (16 of 20 won) from the undrawn days of the same weeks (1 of 11)? | The trader's answer (2026-11-08): the undrawn days are for the system to figure out. The cards of the 11 against the 20, fact by fact, then the same facts on every year |
| Does the first story to form decide (the push first means continuation, the 5m change of character first means reversal)? | Round 5: one decision at the touch, every year, the scoreboard and both sets of locked trades |
| What makes the 60 percent losers of every path lose? | A card for every trade of every path, one cause each from a fixed list, counted per path |
| The four paths (5m and 15m, reversal and continuation) as one decision at the touch | After the causes are counted |
