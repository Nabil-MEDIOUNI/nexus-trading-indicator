# The chart reader's eyes

Item s0.14, 2026-10-26. `shoot.js` takes pictures of the Cockpit's own chart at a moment, one per timeframe, for the chart
reader of section 0.1. Nothing is drawn by the research: the page is the Cockpit's chart in a replay cut at the moment, with
the trader's indicators as the chart draws them.

## How to use it

Write a moments file, a list of `{ "id", "coin", "at", "tfs" }`. `at` is the moment in UTC milliseconds on a whole minute,
`tfs` is optional and holds all five timeframes (`1d`, `4h`, `1h`, `15m`, `5m`) when left out. The id names the files, so it
holds letters, digits, dots and dashes only.

```
node cockpit/research/autopsy/09_concepts/03_reader/shoot.js <moments.json> <output folder>
```

A batch of more than a few moments runs detached through `run_detached.ps1`. Without `--url` the script starts the probe
server itself: port 8765, `NEXUS_WARM=0`, `NEXUS_SUPERVISE=0`, the detector and the backtest refresh off, and
`NEXUS_JOURNAL_DIR` on the data copy in `%LOCALAPPDATA%\nexus-cockpit\research\concepts\probe-data` (copied once on
2026-10-26, the trader's `cockpit\data` is never written). It refuses to start when anything listens on 8765 and stops the
server by its pid at the end, also after a failure. With `--url http://127.0.0.1:8765` it uses a server the caller started
and leaves it running.

What it writes in the output folder:

- `<id>-<tf>.png`, 1440 by 900, the whole page as the trader sees it, the watchlist panel folded (it shows today's prices).
  A timeframe that fails a check gets no picture.
- `<id>.json`: the moment, the coin, and per timeframe the address, the way the replay was placed, the last closed candle,
  the forming candle, the number of candles, the structure labels and session boxes drawn, the modules shown, the time
  taken and the file. A failed timeframe carries the reason instead.
- `probe-server.log`, and `probe-server.pid` while the server it started runs.

The exit code is 0 when every picture passed, 1 otherwise. The pure parts are tested in
`cockpit/tests/concepts-reader.test.js` (`node --test cockpit/tests/concepts-reader.test.js`).

## The checks before a picture

1. The chart stands in a replay at exactly the moment.
2. The last closed candle on the chart is the one the moment closes: the candle whose close is at or before the moment. A
   chart that shows a later candle, or stops earlier, fails and gets no picture.
3. A forming candle is allowed only when it opened before the moment. The Cockpit builds it from the 1m candles up to the
   moment, as TradingView's replay does. At 15:45 the 15m chart ends on the 15:30 candle with nothing forming, and the 1H
   chart ends on the 14:00 candle closed and the 15:00 candle forming.
4. The higher timeframe candles the chart holds for its drawings (15m, 1H, 4H, Daily by timeframe) are all there, and none
   opened after the moment.
5. The EMA is drawn on the cut candles, the structure labels are drawn, the session boxes are drawn on 15m and 5m, the Nexus
   table is switched off (painted with `--table`), no cover picture lies on the chart, and nothing moved in the 400 ms before the picture.

## How the replay is placed, and two things found in the Cockpit

The address `/chart/<COIN>/<tf>?at=<UTC minute>` places the replay correctly only inside the 1500 candles of the live chart
(about 62 days on 1H, 15 days on 15m). For an older moment the page loads the live chart and then starts the replay at the
moment on those live candles, so the chart shows two candles of 2026 under a 2024 moment. The check catches it every time
(the `addressWhy` field of the json). The script then places the moment the way the Lab places an old trade
(`ChartView.chart.load` with `until` and `replayAt`, `chart-view.js` jumpTo), and the json says `"via": "load"`.

The second: a load started while the chart's view sits at the left edge of its candles takes the older live candles that
`loadOlder` was asking for and puts them in front of the moment's candles (`loadOlder` reads the old first candle under the new
load's seq). The first smoke run failed on all six pictures with a 2026 candle on a 2024 chart. The script now stops the
address's replay and waits for the older candles to come in before it loads. Both are in `cockpit/web/` and stay as they are
here. Whether to fix them in the Cockpit is for the trader to decide.

## A thin coin that stood still (2026-10-27)

The first batch of item s3.2 (70 moments, 350 pictures) failed 21 pictures for two reasons, both charts that were right:

- 18 on 15m and 5m of 10 moments of thin coins (CRV, JTO, ALGO): the coin traded no 1m candle for 10 to 60 minutes before the
  touch (CRV on 2022-10-12 from 15:40 to 16:32 UTC), so no candle exists in that stretch and the chart's last closed candle
  is an earlier one. Check 2 now passes such a chart when the Kraken history (opened read only) holds no 1m candle from the
  chart's last closed candle to the close of the candle the moment closes, and the json names the start of the quiet
  stretch (`quietFrom`). A chart that stops early while candles traded in between still fails, and so does any later candle.
- 3 on the Daily of BNB in its first days on Kraken (from 2025-04-22): a Daily chart of a few candles has no swing to label.
  Check 5 now waits for the structure labels only on a chart of 20 candles or more.

The test is `cockpit/tests/concepts-reader-quiet.test.js` (4 tests, 3 of them fail without the two rules).

## The direction table off in the reader's browser (2026-10-27, round 2)

Round 1 lost 15 of its 52 disagreements to the Nexus direction table covering the last candles (`s32.md`). From round 2 on
(`rules.md` 2026-10-27 04:25 point 2) the script switches the table off in the headless browser it launches, before the
chart loads: `page.addInitScript` writes the Nexus value `table` false into the page's localStorage key `nexusIndicators`,
which `web/indicators.js` reads, and keeps every other stored setting. Nothing goes through the Cockpit's settings API and
the trader's own browser is never touched. A chart that still shows the table gets no picture ("the direction table is
shown, the reader's settings did not take"), and every `<id>.json` says `"table": false`. `--table` keeps the table on, as
round 1 had it. The smoke run of 04:30 Berlin (23:30 New York) on BTC 2024-03-12 15:45 UTC, 1H and 15m, passed with the
right edge of the chart clear. Tested in `cockpit/tests/concepts-reader.test.js` (the init script run on a stored, an empty,
a broken and a blocked storage, and the check).

## Timing

The smoke run took 18 seconds for 6 pictures, the server start included. Each picture took 2.2 to 3.3 seconds: the page,
the live chart, the moment's load, the drawings and the 400 ms settle. A batch of 60 moments on five timeframes is about
300 pictures, so about 15 minutes.

## What the chart shows at a moment

The smoke run of 2026-10-26 at 23:10 Berlin (18:10 New York) is in
`%LOCALAPPDATA%\nexus-cockpit\research\concepts\reader\smoke\`. It covered three moments of the learning years on 1H and 15m:

| Moment UTC | Berlin | New York | 1H last closed, forming | 15m last closed |
|---|---|---|---|---|
| BTC 2024-03-12 15:45 | 16:45 | 11:45 | 14:00, 15:00 | 15:30 |
| ETH 2023-06-05 08:30 | 10:30 | 04:30 | 07:00, 08:00 | 08:15 |
| SOL 2025-01-20 19:15 | 20:15 | 14:15 | 18:00, 19:00 | 19:00 |

All six pictures passed. Seen in BTC 15m, ETH 15m and SOL 1H:

- The candles end at the moment, and the replay bar under the chart names it in Berlin time (12 Mar 2024, 16:45 and
  05 Jun 2023, 10:30 and 20 Jan 2025, 20:15).
- The structure: the black swing lines with HH, HL, LH, LL, High and Low labels, CHoCH and BOS marks, the dashed internal
  structure, and EQH and EQL.
- The session boxes on 15m, dotted, one per killzone (57 to 59 on the chart). There are none on 1H, as on TradingView.
- The FVG zones with their timeframe (FVG (15min), FVG (1H), FVG (4H), FVG (D)), the S/R channels (S/R (1H)), the
  liquidity swing zones with their volume, the EMA channel, the volume bars and the RSI pane.
- The Nexus table at the top right: internal, swing and EMA state from Weekly to 1m, and the killzone at the moment. ETH at
  04:30 New York shows London, SOL at 14:15 New York shows New York PM, BTC at 11:45 New York shows none.

A fresh browser has the indicator defaults, which are the trader's TradingView settings as ported (`web/indicators.js`).
The top bar still shows the present clock and the account, and the reader is told to ignore them.

## What the reader is given

Only the pictures and the fixed answers of the step (the six steps of 5.5 with the states of `rules.md`). Never the json,
the machine's reading, the outcome or the trade.
