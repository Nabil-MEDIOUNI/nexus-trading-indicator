# The definitions against the engine code and the Cockpit chart (item s0.11)

Written 2026-10-27 between 02:40 and 04:30 Berlin (20:40 and 22:30 New York), as version 36 section 0.2 sets the item. No page,
no approval, nothing for the trader. The 35 definitions are the ones of the retired review page
(`%LOCALAPPDATA%\nexus-cockpit\research\concepts\retired\review-page-2026-10-26\data.js`, ids and words only).

**The result: holds 6, holds with a note 15, differs 11, to build in stage 2: 3.** No engine file was changed.

## How it was done

1. **The code.** Each definition was read against the code that implements it today: `engine/` (`level-ledger.js`,
   `killzone-setups.js`, `market.js`, `fvg.js`, `features.js`, `nexus-overlay.js` for what the chart draws, `drawn.js`) and the
   stage 2 builders `02_common/events.js`, `touches.js` and `reading.js`.
2. **The moments.** Three moments per definition from the learning years, picked from the events table
   (`learning/events-<coin>.jsonl`) and the touch table with the seed 20261026, three distinct coins and days
   (`01_audit/definitions_pick.js`, written by the session cut off on 2026-10-26 and read here against the specification before
   use). Its repairs (`definitions_redo.js`, seed 20261027): the two JTO moments with no 15m candle at the moment (L3, S2) were
   replaced, the three L4 moments moved to the close of the 15m candle that holds the touch (the Cockpit's Daily forming candle
   is built from closed 15m candles), the three N6 moments moved to the signal (at the fill the gap is touched and no longer
   drawn). `definitions_final.js` merges them into one file: 105 moments, 111 pictures.
