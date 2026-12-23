# The training: from a chart read by eye to a script that reads the same

His word, 23 December 2026, night: "hundreds of random charts", "you never can know what market and day, and future of the chart so
we're honest", "make sure not to forget and passing levels", "don't wait for me to answer", "verify the verifications", "i expect the
scripts that run with no ai to have same capabilities", "have the power of waiting and know what to skip", "a position is at least
1R/1R", "be careful of repaint". This page is the plan and the state. Change it in the same turn as the work.

## The levels. One is passed on charts nobody saw before, never on the ones it was learned from

| Level | What must be right | Passed when | State |
|---|---|---|---|
| 1 Places | Supply, demand, named highs and lows, the bias | Two readers who do not see each other agree on 9 of 10, over 20 charts | Running |
| 2 The turn | Low, bounce, higher low, close over the bounce. The same candle | 9 of 10 the same candle, or both say none | Running |
| 3 The order | Entry, stop, target as in `his-trades.md`, 1R or more, 08:00 to 22:00 | Each price within a tenth of the risk, 9 of 10 | Running |
| 4 Waiting | When to skip, when to take an order off, when the mind changes | Same decision 9 of 10, each skip with its reason | Running |
| 5 The script | The same orders and skips as the readers, without AI | 9 of 10 over 30 new charts, every difference explained and settled from the candles | Script being written |
| 6 The code is true | Below, "How a script is trusted" | Every line yes | Partly |
| 7 The money | Study weeks, then Check weeks once, then accounts | The bar of the trial, frozen before (`SKILL.md`) | Not started |

## A round

1. **Deal** 3 charts of the school on the training desks (`desk` below). Two fresh readers read the same 3, each on its own desk.
2. **Log** each decision before the next candle, one JSON line: day, time, kind, side, prices, reason.
3. **The script** reads the same charts. Nobody tells it what the readers did.
4. **Compare** line by line. Each difference has one of four causes: a rule with two meanings, a reader's slip, a bug, or a rule that
   is missing. Settle it from the candles, never by who won.
5. **Change one thing**, with a test. A rule that came from a chart is tried on new charts, never on that one.
6. **The prompter**: every third round a fresh agent reads his words and this page, and asks what was forgotten, what is unproved and what
   to do next. Its list goes under "Open".
7. **Write** the round into the table below. A win or a loss is never the mark. The mark is: did it follow the plan, and was the plan right?

Why so: people learn to read by many cases with quick, honest feedback and by going back over each one
([Klein's four, in this paper](https://www.cambridge.org/core/product/8617E24876A7EACAFCAF96807B71C850/core-reader)). A copy of an expert that
only saw the expert's own cases gets lost after its first small slip, so the expert must also judge the cases the copy got itself into
([DAgger](https://arxiv.org/abs/1011.0686)). That is step 3 and 4: the script's own orders are judged too, not only the readers'.

## How a script is trusted

| Question | How it is answered | State |
|---|---|---|
| Does it see the future? | Cut the candles at each order and read again: the same order. As in [freqtrade's lookahead analysis](https://codeclimate.com/github/freqtrade/freqtrade/docs/lookahead-analysis.md/source) | Test in `lab/tests` |
| Does it repaint? | Only closed candles decide. What was said at a close is compared with what is said of it later | Same test |
| Is one side treated otherwise? | The market turned upside down gives the same orders upside down | Test |
| Is the trade played right? | The strict player, minute by minute. In one minute that holds stop and target, the stop counts | `position_result.py` |
| Would another program say the same? | A second one, written from the rules and not from the code. Two engines often differ ([arXiv 2603.20319](https://arxiv.org/abs/2603.20319)) | Open |
| Is live the same as the backtest? | `live-vs-backtest.js`, trade for trade | Once the script is a setup |
| Is the count itself honest? | A coin for each side must find nothing | `reader_count.py --flip` |

What can be made certain: that the code does what the rules say. What no test can make certain: that a rule earns money next month.
That is only ever a chance, measured on days it never saw. Say it so.

## Gaps, by eye (the layer is off)

- A gap: three candles, the first and the third do not touch. Look after a strong candle, one and two timeframes lower too.
- He enters in it, and he sets his stop beyond it. JeaFx waits until the whole gap is filled and price reaches the zone behind it, because
  the near edge gives a poor stop ([FVG vs IMB](https://www.youtube.com/watch?v=Gtf13RaDD_o) 1:00, 5:03, 9:05). So write down both prices.
- It is known only when the third candle closed. An entry inside a gap still being made is seeing the future.

## Stop and target

- The stop where the idea is wrong: under the swing low that holds the structure, behind the zone. Not inside the zone, not at a smaller low
  ([JeaFx on stops](https://www.youtube.com/watch?v=_D1MYH6D7jc) 5:02 to 8:05). The same as his own trades.
- The target before a supply or demand to the left with an open gap leading to it, or the next swing
  ([JeaFx on targets](https://www.youtube.com/watch?v=SQcClV0wY0k) 2:01 to 7:05). He asks for 3R there. The trader asks for 1R or more.
- No moved stop and no part taken off: his account rules.

## The training desks

His desk is 1111 and his chart is his. Readers use desks of their own, with their own days: folder
`NEXUS_JOURNAL_DIR=<folder>`, `NEXUS_WARM=0`, `NEXUS_TRAY=0`, `NEXUS_NOTIFY=0`, ports 1191 and 1192. The same variable before
`playground.py` moves that desk. Stopped by its own pid when the round is done.

## The rounds

| Round | Charts | Level 1 | Level 2 | Level 3 | Level 4 | What changed |
|---|---|---|---|---|---|---|
| 0 | 6, one read twice | same demand, same supply | same candle, not his | 99.10 and 99.28, not his | both waited | `his-trades.md` |
| 1 | 3, two readers | bias 3 of 3, zones near price mostly, the 4H supply's edge not | 2 of 3 first turns the same candle, one read by one alone | entry within 0.01 on 2 of 2 shared orders, stop and target on 1 of 2 | the same turns left out on Friday, not on Thursday | `his-trades.md`, Decided. Orders end at 22:00, a silent market says so |

## Open

- His word on chart 6 (`his-trades.md`, "Open").
- The script on round 1, its rules made from it, so no proof: his SOL order within 3 percent of the risk, both his selections on the
  same candle. Monday 10:00 the same turn, entry and stop as both readers, another target (97.96, theirs 100.20).
- The code misses a zone both readers drew (4bceed6fa8, 4H demand 97.93 to 100.18): the move after it closed 0.14 short of one range.
  Count how often that happens before changing the zone rule.
- Thursday 10:15 and 19:00 the script sold against the 4H, no reader named these turns. New charts say who slips.
