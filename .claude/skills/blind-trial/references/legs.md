# The legs of A and B are trades too

His word, 23 December 2026: "why didn't you just traded the A/B scenario itself? you know there's continuation, reversal,
retracement". A way is no forecast to look at. Each leg of it is one of three trades, or none.

| Leg | What it is | The event that starts it | Entry | Stop | Target |
|---|---|---|---|---|---|
| **Reversal** | Price turns at a place | The card (`confirmation.md`): taken, closed back, control changed | The way back into the turn | Behind the whole place (`his-trades.md`) | Just before the next 4H zone |
| **Continuation** | Price broke structure and goes on | A close past the last 1H or 4H swing, then the way back, then a small turn on the 15m | The way back into that small turn: line, half (higher low to high) or gap | Behind the whole place the way back reached (`his-trades.md`) | Just before the next 4H zone, or the last 4H swing |
| **Retracement** | The way back itself, against the leg | The leg reached a place, and a 15m turn there | As a reversal, on the 15m | Beyond the high of the leg | Just before the next 4H zone, as every trade of his. Half of the leg is only a name on the chart |

- Entries only 08:00 to 22:00 Berlin. A trade may close at any time.
- A lower high or a higher low is where one leg ends and the next begins. That is the place to look, not the far end.
- JeaFx on continuation: the trend, the new low, the way back that fills the gap and reaches the supply that made the drop, a small
  turn there, the next low as target. You lose the last one, when the trend ends.
  ([How to trade continuations](https://www.youtube.com/watch?v=RvO3iQjXui0) 02:47 to 05:04, 17:26. Its results are two trades: no proof)
- TTrades on the day: London makes the day's high or low, New York first comes back into London's range, then goes on.
  ([London Reversal, New York Continuation](https://www.youtube.com/watch?v=y6SnEdASVLY) 0:05 to 1:06, 8:09. Hand picked examples)

## Drawing A and B

1. **Always both, A and B** (his word, 24 December: "is there a bug now you only draw A without B?"). At the start, at a place reached, and
   when structure breaks. Each goes to the near edge of the nearest zone on its side, or to the last high or low when no zone is near. A way
   with less than one average 4H candle to go says "little room": it is drawn, and it is no trade. Whether a way pays is the "ways" test in
   [backbone.md](backbone.md). Both stay until price confirms one or comes to its end. Then a new picture is read from there.
   The step back on each way, half of its first leg, is where an entry could wait.
2. As the structure lines run: from swing to swing. A leg out, a smaller way back, a leg on. No leg longer or faster than the real
   legs on that chart, and no end outside the prices in view.
3. Beside each way: the event that starts it and the price that proves it wrong.
4. **What changes the mind:** a close past a way's wrong price, a 1H or 4H break of structure, a named level taken and closed back.
   Then both ways are drawn again. Waiting long changes nothing.

## Counted (23 December 2026, `cockpit/lab/leg.js`, one half of the Study weeks)

| The continuation | Trades | R a trade | Better than random by |
|---|---|---|---|
| 1H leg, after a small turn | 1,004 | +0.017 | +0.046 (t 0.7) |
| 1H leg, limit at half | 545 | -0.011 | +0.051 (t 0.7) |
| 4H leg, after a small turn | 489 | -0.021 | -0.008 (t -0.1) |
| 4H leg, limit at half | 35 | -0.274 | -0.311 (t -1.3) |

Inside the 1,004: the 1H EMAs with the trade 441 trades, better by +0.141 (t 1.6), against it -0.032. Any kill zone +0.048, outside
+0.044: the kill zone alone sorts nothing. Back to 50 to 62 percent of the leg +0.135 (t 1.3), deeper about 0. Clues to check on
charts, no rules. These were 19 looks at once.
