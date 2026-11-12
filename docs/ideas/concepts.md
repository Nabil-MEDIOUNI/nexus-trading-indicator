# The concepts ledger: what each concept did in the ideas studied so far

Read this before writing a new idea's map (the skill `studying-trade-ideas`, `references/idea-intake.md` section 6). A
concept that split noise from edge before is an early row of the new map. One that never lifted an event is a late row.
Each line names the idea and where its numbers are. Add to it when an idea closes a row of its map. Never copy a number
from here into a new idea as if it were that idea's result: every idea measures its own.

Ideas so far: idea 1 (London taking an untaken Asia level, a Session idea, `idea-01/`) and the wickless playground (the
wickless candle, closed 2026-11-13: it did not hold as a Session idea or as a Sprint idea, branch `wickless`, `play-wickless/`).

## Concepts that split noise from edge

| Concept | What it did | Where |
|---|---|---|
| The path to the event | The strongest splitter in both ideas. Idea 1: on the 75 percent of days London goes straight to the level every trade type sits near 0R, the edge lives on days London first moves the other way or pulls back. Wickless: the edge lives in the quiet case (the path not with the candle, no breakout, no run) | `idea-01/report-phase8.md`, `play-wickless/rules.md` round 16 |
| How many coins took the same side | Idea 1: skipping the event when 4 or more coins took the same side by the touch lifts the continuation, chosen walk forward | `idea-01/progress.md` round 4 |
| A fixed target in R, a little past 1R | Idea 1: 1.2R on the two main stories, 2R on the rare 15m reversal. Wickless: 1.5R held where 2R was uneven | `idea-01/report-phase8.md`, `play-wickless/rules.md` rounds 13 and 43 |
| A stop with room past the far side | Idea 1: the second sweep is the main loss of the 5m reversal (57.5 percent of its losers reach the target after the stop). 1 ATR(15m) past the far side made the continuation's fast trades fall from 23 to 2 percent | `idea-01/report-phase8.md` |
| The 15m change of character soon after the sweep | Idea 1: within 60 minutes, on a day that did not go straight, few trades and the most R a trade | `idea-01/report-phase8.md` K3 |
| The trader's fib on the 1H and 4H internal leg | Idea 1: where the sweep sits in a 4H internal leg reads the day (a shallow dip in a leg the trade's way reverses on half the days). On the 5m leg its 0.5 entry loses every year | `idea-01/report-phase8.md` |

## Concepts that did not lift an event

| Concept | What it did | Where |
|---|---|---|
| Facts at the touch, alone and in pairs | Idea 1: none of 571 fact values separates winners from losers on straight days, and screening millions of combinations did no better than the same facts shuffled across days | `idea-01/report-phase8.md` |
| Higher timeframe bias, session, volume, body size | Wickless: none lifts the 1m trade through the open by much | `play-wickless/rules.md` round 12 |
| An open inside a fair value gap or an order block | Wickless: no lift on 15m and 1h | `play-wickless/rules.md` round 32 |
| A higher timeframe's level as the trigger's place | Wickless: 4H wickless opens fail in the later period, daily ones are too rare. A 1m trigger at a session level taken sits at its twin as a real order | `play-wickless/rules.md` rounds 29 and 33 |
| A target at the next level | Wickless: weaker than a fixed R | `play-wickless/rules.md` rounds 20 and 34 |
| The hours of the day | Wickless: picked on a slice, lunch looked weak. On the rule's full set of trades lunch is as good as the rest | `play-wickless/rules.md` rounds 45 and the fourth reviewer |
| More coins for more trades | Wickless: ETH and SOL do not hold alone, and joined to BTC they take R and accounts away. A busy market gate does not rescue ETH | `play-wickless/rules.md` rounds 42 and 43 |
| The popular form of an idea | Wickless: the tap of the open that the source shows loses on every timeframe. The trade through the open is the side with an edge | `play-wickless/rules.md` rounds 6 to 10 |

| A small stop on a fast trade | Wickless: on candles the trade through a quiet wickless candle's open wins 46.5 percent at 1.5R over 19,600 trades (a coin flip wins 40). On Kraken's real fills it keeps +0.02 to +0.07R of +0.17R: the fills cost 0.2R a trade on the smallest third of stops, where the edge is | `play-wickless/rules.md` round 47 |

## What the method learned (the detail is in the skill)

- A reading on a slice of the trades is not a reading of the rule: build the one at a time chain after every filter.
- A fast idea is judged on the exchange's own trades, with the fill a moment after the trigger.
- A day that can be read is not always a trade that can collect it: check the move against the stop the trade needs.