3. **The pictures.** All 111 shot in one batch on one probe server (job `defs-shoot-final`, port 8765, `NEXUS_WARM=0`,
   `NEXUS_SUPERVISE=0`, the data copy in `probe-data`, exit code 0, every picture passed the checks of `03_reader/reader.md`,
   the server stopped by its pid). Folder:
   `%LOCALAPPDATA%\nexus-cockpit\research\concepts\audit\definitions\shots-final\`, file `<id>-<tf>.png`, the json of each
   moment beside it. Every picture was looked at.
4. **The counts a picture cannot give.** `definitions_counts.js` (`audit/definitions/counts.json`: the leg of N8 and G6, the
   gap of N6), the stats part of `definitions_pick.js` (`stats.json`: exact touches of the box levels, the stop pivots of P3 and
   P4 against the chart's swing points, N8 and G6 trades per side) and `definitions_stops.js` (`stops.json`: the trades P5
   loses). Their code was read before their numbers were used.

Times are Berlin with New York beside it. A moment line reads: file, coin, the moment, the facts, what the chart shows.

## The verdicts at a glance

| Id | Definition | Verdict |
|---|---|---|
| L1 | A killzone's high and low | holds with a note |
| L2 | The previous Daily high and low | holds with a note |
| L3 | The previous 4H high and low | differs |
| L4 | The previous Weekly high and low | holds with a note |
| T1 | Before, within, after, never | holds with a note |
| O1 | Continuation, reversal, whipsaw, neither | holds with a note |
| N1 | The 5m close | holds with a note |
| N2 | The 15m close | holds |
| N3 | The 5m close confirmed by the next 15m close | holds |
| N4 | The retest limit | holds with a note |
| N5 | A limit at the middle of the breakout or sweep candle | holds with a note |
| N6 | A limit at the FVG the move left | differs |
| N7 | A 1m CHoCH confirming the 5m close | holds with a note |
| N8 | A limit at the fib 0.5 of the swing leg into the touch | differs |
| P1 | Past the sweep's extreme or the breakout candle | holds with a note |
| P2 | Past the far side of the 15 minutes before the entry | holds |
| P3 | Past the last 5m swing | differs |
| P4 | Past the last 15m swing | differs |
| P5 | Past the swing leg | differs |
| P6 | Continuation only, back inside the level by the sweep's depth | holds with a note |
| G1 | 1.5R | holds |
| G2 | 1.2R, 2R, 2.5R and 3R | holds |
| G3 | The other side of the box | holds with a note |
| G4 | The next untouched level in the trade's direction | holds with a note |
| G5 | The nearest liquidity in the trade's direction | differs |
| G6 | The fib extensions 0.236 and 0.618 | differs |
| S1 | Step 1, Bias | differs |
| S2 | Step 2, Location | differs |
| S3 | Step 3, Time | holds |
| S4 | Step 4, Approach | differs |
| S5 | Step 5, Trigger | holds with a note |
| S6 | Step 6, Risk | holds with a note |
| K1 | The killzone as a whole | to build in stage 2 |
| H1 | The higher timeframe chain | to build in stage 2 |
| X1 | The other chart levels and moves | to build in stage 2 |

## 5.1 The levels each window reads

### L1. A killzone's high and low

**Words.** Every killzone leaves a box. The windows after it read it to the end of the day, Asia reads yesterday's New York PM.
Nothing older than yesterday, dead the moment a 1m wick reaches it.

**Code.** `engine/killzone-setups.js` `sessionBoxes` (the box on the 5m candles, the start and end on the New York wall clock),
`02_common/events.js` `BOX` (the readers: Asia to every later window of the day, New York PM to After New York PM and the next
Asia), `engine/level-ledger.js` `ledger().touch` (the first 1m wick at or beyond the price from the box's end). Tests
`tests/killzone-setups.test.js`, `tests/level-audit.test.js`, `tests/concepts-events.test.js`. The code does what the words say.

**Moments.**
- `l1-ada-202211290515-15m`, ADA, 29 Nov 2022 06:15 (00:15), Asia high 0.311173 taken at 06:11 in the Gap. The pink dotted Asia
  box ends at 06:00 and the last 15m candle wicks above its top to 0.311317.
- `l1-link-202306021710-15m`, LINK, 2 Jun 2023 19:10 (13:10), Lunch high 6.39046 taken in Before PM. The candle closes 6.3933
  above the Lunch box.
- `l1-jto-202508310455-15m`, JTO, 31 Aug 2025 06:55 (00:55), Asia low 1.94296 taken in the Gap. The one trade candle of 1.9424
  sits just under the Asia box.

**Verdict: holds with a note.** An exact touch kills the level in the ledger (the rule), while the chart's session line runs on
until a wick trades through it (`engine/nexus-overlay.js` `sessions`, `b.high > cur.hi.y`). That is 8.75 percent of box touches
on BTC, 4.7 on ETH and 19.6 on SOL (`stats.json`). The chart also keeps the lines of the three most recent boxes of each session,
older than yesterday, which the research never reads. The research follows the ledger.

### L2. The previous Daily high and low

**Words.** Yesterday's Daily candle (00:00 to 00:00 UTC) leaves a high and a low, every window of today reads them until a 1m
wick takes them.

**Code.** `engine/killzone-setups.js` `dayLevels` (UTC days from the 5m candles), `events.js` `dailyLevel` (born at 00:00 UTC,
read by every window that overlaps the next 24 hours), the ledger for the touch. The chart: `nexus-overlay.js` `levels` draws
PDH and PDL on charts up to 4H.

**Moments.**
- `l2-bnb-202509040400-15m`, BNB, 4 Sep 2025 06:00 (00:00), PDL 848.7. The wick reaches 848.67 and the close is 848.98, back
  above the black PDL line.
- `l2-dot-202308250435-15m`, DOT, 25 Aug 2023 06:35 (00:35), PDL 4.3687. The black line from the 24 August low and the close
  4.3606 under it.
- `l2-btc-202409052140-15m`, BTC, 5 Sep 2024 23:40 (17:40), PDL 55,617.7. A long wick to 55,601.5 into the black line and a close
  at 56,077.7, far back above.

**Verdict: holds with a note.** On New York standard time the last window that overlaps the UTC day (After New York PM) ends at
01:00 UTC, so yesterday's PDH and PDL stay alive one hour into the new UTC day, beside the new ones. The chart switches at
00:00 UTC and keeps drawing a level after its touch (it never shows a level as used). The research follows the words: alive
until 00:00 UTC.

### L3. The previous 4H high and low

**Words.** The last closed 4H candle leaves a high and a low. The current 4H candle reads them until a 1m wick takes them, then
the next 4H candle brings its own.

**Code.** `events.js` `dailyLevel` for `P4HH` and `P4HL`: born at the 4H close, read by every window that overlaps the 4H span,
alive until the last of those windows closes. The chart: `nexus-overlay.js` `levels` draws only the previous 4H candle's levels
on charts up to 1H and switches at the 4H boundary.

**Moments.**
- `l3-crv-202312220525-15m`, CRV, 22 Dec 2023 06:25 (00:25), P4HH 0.61. The candle's high and close are both 0.61 exactly, an
  exact touch, and the code reads the close as back inside.
- `l3-bnb-202510061205-15m`, BNB, 6 Oct 2025 14:05 (08:05), P4HH 1,224.62. The candle breaks to 1,234.9 and closes 1,230.96
  above the line.
- `l3-r-ltc-202507231210-15m`, LTC, 23 Jul 2025 14:10 (08:10), P4HL 116.37. Low and close exactly 116.37, another exact touch.

**Verdict: differs.** The windows do not end on the 4H grid, so the code keeps a 4H level alive past the end of the next 4H
candle: on New York daylight time two of the six levels a day live 1 to 1.5 hours longer, on standard time five of six live 1 to
3 hours longer (the level born 04:00 UTC lives to 07:00 UTC, the one born 08:00 to 14:30), side by side with the newer 4H level.
The words and the chart both end it when the next 4H candle closes. The research follows the words: a 4H level is read from its
birth to its birth plus 4 hours.

### L4. The previous Weekly high and low

**Words.** Last week's candle (Monday 00:00 UTC to Monday 00:00 UTC) leaves a high and a low, the whole week reads them.

**Code.** `events.js` `dailyLevel` for `PWH` and `PWL` on the history's weekly candles (Monday 00:00 UTC), born at the week's
close, the ledger for the touch. The chart draws them on the Daily chart only.

**Moments.**
- `l4-r-dot-202406240945-1d`, DOT, 24 Jun 2024 11:45 (05:45), PWL 5.5. The forming Daily candle's low 5.39 is under the black
  line at 5.5.
- `l4-r-atom-202512151530-1d`, ATOM, 15 Dec 2025 16:30 (10:30), PWL 2.0719. The forming candle reaches 2.0442, under the line.
- `l4-r-ltc-202601021445-1d`, LTC, 2 Jan 2026 15:45 (09:45), PWH 80.47. The forming candle's high 80.56 reaches the line.

**Verdict: holds with a note.** The same one hour after Monday 00:00 UTC on standard time as L2. Only the Daily chart draws the
weekly levels, so a reader sees them on the Daily picture only.

## 5.2 When the level is touched

### T1. Before, within, after, never

**Words.** A level taken before its killzone opens is dead for that killzone and the case starts at the killzone's first
deciding close. Within, after (a later window), never (a fact).

**Code.** `events.js`: `W0` is the first killzone among the level's readers that closes after its birth, `rel` is `before`,
`within` or `after` against it, `kzClose5` and `kzClose15` are the killzone's first closes for a before touch, and a `never` row
is written per reading window that ended untouched. Test `tests/concepts-events.test.js`.

**Moments.**
- `t1-before-atom-202205130605-15m`, ATOM, 13 May 2022 08:05 (02:05), Asia high 10.7925 taken at 07:09 in the Gap, the picture
  at London's first 5m close. The table names London and price stands at 10.90, above the Asia box.
- `t1-within-btc-202508270720-15m`, BTC, 27 Aug 2025 09:20 (03:20), Asia low 110,968.3 taken inside London. The candle closes
  110,872 under the Asia box, KZ London.
- `t1-after-eth-202303181535-15m`, ETH, 18 Mar 2023 16:35 (11:35), London low 1,793.45 taken in Before Lunch. Close 1,792.29
  under the London low.

**Verdict: holds with a note.** The code has a fifth state, `none`: a daily kind level whose reading span holds no killzone
(a 4H level born at 20:00 UTC in summer is read by After New York PM alone). It is 3.9 percent of the touches and 21.5 percent of
After New York PM's. For the daily kind levels the "killzone" is the first killzone after birth, a choice the words leave open.

## 5.3 The outcome of a touch

### O1. Continuation, reversal, whipsaw, neither

**Words.** The first 5m close after the touch decides (15m for N2): beyond is continuation, back inside reversal. Whipsaw: the
first side stopped and the other side then triggered. Neither: no deciding close in the window.

**Code.** `events.js` `decide` (the close of the 5m candle that holds the touch minute, inside the window), `touches.js` `rowOf`
(`firstSide`, `outcome`, `whipsaw`: the first side's N1 with P1 at the next 1m open lost at 1.5R and a deciding close on the
other side after that trade ended). Test `tests/concepts-touches.test.js`.

**Moments.**
- `o1-continuation-dot-202603161810-5m`, DOT, 16 Mar 2026 19:10 (14:10), New York AM high 1.606. Close 1.6094 above the black
  line of the box high.
- `o1-reversal-xrp-202406201425-5m`, XRP, 20 Jun 2024 16:25 (10:25), London low 0.49311. A wick to 0.4918 and a close 0.4933
  back above the level.
- `o1-whipsaw-atom-202209182025-5m`, ATOM, 18 Sep 2022 22:25 (16:25), P4HL 15.1345. The first close (20:15) was back above,
  the long was stopped, and this picture shows the other side's close 15.0707 under the line.

**Verdict: holds with a note.** A close exactly at the level counts as back inside (`close > level` strictly, the CRV and LTC
moments of L3). Neither never happens on the 5m or 15m close, the windows open and close on half hours. Whipsaw is measured on
N1 with P1 at 1.5R only.

## 5.4 The entries

### N1. The 5m close

**Words.** Enter at the close of the first 5m candle that decides the case, at the market, filled at the next 1m open.

**Code.** `touches.js` `side5`, `playOne` (the fill at the open of the first 1m candle at or after the signal plus 0, 1, 2 or 5
minutes). Test `tests/concepts-touches.test.js` (range trees against a naive walk on 1,000 plays).

**Moments.**
- `n1-crv-202508041700-5m`, CRV, 4 Aug 2025 19:00 (13:00), P4HH 0.9425, the long of the second side, fill 0.9486, stop 0.938,
  lost 1R. Close 0.9488 above the level.
- `n1-sol-202510220620-5m`, SOL, 22 Oct 2025 08:20 (02:20), Asia low 184.26 taken before London, the long at London's first
  close 184.42, back above the line.
- `n1-eth-202405200135-5m`, ETH, 20 May 2024 03:35 (21:35), PDL 3,055.7, close 3,053.97 under the black PDL line, short.

**Verdict: holds with a note.** An empty entry minute fills at the next traded minute's open (decision 5): on the thin coins that
can be far (the JTO moments of N3 and P4 filled 26 and 35 minutes after the signal).

### N2. The 15m close

**Words.** Enter at the close of the first 15m candle after the touch, at the market.

**Code.** `events.js` `decide("15m")`, `touches.js` `side15`.

**Moments.**
- `n2-ada-202408091730-15m`, ADA, 9 Aug 2024 19:30 (13:30), P4HH 0.346, the candle's high exactly 0.346 and its close under it,
  short.
- `n2-algo-202205251900-15m`, ALGO, 25 May 2022 21:00 (15:00), Lunch high 0.4071, close 0.40816 above, long (the second side).
- `n2-atom-202409070615-15m`, ATOM, 7 Sep 2024 08:15 (02:15), P4HH 3.723 taken before London, London's first 15m close 3.7194
  under the line, short.

**Verdict: holds.**

### N3. The 5m close confirmed by the next 15m close

**Words.** The 5m close decides, the entry waits for the next 15m close on the same side, no trade if it closes back.

**Code.** `touches.js` `side5`, entry `N3` (the first 15m candle closing after the 5m signal, reason 2 when it is on the other
side or after the window).

**Moments.**
- `n3-jto-202406170615-15m`, JTO, 17 Jun 2024 08:15 (02:15), P4HL 2.81995, the 15m close 2.79236 still under it, short, won.
- `n3-doge-202511141715-15m`, DOGE, 14 Nov 2025 18:15 (12:15), New York AM high 0.1643953, 15m close 0.1640347 under the box
  high, short, won.
- `n3-btc-202603171800-15m`, BTC, 17 Mar 2026 19:00 (14:00), Lunch high 74,350, 15m close 74,526 above, long, won.

**Verdict: holds.**

### N4. The retest limit

**Words.** After the deciding close a limit waits at the level and fills only on a retest.

**Code.** `touches.js` entry `N4` (limit at the level, placed at the signal, filled on a trade through, a gap fills at the open,
cancelled when a 1m close passes the stop or the target trades first, alive to the window's close plus 60 minutes).

**Moments.**
- `n4-bnb-202604191926-5m`, BNB, 19 Apr 2026 21:26 (15:26), P4HL 622.36, filled 19:25 UTC, price back at the black line.
- `n4-sol-202602261446-5m`, SOL, 26 Feb 2026 15:46 (09:46), London low 87.25, the forming candle trades through 87.25.
- `n4-btc-202301091453-5m`, BTC, 9 Jan 2023 15:53 (09:53), London high 17,255.5, the candle at 17,256 on the level.

**Verdict: holds with a note.** The 60 minutes after the window are the code's own choice, the words set no life.

### N5. A limit at the middle of the breakout or sweep candle

**Words.** A limit at the middle of the candle that swept or broke the level.

**Code.** `touches.js` entry `N5`: the middle of the 5m candle that holds the first 1m touch.

**Moments.**
- `n5-bnb-202604161444-5m`, BNB, 16 Apr 2026 16:44 (10:44), P4HL 619.02, limit 618.76, filled 14:43 UTC, price at 618.75.
- `n5-ltc-202401221852-5m`, LTC, 22 Jan 2024 19:52 (13:52), New York AM low 67.95, limit 67.84, a gap fill at 67.86.
- `n5-jto-202512061942-5m`, JTO, 6 Dec 2025 20:42 (14:42), Lunch low 0.44298. The picture shows a wick to about 0.55 on a 0.445
  coin, a bad print, and the trade's P1 stop sits on it at 0.5476.

**Verdict: holds with a note.** The candle is the touch candle. For a before touch and for the second side it is not the
candle the trade acts on. The spike rule (decision 4) cuts bad prints for the touches only, so a bad print still enters the
candle's middle and the stops (see P1).

### N6. A limit at the FVG the move left

**Words.** If the move away from the level left a fair value gap, a limit waits at its near edge. The program: when the chart
draws one.

**Code.** `touches.js` entry `N6`: the newest 5m gap of `engine/fvg.js` `fvgs` in the trade's direction known between the touch
candle's close and the signal and not closed through, the limit at its near edge.

**Moments.**
- `n6-r-sol-202303091645-5m`, SOL, 9 Mar 2023 17:45 (11:45), PDL 18.12, limit 18.13. No gap is drawn at 18.13, the chart shows
  only S/R (15min) and S/R (1H) there.
- `n6-r-btc-202509261150-5m`, BTC, 26 Sep 2025 13:50 (07:50), P4HL 109,042.2, limit 108,993.9. The chart draws FVG (15min) and
  FVG (1H), no 5m gap.
- `n6-r-xrp-202503131355-5m`, XRP, 13 Mar 2025 14:55 (09:55), P4HH 2.28892, limit 2.3076. FVG (15min), (1H) and (4H) drawn, no
  5m gap.

**Verdict: differs.** The 5m chart never draws 5m gaps with the trader's settings: `web/indicators.js` `fvg_lowTf` ("the chart's
timeframe also on 1m and 5m") is off by default, and no 5m picture of this audit shows one. So every N6 gap is invisible on the
chart, against the feature rule. Even a chart that showed them would not draw 32 to 36.5 percent of them (not fresh or under 0.25
ATR, `counts.json`, BTC, ETH, SOL). The words win: N6 uses a gap the 5m chart draws (15m and up, fresh, at least 0.25 ATR, the
nearest per side, `engine/drawn.js` `fvgShown`). The same holds for the rules.md FVG row "the chart's timeframe plus 15m, 1H,
4H and Daily on lower charts", which is not true on 1m and 5m charts.

### N7. A 1m CHoCH confirming the 5m close

**Words.** After the 5m close decides, the entry waits for the 1m to break its last internal pivot the same way, entry at that
1m close.

**Code.** `touches.js` `chochsOf` (`market.js` `internalStructureSeries` with pivots of 1 on the 1m), entry `N7`: the first 1m
CHoCH in the trade's direction whose candle opens at or after the 5m signal and closes within 30 minutes of it.

**Moments.**
- `n7-crv-202507162048-5m`, CRV, 16 Jul 2025 22:48 (16:48), New York AM high 0.8416, long at 0.8538, won.
- `n7-sol-202511041507-5m`, SOL, 4 Nov 2025 16:07 (10:07), London high 160.4. The short fills at 163.61, 2 percent above the
  level: price had run back above the high after the deciding close, and the 1m CHoCH down came on that run.
- `n7-eth-202205191745-5m`, ETH, 19 May 2022 19:45 (13:45), Lunch low 2,003.41, long at 2,007.06.

**Verdict: holds with a note.** The code asks for a CHoCH, not any break (the program's name says CHoCH, the page's words any
break). The 30 minutes are the code's own limit, and the code does not check that the case still stands at the 1m close (the SOL
moment). The chart reader cannot check N7: there is no 1m picture.

### N8. A limit at the fib 0.5 of the swing leg into the touch

**Words.** Draw the fib on the swing leg that ran into the level, from its start to its end, a limit at the 0.5.

**Code.** `touches.js` entry `N8`: the middle of `swLegFrom` and `swLegTo` of the last 5m master row closed before the touch
(`engine/features.js`, the live 5m swing leg, from the last confirmed pivot of 10 to the running extreme).

**Moments.**
- `n8-doge-202507171453-5m`, DOGE, 17 Jul 2025 16:53 (10:53), P4HH 0.217816, limit 0.2148127, filled 14:52 UTC, price at the
  limit.
- `n8-crv-202309100034-5m`, CRV, 10 Sep 2023 02:34 (20:34), New York PM high 0.445, limit 0.441, filled hours after the touch.
- `n8-link-202503081448-5m`, LINK, 8 Mar 2025 15:48 (09:48), London low 15.26732, limit 15.418, a gap fill at 15.40.

**Verdict: differs.** The leg is the 5m swing leg, the dashed line without labels on a 5m chart. The labelled swing on 5m and 15m
charts is the 1H structure (`nexus-overlay.js`), and P5 uses the 1H leg, so two definitions read two different "swing legs".
The live 5m leg runs toward the level in 87.8 percent of the touches (`counts.json`, 72.1 on JTO to 90.1 on SOL), so one touch
in eight takes a leg that ran away from the level (the ADA moment of G6 shows it). The words win: the leg that ran into the
level, with a stated timeframe, and no N8 when the leg runs away.

## 5.4 The stops

### P1. Past the sweep's extreme or the breakout candle

**Words.** Reversal: a tick past the extreme of the candle that swept. Continuation: past the far side of the breakout candle.

**Code.** `touches.js` `stopsOf`: reversal, the extreme of the 1m candles from the touch minute to the signal plus a tick.
Continuation, the far side of the deciding 5m candle plus a tick.

**Moments.**
- `p1-algo-202306201335-5m`, ALGO, 20 Jun 2023 15:35 (09:35), P4HH 0.11602, stop 0.11619, the wick of 0.11618 at 14:00
  Berlin, 93 minutes of 1m candles between the touch and the signal.
- `p1-jup-202502041920-5m`, JUP, 4 Feb 2025 20:20 (14:20), Lunch high 1.01152, the breakout candle's low 1.01227 on the chart's
  header, stop 1.01226.
- `p1-ada-202212281435-5m`, ADA, 28 Dec 2022 15:35 (09:35), London high 0.251846 taken before New York AM, the stop under New
  York AM's first candle (low 0.252711).

**Verdict: holds with a note.** For a before touch the reversal stop spans every minute from the touch to the killzone's first
close (hours), and the continuation's "breakout candle" is the killzone's first candle, not the candle that broke the level.
Bad prints are not cut for stops (the JTO moment of N5, a stop 23 percent away). The orchestrator should decide whether the spike
rule also cuts the candle extremes the stops read.

### P2. Past the far side of the 15 minutes before the entry

**Words.** Past the highest high (short) or lowest low (long) of the three 5m candles before the entry.

**Code.** `touches.js` `stopsOf` `P2`: the extreme of the 1m candles of the 15 minutes before the signal.

**Moments.**
- `p2-jto-202510010835-5m`, JTO, 1 Oct 2025 10:35 (04:35), Asia high 1.57846, stop 1.58684 under the three candles.
- `p2-jup-202403020220-5m`, JUP, 2 Mar 2024 03:20 (21:20), New York PM low 0.60313, stop 0.60069.
- `p2-link-202401162135-5m`, LINK, 16 Jan 2024 22:35 (16:35), Asia high 15.34368, stop 15.28184 under the last three candles.

**Verdict: holds.** The three candles include the deciding candle, and for N7 the 15 minutes end at the 1m signal.

### P3. Past the last 5m swing

**Words.** Past the last 5m swing pivot against the trade, a candle with three lower highs on each side (the mirror for a long).

**Code.** `touches.js` `pivotsOf(b5, 10)`: the TradingView pivot of 10 candles each side, the last one confirmed by the last 5m
close before the signal.

**Moments.**
- `p3-ada-202602151750-5m`, ADA, 15 Feb 2026 18:50 (12:50), P4HL 0.280932, short, stop 0.2862 at the dashed 5m swing high of
  16:00 Berlin. A pivot of three would sit at the later high near 0.2842.
- `p3-ltc-202502121445-5m`, LTC, 12 Feb 2025 15:45 (09:45), London low 115.89, long, stop 111.5 under the crash low.
- `p3-dot-202404292310-5m`, DOT, 30 Apr 2024 01:10 (19:10), Lunch high 6.6328, long, stop 6.4999 under the dashed low at 6.50.

**Verdict: differs.** The code uses pivots of 10, the words three. Neither is the swing point the chart draws: the dashed 5m
structure is `market.js` `swingStructureSeries` with length 10, a different rule, and the code's pivot equals the chart's last
swing point on 68 to 70 percent of candles (`stats.json`, BTC, ETH, SOL). The words win on the meaning (the last swing the trader
sees), the chart on the rule: P3 is the last 5m swing point the chart draws.

### P4. Past the last 15m swing

**Words.** The same as P3 on the 15m candles.

**Code.** `touches.js` `pivotsOf(b15, 10)`.

**Moments.**
- `p4-jto-202511100955-15m`, JTO, 10 Nov 2025 10:55 (04:55), P4HH 0.80091, long, stop 0.779, filled 35 minutes late at 0.79523.
- `p4-bnb-202505302245-15m`, BNB, 31 May 2025 00:45 (18:45), P4HL 660.22, short, stop 672.54 at the dashed 15m high of the day
  before, 2 percent away. A pivot of three would be near 666.
- `p4-dot-202406020605-15m`, DOT, 2 Jun 2024 08:05 (02:05), P4HH 7.0858, short, stop 7.1036 above the dashed high.

**Verdict: differs.** As P3, the code's pivot equals the chart's 15m swing point on 67 to 68.5 percent of candles.

### P5. Past the swing leg

**Words.** Past the end of the swing leg (pivots of 10), never past the internal leg.

**Code.** `touches.js` `stopsOf` `P5`: `swLegFrom` of the last 1H master row closed by the signal, the origin of the live 1H
swing leg (its last confirmed pivot) plus a tick.

**Moments.**
- `p5-crv-202305291150-1h`, CRV, 29 May 2023 13:50 (07:50), P4HH 0.857, short, stop 0.874 above the 1H HH at 0.873, the origin
  of the falling 1H leg.
- `p5-btc-202302022110-1h`, BTC, 2 Feb 2023 22:10 (16:10), P4HL 23,744, long, stop 23,540 under the 1H HL.
- `p5-xrp-202501191705-1h`, XRP, 19 Jan 2025 18:05 (12:05), P4HH 3.15525, short, stop 3.287 above the 1H LH.

**Verdict: differs.** The stop is always the leg's origin, so a trade against the live 1H leg gets its stop on the wrong side of
the entry and has no P5: 35 to 36 percent of continuation and 62 percent of reversal N1 trades (`stops.json`, BTC, ETH, SOL). The
three moments are all trades with the leg. The words say "past the end of the swing leg": for a trade with the leg that is its
origin, for a trade against it its running extreme (`swLegTo`). The words win, with the 1H leg the chart labels.

### P6. Continuation only, back inside the level by the sweep's depth

**Words.** After a break the stop sits back inside the level by the distance the breakout candle went beyond it.

**Code.** `touches.js` `stopsOf` `P6`: the level minus the depth of the touch candle's extreme beyond the level.

**Moments.**
- `p6-btc-202511030230-5m`, BTC, 3 Nov 2025 03:30 (21:30), PDL 109,428.7. The cont short is the second side: the depth is the
  touch candle's 28.7, while the candle that broke the level at 02:30 went 154 below it.
- `p6-atom-202408111930-5m`, ATOM, 11 Aug 2024 21:30 (15:30), P4HL 4.9782, stop 4.9938.
- `p6-algo-202403240810-5m`, ALGO, 24 Mar 2024 09:10 (04:10), P4HH 0.25517, stop 0.25478.

**Verdict: holds with a note.** The depth is read on the touch candle, which is the breakout candle only when the first side is
the continuation and the touch is within or after.

## 5.4 The targets

### G1. 1.5R

**Words.** 1.5 times the stop distance from the entry, the first column of every table.

**Code.** `touches.js` `playOne` (`g1At`, a trade through by one tick) and `resolve`.

**Moments.**
- `g1-ltc-202511241625-5m`, LTC, 24 Nov 2025 17:25 (11:25), Asia high 84.85, long, lost 2.33R (the stop minute opened beyond the
  stop, the stop fill rule).
- `g1-xrp-202509172235-5m`, XRP, 18 Sep 2025 00:35 (18:35), P4HH 3.06893, long, won.
- `g1-jup-202503271340-5m`, JUP, 27 Mar 2025 14:40 (09:40), Asia low 0.53695, short, lost 2.78R the same way.

**Verdict: holds.**

### G2. 1.2R, 2R, 2.5R and 3R

**Words.** The same trade with those targets, never under 1.2R.

**Code.** `touches.js` `resolve` with a multiple.

**Moments.**
- `g2-algo-202402260740-5m`, ALGO, 26 Feb 2024 08:40 (02:40), Asia low 0.2015, short, target 2R 0.19716.
- `g2-ltc-202507300145-5m`, LTC, 30 Jul 2025 03:45 (21:45), P4HH 108.82, long, target 109.69.
- `g2-bnb-202509261040-5m`, BNB, 26 Sep 2025 12:40 (06:40), P4HL 937.71, long, target 944.38.

**Verdict: holds.**

### G3. The other side of the box

**Words.** The box's other side, only 1.2R or more away, otherwise no trade.

**Code.** `touches.js` `otherSide`: a box level's other side, for a daily kind level the other side of the previous UTC day's
range standing at the signal. `resolve` skips under 1.2R.

**Moments.**
- `g3-ada-202306272030-15m`, ADA, 27 Jun 2023 22:30 (16:30), New York AM high 0.286256, short, target the New York AM low
  0.282351.
- `g3-crv-202509141605-15m`, CRV, 14 Sep 2025 18:05 (12:05), New York AM low 0.7884, long, target the high 0.8023.
- `g3-doge-202401070635-15m`, DOGE, 7 Jan 2024 07:35 (01:35), P4HH 0.0814073, short, target 0.0785, the previous day's low drawn
  as the black line at the bottom, won 6.1R.

**Verdict: holds with a note.** For a 4H or Weekly level the "box" is the previous Daily range, not the 4H or weekly candle's own
other side, a choice the words leave open.

### G4. The next untouched level in the trade's direction

**Words.** The next level the ledger still holds alive in the trade's direction, 1.2R or more away.

**Code.** `touches.js` `nearestLevel`: the 16 level names of the events table born in the 8 days before, not expired, not touched
before the signal.

**Moments.**
- `g4-link-202305160825-15m`, LINK, 16 May 2023 10:25 (04:25), PDH 6.7095, long, target 6.9178 above the chart's top.
- `g4-ada-202206161355-15m`, ADA, 16 Jun 2022 15:55 (09:55), P4HL 0.482, long, target 0.506.
- `g4-crv-202502261520-15m`, CRV, 26 Feb 2025 16:20 (10:20), PDH 0.47, short, target 0.403, the previous low drawn as the black
  line at the bottom, 14 percent away, 13R.

**Verdict: holds with a note.** The nearest alive level can be very far, and every level touched in between is dead by the rule.

### G5. The nearest liquidity in the trade's direction

**Words.** The nearest Liquidity Swings level or equal highs or lows in the trade's direction, 1.2R or more away.

**Code.** `touches.js` `nearestLiquidity`: the master columns `liqAbove_15m`, `liqAbove_1h` and `eqhDist` of own, 15m and 1H
(the mirror below), from the 5m row at the signal. `engine/features.js` writes Liquidity Swings for 15m and 1H only
(`if (t !== "4h")`).

**Moments.**
- `g5-algo-202504031340-15m`, ALGO, 3 Apr 2025 15:40 (09:40), P4HL 0.17252, long, target the EQH at 0.1953 at the chart's top,
  the liquidity in between taken on 2 April.
- `g5-btc-202512211335-15m`, BTC, 21 Dec 2025 14:35 (08:35), Asia low 87,851.3, long, target 89,335 above the chart.
- `g5-atom-202208230105-15m`, ATOM, 23 Aug 2022 03:05 (21:05), PDH 11.1391, long, target 12.467, 11 percent away, won 7.4R.

**Verdict: differs.** The chart draws the 4H Liquidity Swings on lower charts ("Liq (4H)" on the 1H pictures of P5 and H1), and
rules.md lists 15m, 1H and 4H, but the master table and G5 skip the 4H. G5 can therefore pass a nearer 4H liquidity. The words
win: add the 4H (an engine change in `features.js`, test first).

### G6. The fib extensions minus 0.236 and minus 0.618

**Words (the retired page).** The extensions 0.236 and 0.618 beyond the leg's origin.

**Code.** `touches.js` `g6aT`, `g6bT`: the leg's end plus 0.236 and 0.618 of the leg, beyond the end, on the same live 5m leg as
N8.

**Moments.**
- `g6-crv-202207282020-5m`, CRV, 28 Jul 2022 22:20 (16:20), P4HH 1.527, short, target 1.4788: the leg used runs down, away from
  the high that was touched.
- `g6-ada-202304301445-5m`, ADA, 30 Apr 2023 16:45 (10:45), P4HH 0.401646, short, target 0.39968: the chart shows the move up
  into 0.402, while the leg used is the earlier down leg from 0.4015 to 0.4000.
- `g6-ltc-202402231740-5m`, LTC, 23 Feb 2024 18:40 (12:40), P4HH 68.67, long, target 68.934 beyond the up leg.

**Verdict: differs.** The page's words put the extensions beyond the origin. The code, rules.md section 3 ("beyond the end") and
the TradingView fib tool drawn from start to end (the minus levels lie past the end) put them beyond the end. The research
follows rules.md and the code. With the 5m leg of N8, G6 exists for a reversal only when the leg ran away from the level (12,690
reversal against 28,401 continuation G6 trades, `stats.json`), so the N8 fix carries over.

## 5.5 The six steps

### S1. Step 1, Bias

**Words.** Swing and internal structure and the EMA channel on 1W, 1D, 4H, 1H and 15m, the alignment of four swings, swing
against internal on 4H and 1H.

**Code.** `02_common/reading.js` factors 1 to 5 from the master table (`engine/features.js` `sw_`, `in_`, `ema_`: the state at the
last candle of each timeframe closed by the touch minute). The chart's table: `nexus-overlay.js` `directionTable`, every timeframe
read live, the forming candle included. Test `tests/concepts-reading.test.js`.

**Moments** (4H and 1H each, the same table on both pictures).
- `s1-doge-202208212215-4h`, `-1h`, DOGE, 22 Aug 2022 00:15 (18:15). Swing 5 of 5 agree with the machine, internal 3 of 5 (1H and
  15m down on the table, up in the machine), EMA 1 of 5.
- `s1-bnb-202507231125-4h`, `-1h`, BNB, 23 Jul 2025 13:25 (07:25). 14 of 15 agree, the weekly swing is mixed on the table and up
  in the machine.
- `s1-ada-202406090845-4h`, `-1h`, ADA, 9 Jun 2024 10:45 (04:45). 11 of 15 agree (1H and 15m swing, 4H internal, 15m EMA
  differ). The 1H picture shows the forming candle breaking above the last LH.

**Verdict: differs.** 34 of 45 states agree and every difference sits on a timeframe whose candle was still forming: the table
reads it live, the research reads the last closed candle (rules.md: a CHoCH or BOS counts on a closed candle only). The research
keeps the closed candle. The chart reader of s3.2 must be told to read the closed candles, not the table, or the reader and
`reading.js` will disagree on Step 1 by construction (here 24 percent of states).

### S2. Step 2, Location

**Words.** Yesterday's and today's range, discount or premium against the box's middle, Daily, 4H, Weekly level near, FVG, S/R
channel, Liquidity Swings, equal highs or lows, the next level's distance, the level's age.

**Code.** `reading.js` factors 6 to 16.

**Moments.**
- `s2-ada-202511101915-15m`, ADA, 10 Nov 2025 20:15 (14:15), Lunch high 0.588204. The machine reads a 4H S/R channel reached and a
  1H FVG between the level and the target, the chart shows S/R (1H) at the level.
- `s2-algo-202601280030-15m`, ALGO, 28 Jan 2026 01:30 (19:30), P4HH 0.12217, a 15m and a 4H S/R at the level, S/R (1H) above.
- `s2-r-ltc-202510042110-15m`, LTC, 4 Oct 2025 23:10 (17:10), New York PM high 119.31, every timeframe up on the table and in
  the machine.

**Verdict: differs.** Three parts of the program's table are not built: factor 12 reads the 1H and 4H S/R only (the program and
5.7 add the Daily chart's own), factor 13 has no 4H Liquidity Swings and writes the zone volume as NaN (`liquidity-swings.js`
gives the volume as label text only, and rules.md sets no threshold), and the chart keeps drawing an S/R channel after its first
touch while the research treats it as used (the rule, so the reader must be told). The words win: add the Daily S/R and the 4H
Liquidity Swings, and set a volume threshold in rules.md or drop the volume state.

### S3. Step 3, Time

**Words.** The window and the minute into it, what each ended killzone did, a level taken just before the open, whipsaws today,
the day of the week, the last take today.

**Code.** `reading.js` factors 17 to 22 (`weekday` is the Nexus trading day's).

**Moments.**
- `s3-algo-202312290035-15m`, ALGO, 29 Dec 2023 01:35 (19:35), After New York PM, the table shows no killzone, a weekday.
- `s3-ada-202208171800-15m`, ADA, 17 Aug 2022 20:00 (14:00), New York PM on the table and in the machine.
- `s3-dot-202411161635-15m`, DOT, 16 Nov 2024 17:35 (11:35), Before Lunch, no killzone on the table, a Saturday in the machine.

**Verdict: holds.**

### S4. Step 4, Approach

**Words.** Levels taken on the way, whether the move left an FVG, the box's range against 20 days, the opening range, the touch
candle's volume, the 15m RSI and its divergence.

**Code.** `reading.js` factors 23 to 28, the divergence from `engine/rsi-divergence.js` (3 hours after it is known).

**Moments.**
- `s4-jup-202511032100-15m`, JUP, 3 Nov 2025 22:00 (16:00), P4HL 0.35557, RSI between in the machine (the closed candle before
  the touch), 27.9 on the picture's just closed candle.
- `s4-xrp-202411020905-15m`, XRP, 2 Nov 2024 10:05 (05:05), London low 0.51114, RSI 35.9, between in both.
- `s4-bnb-202603041015-15m`, BNB, 4 Mar 2026 11:15 (05:15), London high 654.44, RSI 75.1, above 70 in both.

**Verdict: differs.** Factor 24 ("the move left an FVG") reads 5m gaps, which the 5m chart never draws (see N6), against the
feature rule. The words win: the gaps the chart draws.

### S5. Step 5, Trigger

**Words.** One of N1 to N8, nothing fires without it.

**Code.** `touches.js` entries.

**Moments.**
- `s5-dot-202603291110-5m`, DOT, 29 Mar 2026 13:10 (07:10), P4HH 1.2728, short, filled 6 minutes after the signal on an empty
  minute.
- `s5-link-202312201915-5m`, LINK, 20 Dec 2023 20:15 (14:15), Lunch low 14.55498, short at 14.5427.
- `s5-btc-202210071335-5m`, BTC, 7 Oct 2022 15:35 (09:35), P4HH 20,024 taken before New York AM, the short at New York AM's first
  close 19,619.6, 2 percent under the level after the US jobs report.

**Verdict: holds with a note.** The notes and differences of N1 to N8 carry over. A before case can start far from its level (the
BTC moment).

### S6. Step 6, Risk

**Words.** One stop of P1 to P6 and one target of G1 to G6, set before the entry and never moved, the stop under 3 percent or the
trade is not yours.

**Code.** `touches.js` `stopsOf`, `resolve`, `yours` (the fill minute inside 06:00 to 24:00 Berlin and the stop within 3 percent of
the fill).

**Moments.**
- `s6-eth-202401061920-5m`, ETH, 6 Jan 2024 20:20 (14:20), Lunch low 2,245.3, short, stop 0.3 percent away, yours.
- `s6-jup-202504111335-5m`, JUP, 11 Apr 2025 15:35 (09:35), London high 0.37303, long, won.
- `s6-sol-202507310830-5m`, SOL, 31 Jul 2025 10:30 (04:30), P4HH 181.59, long, stop 181.55.

**Verdict: holds with a note.** The notes and differences of P1 to P6 and G1 to G6 carry over.

## 5.6 to 5.8

### K1. The killzone as a whole, measured after it ends

**Words.** Which side of the previous box it took and which first, continued or reversed, reached the other side, expanded or
contracted, how far it extended its opening range, its 15m internal break, closed above or below its open, speed, which liquidity.
Context only for the killzones after it.

**Code.** Only "took the high, the low, both or neither, and continued or reversed" exists, as the sequence factor of
`reading.js` (`SEQ`, `seq_*`). The window close events of `events.js` hold the high, low, open and close each needs.

**Moments.** The London box at its close, the blue dotted box on each picture.
- `k1-jto-202405180900-15m`, JTO, 18 May 2024 11:00 (05:00), London 4.60 to 4.79096, open 4.612, close 4.687.
- `k1-btc-202209230900-15m`, BTC, 23 Sep 2022 11:00 (05:00), London 19,031.4 to 19,414.
- `k1-sol-202306260900-15m`, SOL, 26 Jun 2023 11:00 (05:00), London 16.76 to 17.05.

**Verdict: to build in stage 2**, as `02_common/killzone.js` (one row per ended killzone from the window close events, the
touches and the 15m structure events), with its test, and `reading.js` `SEQ` read from it.

### H1. The trader's higher timeframe retracement

**Words.** A 1H, 4H or Daily S/R channel reached, an internal CHoCH closing on the 1H or 4H away from it, the leg from the zone's
extreme to the CHoCH candle, a limit at its 0.5, its FVG or both, placed at the CHoCH close and filled on the 1m, the stop past the
leg's origin, cancelled on the target, a close past the stop or a turn of structure before the fill.

**Code.** None for the chain. The parts exist: `engine/sr-channels.js` and `drawn.js` `srShown` (the zones), `level-ledger.js`
`channelTouch` (a zone's first touch), `market.js` `internalStructureSeries` (the CHoCH, already in the events table as `choch`
with `tf` 1h and 4h), `fvg.js` (the leg's gap).

**Moments** (1H and 4H each, picked from the 1H CHoCH events).
- `h1-bnb-202603011800-1h`, `-4h`, BNB, 1 Mar 2026 19:00 (13:00), a 1H CHoCH down at 620.7 after price reached the red 1H
  channel at 628 to 632: a chain.
- `h1-btc-202206011000-1h`, `-4h`, BTC, 1 Jun 2022 12:00 (06:00), a 1H CHoCH up at 31,639.5 with no channel reached before it:
  not a chain.
- `h1-link-202209292100-1h`, `-4h`, LINK, 29 Sep 2022 23:00 (17:00), a 1H CHoCH up at 7.876 after the low at 7.62 in the green
  channel at 7.60 to 7.66: a chain.

**Verdict: to build in stage 2**, as `02_common/chain.js` with its test. The pictures show that a CHoCH alone is not the chain
(BTC): the zone reached first is the condition.

### X1. The other chart levels and moves

**Words.** FVG edges, S/R channel edges, Liquidity Swings levels, equal highs and lows by timeframe as levels of their own, the
retracement after a 5m or 15m CHoCH to the leg's 0.5 or its FVG, the move back to the EMA channel, BTC's structure as context.

**Code.** `events.js` writes FVGs born and ended and the structure breaks, nothing else of X1: no touches of FVG edges, S/R or
liquidity levels, no EMA return, no BTC context. Its FVGs are every gap of `fvg.js`, not the ones the chart draws.

**Moments** (15m gaps born, from the events table).
- `x1-doge-202304020900-15m`, DOGE, 2 Apr 2023 11:00 (05:00), a bearish gap 0.08341 to 0.08361 that the chart does not draw.
- `x1-dot-202307251745-15m`, DOT, 25 Jul 2023 19:45 (13:45), a bullish gap 5.1659 to 5.1814, drawn as FVG (15min).
- `x1-jto-202410231930-15m`, JTO, 23 Oct 2024 21:30 (15:30), a bullish gap 2.132 to 2.160, drawn as FVG (15min).

**Verdict: to build in stage 2**, in `02_common/events.js` (the touches of the other levels, through the ledger's `zoneTouch` and
`channelTouch`) or a new `02_common/others.js`, with the drawn sets of `engine/drawn.js` (`fvgShown`, `liquidityShown`,
`srShown`), so only what the chart draws becomes a level.

## For rules.md: the differences, each with the side the research follows

The orchestrator writes these as one dated section of rules.md. Proposed wording:

1. **L3, the 4H levels.** A previous 4H high or low is read from its birth to its birth plus 4 hours, as the chart draws it, not
   to the end of the last window that overlaps it. The same cut at 00:00 UTC for the Daily levels and at Monday 00:00 UTC for the
   Weekly (L2, L4 notes).
2. **N6 and factor 24, the FVG.** Only a gap the chart draws on the chart of the entry: on a 5m chart the 15m, 1H, 4H and Daily
   gaps, fresh, at least 0.25 ATR 14, the nearest per side (`drawn.js` `fvgShown`). The rules.md FVG row is corrected: on 1m and
   5m charts the chart's own timeframe is not drawn.
3. **N8 and G6, the swing leg.** The leg that ran into the level: its end is the extreme at the touch and it moves toward the
   level. The timeframe is stated (proposed: the 1H leg the chart labels, as P5 reads). No N8 or G6 when there is no such leg. The
   G6 extensions lie beyond the leg's end, as the fib tool draws them (the retired page's "origin" was wrong).
4. **P3 and P4, the last swing.** The last 5m (15m) swing point the chart draws, `swingStructureSeries` with length 10 (the dashed
   structure), not a pivot of three and not the TradingView pivot of 10.
5. **P5, the swing leg.** Past the far end of the 1H swing leg on the trade's protective side: its origin for a trade with the
   leg, its running extreme for a trade against it.
6. **G5 and factor 13, the liquidity.** The Liquidity Swings of 15m, 1H and 4H, as the chart draws them (an engine change in
   `features.js`, test first).
7. **S1, the chart reading.** Every factor reads the last closed candle of its timeframe. The chart's table is live, so the chart
   reader is told to read the closed candles, not the table.
8. **S2, factor 12.** The Daily chart's own S/R channel joins the 1H and 4H. The Liquidity Swings zone volume gets a threshold or
   leaves the factor list.
9. **P1, N5 and the bad prints.** Proposed: the spike rule of decision 4 also cuts the candle extremes the stops and the N5 middle
   read, so no stop sits on a bad print.

## What was not done

No engine file was changed, no test was added (the scripts of this item only read and count), no TradingView capture. The
reader agent of section 0.1 (blind, kappa against `reading.js`) is item s3.2. These pictures were read by this item's agent with
the machine's facts in hand, as the item asks.
