# Every concept, one line each: the rule, who says so, what checks it, what is open

The trader, 24 December 2026: "you only focus on what i tell you in a prompt and you forget all my sayings from earlier prompts and the things
you learned". It is a known fault of models. Every one of 18 tested got worse as the text grew
([Chroma](https://trychroma.com/research/context-rot)), and told bit by bit over a talk they did 39 percent worse on average than told at once
([Laban and others](https://arxiv.org/abs/2505.06120)). So nothing rests on memory:

1. **Before a script is written or changed, read this page and [his-trades.md](his-trades.md).** On this very day a second reader of entries was
   written beside the first and lost his stop, his target and two of his three places to enter.
2. **After every change run `python cockpit/lab/shown.py`**: the trades he showed, asked of the reader. One that was found and is lost stops the work.
3. **A new idea of his joins the table.** It never replaces a line he did not take back.
4. **What only weighs is never made a must**, before his own trades were asked. An FVG or a V as a must threw out his real SOL short.

| Concept | The rule as the code has it | From | Checked by | Open |
|---|---|---|---|---|
| Candles | The last closed one. Strength: the body is half of it or more. Pushed back: one wick is half or more. Else indecision. Then: a close past the candle before, only a wick past it, or inside. A candle alone is no entry | JeaFx [0:47, 6:07, 8:25, 17:32](https://www.youtube.com/watch?v=990oOC-bHxA), TTrades [0:05, 1:35, 6:13, 9:15](https://www.youtube.com/watch?v=sIcsLFSNoXM), [how a candle is built](https://databento.com/docs/examples/basics-historical/ohlcv-resampling) | `lab/tests/concepts.test.js`, `lab/train.py` | The halves are ours, no teacher names a number. JeaFx: colour does not matter. TTrades: the close decides. Passed 24 Dec: 20 of 20 by eye and by script, no drawing fault |
| Highs and lows | The swing points as Nexus names them: HH, LH, HL, LL, High, Low. On 5m and 15m they are the 1H's. The newest can still be forming. How Nexus names a high: not above the high before it, LH. Above it: HH when it is also above the last High or HH and no "Low" was named since, else High. Lows the same way round: LL below the last Low or LL with no "High" named since, else Low. Under 1H the solid line is the 1H's swing, the dashed one the chart's own (him, 205): read both. The dashed one has its names too (HH, LH, HL, LL), Nexus only does not write them (him, 206). Only points on the screen. Never a count of candles. Say what else sits there (PDH, PDL) | Him, 24 Dec (198), `engine/nexus-overlay.js` | `lab/concepts-check.js` (a second build), the chart itself | |
| Liquidity | A high or low where stops rest: last week, yesterday, last 4H, a finished session, equal highs or lows, a 15m swing. Taken by a wick, then a close back | Him, [LuxAlgo](https://www.luxalgo.com/library/concept/liquidity-sweep/), [Osler](https://www.newyorkfed.org/research/staff_reports/sr150) for stops in clusters | `lab/tests/liquidity.test.js` | Osler shows price runs on through stops as well. A sweep alone turns nothing (counted, features.md) |
| The V | Only where price swept a level the chart draws or came into a supply or demand zone (him, 24 Dec). A 15m swing alone is neither. From the CHoCH line down to the point and back to the line. Deep (1.5 average candles), both arms alike, sharp, no rest at the bottom | Him, [V recovery, 1:38](https://www.youtube.com/watch?v=GVNCBQ2I09E), [depth, width, sharpness](https://in.tradingview.com/script/xV5x5g20-Strong-V-DOL-FVG-Signals-ProjectSyndicate/) | `lab/v-shape.js`, the same test, 56 random turns by eye | The limits are ours. No source names a number. About 4 in 10 CHoCHs are a clean V. His SOL turn came back slowly |
| CHoCH, BOS | What Nexus writes at that close, nothing else | Him, `engine/market.js` | `lab/truth.py`, captures of TradingView | |
| Displacement | The break covers more ground in the same candles, and leaves an FVG | [TTrades, 0:30](https://www.youtube.com/watch?v=1oco9lesido) | FVG by Nexus' rule | It weighs |
| FVG | Three candles, the neighbours of a strong one do not touch. Used up once price came back to it (him, 24 Dec), by a wick too | Nexus, him | `lab/tests/liquidity.test.js`, `tests/fvg.test.js` | An FVG of a higher timeframe is a place, not told yet |
| Fibonacci | Only 0.5 of the leg, from the point to the furthest price since | Him | The same test | |
| The return | FVG edge, else the CHoCH line, else 0.5: the first that pays 1R outside an opposite 4H zone. An FVG left later moves the order there | Him, his four orders | `lab/shown.py` | Entry on an A or B leg itself |
| Stop | Behind the point and the place it stands in, 2 percent of the risk further. Of a tall zone the part price was in | His orders | `lab/shown.py`, `his-way.test.js` | |
| Target | A little before the next 4H zone. Not one price dipped into twice the day before | His orders | `lab/shown.py` | |
| Zones | The whole pause with its wicks, any length. A 4H zone whole up to 2.5 average candles | Him | `lab/ways.py`, `supply-demand.test.js` | Very tall 4H zones. Ranges |
| A and B | They stay on the chart beside a sweep, a gap and an order. To the near edge first, there they part. No way through a zone and back into it | Him | `lab/ways.py` | |
| EMAs | 8 and 14: the fast over the slow. Daily with it was the best single question of 31, and still no proof | Nexus, features.md | `tests` against TradingView | How the retest of the EMAs times an entry |
| Internal, swing | Both told for and against. The 4H internal is the bias | Him | `lab/truth.py` | |
| Sessions, levels | Berlin hours, the high and low of a finished one | Nexus | `tests/session-clock.test.js` | |

**Strong** is three of five: a big level, a place, a kill zone, a strong way back (an FVG or a V), the 4H with it. All four of his orders the
reader finds have three or more. It ranks. Whether it pays was never counted.

**Heard and not built yet**, both from the videos above and [Smart Risk](https://www.youtube.com/watch?v=WNkFCv0CJvI): the second sweep (after the
big low is taken, the small low made since is taken too, then the turn, 8:10), and the close past the first candle of the run into the sweep
(CISD, 6:52). They wait for charts of their own. No teacher shows a count.
