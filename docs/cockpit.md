# The Nexus Cockpit

Everything about the Cockpit in one place: what it detects, how a trade lives and ends, how the engine, the app and the journal work, how the detection improves from real trades, what the research found, and the detection changelog. The rules the trader follows are in [trading-rules.md](trading-rules.md).

Status: engine `2026-09-25-a` (detection), `candidates-2026-09-27-b` (the provisional-candidate builder, `engine/candidates.js`). The live system is NY AM and NY PM pullback continuation. London 1H pullback is research-only until its evidence supports it; London's own live signal is a provisional candidate instead (sections 10, 11, 14). A setup needs a valid entry, structural stop and target of at least 1.5R gross. Account size and display risk are optional; they never decide whether a setup appears. Read this section together with section 12 and 14 where they differ (newer): one trade per coin is back, but the 3-coins-per-killzone cap of the four-year account view below is off in the live app; it never hides a setup. The journal is the forward test. The Cockpit is a filter, tracker and journal, not a promise of profit.

## Contents

1. What the Cockpit detects
2. How a trade lives and ends
3. How it works: engine, app, server and journal
4. The self-improving loop
5. Backtests
6. Design log and open items
7. Detection changelog
8. Research report 2026-09-26
9. App changes of 2026-09-26
10. Research continued, provisional candidates and the shadow tracker
11. The trader's board, batches 06 and 07, and the three live candidates
12. Live latency, one lifecycle rule and the new page (2026-09-27)
13. The nightly loop retired, and a full reset (2026-09-27)
14. Order blocks, fair value gaps and the math of a prop evaluation (2026-09-27)

---

## 1. What the Cockpit detects

![Cockpit detection flow](diagrams/cockpit-detection-flow.png)

The Cockpit watches the trader's 15 Kraken USD pairs (BTC, ETH, SOL, XRP, DOGE, LTC, ADA, ALGO, BNB, DOT, JUP, ATOM, CRV, LINK, JTO) every 45 seconds. Detection uses closed candles only, so a setup never repaints. There are no order blocks and no FVGs in the default detection (the trader does not want them in the app).

**Killzones.** London, NY AM and NY PM. Each is compared with the previous one: Asia for London, London for NY AM, NY AM for NY PM; Asia itself is read against the previous NY PM. NY Lunch is ignored.

### The killzone system (the live NY styles since engine 2026-09-25-a)

Style `killzone-system` (`engine/detector.js` scanSystem, the rules in `engine/killzone-groups.js` SYSTEM). Every 5m or 15m CHoCH
or BOS inside a killzone after its first 30 minutes is a moment; the first moment per coin and killzone that passes every check of
its killzone's setup is the trade. A moment that fails is recorded with the checks it failed (the reason), never shown.

| Setup | Checks | Stop | Target |
|---|---|---|---|
| London 1H pullback (research only) | the 1H EMA with the trade; the last 1H break a BOS against it (a 1H pullback) | beyond the London extreme so far | 2.5R |
| NY AM pullback continuation | a Nexus level broke and held; the trigger a CHoCH; 2 of 3 Daily / 4H / 1H swings with; 4H internal with; the 5m / 15m pulled back (15m internal or 5m swing against, or 15m EMA not with); the 1H EMA not against; the stop at most 1 percent away | the Nexus protected level (the extreme of the leg that made the break) | 2.5R |
| NY PM pullback continuation | a Nexus level broke and held; the Asia high / low held; the 15m EMA against the trade (the pullback) | the Nexus protected level | 2.5R |

Levels: the previous killzone, the one before it, Asia, the previous NY PM, the previous day, the previous 4H candle (recorded and
labelled, not part of the move: with it the rules did no better), the previous week, the latest equal high / low. Every trade
carries its setup, every check with pass or fail, its Nexus group and its labels (market state, previous killzone, levels swept or
held, place against the previous day and week, timing). R only: the fee is not counted. Risk and limits: 0.33 percent a trade, one
trade per coin (`journal-rules.js` onePerCoin), a 3-coins-per-killzone cap the code can enforce (`"killzone-full"`) but which is
off in the live app since 2026-09-26, so a setup is never hidden because 3 already showed, and a trade only when the risk of
every open trade plus today's closed results plus its own risk stays within the day's 1 percent (`riskUsedToday`). How the rules
were found and tested: section 5, "The killzone group system: four-year results" and the three-killzone check below it.

The London row remains available to research and placement studies, but `liveStyles()` excludes it. The live detector therefore
shows only NY AM and NY PM. Account size, nominal dollar risk and daily limits are execution overlays; setup eligibility and the
research results are always reported in gross and net R independently of account size.

### The older styles (research, not live since 2026-09-25-a)

**Style 1, sweep (live from engine 2026-09-24-b to 2026-09-24-d).** The killzone trades beyond the previous killzone's low (long) or high (short). A 5m or 15m CHoCH in the trade direction then closes inside the same killzone, back inside the previous killzone's range. Both timeframes are watched, the first one wins, and there is one trade per killzone per direction.
- Gate: the 1H swing agrees with the trade and neither the 15m nor the 5m EMA is against it. 1H internal, Daily and 4H never block.
- Entry at the confirmation candle close. Stop just beyond the sweep extreme. Target 2.5R after the round-trip fee (`fixedRR`; option `targetMode: "level"` uses the nearest previous killzone extreme or previous Daily or 4H level at 1.5R or more).
- Skipped when the round-trip fee would cost more than 0.15R.
- Grade: A+ when the 4H swing is not with the trade, otherwise A. Only A+ is shown (`onlyWhen: ["grade-A+"]`).
- Skipped when the 4H internal structure is against the trade or the 4H trend is mixed (`skipWhen: ["h4int-against", "trend4h-mixed"]`, the 4H efficiency ratio between 0.13 and 0.31).
- The confirmation candle must close RSI 14 across 50 in the trade direction (`rsi-cross50`, since engine 2026-09-24-c).
- In the killzone, the move back from the extreme must carry more volume per 15m candle than the leg into it (`volume-back-stronger`, since engine 2026-09-24-d).

**Style 2, broken level retest (continuation, not live since engine 2026-09-24-b).** The killzone breaks the previous killzone's high or low and a candle closes beyond it. Price comes back to the broken level (within 0.05 percent) and holds. Then a 5m or 15m CHoCH or BOS in the break direction closes inside the killzone.
- Gate: the 15m EMA at the killzone start agrees and the 1H swing agrees.
- Stop just beyond the retest wick, target 1.5R after fees, same fee cap. Zone kind `"level"`.
- Grade: A+ when the Daily, 4H and 1H swing all agree, otherwise A.

**Style 3, continuation** (`continuation`, built 2026-09-24, waiting for approval). The Daily swing supports the direction and so does the 4H or the 1H swing, no EMA is against it. Inside the killzone price comes back to an important level on the trade's side (the previous two killzones' highs and lows, the previous Daily and 4H high and low) and holds it, then a 5m or 15m CHoCH or BOS in the trade direction closes. Stop beyond the retracement extreme, target 1.5R after fees. A+ when the Daily, 4H and 1H swing and both EMAs agree. `contGate: "strict"` asks for all of them always.

**Style 4, 4H POI reversal** (`poi-reversal`, built 2026-09-24, waiting for approval). Price trades into an obvious point of interest (the previous Daily or week high or low, the last 4H swing high or low; the previous 4H candle is not a POI, it is touched every few hours). Within 24 hours (`poiHours`) the 1H makes a CHoCH away from it, then inside a killzone a 5m or 15m CHoCH or BOS confirms. The 4H and 1H need not agree at the start. Stop beyond the extreme reached at the POI, target 1.5R after fees. A+ when the POI is a Daily or weekly level and the 5m EMA agrees.

**The entry** (`entryMode`). `close` (the default): at the close of the confirmation candle. `level`: a limit order at the level the confirmation broke (the retest). `half`: a limit at the middle of the confirmation leg. A limit waits until the killzone ends, is cancelled when price reaches the take profit first, and a candle that touches the entry and the stop is a loss. The trader's rule says to wait for the retracement; on the history the limit entries did worse (below), so the default stays at the close until the trader decides.

**The setups on four years of history** (tested once on 2026-09-24, Binance, 15 coins, fees included; since then the Cockpit works on the last year):

| Setup | Entry | Trades | Win rate | R per trade | Older half | Newer half | Filled |
|---|---|---|---|---|---|---|---|
| Killzone sweep | at the confirmation close | 5,232 | 39% | -0.078 | -0.099 | -0.061 | 100% |
| Killzone sweep | at the broken level | 2,990 | 38% | -0.106 | -0.119 | -0.095 | 67% |
| Killzone sweep | at the middle of the leg | 535 | 36% | -0.183 | -0.211 | -0.166 | 21% |
| Continuation | at the confirmation close | 10,305 | 35% | -0.177 | -0.198 | -0.159 | 100% |
| Continuation | at the broken level | 6,598 | 34% | -0.214 | -0.232 | -0.200 | 68% |
| 4H POI reversal | at the confirmation close | 7,428 | 36% | -0.121 | -0.120 | -0.123 | 100% |
| 4H POI reversal | at the broken level | 7,407 | 37% | -0.122 | -0.100 | -0.143 | 72% |
| Broken level retest | at the confirmation close | 5,224 | 38% | -0.103 | -0.181 | -0.045 | 100% |
| Broken level retest | at the broken level | 3,213 | 38% | -0.117 | -0.198 | -0.058 | 74% |

No combination is profitable after fees. Before fees the sweep and the retest together break even (+0.01R a trade over 13,733 trades at fee 0): the setups as written carry no edge on their own, so the work is selection (which conditions to skip) and the real fee. Adding the continuation and the POI reversal to the live setups took the whole system from -0.05R to -0.11R a trade (they fire often and take each coin's one trade slot), so they stay off until the evidence and the trader say otherwise. The nightly study tests them every night ("add the continuation setup", "the three setups", "wait for the retracement").

Two more styles are built but not scanned because they lost more: **break and continue** (a pullback, then a CHoCH or BOS) and **breakout** (first 15m close beyond the level with the 15m internal structure agreeing).

**Priority.** When two styles fire in the same killzone, coin and direction, the style listed first wins: sweep, then level retest, then break and continue, then breakout.

Confluence facts (structure, EMA, reward, previous levels) are saved in every setup for the review but do not set the grade, because points did not predict outcomes.

**Risk.** A and A+ are setup-quality labels only; neither changes position risk. Every taken live-system trade uses a fixed 0.33 percent of the account and a 1 percent daily cap (50 dollars on the 5,000 dollar evaluation); the app shows every qualifying setup, with no 3-coins-per-killzone cap live (see the note above). The fee assumption is 0.05 percent per side, the Kraken perpetual futures taker rate (September 2026; maker is 0.02 percent, spot is 0.80 percent taker so spot is not viable). The real fee the trader pays is still to be confirmed.

---

## 2. How a trade lives and ends

![Trade lifecycle](diagrams/trade-lifecycle.png)

One module decides where a trade stands, `cockpit/engine/trade-state.js`. The lists, the trade panel, the chart, the automatic settling, the background watcher and the backtest all use it, so they can never disagree.

- **Entry.** A detected setup is entered at the close of its confirmation candle (`entryAt`). A trade added by hand is entered at the moment the trader typed. A 5m candle that contains the entry moment is ignored, because its wick may have come before the entry.
- **Exit.** The trade is closed the moment price **touches** its stop loss or its take profit. The forming 5m candle counts (its high and low really traded), and so does a live price from the Kraken socket. Nobody waits for a candle to close. When one candle reaches both levels, the stop counts first, because the order inside a candle is unknown.
- **No time limit.** A trade that runs past midnight or the New York close stays open until one of the two levels is touched. (Until 2026-09-22 a trade was cut at 16:00 New York. That rule closed 11 journal trades at a price that was neither the stop nor the target, and a trade entered after 16:00 New York was never settled at all. Checked against Kraken's candles: 7 of the 11 later reached their target and 4 their stop. They were re-settled on 2026-09-23.)
- **One trade per coin.** While a trade on a coin is open, a new setup on that coin is skipped. Every open trade counts: the Cockpit's own setups, missed trades added by hand and trades the trader took. The skipped setup is still journaled with `blockedBy` (the id of the trade that was open) for the review, but it is never shown in the lists and never alerted. A trade the trader took is never hidden: if it was entered while another trade on the coin was open, the panel says so. `journal-rules.js` `onePerCoin` is the rule, used by the page, the watcher and the backtest.
- **After the exit.** `after-exit.js` `followUp` keeps watching price after the exit and stops at the first verdict: for 12 hours after a stop (long enough to learn why the setup failed), for 3 hours after a take profit (then drawing stops, there is little to learn):

| Exit | Price then | Verdict |
|---|---|---|
| Stop | reaches the old take profit | Stop too tight |
| Stop | runs 1R further against the trade | Stop was right |
| Take profit | runs 1R past the take profit | Target too close |
| Take profit | comes back to the entry | Target was right |
| Take profit | neither of the two in the window | Target was fine |
| Stop | neither of the two in the window | Stop was fine |

The candle that closed the trade is never used for the verdict (its order inside is unknown), and when one candle reaches both, the move against the trade counts first. The verdict is saved as `afterExit` on the journal entry. From then on the trade's chart has a fixed end and is frozen.

- **Which list.** `journal-rules.js` `phaseOf`: **Forming** (2026-09-27) is a setup whose trigger candle is still open (no alert, not journaled). **Enter now** is a setup the trader could still take: not touched, at least 1.5R, no other setup or trade open on the coin, its killzone still running (the time left is the killzone clock) and price inside the band around the entry (at most 0.3R toward the target, at most 0.6R toward the stop, with a hysteresis so a row does not blink at the edge; section 12). A setup that ran away or whose killzone ended leaves Enter now by itself and is followed in **Open**; it comes back when price returns to the entry while the killzone runs, without a second alert. **Open** is a trade that is running and can no longer be entered, or that the trader is in. **History** is a trade that reached its stop or take profit (or was closed by hand). A trade opened today that is still running stays under Today, because every list groups by the day the trade was entered.

---

## 3. How it works: engine, app, server and journal

### Engine (`cockpit/engine`, pure, no DOM, no network)

| File | What it does |
|---|---|
| `market.js` | Coins, the killzone clock, swing and internal structure (CHoCH, BOS), EMA channel, Kraken and Binance loaders |
| `killzone-compare.js` | Each killzone against the previous one: swept, broke and held, inside, both sides |
| `detector.js` | The setup styles, `prepare`, `scan`, the backtest simulation (`holdMode: "until-hit"`) |
| `order-blocks.js` | Order block and fair value gap detection, the trader's own definitions learned from real chart examples (section 5). Research only for the old zone styles (`STYLES_ZONES`); since engine `candidates-2026-09-27-a` also used by `candidates.js` for 1H and 4H stop and target references (section 14) |
| `prop-math.js` | The math of a prop evaluation: expectancy, the break-even win rate, and an order-sensitive pass probability by Monte Carlo simulation against an account's own target, drawdown and daily-loss rules (`tools/prop-math.js`, section 14) |
| `trade-state.js` | Where a trade stands: waiting, running, stop, target, unknown. `openPnl` for the open result |
| `after-exit.js` | What price did from the entry to the exit, the follow-up verdict after the exit, and `chartRange`, the candles a chart needs |
| `trade-context.js` | The market at the entry (`contextAt`) and the description of a trade added by hand (`classifyTrade`) |
| `ranking.js` | The expected R of a setup from the track record of its conditions, its evidence (supported, mixed, negative, insufficient) and the order of Enter now |
| `journal-rules.js` | Risk, tab membership (`phaseOf`), one trade per coin, settling, the auto entry builder, the alert ledger |

Guards: unit tests on hand-drawn candles for each block, the TradingView parity test (21 of 21 readings match the Nexus table), a no-repainting test (the engine on data up to a candle, then with later data added, must give identical setups), a no-look-ahead test for the entry context (the same context from all candles and from the candles known at the entry), and a random-entry control that must stay near 0R.

### The app (`cockpit/web`)

Run `npm run dev` (or `python cockpit/server/server.py 8000`) and open `http://localhost:8000`. No build step in development, and saving a file under `cockpit/web` or `cockpit/engine` updates the open page (hot reload). The page is plain scripts: `index.html`, `style.css`, `ui-kit.js` (formatting, the keyed table, the columns, the activity line), `chart.js`, `price-feed.js` (Kraken WebSocket), `scan.js` (the scan loop glue), `journal-dialogs.js` (journal calls, settling, the dialogs), `trades-view.js` (the three lists, the trade panel, TradingView), `backtest-view.js`, `url-state.js` (the address bar), `main.js` (startup and shortcuts). `fake-clock.js` is a test hook.

Top to bottom: account and risk settings with Risk today, the Start and Stop button with the live status and the activity line, three killzone cards (a clock only), then three lists with their own columns:

| List | Columns | Order |
|---|---|---|
| Enter now | #, Evidence (supported, mixed, negative or insufficient, with the expected R and the sample), Coin, Setup (grade and style), Killzone and time, Entry, Stop, Target, R:R after fees, Now (what you would have now if you had entered, with the slider from stop to target), Time left (until its killzone ends), Why (screens of 1,600 px and more) (the two conditions that helped most) | by expected R |
| Open | Coin, Setup, Entered, Entry, Stop, Target, Now, Result, Progress (stop to take profit), Source | Newest first |
| History (one group per day, inside it the sub-groups "Found by the Cockpit" and "Your trades") | Trust (at the entry), Coin, Setup, Entered, Closed, Held, Exit (take profit green, stop loss red, closed by hand grey), Result, After the exit (one badge colour; Checking as plain text), Source | By the day the trade was entered, newest first |

No cell cuts or wraps its text: every column is as wide as its words and the spare room is shared by all columns; a list wider than the screen scrolls inside its box. Skip setups are faded. The after-exit verdict is plain text, the money column carries the colour. A result is shown as its signed dollar amount, green above zero and red below, with the R multiple in the tooltip. The words win and loss are not shown; the journal data still keeps `outcome` for the review. History can be filtered by text, coin, exit (take profit or stop loss) and source (Auto, Taken, Missed). On narrow screens each list lets its least useful column go.

**Ranking and trust.** Many setups can confirm in a day; few are worth taking. Every setup is scored by the track record, after fees, of trades with the same conditions at the trigger: the setup (style and grade), the killzone, the coin, the 4H internal structure, how clean or choppy the 4H trend is (efficiency ratio over 3 days), how wild the coin is against its own last 30 days (ATR rank), and how many of the Daily, 4H and 1H swings agree. Expected R = the average of all trades + for each condition how much better or worse its trades did, shrunk toward zero with a prior worth 300 trades. The list shows the **evidence**, not a one-word verdict: how comparable trades (same setup, grade and killzone) did in the last year, the year before (holdout) and the last 90 days, as supported, mixed, negative or insufficient, with the expected R and the sample (section "The AI review"). An internal take/maybe split by expected R still orders the list. The model is the one-year backtest (`cockpit/web/ranking-model.json`, `node cockpit/tools/backtest.js --days 365 --write-ranking`, refreshed every night, cut points from the same trades) plus the closed trades of the journal.

Evidence (`node cockpit/research/ranking-check.js trades.json`, every night; the first check on 2026-09-23 used two years): built on the older 70 percent and scored on the newer 30 percent it never saw, Take made +0.150R a trade (140 trades, about 0.7 a day across 15 coins), Maybe about +0.03R, Skip -0.07R. Built on the whole recent 700 days and scored on the 700 days before them (2024 to 2025, never looked at while building it): every setup -0.141R, Take -0.099R (554 trades), Skip -0.154R. **The ranking sorts the right way in both periods, but Take was profitable only in the recent one. It helps choose; it is not a proven edge.** The market conditions behind it: 4H internal structure against the trade and an unclear 4H trend are the worst groups, and all three higher timeframes agreeing is not better for these setups (the sweep is a reversal). A losing trade inside the rules often sits in a Skip condition: that is market noise, not a broken rule.

**Trade panel.** Clicking a row opens a wide side panel: status banner, entry, stop and take profit with copy buttons, the chart, What happened (best and worst move, stop width in ATR, near miss, the after-exit verdict), Why this setup (the rule checks, or for a trade added by hand what the Cockpit worked out), the pre-trade checklist, the journal actions and the TradingView buttons. A trade closed by hand needs only the exit price: the result in R and dollars follows from it, fees included.

**Charts.** A trade opens in a large window in the middle of the screen. On wide screens the chart fills the whole height on the left and never scrolls away, and the details scroll on their own on the right; below 1,100 px the window is full screen with the chart first (at least 360 px tall) and the details under it. The timeframes, an Indicators menu (the layer toggles and what the lines mean) and the fit and reset buttons sit on one line above the chart. The chart opens with candles about 8 px apart and the trade in view. Drag the price axis up to stretch the candles, down to squeeze them; drag the time axis left to stretch, right to squeeze (the newest candle stays put); the price scale fits the candles on screen until you move it yourself, like TradingView. Labels use small text like the indicator, and the live price only updates the forming candle's EMAs (the rest is rebuilt at most every 15 seconds), so the chart stays smooth. The Market Direction Table describes the market **at the entry** of the trade ("At entry 20:05"), from the structure the Cockpit saved then. Where the journal saved no reading (the Daily internal structure and EMA, the 1H EMA), the closed candles at the entry fill it in, and the table moves to the top corner with fewer candles. The position is drawn like TradingView's long and short position tool: a green box from the entry to the take profit, a red box from the entry to the stop, a grey entry line, from the entry candle to the exit. There is no text on the chart for the trade (the words are in the hover tooltip: the entry candle, the exit candle, the after-exit window). The chart looks like the trader's TradingView chart (white background, candles #22ab94 and #f7525f coloured against the previous close, black wicks and borders, the same grid and crosshair colours) and draws everything the Nexus indicator draws, from `engine/nexus-overlay.js`, a port of the drawing parts of `indicator/nexus.pine`:
- swing structure: black lines and HH / HL / LH / LL / High / Low labels; below 1H they come from the 1H chart (pivot length 10) placed on the candle that made each extreme, and the chart timeframe's own structure is a faint dashed line without labels (the trader's setting: pivot length 10 below 1H too),
- CHoCH / BOS: the latest two (back to the latest CHoCH) in green #22ab94 and red #f7525f, on closed candles only,
- the EMA channel (slow 14 green, fast 8 red, grey fill), the sessions (Asia, London, NY AM, NY Lunch, NY PM boxes with their high and low extended until price takes them, charts up to 30 minutes), the previous 4H, Daily and Weekly high and low, the latest equal high and low, the Market Direction Table (Internal, Swing and EMA per timeframe at the chart's last candle, and the killzone), and the volume.
Each layer has a toggle, remembered on this computer. The chart loads 400 candles before what is on screen and the 1H, 4H and Daily candles it needs, so the drawings settle like TradingView's.

**Parity with TradingView (tested).** `node cockpit/tools/tv-capture.js --symbol KRAKEN:BTCUSD --tf 15` reads everything the indicator drew on TradingView Desktop (every line, label and box with its candle time, and the EMA values of every candle) plus the candles, and saves it under `cockpit/tests/fixtures/tv/`. `node cockpit/tools/tv-parity.js <file>` compares it object by object with `nexus-overlay.js`; `cockpit/tests/nexus-overlay.test.js` runs that comparison on every saved capture, so a change that draws or calculates anything differently from the indicator fails the tests. Captures on 2026-09-24: BTC 5m, 15m, 1H, 4H, Daily, ALGO 15m and 1H, all equal (TradingView keeps at most 500 lines per indicator and draws breaks on the forming candle intrabar; the comparison allows for both). Candles Kraken no longer keeps come from Binance (the coin against USDT) through the candle store, with a note under the chart, so a trade from last year still has its chart and its exit. A chart only loads the candles its trade needs (`after-exit.js` `chartRange`): 12 hours of 5m candles before the entry, 2 days of 15m, 7 days of 1H, 30 days of 4H and 180 days of Daily, up to now while the trade runs or is still being followed, and up to the frozen end once the after-exit verdict is in. A trade opened a year later draws the same few hundred candles as on its first day, straight from the server's candle store. The after-exit window is shaded on the chart with its verdict.

**Progress.** The third section shows whether the system is getting better: the journal's cumulative R over time (all trades and the best ranked ones) with a marker on each day the system changed, the nightly snapshots (every setup on 700 days, Take on unseen history, the journal), and the improvement log with what was changed or tested and why. Data: `cockpit/data/progress.json` (`cockpit/tools/nightly.js`) and `cockpit/data/improvements.json` (the `trade-improvement-analysis` skill), served by `GET /api/progress`.

**Background work shows.** Every button that works in the background (Draw on TradingView, Remove drawing, Open in TradingView, Take this trade, Save, Close, Add missed trade) is disabled and marked busy while it runs, and the activity line in the top bar says what is happening with a spinner. Several jobs can run at once.

**Alerts.** One alert per setup the trader can enter, with its rank and reason, remembered in the browser (`nexusAlerted`, kept 3 days) so a reload never alerts twice. A skipped setup (another trade on the coin is open) never alerts. On the very first run the ledger is seeded silently so old setups do not fire.

**TradingView.** `cockpit/tools/tradingview.js` talks to TradingView Desktop over its debug port (`--remote-debugging-port=9222`, or the `tv_launch` tool of the TradingView MCP). The panel can draw the position (entry, stop, target) on the chart, open TradingView on that coin and timeframe scrolled to the trade once drawn, and remove the drawing. Only drawings the app made are ever removed.

**Address bar.** `url-state.js` keeps the section, the list, the History filters, the sort of each list, the open trade and the chart timeframe, so a refresh or Back and Forward return to the same screen.

### The server (`cockpit/server`)

`server.py` serves the page (`cockpit/web`) and the engine scripts (`cockpit/engine`, under `/engine/`), proxies Kraken's public REST API, keeps the journal and bridges to TradingView. Nothing in `cockpit/data`, `server`, `tests`, `tools` or `research` is ever served.

- **Candle store** (`candle_store.py`, SQLite at `cockpit/data/candles.sqlite`). Every closed Kraken candle is stored once and never changed, because Kraken only keeps 720 candles per timeframe (5m about 2.5 days). A background warmer keeps 5m, 15m and 1H of every coin current (`NEXUS_WARM=0` turns it off). `GET /api/candles?coin&tf&from&to[&forming=0]` answers a range from the store, asking Kraken only for what is missing, plus the forming candle when the range reaches now. Ranges older than Kraken's window that were never stored are reported as `gone`.
- **Journal API.** `POST /api/journal` saves a trade (atomic, one at a time, an automatic save is only ever a first save, a result set by hand is never overwritten by the settling). `POST /api/journal/annotate` adds what the Cockpit learned about a saved trade without touching its prices or result: `afterExit`, `context` and `blockedBy`. `exitKind` is `stop` or `target`.

### What if (every closed trade, no AI needed)

The trade panel of a closed trade shows **What if** (`server/whatif.py`, `GET /api/whatif?id=`). Nexus builds the alternatives it
had at the entry (`engine/post-review.js` same-time candidates, on candles closed by the entry): the other setups confirmed at
the same moment and the research variants of the same setup (stop beyond the last 15m swing, the last 1H swing or the previous
two killzones; take profit at 1.5R or at the nearest level). Each is settled by the normal trade rules and says how it would have
ended. The ones that ended differently from the trade are drawn dashed on the chart at first, each with its label; a tick adds or
removes one. For an automatic trade the panel also says whether the live rule of today would still show it (every live check at
its trigger) and which engine found it, so a trade from before a rule change is never read as a detector error.

**Backtest this change** (`POST /api/whatif/test`, `tools/test-change.js`) runs the live rule against the live rule with that
one change on every setup, like the nightly correction test: the last year, the year before as holdout, the last 90 days and the
time blocks (`engine/evidence.js`), about a minute. It says "Would not have helped", "Promising, not proven" or "Better on every
check" with the numbers. One test runs at a time; a result is kept for the day in `data/whatif-tests.json`. It never writes a
setting: a change goes live only through Valid on the Progress page. The AI review's suggested correction and its same-time
variant are backtested this way by themselves as soon as the review is done, and the AI panel shows the result.

Example (2026-09-25, the ALGO NY PM short of 24/09, a loss found by engine 2026-09-24-b): today's rule would have skipped it
(no RSI cross of 50, no stronger volume on the move back). Every alternative stop and target also ended at the stop. The stop
beyond the 15m swing on every setup: last year +0.18R to +0.17R a trade, the year before +0.71R to +0.65R, the last 90 days
+0.00R to -0.18R: would not have helped. The stop beyond the 1H swing: +0.18R to +0.27R last year but +0.71R to +0.44R the year
before: rejected.

### The AI review (advisory, off by default)

The local Claude Code executable gives second opinions; it is never an API client and never a decision maker. `npm run dev`
and the nightly run start the server with `--ai-review`, which turns it on; `NEXUS_AI_REVIEW=0` turns it off again, and a server
started without the switch (the tests, `npm start`) has it off, where nothing changes. Claude always runs with no tools (`--tools ""`) in an empty
folder (`data/ai-work/`) with a time limit, and every answer is validated field by field: anything late, missing, malformed or
out of bounds is saved as unavailable and changes nothing.

**The principles.** Nexus rules are the source of truth. Claude cannot invent a strategy, change a live rule, a stop, a target,
the risk or execution, place an order, or hide a setup or a trade. Every correction it proposes is checked by the trader and
tested on the history before it is even a research candidate, and only the trader's Valid on the Progress page makes anything
live. The chart and the Market Direction Table are never replaced by AI text.

**Five separate records** in `data/ai-reviews.json`, one section each, never mixed:

| Section | What it is | Written by |
|---|---|---|
| `preEntry` | the opinion on a fresh setup: take, watch, skip or review | Claude, when a setup appears |
| `postTrade` | the review of a closed losing trade | Claude, when a loss is saved |
| `corrections` | a correction a post-trade review proposed (`aiCorrection`) | from the post-trade review |
| `decisions` | the trader's decision on a correction (`traderDecision`) | the trade panel buttons |
| `research` | what the nightly test found (`researchValidation`), always `live: false` | `research/correction-study.js` |

**Before entry** (`engine/ai-review.js`, `server/ai_review.py`). A fresh setup shows at once with an AI badge (Pending, Take,
Watch, Skip, Review, Unavailable) in its own column next to the Evidence; the page or the watcher sends a compact snapshot and the
server reviews each setup once. The Nexus alert is unchanged. A separate "AI TAKE" alert fires only when all of these pass:
Nexus rules (the setup is in Enter now, not blocked by another trade on the coin), the evidence policy (`NEXUS_AI_EVIDENCE`,
supported or mixed by default), the review is about this exact setup (same entry, stop and target), Claude says take, the
confidence reaches `NEXUS_AI_THRESHOLD` (0.7), and the day's 1 percent is not used up.

**After a loss** (`engine/post-review.js`, `tools/post-review-snapshot.js`). The moment any losing trade is saved as closed
(automatic, manual or missed), the server starts one post-trade review; it never waits for the after-exit window. Nexus builds
the snapshot first:
- **Entry evidence**, the only evidence that may judge the setup and the entry: candles that had closed by the exact entry
  moment, the Market Direction Table saved at the entry, RSI and volume then, killzones, levels, where the stop and target sat,
  the setup, its prices, the rules, the source. The server checks again that nothing in it is from after the entry.
- **After evidence**, which may only explain the loss: the outcome, the market at the exit, the price path after the exit.
- **Same-time candidates**, generated by Nexus before Claude sees anything: no trade, the original setup, any other Nexus setup
  confirmed on the coin at the same moment (every style, no filter), and the research variants of the same setup the detector
  supports (stop beyond the 15m or 1H swing, take profit at 1.5R or at the nearest level; a variant with the same prices is
  dropped). Each is settled by the same trade-state rules as every real trade. Claude can only pick one of them; a later entry,
  a new setup or new prices are refused.

Claude answers `entryVerdict` (valid, invalid, uncertain), `lossType` (normal loss, detector false positive, stop placement,
target, execution, rule violation, insufficient evidence), `counterfactual`, `candidateId`, an optional `correction` with its
Nexus `condition` (`skip:` or `only:` one of the features present at the entry), a short reason, the Nexus evidence, confidence
and risks. Automatic trades answer "was the Nexus setup valid at the entry?"; manual trades answer "did a Nexus-valid setup exist
at the manual entry?" and add `manualCompliance` (followed the strategy, partly, outside it, unknown). A manual trade without any
Nexus setup at that moment can never be called a detector false positive. When the after-exit analysis finishes, the same review
gets the verdict (the old target reached, the stop too tight, price went on against the trade), with no second review.

**In the trade panel** (no new window): the AI review sits under the journal, next to the unchanged chart and Market Direction
Table. It shows the detector review ("Valid setup, normal loss. No correction suggested." for a normal loss), the reason, the
evidence, the better same-time alternative (drawn dashed on the chart; nothing is drawn for "no trade"), the after-exit
explanation, the suggested correction with **Keep correction** (queue it for the nightly test, never live), **Reject correction**
(it never influences research, and the same correction is not proposed again) and **Review later** (no effect yet), and its
research status. A review without a correction needs no decision. A closed loss or a trade added by hand without a review shows **Review
with AI**, and an unavailable review shows **Try again** (`POST /api/ai/post-review` with `retry: true`; it reruns only an
unavailable review, or one still pending after 15 minutes because the server stopped mid-review, never a finished one).

**A trade Nexus missed** (any trade added by hand, win or loss, reviewed the same way). The snapshot adds what Nexus saw in that
killzone (`post-review.js` `nexusChecksAt`, candles closed by the entry only): the setups it showed, every sweep trigger (the
unfiltered sweep, scanned on from each trigger), and at the last trigger before the entry every live check with pass or fail
(the gate parts, each name of the `onlyWhen` rule, each `skipWhen`), plus the Nexus setup the trade matched and whether that
setup is live. Claude names the failed check that blocked it (`blockingCheck`, refused unless it really failed) and says whether
the rule or the trade was right; a win gets `lossType` `not_a_loss` (and only a win). A correction may then loosen the live rule
too, but only by a failed check (`relax:gate-<part>`, `relax:only-<name>`, `relax:skip-<name>`) or by the matched setup when it
is not live (`style:<id>`); anything else is refused. The panel shows "Missed by Nexus", the check that blocked it, the Nexus
trigger time against the entry and the full check list. A loosening correction goes the same way as any other: Keep, the nightly
test (the live rule without that check, or with that setup added, against control on the year, the holdout and 90 days), your
Valid. One trade never changes a rule. Automatic wins are not reviewed.

**At night** (`research/correction-study.js`, step "AI corrections" of `nightly.js`, report `corrections.md`): today's closed
trades and their reviews (automatic and manual apart; a loss or a manual trade without a review gets one), the corrections grouped by condition
with their kept, rejected, later and undecided cases, and every condition with a kept case tested: the live rules (control)
against the live rules plus the condition on the last year, the year before as holdout and the last 90 days, with the trade
count and the time blocks (`engine/evidence.js`, at least 5 recent trades because the live rule is rare). A condition becomes
"eligible for your approval, not live" only with 3 kept cases, a better result than control, a holdout that is not worse, a
recent period that is not worse, a fair share of the trades kept and no block clearly worse. It still needs your Valid; the
study never writes a setting.

**AI quality** (the AI review section on Progress, `qualityOf`): the pre-entry opinions against the outcomes, with each loss told
apart by its post-trade review (a valid loss is not an AI mistake), take by confidence, how often you agreed with the corrections,
how many you kept and rejected, how many kept ones passed the test, and how often Claude was unavailable. One trade is never proof.

**Evidence, not Take / Maybe / Skip.** The lists no longer show a one-word verdict. The Evidence column shows how comparable
trades (the same setup, grade and killzone) did: **supported** (positive in the last year, the year before and the last 90
days), **mixed**, **negative** (the last year and the year before both lost) or **insufficient** (too few trades in one period),
with the expected result and the sample; the tooltip has the holdout and the recent numbers. The trust model gets the holdout
year from `backtest.js --holdout-days 365` (nightly). Evidence is a fact about history; the AI opinion is Claude's view of one
setup; both are shown apart and neither changes the rules.

**Settings.** `NEXUS_AI_REVIEW`, `NEXUS_AI_THRESHOLD`, `NEXUS_AI_EVIDENCE`, `NEXUS_AI_TIMEOUT` (90 seconds), `NEXUS_AI_PARALLEL`
(2), `NEXUS_AI_MODEL`, `CLAUDE_BIN`.

**A fresh AI-review night without losing trade history.** Stop the server, then
`node cockpit/tools/reset-ai-review.js` (shows what it would delete) and `node cockpit/tools/reset-ai-review.js --confirm`. It
deletes only `data/ai-reviews.json`, `data/ai-snapshots/` and `data/ai-work/`; the journal, the nightly reports, the approved
settings, the decisions, the candles, the backtest cache and the screenshots stay. Start `npm run dev` again: the next losses and setups are reviewed from scratch, and the nightly run tests only corrections kept after the reset.

### Alerts, journaling and settling while the browser is closed (`npm run watch`)

`cockpit/tools/watcher.js` does what the page does, without the page. Every 45 seconds it scans the 15 coins with the same engine, ranks the setups like the page, alerts every new setup that can be entered (a Windows toast with rank and reason, once per setup ever), saves each detection of the day with its entry context and its `blockedBy` mark, closes open trades the moment a level was touched (it reads the forming 5m candle from the candle store), and writes the after-exit verdict of closed trades. Start the server first (`npm run dev`), then run `npm run watch` in a second terminal.

- **One alert per setup, ever.** The ledger is `cockpit/data/alerts.json`, so a restart never repeats an alert.
- **No double alerts with the page.** The watcher writes a heartbeat (`watcher.json`). While it runs and has alerted a setup, the page stays quiet about it, and when the page alerts first it tells the server so the watcher stays quiet. While the watcher runs, the page also leaves journaling to it.
- **If something breaks.** With the server down, alerts still work and journaling waits, with one clear message. A Kraken error for a coin keeps that coin's last good data. If the toast cannot be shown, it falls back to the console and a beep.

### The journal

Everything is saved in `cockpit/data/journal.json` (one step back in `journal.json.bak`), with screenshots in `cockpit/data/screenshots/`. The folder is kept out of git because it holds the trader's own trades.

- **Auto journaling.** Every detection is saved automatically as `source: "auto"` by `journal-rules.js` `buildAutoEntry` (the page and the watcher use the same builder): coin, killzone, side, grade, entry, stop, target, reward in R, scenario, confluences, the rule settings, the engine version, the 50 5m candles that closed before the entry, their ATR, the previous Daily, 4H and week levels as they were at the entry, and the **entry context** (below). Auto entries never use the trader's risk.
- **Entry context** (`trade-context.js` `contextAt`, saved as `context`, a few kilobytes). Structure on 5m, 15m, 1H, 4H and Daily (swing bias and trend, internal structure, EMA state, the last four swing points with their labels and times), the last six killzones with their high and low, the previous Daily, 4H and week levels, the 5m, 15m and 1H ATR, and **placement**: every structural level on the stop side and on the target side with its distance from the entry in R, whether the stop sits beyond it and whether it stands before the target. It is built only from candles closed at the entry moment. This is what the review uses to answer "where should the stop and the target have been?".
- **Exit context** (`trade-story.js` `exitContextAt`, saved as `exitContext` with the after-exit verdict). The structure on every timeframe and the levels when the trade closed, and `changed`: what turned while the trade ran (for example "15m internal structure down to up").
- **The story** (`trade-story.js` `storyOf`). Every journal trade in plain sentences, shown in the trade window under "The journal": at the entry why the Cockpit took it (setup, killzone, swing structure per timeframe, how many higher timeframes agreed, 4H trend and volatility, what agreed, the trust, where the stop sits against the levels, what stands before the target), at the exit how it closed, how long it ran, what changed and the after-exit verdict, and what to learn. Each story also has tags ("4h-internal-against", "trend4h-mixed", "entry-at-level", "stop-before-level", "fast-stop", "structure-turned", ...) that the nightly study counts on the journal and on every backtest trade.
- **Trades the trader took.** Saved as `source: "manual"`. Only these, and missed trades ticked as taken with real money, count toward Risk today.
- **Missed trades.** Add missed trade asks for the coin, side, entry, stop, take profit and time, and optionally a screenshot, notes and a "taken with real money" tick (off by default, a paper trade). The Cockpit loads the candles around that moment from the store and fills in the rest (`classifyTrade`): its own detection when one confirmed on the same coin and side within 30 minutes, otherwise the killzone scenario, the style it fits, the grade by that style's rule, why, and which of the Cockpit's rules would have stopped it (outside the killzones, the gate, below 1.5R). The source badge says Missed. Price settles it like any other trade.
- **Settling and follow-up.** On startup and every minute, with or without a chart open, the page closes open trades whose level was touched and writes the after-exit verdict of closed ones. The trader is never asked who won.
- **Unique trades.** Every trade has its own key (coin, killzone, style, side, day, or a unique id for a missed trade), so trades never overwrite each other. Trades of one coin on one Berlin day are numbered #1, #2 next to the coin.

### Files

| Folder | What it is |
|---|---|
| `cockpit/engine/` | The engine and the trade rules, pure and unit tested (table above) |
| `cockpit/web/` | The page: `index.html`, `style.css`, the scripts listed above, `fonts/`, `ranking-model.json`, `coverage.json` |
| `cockpit/server/` | `server.py`, `candle_store.py`, `http_utils.py` |
| `cockpit/tools/` | `backtest.js`, `evolve.js` (the strategy evolution), `nightly.js`, `audit-journal.js`, `review.js`, `watcher.js`, `tradingview.js`, `tv-capture.js`, `tv-parity.js`, `build.js`, `control-sweep.js`, `check-no-repaint.js`, `parity-table.js`, `audit-rules.js`, `backfill-context.js`, `perf-profile.js`, `verify-candles.js`, `cli-flags.js` |
| `cockpit/research/` | The nightly studies: `improvement-study.js` (every idea judged), `pattern-study.js` (the winners to follow, the slop to leave out), `ranking-check.js` (trust on trades it never saw) |
| `cockpit/tests/` | Unit tests (`*.test.js`), server tests (`test_*.py`), saved candles in `fixtures/` |
| `cockpit/e2e/` | Browser tests. Each test starts its own server with a temporary journal and fake Kraken data |
| `cockpit/data/` | The journal, screenshots, candle store, reviews, backtest cache. Not in git |
| `cockpit/dist/` | The production bundle made by `npm run build`. Not in git |

Tests: `npm run test:unit`, `npm run test:server`, `npm run test:e2e`, `npm run lint`, `npm run build`.

---

## 4. The self-improving loop

Every trade teaches something. The loop keeps what wins, drops what loses and asks the trader before anything changes. It works on the last year of Binance candles (15 coins, fees included) and on the trader's journal.

![The self-improving loop](diagrams/self-improving-loop.png)

### The principle

Process before result: a loss where the rules were followed is a good trade, and one loss never changes anything. The loop stays inside the trader's system (`docs/trading-rules.md`): the killzones, the three setups (continuation, killzone sweep, 4H POI reversal, plus the broken level retest), the levels Nexus draws, 1.5R or more, one stop and one take profit, the risk rules. Every setup works both ways; a short is the mirror of a long.

### The cycle, every night at 23:45

`node cockpit/tools/nightly.js` (Windows Task Scheduler, `cockpit/tools/nightly-task.ps1`):

1. **Check the journal.** `tools/audit-journal.js` checks every exit and after-exit verdict against the candles. `tools/backfill-context.js` fills in missing entry and exit records and trust.
2. **Lessons.** Every closed trade gets one lesson (`engine/trade-story.js` `lessonOf`): **Good trade** (a win by the rules), **Slop** (a loss in a market that was not clean: two or more of the killzone reacting against the trade, a mixed 4H trend, the 4H internal structure against it, a wild coin, the structure turning during the trade, a stop within 30 minutes), **Improvable** (the stop was too close, or the entry sat right at a level), **Normal loss** (inside the rules, nothing to fix). History can be filtered by lesson.
3. **Patterns.** `research/pattern-study.js` groups the last year's trades by what the market looked like at the entry (the setup, how the killzone reacted to the previous one, the Daily bias, the 4H swing, the 4H trend) and ranks the groups: the ones to follow and the slop to leave out, each with why the system took it and what would have been better.
4. **Evolution.** `tools/evolve.js` (`npm run evolve`) breeds strategies: which setups, one rule of up to three Nexus features (`engine/conditions.js`: killzone reaction, Daily bias, swing and internal structure per timeframe, EMAs, 4H and 1H trend, volatility, volume, grade, killzone), up to two features to skip, and a target of 1.5R to 3R. Each generation the weakest 40 percent are deleted and the best 10 percent are copied with one small change. A strategy scores on the weaker of the two halves of the first six months, is picked on the next three months and checked once on the newest three months. Survivors run through the real backtest (one trade per coin).
5. **Improvement study.** `research/improvement-study.js` judges every idea (the evolution's survivors, stop and target variants, the setups, the retracement entries) against today's rules with `engine/evidence.js`: better per trade by 0.02R, in 3 of 4 periods, not worse in the last 90 days, keeps enough trades, not worse on the months before. Ready ideas go to the Progress page.
6. **The agent.** Claude Code runs the `trade-improvement-analysis` skill with read-only tools and writes short findings (`findings.md`): in one line, follow, leave out, your trades, decide. It cannot change code.
7. **You decide.** The Progress page lists every night. A night opens as a short report: your journal by lesson, the patterns to follow and to leave out (with the Market Direction Table at the entry and an example trade), and at most three ideas. **Valid, apply** writes `cockpit/data/approved-settings.json`, which the page, the watcher and the backtest load at once; **Not valid** needs a note. Every decision is kept in `decisions.json` and the agent reads the notes.
8. **Forward check.** The journal follows the live settings; after 20 trades a result clearly below its backtest flags it.

### What the loop found so far (2026-09-24)

- **Adopted (engine 2026-09-24-b):** A+ sweeps only, skip a 4H internal structure against the trade and a mixed 4H trend, target 2.5R. Every part helps on both of the last two years on its own. Last year 214 trades, +0.22R a trade; the year before 235 trades, +0.18R. Before, the live rules lost -0.05R and -0.06R.
- The trust ranking had no power on trades it never saw (the old Skip did as well as Take), so Skip is gone. Under the new rule Take made +0.33R a trade on trades it never saw.
- The trades the daily loss rule skipped looked like winners because the rule stops the day after a loss, and the next trades are a coin flip. It protects the account, it is not meant to pick winners.
- **Four-year check (2026-09-24, later the same day):** the live sweep rule loses in the two years before the last two (-0.14R a trade in each, 190 and 158 trades); every sweep variant tested (1.5R or 2.5R, A+, 4H filters) is positive in the newest two years and negative in the two before. Continuation loses in every year and every variant (targets 1.5R to 2.5R, strict gate, limit entry, structural stop, and all ten best condition pairs of the newest two years failed on the older two). 4H POI reversal: one lead held in all four years when measured on the first confirmation of a killzone (a strong trigger candle and normal volatility, +0.12R to +0.44R a trade at 2.5R, about 70 trades a year), but it is fragile (flat at 1.5R) and the detector filter picks a later confirmation, so it is not live. **No setup has an edge that holds over four years.**
- **RSI and volume (2026-09-24, from two trading videos, rules written before looking, four years):** RSI divergence at the sweep (like `indicator/rsi.pine`), divergence beyond 30 or 70, RSI stretched at the sweep and the 1H RSI over or under 50 all fail in the older years. Volume: a spike on the sweep candle, high volume on the trigger candle, skipping quiet markets: no consistent effect (quiet markets did no worse). One rule holds: **the trigger candle closes RSI 14 across 50 in the trade direction** (`rsi-cross50`, RSI in `market.js` `rsiSeries`, exactly the Pine math). With the live rule in the real backtest: +8R, +38R, -6R, +8R over the four years (+48R, drawdowns 14R to 27R) against +44R, +36R, -24R, -25R (+31R, drawdowns 32R to 47R). Approved and live in engine 2026-09-24-c. **Volume, tested a second way:** the sweep candle on low volume (absorption), a busy killzone, a busy coin day: no consistent effect. **More volume per 15m candle on the move back from the killzone extreme than on the leg into it** (`volume-back-stronger`) held in all four years: with the live rule +10R, +41R, +3R, +13R (+67R, drawdowns 8R to 10R) but only about 45 trades a year. Approved and live in engine 2026-09-24-d.
- **Volume on the trigger's own timeframe (2026-09-25, four years, one loss ends the day, research option `volumeTf: "trigger"`):** the XRP long of 2026-09-25 (a 5m trigger early in London) showed that the 15m volume check has few candles to compare so soon after the open. Measuring the move back and the sweep leg on the 5m candles when the trigger is 5m was tested against the live 15m check. Live: +4R, +41R, +3R, +13R (54, 56, 40, 31 trades). Trigger timeframe: +1R, +34R, +1R, +7R (57, 59, 45, 36 trades), worse in every year with larger drawdowns. The live check stays on 15m.
- **How the sweep is measured, checked by hand (2026-09-24, four years, every sweep with the gate off):** the detector counts a sweep from the first candle of the killzone. When price already broke the previous killzone's level in the gap before the open, the first candle of the killzone is already beyond it and still counts. Each setup now records where the break happened (`preOpen`: `none` inside the killzone, `back` broke before the open and was back inside at the open, `beyond` still beyond at the open; features `preopen-*`). The trap the trader described is real in London: `preopen-back` sweeps there lost -0.21R a trade (1,293 trades, three of four years clearly negative). Inside the live rule it made +0.05R against about +0.7R for the others, but skipping it in the real backtest lowered the four-year total (+58R against +67R: year 3 turned negative), because RSI and volume already remove most traps. Recorded, not a filter. Trading the trap the other way (the continuation after a break before the open that came back inside) made +0.05R in London and lost in NY AM and NY PM: no edge after fees.
- **5m or 15m CHoCH:** no clear winner over four years (15m -0.07R, 5m -0.10R before any filter, and not in every year). A 5m trigger with the 15m internal structure already turned was not better. Both stay.
- **The confluence matrix (every Nexus reading: Daily, 4H and 1H swing, 4H, 1H, 15m and 5m internal, 4H, 15m and 5m EMA):** no single reading makes a sweep profitable, and more agreement is worse, not better: 9 or 10 of 10 readings with the trade made -0.14R, 0 to 3 made -0.10R; all three higher timeframe swings with the trade made -0.11R, none of them -0.06R. A sweep is a reversal, so full alignment means price is stretched. The edge comes from the combination in the live rule (A+, RSI, volume, the 4H filters), not from stacking agreement.
- Leads for the nightly loop: only sweeps that reached a previous Daily or 4H level (+0.24R on the older year), a 3R target, skipping a killzone that reacted against the trade.
- Before the change: the setups as written broke even before fees and lost after fees (the last year: -0.11R a trade for all four setups, 37 percent win rate).
- In the trader's journal the good trades made +32.6R and the slop lost -28.2R: the slop is where the money goes.
- The worst slop this year: continuations with everything aligned but a choppy 4H trend (78 trades, 22 percent win rate, -0.52R a trade).
- On one year the evolution finds strategies that win for nine months and then fail in the newest three (for example shorts only in a falling year). Nothing is proposed until something holds in all three parts.

### Guardrails

| Danger | Guardrail |
|---|---|
| A strategy fits one market phase or a lucky niche | It must win in both halves of its training months, then in months it never saw, then in the real backtest |
| The loop tunes itself to the last few trades | One loss never counts; the journal asks questions, the history answers them |
| Something changes without the trader | Only an idea marked Valid on the Progress page goes live; the agent is read only |
| A rule looks into the future | Every feature is read from closed candles at the trigger; the backtest page's daily loss rule counts a loss only from the moment it closed |
| The locked rules drift | 1.5R minimum, fixed 0.33% risk per taken live trade, the 1 percent day, the killzones, one stop and one take profit, run until one of them, one trade per coin: never changed by the loop |

---

## 5. Backtests

### The Backtest page

One control bar: all 15 coins or one, a period of 3 months, 6 months or 1 year (never longer: the last year is the market that counts), which setups to include (starting with the live ones), and account and risk folded away. The run uses the server (`POST /api/backtest`, the same engine, candle cache and approved settings as the nightly run; `NEXUS_BACKTEST_SERVER=0` turns it off and one coin then runs in the browser). Results: trades, win rate (with the break-even win rate of those targets after fees: about 29 percent at 2.5R, 41 percent at 1.5R), R per trade, total, deepest drawdown and longest losing run, the result over time, and the trades by setup, trust, killzone, grade and coin, 100 at a time. An idea from a nightly run can be tried here without going live. The daily loss rule counts a loss only from the moment it closed (until 2026-09-24 it looked into the future and made a year of all coins look like +0.11R instead of -0.04R).

From the command line: `node cockpit/tools/backtest.js --days 365` (`--set key=value,...` for any setting, `--styles`, `--stack` to allow several trades per coin, `--tags` for the journal's entry tags, `--dump` for the trades, `--write-ranking` for the trust model). A shorter period is cut from the longest cached one, so it never downloads again.

### What the backtests taught (lasting lessons)

- **Fees decide.** At 0.05 percent per side a round trip costs about 0.08R to 0.10R. Before fees the sweep and the retest break even (+0.01R a trade over 13,733 trades); after fees they lose about 0.05R.
- **The setups alone carry little direction.** Random entries give about 0R before fees; the setups are only a few hundredths of an R better. The edge has to come from choosing when to trade (the patterns, the evolution), not from the setups alone.
- **Killzones.** Breaking a side and holding (45 to 55 percent of killzones) is more common than sweeping and reversing (24 to 28 percent). How a killzone reacts to the previous one is now a feature of every setup (`kzreact-`).
- **Stops and targets.** Wider structural stops, targets at the next level and a clear path to the target all did worse than a stop beyond the wick and a fixed target. Waiting for the retracement (a limit at the broken level) did worse than entering at the confirmation close. Bigger fixed targets (2R to 3R) did better only together with the right market picture.
- **Confluence points do not predict outcome**, so they never set the grade.
- **Few trades lie.** Judge a pattern on at least 20 trades and an idea only when it holds in periods it was not chosen on.

### The killzone study in easy English (2026-09-25, research, not live yet)

We looked at every killzone of the last two years on all 15 coins: 32,754 killzones and 165,306 moments where Nexus printed a
5m or 15m CHoCH or BOS inside one. For each moment we wrote down what price had done to the Nexus levels, what every timeframe
showed, and what happened next. Results are in R (no fees), the stop is the Nexus protected level, and a trade may keep running
after its killzone ends. A rule only counts when it made money in both years and in the half-years it was not found on.

![The killzone rules](diagrams/killzone-study-rules.png)

Source: [`diagrams/killzone-study-rules.mmd`](diagrams/killzone-study-rules.mmd). Study script: `cockpit/research/killzone-matrix.js`.

**The market does one of three things: it trends, it pulls back, or it goes sideways.** What pays depends on the killzone:

| Killzone | When the market trends (trade with it) | When it pulls back (trade against the trend) | When it goes sideways |
|---|---|---|---|
| London | Pays. Wait for a pullback, then trade back with the trend | Loses | Loses when you try to reverse at the edges |
| NY AM | Pays, the best killzone | Also pays | Loses, unless the killzone already took both sides of London |
| NY PM | Does not pay | Mixed | Weak |

**The rules in plain words**

1. **Wait 30 minutes after every killzone opens.** The first 30 minutes lose money in all three killzones. NY AM takes its first
   side within 15 minutes 81 percent of the time: that is the fake move.
2. **London and NY AM: trade the pullback in a trend.** The 4H and 1H point the same way, price broke a level (the previous
   killzone, the previous NY PM, an equal high or low, the previous day) and held beyond it, the 5m or 15m pulled back, and then
   a CHoCH turns it back with the trend. About 1,850 trades a year across the coins, +0.19R and +0.07R a trade at 2.5R in the
   two years, positive in every half-year and at every target from 1.5R to 4R.
3. **NY AM may also trade the retracement** (against the bigger trend) and, in a sideways market, only after the killzone has
   taken both sides of London.
4. **NY PM: trade away from what NY AM swept.** When NY AM swept London's high and closed back inside, NY PM tends to go down,
   and the other way round. About 500 trades a year, +0.17R a trade at 2.5R in both years (positive in 3 of 4 half-years).
5. **The target:** 2.5R to 4R do better than 1.5R almost everywhere. 1.5R stays the minimum.

**What does not work**

- Sweeping only the previous killzone and reversing (the idea behind the live rule of 2026-09-24): it loses in both years and in
  every half-year. The live rule only survives because its filters leave about 30 trades a year.
- Waiting until every timeframe agrees: full agreement does worse, not better.
- Stacking many confluences: 19,000 combinations of up to three conditions looked excellent on the data they were found on
  (about +0.55R a trade) and made about 0R on data they had not seen. Few, broad rules with big samples are the only ones that
  held.
- RSI and volume are not part of these rules. RSI between 40 and 60 helped a little; volume made no clear difference.

**Before any of this goes live:** the rules go into the detector as research setups, the real backtest runs them with one trade
per coin, the fixed 0.33R account overlay and the 1R daily cap, a sample of trades is checked on TradingView with the trader, and only then
can they be approved on the Progress page. The journal is the forward test.

### The killzone group system: design (2026-09-25, accepted with the trader, not built yet)

**Understanding.** Every CHoCH / BOS inside London, NY AM and NY PM becomes a trade candidate. Nexus names the group it belongs
to, the group's four-year record decides whether it is taken, skipped or watched, and every trade carries labels so groups can
be compared and improved. Built into the detector and switched off; nothing goes live without the trader's Valid. Not in scope:
a playbook document, live changes, new data sources, AI changes.

**Assumptions.** Entries only inside a killzone, after its first 30 minutes; a trade may run past the killzone and is closed at
the market after 48 hours. The stop is the Nexus protected level (the extreme of the leg that made the break); a stop beyond
the sweep extreme and one beyond the previous NY PM high / low are tested the same way. Minimum stop 0.15 percent of price.
Results in R without fees, with the cost per trade in R shown once as its own column. Four years of Binance candles, 15 coins.

**The design**

1. **Scanner** (`killzone-rules` style in `detector.js`, off): every 5m / 15m CHoCH or BOS in a killzone after 30 minutes, with
   the entry at the close, the three stops, every Nexus level (previous killzone, the one before, Asia, previous NY PM,
   previous day, previous week, latest equal high / low: swept and reclaimed, or broken and held), the market state (trend,
   pullback, sideways, mixed) and every Nexus reading on closed candles.
2. **The setup group**, named from Nexus alone: killzone, what the previous killzone did, what this killzone did so far, the
   move (continuation, reversal, range, both), the market state. The first valid moment per coin and killzone is the trade.
3. **Verdict per group** from its four-year record: Take (positive in every year, enough trades), Skip (negative in most years:
   the recurring losers, filtered on purpose, journaled but never shown or alerted) or Watch (mixed or too few trades, followed
   in the journal). A finer label may only turn trades of a Take group into a skip when that pattern loses in each of the two
   older and each of the two newer years with enough trades.
4. **Targets and stops**: every trade is scored at 1.5R, 2R, 2.5R, 3R, 4R and the next Nexus level (at least 1.5R) for each
   stop. Per group the stop and target are picked on the two older years only and judged on the two newer years.
5. **Two views**: the raw edge per group (one open trade per coin) and the account as traded (all groups together, one trade
   per coin, 1R for A+ and 0.5R for A, the day stops at -1R of closed trades, blocked trades counted), per year: trades, win
   rate, R per trade, R per week, worst day, worst week, deepest drawdown, weeks at 3 percent or more.
6. **Labels on every trade**: the group; the market picture (state, previous killzone, level broken or swept, place against
   the previous day and week); timing (minutes into the killzone, 5m or 15m, CHoCH or BOS, hours held, ended after the
   killzone); how it played out: clean win, win after heat (more than half the risk against first), stop too tight (target
   reached within 12 hours after the stop), right to stop (1R further against after the stop), never moved (nothing in 48 hours).
7. **Improvements** are read from the labels per group (many "stop too tight": test a wider stop; many "win after heat": test a
   later entry or a structure stop; many "never moved": a closer target or a time skip) and kept only when older and newer
   years agree.
8. **Live use later**: each Cockpit setup shows its group, the verdict and a one-line reason; the nightly run adds journal
   trades to each group's record and flags a group that starts losing; a verdict changes only after the trader's Valid.
9. **Tests**: unit tests on saved candles (group name, levels, stop, labels, no candle after the entry), the detector must
   reproduce the study's numbers on the same two years, and 10 to 20 trades from the best and worst groups are compared with
   the Nexus drawing on TradingView.

**Decision log**

| # | Decision | Alternatives | Why |
|---|---|---|---|
| 1 | Four years of history | two years, one year | The rules were found on two years; the two before are unseen |
| 2 | Raw edge and account view side by side | only one of them | See the rule and what the account would have lived through |
| 3 | Stop and target picked on the older years, judged on the newer | fixed 2.5R, next level only | Not tuned to the result |
| 4 | Labels: market picture, timing, how it played out | also process | Process lives in the journal, not the backtest |
| 5 | In the detector, switched off | a research script | What is tested is exactly what would be traded |
| 6 | Pass bar: every year good, many trades | three of four years, total only | No luck, systematic |
| 7 | No setups chosen in advance: groups come from the full matrix | five chosen setups | Every killzone scenario, including London reversals, gets its test |
| 8 | Group verdicts Take / Skip / Watch; losing groups kept as filters | drop losing groups | The system must know what it goes for and what it avoids |
| 9 | Five "how it played out" labels drive the improvements | free-form review | Tells stop and target problems apart |
| 10 | The detector must match the study before its numbers count | trust the new code | Validate against real candles, not reasoning |
| 11 | Verdicts come from broad rules checked on unseen years and on separate coins; the fine five-part groups stay labels for review | fine groups decide take / skip | Fine groups picked on two years made +0.21R there and +0.01R on the two unseen years (luck level) |
| 12 | Risk is sized so every open trade together can never lose more than 1R in a day, with at most 3 coins per killzone | 1R per trade with a day stop on closed trades only | Coins move together: up to 4+ coins trigger in the same NY AM; 1R a trade gave 15 to 20 percent drawdowns |

### The killzone group system: four-year results (2026-09-25, research, not live)

Built: `engine/killzone-groups.js` (the moments, groups, three stops, path, labels; used by the detector style `killzone-groups`,
which is switched off, the study and the backtest), `tools/group-backtest.js` (four years, per-group verdicts, both views) and
unit tests (`tests/killzone-groups.test.js`, including a check that a moment reads nothing after its entry). The engine
reproduces the study moment for moment on the same two years (ALGO and XRP identical, BTC identical on every shared moment).
Four years, 15 coins: 62,519 killzones and 240,875 moments. R without fees, the Nexus protected stop.

**What does not hold.** The fine groups (killzone, previous killzone, killzone so far, move, market state): groups picked on the
older two years made +0.21R a trade there and +0.01R on the newer two, and only 22 percent stayed positive in both (luck gives
about 25). London continuation alone fails in the oldest year; the NY PM "away from the NY AM sweep" rule fails in both unseen
years; the sweep of the previous killzone and reversal loses in all four years (a permanent filter).

**What holds** (positive in each of the four years on both halves of the coins, which were never split when the rule was made;
R a trade at 2.5R, years 1 to 4, coin group A | coin group B):

| Setup | Trades a year | Group A | Group B |
|---|---|---|---|
| NY AM continuation, pullback in a trend (CHoCH, 2 of 3 Daily/4H/1H swings with, 4H internal with, 15m internal or 5m swing against or 15m EMA not with) | ~530 | +0.23 +0.12 +0.11 +0.14 | +0.14 +0.09 +0.10 +0.34 |
| NY AM continuation, every one | ~2,500 | +0.15 +0.07 +0.10 +0.15 | +0.03 +0.08 +0.05 +0.18 |
| NY AM both (swept one side, broke the other) | ~1,900 | +0.12 +0.11 +0.04 +0.11 | +0.08 +0.07 +0.07 +0.16 |
| NY PM continuation, 15m EMA against, the Asia level held | ~370 | +0.31 +0.03 +0.14 +0.15 | +0.13 +0.26 +0.10 +0.07 |

Seven of eight (one weak year on one coin group): London continuation after London swept the low and came back, NY AM reversal
after NY AM swept its high and came back, NY PM reversal while NY PM is still inside NY AM's range, NY PM "both" after sweeping
the previous day's high / low. The mirror images (London after sweeping the high, NY AM after sweeping the low) fail.

**The account** (one trade per coin, at most 3 coins per killzone, a new trade only when the day's closed result minus the risk
of every open trade stays at or above -1 percent). NY AM pullback continuation plus NY PM pullback continuation, 0.25 percent a
trade, 2.5R: years 1 to 4 (1 and 2 unseen by the NY AM rule) +39, +17, +18, +33 percent; deepest drawdown 5.5, 7.9, 8.7, 8.1
percent; worst week -2.1 to -3.4 percent; about 700 trades a year. The NY AM rule alone at 0.25 percent and 1.5R: +14, +14, +13,
+15 percent, drawdowns 4.3 to 7.0 percent. Adding London raises the result and the drawdown (about 11 percent); adding every NY AM
"both" pushes the drawdown to 23 percent. Broad rules trade too many coins at once: in 1,430 of 1,459 NY AM killzones four or more
coins triggered together.

**The killzone map, four years** (stable in every year): after a killzone sweeps one side and closes back inside, the next four
hours take its opposite extreme 61 to 72 percent of the time (the swept side 37 to 50); after a break that holds, the same side is
extended 55 to 71 percent. London sweeps its high, then NY AM breaks London's low 29 to 39 percent (its high 21 to 24); NY AM sweeps
its high, then NY PM breaks the low 32 to 36 percent (the high 19 to 26); the mirror images hold. The first side of the previous
killzone is taken in the first 15 minutes in about 52 percent of London, 79 percent of NY AM and 70 percent of NY PM killzones.
The previous NY PM high / low and the latest equal high / low are taken in about half of all killzones, the previous day's in 18
to 32 percent, the previous week's in 13 to 23 percent.

**How the trades played out** (NY AM rule, 2.5R): right to stop 37 percent, clean win 22, stop too tight 21, win after heat 11; the
winners need about 1.5 hours and 73 percent of the trades end after NY AM has closed (so a trade must be allowed to run past its
killzone). Two changes improved NY AM in 7 of 8 cells (4 years x 2 coin groups) and stayed positive in all 8: skip when the 1H EMA
is against the trade (the pullback went too deep) and when the stop is more than 1 percent away. A wider stop (the previous NY PM)
did not fix the "stop too tight" trades. Nothing improved NY PM.

**London had a flaw in the study, not in the market.** London is compared with Asia, and Asia has no killzone before it in
`killzone-compare.js`, so every London moment was studied without knowing what Asia had done. With Asia read against the previous
NY PM (swept, broke and held, inside), London has 52 feature pairs positive in all 8 cells, four times the chance level. The
London rule kept: the 1H EMA with the trade and the last 1H break a BOS against it (a 1H pullback), stop beyond the London extreme:
R a trade at 2.5R, years 1 to 4, group A +0.39 +0.45 +0.39 +0.24, group B +0.38 +0.16 +0.51 +0.29, about 130 trades a year. A
"quiet Asia" London rule (Asia inside the NY PM range with the 4H internal with the trade) raised the drawdown to about 15 percent
and was left out. The previous 4H high / low, added as a level, did not improve any of the three rules.

**The three-killzone system, the account as traded** (0.33 percent a trade, 2.5R, one trade per coin, at most 3 coins per killzone,
the day never loses more than 1 percent counting every open trade):

| | Year 1 (unseen by the NY AM rule) | Year 2 (unseen) | Year 3 | Year 4 |
|---|---|---|---|---|
| Total | +65% | +45% | +44% | +54% |
| London | +15% | +14% | +20% | +10% |
| NY AM | +24% | +20% | +12% | +25% |
| NY PM | +26% | +11% | +12% | +19% |
| Deepest drawdown | 4.6% | 9.2% | 7.9% | 9.2% |

Worst week -2.8 to -4.0 percent, about 680 trades a year. At 0.25 percent: +50, +32, +36, +39 percent, drawdowns 3.9 to 7.4.
The NY PM and London rules were found on all four years and checked on the separate coin group; their unseen test is the journal.

---

## 6. Design log and open items

### Decision log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| 1 | Study how killzones behave against the previous one first, as one confluence layer | Fix the style list first | The trader uses it together with bias, structure and EMAs, not alone |
| 2 | The killzone comparison labels each setup and picks which styles are checked | Label only. Label plus score | Setups are never hidden |
| 3 | No fixed Daily and 4H alignment. Gate is the 1H swing plus the 15m and 5m EMAs | Full alignment. Nothing must agree | Daily and 4H varied between trades. The lower block did not |
| 4 | One skeleton: a market map plus short style configs | One detector per style | One definition for live, backtest, tests and journal |
| 5 | Stop beyond the sweep extreme or retest wick. Target the nearest level giving 1.5R, or a fixed 1.5R | Beyond the last 5m swing | Chosen by the trader, then simplified by the backtests |
| 6 | Grade by the 4H rule (sweep) and by alignment (retest), not by points | Confluence points | Points did not predict outcomes |
| 7 | Journaling is automatic: every detection is `auto`, a trade the trader takes is `manual`, price settles the outcome. Only the trader's real trades use risk | Manual click and manual close | The trader is not asked who won, the system already watches price |
| 8 | Daily risk is 1 percent in total. A+ up to 1 percent, A below | 3 percent cap | Prop account rule |
| 9 | Data evidence beats instinct on switches (first-candle skip, NY AM reference for NY PM) | Follow the instruction | Both cost results on four years |
| 10 | The app is called the Cockpit (2026-09-23) | Desk, Radar, Journal | The trader's choice. It finds, tracks, journals and reviews, not only scans |
| 11 | Two products side by side: `indicator/` (Pine) and `cockpit/` split into engine, web, server, tools, research, tests, e2e and data | A monorepo with apps and packages. Flat with better names | Every folder says what is inside, without a build step for packages |
| 12 | Three lists: Enter now, Open, History | Ready, Running, Closed. Signals, In play, Done | The trader's choice. The old Live list hid running trades in Journaled next to closed ones |
| 13 | Each list has its own columns, a result is its signed dollar amount only | One shared table | Enter now needs the rank and why, Open the running result, History how it ended and what came after |
| 14 | No day end and no time limit: a trade runs until its stop or target is touched, and a touch closes it at once | Close at 16:00 New York. Wait for the candle close | The trader's rule. The old cut showed results for trades that never touched a level |
| 15 | After the exit, follow price until a verdict or 24 hours, then freeze the chart | A fixed 3 hours. Until the killzone ends | Answers "was the stop or target in the wrong place" with the fewest candles |
| 16 | One trade per coin at a time, every open trade counts (auto, missed, taken) | Only real money trades. Auto and real only | The journal and the backtest behave like a real account that never stacks two trades on one coin |
| 17 | Structural stops and wider targets are proven on the backtest before they are adopted | Adopt now, review later. Show both and let the trader choose | The backtest found no edge after fees, so an unproven change could make results worse unnoticed |
| 18 | Rank Enter now by the expected R of similar trades, pulled toward the average for small groups | A points score. Grade then reward to risk | Points did not predict outcomes, and a few lucky trades must not top the list |
| 19 | Keep every candle in a local store and give each chart a fixed range | Freeze a copy of the candles in every journal entry | The store never changes a candle, so a fixed range is already frozen, without a second copy |

### The 2026-09-23 redesign: what was wrong and what changed

- **Trades said stop or target when neither was touched.** Every stop and target the journal had recorded was checked against Kraken's 5m candles: all were real, at the exact candle. The 11 other closed trades were cut by the 16:00 New York day end and shown with a win or loss. Kraken's candles show 7 of them later reached their target and 4 their stop. The day end is gone and those trades were re-settled at their real exit.
- **A trade entered after 16:00 New York never settled.** The day end fell before its entry, so the old rule never closed it (JTO long of 21 Sep). With no day end it settles like any other trade.
- **The server refused the exit kind.** `exitKind` was checked as a number, so every save that named the level was refused and no journal entry had it. It is now `stop` or `target`.
- **Auto journaling saved the wrong moment.** The candles and the previous Daily, 4H and week levels saved with an entry were the newest ones at saving time, not the ones at the entry, and a missing timeframe fell back to 1H. The page and the watcher now share one builder that saves what was true at the entry, plus the full entry context.
- **Running trades hid among closed ones.** The Live list only held setups inside their 60 minute window, so a running trade appeared in Journaled. Now Enter now, Open and History each mean one thing.
- **Charts grew forever.** A chart reloaded Kraken's whole window on every open, and a trade older than Kraken's window had no chart. Now a chart asks the candle store for its own fixed range only.
- **Buttons gave no sign.** Buttons that wait for the server or TradingView now show a busy state and the activity line.
- **Hand-added trades asked for too much.** The trader gives the prices and the time. The Cockpit works out the setup, killzone, grade, reasons and the market context.

The journal was migrated on 2026-09-23 with a one-off script (backup kept outside the repo): 11 day-end trades and 5 trades without their deciding candle were re-settled from the candles, 3 setups were marked as skipped by one trade per coin, and 38 of 43 closed trades received their after-exit verdict (the 5 trades of 20 Sep have no 5m candles left at Kraken).

### Research: the old zone design (not used by default)

The first design used a CHoCH on 1H, 4H or Daily to create an order block, an FVG or the 0.5 of the leg, then a retest and a 15m or 5m confirmation. It is kept as `STYLES_ZONES` in `detector.js` and in `order-blocks.js` for research, with unit tests on saved Kraken candles (`order-blocks.test.js`).

- **Order block:** the last opposite candle or run of candles before the impulse, wick to wick. It stays valid until a candle **closes through** it. Wicks are fine.
- **FVG:** a three-candle gap where the middle candle is strong (body at least 1.3 times the average of the previous 20) and the gap is at least 0.1 percent of price. Same expiry rule.
- **Golden set (Kraken 4H, candle times in UTC):** valid order blocks were bearish 4 Sep 08:00 (80480.9 to 81400) and bullish 17 Sep 16:00 (76200 to 76900). Six others were closed through. The trader's drawn box, bullish 16 Aug 16:00 to 20:00 (62660 to 63310), matches exactly. All 8 FVGs the trader confirmed are found.
- **Killzone comparison (4 coins, 4 years, about 5,600 sessions each):** London breaks the Asia range and holds 42 percent of the time, sweeps and comes back 28 percent, stays inside 25 percent. NY AM after London: 55, 23 and 10 percent. NY PM after NY AM: 53, 26 and 16 percent. These are frequencies, not profit.

### Open items and questions for the trader

- The trader's real Kraken fee and typical spread (the biggest open item).
- Bigger targets (2R to 3R) win only with the right market picture; the evolution tests them every night.
- Parity is proven for the Market Direction Table (21 of 21 readings). Swing labels drawn on the 15m chart could not be matched bar by bar. The Daily label sequence does match.
- Not detectors yet: hand-drawn demand and supply zones, Asia high or low sweeps. The Daily 0.5 fib is only one target candidate. The continuation and the 4H POI reversal are built and wait for evidence and the trader's approval.
- The 4H-not-with-the-trade grade needs more journal trades before it can be trusted.
- A trade open for more than about 17 days settles from the newest 17 days of 5m candles only (one request holds at most 5,000 candles). None has come close.

### Page state, journal rules and speed

- **Page state.** `url-state.js` reads and writes the address bar: section, list, History filters, sort of each list, open trade and chart timeframe. Sections, lists and a newly opened trade add a history entry so Back and Forward work, filters and sorting replace it. Invalid values fall back to the default. The chart timeframe, the chart zoom (stored by candle time), the backtest form and the settings are remembered on this computer.
- **Journal rules (server).** A save is atomic and one at a time. An automatic save is only ever a first save, so a repeat, a race, a trade the trader took, a closed trade or a trade the trader deleted is left alone. Deleting adds the id to `dismissed.json`, and `POST /api/journal/restore` brings a detection back. A result set by hand (`manualOverride`) is never overwritten by the settling. A broken `journal.json` is kept aside as `journal.corrupt-*` and restored from `journal.json.bak`. Bad prices, a coin name that is not letters and digits, and an entry time in the future are refused.
- **Checks.** `tools/audit-rules.js` tests the backtest setups against the rules (killzone, confirmation candle inside it, 1.5R, fee cap, sides, one trade per coin, killzone and direction, unique keys). `tools/verify-candles.js` compares the app's candles with Kraken.
- **Speed.** Each list draws 50 rows and pages the rest. A price tick repaints only the three live cells of the Open list. A chart asks for its own range only. The production bundle (`npm run build`, `npm start`) is one minified script and one stylesheet with gzip and brotli copies. A small script in `<head>` sets the section and list from the address bar before the first paint, so nothing jumps on reload.

### The page: panel, tables and dialogs

- **Trade panel:** a wide side panel (760 to 1100 px on a desktop, full screen on a phone) with a sticky header (coin, side, grade, style and a status pill), a status banner, three price cards, the chart with a legend, What happened, Why this setup and a sticky action bar (take, draw on TradingView, open in TradingView, edit, delete).
- **Tables:** trades are grouped by the Berlin day they were entered (Today, Yesterday, then dates like Fri 18 Sep) with the number of trades and the day's result in R and dollars. Groups fold and stay folded after a reload. Sorting by any other column drops the groups and says so.
- **Source and grade:** the Source column says Auto, Taken or Missed (Backtest in the backtest). Grades A and A+ use the same bordered badge and differ only in emphasis.
- **Dialogs:** add missed trade, edit and delete, with a live strip (reward to risk, stop distance, risk, result) and plain warnings (wrong side, below 1.5R, above the daily limit). Deleted detections are listed under Dismissed in History, with a Restore button.
- **One scrollbar:** while a dialog or the panel is open the page behind is locked and only the dialog body scrolls.

## 7. Detection changelog

### 2026-09-25-a The killzone system replaces the sweep rule

- What changed: the only live style is `killzone-system` (London 1H pullback, NY AM pullback continuation, NY PM pullback
  continuation; entry after the killzone's first 30 minutes at the close of a 5m or 15m CHoCH or BOS, stop at the Nexus protected
  level or the London extreme, 2.5R). Risk 0.33 percent a trade, at most 3 coins per killzone, the day limit counts every open trade.
  Results in R only, no fees on the page. The sweep rule and the other styles are research only and gone from the Backtest page.
- Why: the killzone study (section 5): the sweep of the previous killzone and reversal lost in all four years; the pullback in a
  trend held in every year on two separate groups of coins.
- Evidence: section 5, the account table above (+65, +45, +44, +54 percent, drawdowns 4.6 to 9.2 percent).
- Checks: unit tests pass, including the check that a moment reads no candle after its entry and a no-repaint check of the system
  on 240 days of random data (213 comparisons, no difference); the engine reproduces the study moment for moment.
- To revert: set `STYLES` back to `[STYLE_SWEEP]` in `detector.js` and the risk inputs to 1 and 0.5 percent.

One entry per accepted change to how setups are detected, graded or how trades end in the backtest. Newest first. The engine version is saved in every journal entry, so each trade shows which detector made it. To revert a change, undo its entry. The locked rules (section 4) are never changed here without the trader's explicit decision.

Entry template (copy this block above the newest entry):

```
## <YYYY-MM-DD>-<letter> <short title>

- What changed: <one change, in plain English>
- Why: <the journal trades and the pattern that prompted it>
- Evidence: older 70 percent: <trades>, <expectancy R>. Newer 30 percent: <trades>, <expectancy R>. Before the change: <numbers>.
- Checks: unit and parity tests <pass or fail>, no-repainting test <pass or fail>, random-entry control <near 0R or not>
- Approved by: <name and date>
- To revert: <how>
```

### 2026-09-24-d, late evening: a backtest bug, coins, charts, How it works

- **Bug fixed, the backtest missed the newest candles.** A cached candle file was reused for up to 14 days as it was, so a backtest could miss up to two weeks of the newest candles and show trades as still running that had long closed (the trader found a DOT short "running" that had hit its stop at 15:30). `backtest.js` now adds the candles since the file was saved before every run (`topUp`); when Binance cannot be reached it says where the data ends.
- **Coins** (`research/coin-study.js`, nightly, `coins.md` / `coins.json`, the Coins table on the Progress page): when each coin moves (busiest Berlin hours: all 15 move most from 15:00 to 17:00, the NY AM open), its sweeps per year, the live rule's trades, its best and worst killzone when the last two years and the two before agree (London was the worst for ETH, XRP, LTC, DOT, ATOM and CRV; NY PM for BTC, SOL, DOGE, ALGO, BNB and JTO), how long its trades take, and its 4H market. The live rule takes only 1 to 10 trades per coin in four years, too few for a rule per coin, so the trust ranking learns each coin in each killzone (`coinkz`, shrunk like every condition) and nothing else changes.
- **Position fill like TradingView:** the part of the box price has covered, from the entry to the exit or the last price, is filled stronger green in profit and stronger red at a loss.
- **Fewer requests:** candle requests that an answer from the last 5 seconds already covers reuse it, and the settle loop asks once per coin for all its open trades (20 requests in the first minute before, 15 after, no duplicates, no console errors). The watcher loads the newest 5m candles of all coins in parallel.
- **How it works** rewritten: the six checks of the one live setup in plain words, a true-to-scale Berlin day, the sweep drawn at 2.5R with the volume and RSI checks.

### 2026-09-24-d, same day: research features and tools, no rule change

- `preOpen` on every sweep and retest (where the level broke, see section 4) and the features `preopen-none`, `preopen-back`, `preopen-beyond` for the filters and the nightly loop. The live rule does not use them.
- The backtest shows a trade still running when the data ends as "Running", with how long it has run and its open result (`openR`, `openAt`), not counted in the results.
- `pattern-study.js` keeps a pattern only when it held in the last year and in the year before, marks whether its setup is live, and shows the latest win for a pattern to follow and the latest loss for the slop. A nightly report made with older rules says so at the top of the Progress window.
- `improvement-study.js` no longer crashes when an idea has no trades.
- Chart: the other timeframes load once per trade and every timeframe preloads after the first, so switching is instant (about 100 ms before, 1 ms after). RSI like the trader's TradingView (the yellow RSI-based MA, green above 70, red below 30), checked against TradingView on ALGO 5m (RSI 46.43, MA 45.88 on the same candle). Volume colours by the candle's own close against its open, like TradingView's Volume with "Color based on previous close" off. A fresh capture of the Nexus indicator (ALGO 5m) matches the Cockpit object for object.

### 2026-09-24-d More volume on the move back than on the sweep

- What changed: the live rule also needs more volume per 15m candle on the move back from the killzone extreme than on the leg into it (`onlyWhen: ["grade-A+&rsi-cross50&volume-back-stronger"]`, `volBackLong` / `volBackShort` in `factsAt`).
- Why: the second volume test (section 4). The volume ideas from the video failed; this one, written down before looking, held in every year.
- Evidence (real backtest, 15 coins, fees, one trade per coin, one loss ends the day), newest year first: +10R, +41R, +3R, +13R (49, 56, 40, 31 trades; drawdowns 8R, 8R, 10R, 9R). Before (engine c): +8R, +38R, -6R, +8R. The first rule positive in all four years. About 45 trades a year, one a week across the 15 coins.
- Checks: unit and browser tests pass. The ALGO trade of 2026-09-19 still qualifies (the move back carried 2.1 times the volume of the sweep leg).
- Approved by: the trader on 2026-09-24 ("ok").
- To revert: remove `&volume-back-stronger` from `onlyWhen` in `detector.js` DEFAULTS.

### 2026-09-24-c The confirmation candle must close RSI 14 across 50, an RSI panel on the chart

- What changed: (1) the live rule also needs the trigger candle to close RSI 14 across 50 in the trade direction (`onlyWhen: ["grade-A+&rsi-cross50"]`; RSI in `market.js` `rsiSeries`, the math of `indicator/rsi.pine`). (2) The chart has an RSI 14 panel with the 30 to 70 band and the 50 line, a dot on the trigger candle, and an RSI button under Indicators. (3) New research features, not live: `volume-back-stronger` / `volume-back-weaker` (see below).
- Why: the trader asked to test RSI and volume from two trading videos. Every claim was written as a rule before looking and tested on four years; only the RSI 50 cross held (section 4).
- Evidence (real backtest, 15 coins, fees, one trade per coin, one loss ends the day), newest year first: +8R, +38R, -6R, +8R (126, 135, 99, 83 trades; drawdowns 27R, 20R, 20R, 14R). Before: +44R, +36R, -24R, -25R (drawdowns 32R to 47R). Four years +48R against +31R.
- Checks: 280 unit tests pass. The trader's ALGO trade of 2026-09-19 still qualifies (its CHoCH candle took RSI from 48.7 to 51.4).
- Approved by: the trader on 2026-09-24 ("okay").
- To revert: `onlyWhen` back to `["grade-A+"]` in `detector.js` DEFAULTS.

### 2026-09-24-b A+ sweeps only, two 4H filters, a 2.5R target, no Skip in trust

- What changed: (1) only the sweep is live; the broken level retest moved to `STYLES_EXTRA`. (2) Only A+ (`onlyWhen: ["grade-A+"]`). (3) Skipped when the 4H internal structure is against the trade or the 4H trend is mixed (`skipWhen`). (4) Target 2.5R after fees (`fixedRR: 2.5`; the locked minimum stays 1.5R, wider when proven). (5) Trust is Take or Maybe; there is no Skip. The ranking uses the detector's cut points for the 4H trend and volatility.
- Why: the trader asked for a profitable system now. In the journal the losses clustered in a mixed 4H trend and against the 4H internal structure (13 trades, -6.3R). On the last year A setups lost, and on the year before the retest lost (-0.09R a trade) while the sweep made money.
- Evidence (15 coins, fees 0.05 percent a side, one trade per coin). Last year: 214 trades, 36 percent win rate, +0.22R a trade, positive in the first six months, the next three and the newest three. The year before: 235 trades, +0.18R. Before: -0.05R and -0.06R. Account view (one loss ends the day): +44R last year, +36R the year before, deepest drawdown 32R and 39R, longest losing run 17 trades. Step by step on the sweep, both years together: every grade and no filter -0.03R a trade, A+ only +0.10R, A+ with both 4H filters +0.20R; each step is better on each year. Caveat: the choice looked at both years, so the journal is the first test it has not seen. Four years back it loses in the two older years (-0.14R a trade each), see section 4.
- Checks: 277 unit tests, 237 browser tests, the no-repainting tests pass. The trader's ALGO trade of 2026-09-19 is still found, now with a 2.5R target (the trader took 2.52R).
- Approved by: the trader's instruction of 2026-09-24 ("apply the needed adjustment ... iterate until the backtesting is profitable").
- To revert: `STYLES`, `onlyWhen`, `skipWhen` and `fixedRR` in `detector.js` DEFAULTS, `trustOf` in `ranking.js`.

### 2026-09-24-a CHoCH / BOS pivots and the swing start exactly like TradingView

- What changed: (1) the pivot of a CHoCH or BOS now follows TradingView's `ta.pivothigh` / `ta.pivotlow`: an equal high or low on the left side still makes a pivot, on the right side it does not (before, any equal neighbour cancelled the pivot). (2) The swing structure does not flip the trend until its window is full, like `ta.highest` / `ta.lowest` in Pine.
- Why: the parity check against the real indicator (tools/tv-capture.js, tools/tv-parity.js) found a BOS on BTC 5m that the Cockpit missed: two equal lows, TradingView took the later one as the pivot.
- Evidence: after the change every capture matches TradingView object for object (BTC 5m, 15m, 1H, 4H, Daily, ALGO 15m and 1H: swing labels and lines, the chart timeframe overlay, CHoCH / BOS, session boxes and lines, previous levels, equal highs and lows, EMAs on every candle). Backtest (15 coins, 700 days): 5,514 trades (was 5,367), net -0.05R (older -0.05R, newer -0.03R); Take on the newer part +0.196R (161 trades), older +0.145R.
- Checks: 266 unit tests pass, including the new parity tests on the seven captures and the Market Direction Table.
- Approved by: the trader's instruction of 2026-09-24 (the Cockpit must calculate exactly like the Nexus indicator).
- To revert: the pivot and window checks in `market.js` (git history).

### 2026-09-23-b The take profit pays at least 1.5R after fees, market conditions are recorded, a new ranking

- What changed: (1) the target is set so the trade pays 1.5R after the round-trip fee (`netRR: true`): the target is 1.5R plus the fee in R away. Before, a 1.5R target paid about 1.4R after fees. (2) Every setup records the market at the trigger (`facts`: `er1h` and `er4h` trend cleanliness, `volRank` volatility against the coin's last 30 days, `impulse` trigger candle strength), saved in the journal snapshot. (3) The Enter now ranking scores each setup from the track record of its conditions and gives a trust level: Take (expected R of at least +0.04R), Maybe, Skip. (4) Research options, all off: `structStop`, `maxStopR`, `pathCheck`, `pathMinR`, `confirmHold`.
- Why: the trader's rule "always at least 1.5R", and the condition study (section 4).
- Evidence (15 coins, 700 days): net 1.5R target: older -0.051R (4,006 trades), newer -0.035R (1,361), before -0.053R and -0.059R. Ranking, built on the older part only and scored on the newer part it never saw: Take +0.150R (140 trades, about 0.7 a day), Maybe +0.03R, Skip -0.07R; on the older part Take +0.129R (466 trades). On the 700 days before (never seen): every setup -0.141R, Take -0.099R (554 trades), Skip -0.154R, so Take is better, not yet profitable.
- Checks: 255 unit tests pass, parity with the live Nexus table 21 of 21 (JTO, 2026-09-23), the rules audit passes.
- Approved by: the trader's instruction of 2026-09-23 (1.5R minimum after fees; ranking and trust).
- To revert: `netRR: false` in `DEFAULTS`; the old ranking is in git history.

### 2026-09-23-a Trades run until the stop or target, a touch closes them, one trade per coin

- What changed: (1) no day end: a trade runs until price touches its stop or take profit (`holdMode: "until-hit"`, the new default; `"same-day"` and `"hours"` stay for research). (2) A touch closes the trade at once, including inside the forming candle and from a live price (`trade-state.js`). (3) A coin holds one open trade at a time, in the live app, the watcher, the backtest and the evolve tournament (`journal-rules.js` `onePerCoin`, `keepOnePerCoin`). Detection and grading are unchanged.
- Why: the trader's decision on 2026-09-23. The old 16:00 New York cut closed 11 journal trades at a price that was neither the stop nor the target (7 later reached the target, 4 the stop), and never settled a trade entered after 16:00 New York.
- Evidence (Binance, 15 coins, 700 days, fee 0.05 percent per side): 5,383 trades, net -0.05R (older 70 percent -0.05R over 4,016, newer 30 percent -0.06R over 1,367), A+ +0.02R over 1,996, A -0.10R over 3,387. Before (same-day cut, several trades per coin): 5,672 trades, -0.06R. 347 setups skipped by one trade per coin, 1 trade still open at the end of the data. Still no proven edge after fees.
- Checks: 248 unit tests pass (new: trade-state touches and no day end, the LINK overnight regression, one trade per coin, the after-exit verdicts, the entry context with a no-look-ahead test, the ranking), 87 server tests pass, no-repainting unchanged.
- Approved by: the trader, 2026-09-23.
- To revert: set `holdMode: "same-day"` in `DEFAULTS` and pass `--stack` to the backtest.

### 2026-09-20-a Edge research, no rule change, same-day hold

- What changed: the backtest now closes a trade at 16:00 New York the same day when it has not hit stop or target (`holdMode: "same-day"`, the no overnight rule). `holdMode: "hours"` restores the 48 hour hold. Detection rules are unchanged.
- Why: a deep search of the trader's own concepts (daily bias, premium and discount, true day open, previous day and week sweeps, BTC, volatility, time) found no rule that survives. See section 4.
- Evidence: about 7,500 rules, walk-forward net -0.32R, best frozen rules negative on the holdout and on 799 older days. The direction after a sweep flips every half year.
- Checks: 103 tests passed including 8 new hold mode tests.
- To revert: set `holdMode: "hours"`.

### 2026-09-19-e Killzone styles: broken level retest added, break and continue and breakout built, blocker diagnosis

- What changed: three more zone-free styles, each a killzone scenario joined with Nexus features (1H swing, Daily, 4H and 1H alignment, internal structure, the 15m EMA at the killzone start). (1) Broken level retest: the killzone breaks the previous killzone's high or low and holds, price returns to the broken level, then a 5m or 15m CHoCH or BOS in the break direction; stop beyond the retest wick. (2) Break and continue: same break, a pullback, then a CHoCH or BOS; stop beyond the pullback. (3) Breakout: the first 15m close beyond the level with the 15m internal structure agreeing; stop just beyond the level. Break styles gate on the 15m EMA at the killzone start agreeing and the 1H swing agreeing, and grade A+ when the Daily, 4H and 1H swing all agree. Target is a fixed 1.5R for all, and the 0.15R fee cap applies. Priority: sweep, level retest, break and continue, breakout. Default scanned styles are the sweep and the level retest, the other two are in `STYLES_EXTRA`. New setup fields: `mode: "break"`, `legStart` and `factsStart` (readings at the killzone start). Zone kind for break styles is `"level"`. New gate tokens: `ema15start`, `h4swStart`, `int15`, `int5`. Engine version 2026-09-19-e.
- Why: the trader asked for the killzone scenarios in the comparison to be used as different styles, always combined with the Nexus structure and EMA features, and for a diagnosis of what still blocks an edge.
- Evidence (Binance, 15 coins, 700 days, fee 0.05 percent per side, older 70 percent / newer 30 percent): sweep 2789 trades, gross +0.02R, net -0.06R (-0.07R / -0.04R). Broken level retest 2927 trades, gross +0.05R, net -0.05R (-0.04R / -0.08R). Break and continue 6556 trades, gross +0.01R, net -0.08R (-0.08R / -0.10R). Breakout 4048 trades, gross -0.05R, net -0.13R (-0.12R / -0.15R). Both default styles together: 5672 trades, net -0.06R (-0.05R / -0.07R), A+ 2116 trades +0.01R, A 3556 trades -0.10R. Random-entry control gross: sweep -0.01R, retest 0.00R, break and continue +0.00R, breakout -0.02R, net -0.09R to -0.10R for all. No style is net positive in both halves.
- What blocks an edge (ranked): fees (0.08R to 0.10R per round trip at 0.05 percent against gross of 0 to +0.05R, break-even fee 0.024 percent per side for the retest), setups that carry almost no direction information (at most +0.05R over random), tight stops, and Nexus features that help by only 0.04R to 0.07R each. Entry on a pullback limit is worse per signal. 362 combinations of scenario and Nexus feature were screened and 1 held in both halves (retest in a "broke low, holding" killzone with Daily, 4H and 1H swing all down, 524 trades, newer half +0.00R), not adopted.
- Checks: 101 unit and parity tests passed including a test per style and the ALGO golden trade, no-repainting identical on synthetic data for every style and on real BTC, SOL and DOGE data for every style and all four together (`node cockpit/tools/check-no-repaint.js BTC SOL DOGE`).
- Approved by: the trader asked for this work on 2026-09-19.
- To revert: set `STYLES` in `detector.js` back to `[STYLE_SWEEP]`.

### 2026-09-19-d Zone-free killzone sweep then CHoCH (replaces order block and FVG detection)

- What changed: the default style no longer uses order blocks or FVGs. A setup is: the current killzone pierces the previous killzone's low (long) or high (short), a 5m or 15m CHoCH in the trade direction closes inside the same killzone back inside the previous range (first confirmation wins, one trade per killzone per direction), the 1H swing agrees and neither the 15m nor the 5m EMA is against it, stop just beyond the sweep extreme, target 1.5R, skipped when the round-trip fee would cost more than 0.15R. Grade A+ when the 4H swing is not with the trade, otherwise A. The old zone styles remain as `STYLES_ZONES` for research. Engine version string 2026-09-19-d (`detector.js` `ENGINE_VERSION`).
- Why: the trader does not want zones in the app, and the journal trade `algo-2026-09-19-london-long` (London swept the Asia low, 15m CHoCH, 2.52R win) is a killzone sweep story. The killzone study (15 coins, 700 days) shows what killzones do against the previous one, and that Daily, 4H and 1H swing alignment does not predict the killzone close (about 50 percent up in every group).
- Evidence (Binance, 15 coins, 700 days, fee 0.05 percent per side): 2789 setups, about 4 a day across 15 coins (1.4 A+ a day). All: -0.06R net, +0.02R gross. Older 70 percent: -0.07R (n=2129). Newer 30 percent: -0.04R (n=660). A+ (4H swing not with the trade): +0.05R net, +0.14R gross, older +0.05R (n=732), newer +0.07R (n=230). A: -0.12R, older -0.13R, newer -0.11R. Random-entry control with the same stops, targets and fees: +0.01R gross, -0.08R net.
- Filters from the trader's own rules do not fix it (2026-09-20, 5654 setups, 700 days, all 15 coins): Daily, 4H and 1H swing all agree -0.048R (n 2261, older -0.067R, newer -0.004R); against the Daily swing -0.066R (n 2651, older -0.046R, newer -0.110R); confirmed on the last killzone candle +0.096R (n 57, too few); all setups -0.051R. Nothing is consistent in both halves. The next thing to measure is the trader's own selection against the untouched detections, which the review now reports.
- Honest reading: no proven edge. Setup results are close to random. The A+ split is positive in both halves and in 14 of 15 coins it beats A, but it is only about 1.3 standard errors above zero and was found among about 20 conditions tested, so it is a lead, not proof. Confluence points still do not predict outcome (3 points -0.02R at best, 9 points -0.33R), so grading uses the 4H rule, not points.
- Rejected on the way (net of fees, older and newer): target at the previous killzone extreme or Daily or 4H level -0.23R (worse, far levels are rarely reached, only 6 to 15 percent of pierced killzones reach the opposite extreme); gate none -0.23R; gate 15m EMA must agree -0.26R; gate 4H internal plus 15m EMA -0.22R; level target capped at 2R -0.09R; continuation (break and hold) -0.19R with level targets, -0.06R with 1.5R targets, no better than reversal; both modes together -0.05R with more than twice the setups, not adopted; CHoCH or BOS confirmation -0.08R; 15m confirmation only -0.07R; fee cap 0.10R -0.06R with fewer trades. Pairs of conditions chosen on the older data did not hold on the newer data (top 50 pairs: older -0.09R, newer -0.19R).
- Checks: 84 unit and parity tests passed including the golden ALGO trade, no-repainting identical on real BTC, SOL, DOGE and LINK data (reversal and both modes), and on synthetic data for 5 option sets. Killzone ranges match TradingView on ALGO and Kraken against Binance on BTC and SOL within 0.11 percent.
- ALGO trade: detected by the default settings. London, 15m CHoCH closing 10:30 Berlin, entry 0.09711, stop 0.09557, target 1.5R at 0.09942, grade A+. With `targetMode: "level"` the target is the Asia high 0.09988.
- Approved by: the trader asked for a zone-free detection on 2026-09-19.
- To revert: use `STYLES_ZONES` with the 2026-09-19-c options.

### 2026-09-19-c Relaxed gate, stop beyond the retest wick, killzone targets, one trade per confirmation

- What changed: (1) the gate needs the 1H swing to agree and no EMA against the trade, instead of 1H swing and internal plus both EMAs agreeing; (2) the stop sits beyond the wick that retested the zone, instead of beyond the zone's far edge; (3) the previous two killzones' highs and lows are target candidates; (4) one trade is kept per confirmation candle. Old behaviour: `gateMode=full, stopMode=zoneEdge, sessionTargets=false`.
- Why: journal trade `algo-2026-09-19-london-long` (ALGO, London, long, 2.52R win). London swept the Asia low into a valid 1H FVG and 4H order block, a 15m CHoCH followed. The old rules blocked it on 1H internal and the 15m EMA, and the far-edge stop left no target with 1.5R.
- Evidence (Binance, 15 coins, 700 days, fee 0.05 percent per side, older 70 percent and newer 30 percent): before, 2424 trades, -0.16R older, -0.13R newer. After, 8165 trades, -0.11R older, -0.13R newer. Before fees the new rules are 0.00R. Each change alone: gate -0.14R, stop -0.12R, targets -0.15R. So the change is neutral to slightly better on the numbers, not an edge.
- Checks: 80 unit tests passed including the golden ALGO trade, no-repainting identical on real BTC, SOL, DOGE and ALGO data.
- Found while testing: confluence points do not predict outcome. 3 points -0.08R, 5 points -0.14R, 7 points -0.46R. Daily and 4H swing agreeing is worse than not agreeing. The A and A+ grading needs rework and more journal trades before it can be trusted.
- Setups per day rose to about 0.8 per coin (11 a day across 15 coins). The live view only shows a setup for 60 minutes after its confirmation.
- Approved by: the trader asked for this self-improvement exercise on 2026-09-19.
- To revert: set the three options above back to the old values in `DEFAULTS`.

### Experiment, not adopted: separate sweep-then-CHoCH style

A standalone style (previous killzone sweep, CHoCH, stop beyond the sweep, no zone) was built and backtested on 4 coins over 700 days. Result -0.23R with the relaxed gate, -0.05R before fees. The trade turned out to match style 1, so the extra style was removed.

### 2026-09-19-a Baseline

- What changed: nothing. This is the detector as it was when the improvement process started: Killzone Sweep reversal on 15m for BTC, ETH, SOL and XRP. Only London, NY AM and NY PM. Entry waits for a candle that closes back in the trade direction at the retracement (`entryMode: confirm`). First 25 percent of a session skipped. Bias needs a weighted swing score of at least 0.15. A 15m CHoCH is required.
- Why: starting point, so later changes can be compared with it.
- Evidence: four years of Binance 15m data, no fees: about -0.01R over 104 trades. Older 70 percent: -0.07R over 73 trades. Newer 30 percent: +0.13R over 31 trades. No proven edge yet.
- Checks: unit and parity tests passed, random-entry control near 0R.
- Approved by: baseline, no approval needed.
- To revert: not applicable.

## 8. Research report 2026-09-26 (research only, nothing live changed)

Research tools live beside the app in `cockpit/research/` and `cockpit/engine/` (`candidates.js`, `specs.js`, `settlement.js`, `stats.js`, `canonical.js`). The app does not load them. Everything is gross R, historical proxy data (Binance USDT), and no result below is a claim about a live edge.

**Method.** A shared candidate builder lists every closed 5m and 15m CHoCH / BOS in London, NY AM and NY PM with a snapshot that only holds facts known at the trigger close (checked by mutating later candles). The stop sits beyond a structural reference (leg extreme, kill-zone extreme or last 15m swing). The target is the first opposing structure beyond the entry and must be at least 1.5R away; a farther target is never used to qualify. No RSI, volume, equal highs / lows, fees or money. Settlement is closed 5m candles, the stop wins a shared candle, no time exit, unresolved when data ends. Each research plan is frozen and hashed in an append-only ledger (`cockpit/research/ledger/`) before it is run; every spec run, failed run and peek is logged.

**Legacy matrix.** The old killzone study (`research/legacy/`) reproduces byte for byte (sha256 `638fb93c...`, 166,568 moments). The rebuilt matrix (`killzone-matrix-v2.js`) matches 165,870 of its events exactly. It also keeps 5,160 events with a stop under 0.15% that the old code dropped without a trace. The funnel and comparison are in `cockpit/research/runs/kzm2-binance-2024-09-20-2026-09-20/`.

**Batch 01 (144 specs).** Baselines: London -0.04R, NY AM and NY PM about -0.01R per setup. In every bucket of planned R, stop size, timeframe and direction the win rate sits on the break-even 1 / (1 + planned R), so reaching the first structural target before the structural stop behaves like a distance-weighted coin. Two specs passed development (London reversal with a 15m swing stop, NY AM 4H pullback with the 1H EMA). Both failed the untouched 2020-09 to 2022-08 window (-0.118R and -0.054R). Walk-forward selection gave no positive out-of-sample result in NY AM or NY PM.

**Batch 02 (45 specs, 6 placebo controls).** No placebo passed. One spec passed development: NY PM CHoCH near the kill zone's own extreme (+0.30R, 433 settled, 5 of 6 folds, both coin groups positive). Untouched checks, each read once: on ten coins no Nexus study ever used (AVAX, UNI, AAVE, NEAR, FIL, ETC, BCH, XLM, TRX, INJ, same 2022-2026 period) it held, 299 settled, +0.39R, p 0.004. On the untouched 2020-09 to 2022-08 window it did not: 144 settled, -0.04R, p 0.62 (needed p below 0.033). Verdict: **not validated**, so nothing was wired into forward observation. The coin check shares the calendar with development, so it only shows the rule is not fitted to those symbols; the earlier window shows it does not hold in a different market.

**Bugs found.** A running trade saved in the journal could be hidden from Open by the "3 coins per killzone" cap counted over older trades of the same killzone (LTC and BNB London of 2026-09-24). Fixed in `web/trades-view.js`: the cap now only applies to new setups. A malformed JTO 5m candle row (time 0, price 0) is now ignored by the candle store.

**Open items.** Settled in section 10: London 1H pullback stays out of the live scan.

## 9. App changes of 2026-09-26 (in place, same layout)

Made in the existing app, one step at a time, after a snapshot in `cockpit/data/backups/2026-09-26-before-inplace-changes/`.

- **Names.** The tabs read Forward Testing (was Live scan), Backtesting and Evidence (was Progress). Enter now, Open and History are unchanged. Internal ids and the address-bar values (`tab=live|backtest|progress`) are unchanged, so old links work.
- **R only.** The account box, "Risk today", "risk left today", position size, the Risk and Dollar fields of the Edit dialog and the "real money" tick are gone. Old journal fields (`riskUsd`, `dollarResult`) stay in the file untouched and are kept as hidden fields on edit; nothing new writes them. "Add missed trade" is now "Add observation".
- **Nothing hidden.** The one-trade-per-coin and 3-coins-per-killzone rules are off by default (`journal-rules.js` `onePerCoin` returns nothing unless `{ suppress: true }`). Journal entries saved earlier with a blocked mark now show in History. Fixed a bug where the cap hid running trades from Open (LTC and BNB London of 2026-09-24).
- **Facts, not verdicts.** History has no Evidence and no After the exit column. The trade panel words what price did after the exit as facts ("After the take profit, price ran another 1R within 5 minutes"), the "What to learn" lines and the lesson filter are gone, and old trades are re-worded from their saved verdict. The Evidence page lost the ranking tiles and line, the Nightly runs table and the approvals list; it keeps the journal result, the history comparison, the chart, the log of what was tested, and a research status note.
- **Charts.** RSI and volume start hidden (one-time reset of the saved preference, other layers kept). A 1m timeframe button and a 1m row in the Market Direction Table use genuine Kraken 1m candles; the store keeps every closed 1m candle from 2026-09-26 on (Kraken serves about 12 hours).
- **Recorder.** `npm run watch` (the watcher) is the single background owner of scan, alerts, journaling and settling; the page defers to its heartbeat. New: each new setup is drawn on TradingView in the background (`tools/tv-autodraw.js`: one at a time, retried with backoff for up to 6 tries, never blocks the scan, skips keys the server already drew, only London / NY AM / NY PM setups the Cockpit found itself in the last 6 hours). Off with `npm run watch -- --no-draw` or by creating `cockpit/data/tv-autodraw-off`. It only draws; it never raises the window and never places an order.
- **AI and nightly.** `npm run dev` starts without the AI review (`npm run dev:ai` turns it on). The page only shows AI parts when the server enables it. The nightly scheduled task was registered here; section 13 has why it was removed on 2026-09-27.
- **Not changed yet.** The live detector (killzone system at a fixed 2.5R) and the London 1H pullback exclusion, because research found no rule that validated (section 8), and the Take / close-by-hand flow in the trade panel.

**Regime diagnosis (development window only, nothing untouched read).** The three rules that passed development are positive in most calendar years of 2022 to 2026 (for example NY PM extreme reclaim +0.87R, +0.05R, +0.05R, +0.73R, +0.14R in 2022 to 2026). Their monthly mean R correlates only weakly with BTC's monthly trend efficiency, volatility and return (between -0.28 and +0.13), so no simple regime switch explains why they failed on 2020 to 2022. A 2018 to 2019 candle set for eight coins (`research/history.js --set binance-2018-19`) is downloaded and untouched, reserved for the next frozen plan.

## 10. Research continued, provisional candidates and the shadow tracker (2026-09-26, evening)

The trader asked for stops beyond the swing, mixed table states allowed, and a search that looks at what happens before, during and after every killzone, then a loop until the approach is understood. This section is that loop. Everything is gross R on Binance history (proxy), frozen plans, an append-only ledger (`cockpit/research/ledger/`), and untouched windows read once with a significance bar that counts every earlier read.

**Engine 2026-09-26-d (research only).** `candidates.js` now also builds the last confirmed 1H and 4H swing as stop references (`swing-1h`, `swing-4h`) and, with the option `fade`, every event for the opposite direction. `settlement.js` has `fillLimit` (rule `limit-fill/1`): a limit order at a fraction of the break leg fills on the first closed 5m candle that trades through it, is cancelled when price reaches the first target first or after 3 hours, and a candle that fills and reaches the stop counts as stopped. The live detector does not use any of this.

**Batch 03 (192 specs, 24 placebos).** All three killzones times four stops (break leg, 15m, 1H, 4H swing) times sixteen families from the previous killzone, the killzone before it, Asia and the previous NY PM, the previous day and previous 4H levels, sweeps and holds, mixed higher timeframe agreement and EMA pullbacks. Four passed development, no placebo passed. On the untouched 2018 to 2019 window all four lost (-0.08R to -0.47R).

**The direction study (`research/direction-study.js`).** It measures what price does after every closed CHoCH / BOS, before any stop or target: the signed move after 1, 2 and 4 hours in units of the recent 4H range. In every killzone and in all three periods (2018 to 2019, 2020 to 2022, 2022 to 2026) price gives back 0.04 to 0.10 of a 4H range against the break (cluster t values around -12 on the development window, -6 to -10 on the others), for longs and shorts, and a placebo split shows the same. The worst entries are those already at the killzone extreme in the trade direction with the 5m and the EMA agreeing (-0.09 to -0.12, t about -16). No feature slice has a positive drift. So a trade entered at the close of the break starts from a bad price, and this is why every trigger-close rule sat on the no-information break-even. It is the same finding as "never chase" in the trading rules.

**Batch 04 (243 specs, 54 placebos): enter on the retracement.** A limit order at 38, 50 or 62 percent of the break leg back from the trigger close. Eight passed development (one placebo among them, 54 placebos would give about 3 by chance). On the untouched windows one candidate stayed positive everywhere: **NY PM, 15m EMA against and 1H EMA not against, limit at 50 percent, stop beyond the break leg extreme, first structural target of at least 1.5R.** Development +0.129R (3,409 settled), 2020 to 2022 +0.079R (1,832, p 0.16), 2018 to 2019 +0.049R (482, p 0.33), other coins +0.176R (2,432, p 0.001, passed). It missed the bar in two windows, so it is not validated. A second NY PM rule (trigger not at the killzone extreme, limit at 50 percent) was +0.10R on the other coins (p 0.026) and +0.02R on 2018 to 2019. London and NY AM retrace rules did not hold.

**Batch 05 (90 specs, 18 placebos): trade against the break.** London fade of every break with the leg stop: development +0.053R (6 of 6 folds), 2018 to 2019 +0.027R, other coins +0.076R (p 0.011, bar 0.008). Its win rate is 15 percent with a planned R of about 10, so it is a lottery-like shape and is tracked, not recommended.

**Where this leaves the edge.** No rule is validated. The signs are consistent (positive in every window for the NY PM EMA pullback retrace) but the size is small, +0.05R to +0.18R gross, and two of the four reads are not significant. With about 680 setups a year a real 0.1R would matter, so the forward test decides. The forward test is the shadow tracker below.

**Forward review of the journal (`research/forward-review.js`), 77 closed trades, all engines.** Average +0.06R. The old sweep reversal style is -0.47R over 33 trades (consistent with the research), shorts -0.58R against longs +0.29R (a rising market), stops of 2 to 3 ATR do best (+0.54R) and stops over 3 ATR worst (-0.26R). Of 32 losses the after-exit follow-up marked 8 as "stop too tight" and 24 as "stop was right", so the stop is not the main problem; losses are mostly wrong-setup trades. 15 of 21 wins closed with the target too close. Small samples: pointers, not evidence.

**Shadow tracker (`npm run shadow`, `tools/shadow.js`, `research/frozen-candidates.json`).** Records the three provisional candidates forward on live Kraken candles with the same code as the backtest (events, specs, `fillLimit`, settlement). It reads the server's candle store, writes `cockpit/data/shadow.json` (served at `/api/shadow`, shown in the Evidence tab), never touches the journal and never changes a rule. It recomputes from its start date each cycle, so a restart makes no duplicate. Parity check on Binance data (30 days, BTC, SOL, LINK): 136 of 136 observations identical between the full-history backtest and the tracker's shorter history. Judge a candidate on at least 30 closed forward trades.

**Chart.** Switching timeframe used to leave the previous timeframe's candles on screen while the new ones loaded, and a failed candle request retried in a tight loop. Now the chart shows "Loading candles" or the failure, backs off for 15 seconds after a failure, refuses candles that are not spaced like the chosen timeframe, and says when a timeframe has no candles. Switching to loaded timeframes takes about 2 ms and a chart draw about 1.5 ms (`tools/perf-profile.js`). `e2e/timeframe-switch.spec.js` covers it. The 1m data is genuine Kraken 1m: Kraken keeps about 12 hours, the store keeps every closed 1m candle from 2026-09-26 on, so the 1m row and chart have no history before that.

**Decisions.** London 1H pullback stays out of the live scan (the code and the research agree; `CLAUDE.md` said otherwise and is corrected). The parked redesign folder was deleted. The nightly task and the AI review code remain; the AI review is off by default.

**Still open.** `test_ai_post_review.py` `test_a_manual_win_nexus_missed_names_the_failed_check_and_a_relax_correction` fails because its London fixture expects the older engine's check names. About 45 browser tests are stale from before the R-only, layout and wording changes and should be rewritten to the current app. The TradingView side-by-side check of the drawings needs TradingView open on the trader's chart.

## 11. The trader's board, batches 06 and 07, and the three live candidates (2026-09-27)

**What the board says.** The Miro board (strategies, checklist, rules document, two flowcharts, observations with screenshots, journaled trades) describes the method in the trader's own words. The parts that matter for the rules:
- Sessions: London, NY AM, NY PM. Asia is reference only, NY Lunch is excluded.
- Daily bias first, and the 4H and 1H "do not need to be perfectly aligned on every trade". Three setups: Continuation, Killzone Sweep, 4H POI reversal.
- The sequence: context, a level or liquidity, a clear 5m or 15m confirmation, a retracement to the entry zone (flip zone, order block, FVG or Fib), the EMAs as confluence, one SL and one TP with the first realistic target at least 1.5R.
- Risk: 1R is 1 percent, an A+ setup up to 1R, less below A+, a daily limit of 1R, no fixed maximum number of trades.
- London notes: Asia already broken with the bias means London carries on; London sweeps the Asia low and prints a CHoCH means a reversal with the stop beyond the sweep; a clean 4H CHoCH with the 1H sweeping liquidity and aligning is the A+ picture.
- The screenshots: the stop sits on the previous-period levels (XRP 18 Sept exactly on PDL, ETH 17 Sept just under P4HL, XRP 14 Sept beyond the earlier swing low), the target is the 0.5 Daily fib, a swing high or a supply zone, the stops are 1 to 3 percent wide, entries follow a CHoCH and a retest, and the table is mixed on entry (Daily and 4H red, 1H, 15m and 5m green). Trades labelled "no clear strategy", FOMO or overleverage were the mistakes; the ones that followed the rules won (about 11 trades: a hint, not evidence).

**What the earlier batches did not test.** Stops on the previous day and previous 4H levels, the first target of at least 1.5R that skips nearer levels, the 0.5 Daily and 4H equilibrium as a target, an entry at a retest of the broken level, and a bias that is mixed instead of fully aligned. Engine `candidates-2026-09-26-e` adds them (stop kinds `level-pd`, `level-p4h`, `level-prevKz`, `level-asia`; the `fib` target group and `targetRule.firstAtLeastMinimum`; `entryRule.retestLevel`; features `bias.score`, `bias.against`, `bias.internal`; unit tests in `spec-levels.test.js`).

**Batch 06 (324 specs, 72 placebos).** The board's setups as whole rules (bias gate, sweep or held Asia level, CHoCH, EMA flip, 4H CHoCH with the 1H, the table aligned), three entries, three stops. Two passed development, both from the 4H CHoCH picture, and both flipped sign on an untouched window (London: 2018 to 2019 -0.14R; NY AM: other coins -0.10R).

**Batch 07 (720 specs, 144 placebos): mixed bias with your stops and targets.** Every family with three entries (trigger close, 50 percent of the break leg, a limit at the broken level), four stops (previous day level, previous 4H level, 15m swing, break leg) and two target rules. 21 specs passed development, 7 of them placebos (a plain baseline is slightly positive under this vocabulary, so a random half of it passes too). The London baseline alone is +0.033R on 100,000 settled trades. Untouched windows, each read once:

| Candidate | Development 2022 to 2026 | 2018 to 2019 | 2020 to 2022 | Other coins |
|---|---|---|---|---|
| London, 4H CHoCH with the 1H, trigger close, stop at the previous day level | +0.078R, 22,588, 6 of 6 folds | +0.089R, 2,530, p 0.11 | +0.085R, 8,443, p 0.05 | +0.030R, 15,096, p 0.18 |
| NY AM, Asia broken and held, mixed bias, trigger close, stop at the previous 4H level | +0.071R, 13,818, 5 of 6 folds | +0.278R, 1,824, p 0 | +0.013R, 5,284, p 0.41 | -0.001R, 9,435, p 0.51 |
| NY PM, EMA pullback, limit at 50 percent of the break leg (batch 04) | +0.129R, 3,409 | +0.049R, 482, p 0.33 | +0.079R, 1,832, p 0.16 | +0.176R, 2,432, p 0.001 |

None cleared the strict bar (p below 0.1 divided by every read of that window so far), so none is validated. London is the most consistent: positive in all four periods, with the same size (+0.03 to +0.09R) and tens of thousands of trades. NY AM is the weakest: one very strong period and two near zero. NY PM is small but positive in all four. Win rates are 29 to 35 percent with a planned R of 2 to 4, gross R, Binance proxy data.

**The three live candidates (`research/frozen-candidates.json`, `live: true`).** One per killzone, each labelled provisional with its four windows next to it. They run beside the existing killzone system, which is unchanged (NY AM and NY PM pullback continuation; London 1H pullback stays out).
- **London 4H CHoCH (provisional).** A London CHoCH / BOS on the 5m or 15m after the first 30 minutes, the last 4H break a CHoCH in the trade's direction and the 1H swing with the trade (Daily and the rest of the table may be mixed). Entry at the trigger close. Stop beyond the previous day low (long) or high (short) when that level lies beyond the entry. Target: the first level, swing or 0.5 Daily / 4H equilibrium at least 1.5R away.
- **NY AM Asia held (provisional).** A NY AM CHoCH / BOS after the first 30 minutes, the Asia high (long) or low (short) already broken and held, at most one of the Daily, 4H and 1H swings against. Entry at the trigger close. Stop beyond the previous 4H low or high. Same target rule.
- **NY PM EMA pullback (provisional).** A NY PM CHoCH / BOS after the first 30 minutes, the 15m EMA channel against the trade and the 1H EMA channel not against it. A limit order at 50 percent of the break leg back from the trigger close (fills only if price comes back within 3 hours, cancelled if the first target trades first). Stop beyond the break leg extreme, target the first structural reference at least 1.5R away.

**How they run.** `npm run watch` starts the candidate recorder (`tools/shadow.js`) as a child process (`--no-candidates` turns it off; `npm run shadow` runs it alone). Every 2 minutes it reads the server's candle store, evaluates the frozen specs with the backtest code and writes `cockpit/data/shadow.json` (served at `/api/shadow`). For a candidate marked live: a trigger-close entry is saved in the journal as a normal auto trade (source auto, pattern "... (provisional)", no dollars); a limit order is an Enter now row while it waits ("limit order, waits for the retest until HH:MM Berlin", `web/candidate-rows.js`), and once it fills the recorder saves it as a trade entered at the close of its fill candle (a candle that fills and also reaches the stop is saved as a loss, like the backtest). The usual settling closes the trades, in gross R (`grossR: true` on the entry: no fee, like the backtest that chose the rule; the fee stays for every other trade; the one CRV trade saved before this was added keeps -1.34R). One Windows toast per order or entry (`shadow-alerts.json`). Enter now shows a P badge and the evidence chip "Provisional": development as the main sample, the untouched windows pooled as the holdout, the forward closed trades as the recent sample; after 10 forward trades it becomes supported, mixed or negative by the same rule as the rest. A frozen rule is never edited: a change is a new spec with a new id.

**Rules for promotion and demotion.** Judge each candidate on at least 30 forward closed trades against its backtest mean. Below zero after 30, it goes back to recorded only. Positive and within the range of its windows, it stays provisional until a fresh untouched window (or the paper phase of 50 trades) clears the bar. Nothing is called validated before that.

**Limits.** Gross R, no fees or slippage, Binance proxy candles for the research and Kraken candles live. The candidates are a small edge (a few hundredths of an R to about 0.1R a trade) with a low win rate, so a run of losses is normal. The search covered 1,758 rules, so some positives are luck; the placebo controls (7 of 144 pass in batch 07) and the untouched windows are the guard, and the forward record decides. This supersedes the section 10 sentence that the tracker never touches the journal: live candidates are journaled once filled.

**Also in this round.** The Evidence card lists all four windows and marks the live candidates; `research/experiments.js holdout --no-gate` reads the 2020 to 2022 window for every finalist (provisional evidence, never validation); `web/trades-view.js` drawChart and loadChart fixes of section 10.

## 12. Live latency, one lifecycle rule and the new page (2026-09-27)

The trader reported: setups alerted about 7 minutes after their entry, trades that appear in Enter now and vanish, a time left that made no sense, a second setup on a coin that already had one, and a stop or take profit that waited for the candle to close. This section is what was found and changed. Where it differs from sections 1 to 3, this section is newer.

**Root cause of the late alerts (found with a real trade, `tests/fixtures/live-latency-jto-2026-09-26.json`).** The killzone groups (`engine/detector.js`) were built from closed 15m candles only. A 5m trigger inside a 15m slot that had not closed yet found no group and was skipped, so a setup that formed on the second or third 5m candle of a slot was only found when the slot closed, up to 10 minutes later. `groupIdxAt(time)` now falls back to the latest closed 15m group of the same session (at most two slots back), which uses nothing that is not closed. The backtest and the live scan share this code, so both changed. Slower than that, the page and the recorder polled on fixed intervals: every scan is now aligned to the 5m candle close (page at +1.5 s, +6.5 s and +14.5 s, recorder at +2.5 s, +8 s and +15 s, the watcher's own scan the same), and the page's candle cache refetches every 2 seconds until the new candle exists. On this machine `localhost` costs 207 ms per new connection (IPv6 first), so every tool now defaults to `http://127.0.0.1:8000`.

**One lifecycle rule for Enter now (`journal-rules.js` `enterState`).** A confirmed setup is valid while both hold: its killzone still runs (the clock, no fixed 60 minutes after the confirmation), and price is inside the band around the planned entry: at most 0.3R beyond it toward the target and at most 0.6R against it. Once outside, it stays out until price is back inside the inner band (0.2R and 0.45R), so a price at the edge cannot make a row blink in and out (that was the flakiness). What is no longer valid leaves Enter now by itself and is followed as a trade in Open; it comes back if price returns while the killzone runs, without a second alert. The time left is the end of the killzone; a waiting limit order ends with its limit window and has no price band. The page keeps the latch per setup (`enterLatch`).

**Forming setups (`engine/forming.js`).** The watcher checks every 5 seconds during a killzone what the detector would output if the open 5m and 15m candles closed now, keeps the setups whose trigger is that open candle, and writes them to `cockpit/data/forming.json` (`/api/forming`). The page shows them as marked rows in Enter now with a countdown to the close, the prices the setup would have and no alert. They are never journaled. If the candle closes without the break the row goes away; if it confirms, the same key arrives as a normal row and gets its one alert. Only the killzone system is previewed; the candidate recorder has no preview yet.

**One trade per coin again.** While a coin has a setup in Enter now or a running trade (auto, missed or taken), a new setup on it is journaled with `blockedBy` and never shown or alerted, on any day, until the first one has closed. `onePerCoin` suppresses by default again and the 3-coins-per-killzone cap is off (`kzCap` is infinite); the candidate recorder uses the same rule (`blockedByOpen`).

**Instant close (the fast lane).** The watcher opens one Kraken WebSocket (`tools/price-stream.js`, ticker v2, a message on every trade) and builds the open 5m candle from the ticks. Every second it settles the open trades with `settlement(entry, [], now, { price, time })` and writes the closure the moment a price touches the stop or the take profit (the open list is read from the slim `/api/journal?open=1`). It was tested end to end with a trade whose stop sat a tick under the live price. Without WebSocket support the watcher falls back to its scan. The page has its own feed (`web/price-feed.js`).

**TradingView.** The MCP waited 10 seconds for a chart-ready check that never matches ("KRAKEN:DOTUSD" is never contained in the legend text "Polkadot / U.S. Dollar"), so every symbol or timeframe switch took 10 to 12 seconds. `tools/tv-switch.js` asks the chart itself (`symbol()`, `resolution()`) and a loading check, so a switch takes about 1.2 seconds. The server keeps one persistent bridge process (`TvBridge` in `server.py`) instead of spawning Node per call, so the per-call cost is a message on a pipe.

**The live candidates.** Section 11 describes them. Since the killzone groups fix they also use `groupIdxAt`. They settle gross (the recorder saves `grossR: true`, `trade-state.js` charges no fee for such a trade), so their R is comparable with their backtest. Two candidate trades closed before that fix keep their old stored R with a fee (JTO -1.24R and CRV -1.34R for what is a -1.00R stop gross); they were not rewritten.

**The page (same tabs and lists, new Enter now).**
- Enter now has the columns of Open (# Coin Setup Entry Stop Target R:R Now Result Progress) plus Evidence inline and Time left. The setup cell carries a Forming or Limit tag, a forming row has a pulsing dot, its countdown to the candle close and prices in italics, and a waiting limit order shows its limit price and when it expires. Time left is the killzone clock, with a countdown in the last minutes.
- The header shows the watcher's heartbeat as a chip (running, last scan, next scan in mm:ss); the killzone cards show per killzone counts.
- The trade window is wider (`--drawer-w` up to 1560 px) with more padding; the chart fills the height beside a scrolling detail column.
- How it works, the Backtesting note and the Evidence page describe the three killzones: the Evidence page starts with a board of London, NY AM and NY PM (rules that trade there, what the journal made), then the killzone system against its backtest, the journal curve, the log, the provisional candidates with four windows and their forward record, and the research status.
- No layout shift on first paint (the skeleton cards reserve the counts line).

**Backtesting all three killzones (2026-09-27, later the same day).** The Backtesting page used to run only the killzone system, which has no London rule, so London could not be backtested even though it trades live through the London candidate. Now the page lists the three live provisional candidates next to the killzone system (one checkbox each, tagged provisional, all ticked by default) and the server runs them with the very code of the forward recorder: `engine/candidate-runner.js` (`observe`, `run`, `toSetup`) is shared by `tools/shadow.js`, `tools/backtest.js` (a candidate is named by its spec id in `--styles` or `--set styles=`, `node cockpit/tools/backtest.js --days 365 --styles killzone-system,b07-london-h4-choch-h1-c-pd-s`) and the page (`/api/backtest` accepts the ids of `/api/candidates`, the live entries of `research/frozen-candidates.json`). A run with a candidate loads about 430 days of the Daily, 4H and 1H candles for the warm-up the rules need. Candidate rows are gross R (like their research), the killzone system is after costs, and one trade per coin applies across all rules together; an order that never filled is not a trade. Without the server the browser runs the killzone system alone and says the candidates were left out. The page drops the "By grade" table (every row is A+ or unlabelled) and the Risk per trade box. Result of the last 365 days, all 15 coins, Binance candles (not a validation, the same period the rules were developed on): killzone system +0.22R a trade on 498 trades (NY AM and NY PM), London 4H CHoCH +0.05R on 267 (standard error 0.09, so not different from zero), NY AM Asia held -0.05R on 220 (0.10), NY PM EMA pullback +0.27R on 115 (0.20). The last 90 days: London -0.22R on 130 trades, NY AM Asia held +0.25R on 114, NY PM EMA pullback +0.38R on 41. London is the weakest of the three rules and its edge, if it exists, is small; the forward record decides.

**Tests after this change.** Unit 379 (new: `live-latency`, `forming`, `price-stream`, `tv-switch`, `spec-levels`), server 151, browser 251, lint clean. The 2026-09-25 to 2026-09-27 candidate trades are the forward test; judge them on 30 closed trades.

**Cleanup.** Old briefs and prompts, unreferenced diagrams and the one-shot `archive-legacy.js` were moved to `cockpit/data/briefs/` (not in git). The trade lifecycle diagram was redrawn.

## 13. The nightly loop retired, and a full reset (2026-09-27)

**Why.** The trader asked "do we still have nightly ideas? I thought we removed that", which was the first sign anyone had looked at it since 2026-09-24. The Windows Scheduled Task ("Nexus Cockpit nightly studies") had a `LastTaskResult` of 1 (failed) and had never once written a file to `cockpit/data/nightly/` since that date; `progress.json` and `improvements.json` stop at 2026-09-23 and 2026-09-24. Run by hand in a terminal, `node cockpit/tools/nightly.js` completes normally, so the code itself is not the problem: the scheduled task runs at 23:45 whatever the computer is doing, and `nightly.js` calls the running server over HTTP for the backtest, the journal and the candle store. Nothing guarantees `npm run dev` is up at 23:45, and the task's own log redirection (`>> task.log`) silently fails if `cockpit/data/nightly/` does not already exist, so a first failure leaves no evidence at all. The trader's decision, given that: stop relying on an unattended nightly run and go back to running the research tools by hand, as part of the deeper work in progress (order blocks, fair value gaps, higher-timeframe fib, top-down bias, RSI divergence, the mathematical pass-probability model).

**What changed.**
- The scheduled task is removed (`cockpit/tools/remove-nightly-task.ps1`; its definition is exported first to `cockpit/data/legacy/` in case it is ever wanted back).
- Nothing calls `nightly.js` automatically any more. It, and the studies it ran (`pattern-study.js`, `evolve.js`, `improvement-study.js`, `coin-study.js`, `correction-study.js`, `killzone-matrix.js`, `ranking-check.js`), still work and can be run by hand; their output still lands in `cockpit/data/nightly/`, per the working agreements.
- The Evidence page's Valid / Not valid approval flow (`approved-settings.json`, `decisions.json`) is unchanged in code and still works if an idea is ever produced by a manual run; it simply has nothing feeding it automatically any more.
- **Full reset, the same day.** The trader asked to wipe old history so only new results count. Backed up whole to `cockpit/data/backups/2026-09-27T06-33-26-full-reset/`, then reset: `journal.json` (84 trades), `progress.json` (2 nightly snapshots), `improvements.json` (6 logged changes) and `dismissed.json` to `[]`; deleted `shadow.json` (the three provisional candidates' forward count restarts at 0 closed trades from today), `alerts.json`, `shadow-alerts.json`, `watcher.json` (heartbeat, regenerates on its own), `ai-reviews.json`, and the contents of `cockpit/data/nightly/`, `ai-snapshots/`, `reviews/` and `screenshots/`. `approved-settings.json` and `decisions.json` did not exist (no idea had ever been approved) so there was nothing to reset there. The candle store (`candles.sqlite`), the Binance cache and `research/frozen-candidates.json` (the candidate rules themselves) were left untouched: they are market data and code, not trade history.
- **Judging the candidates from here.** The forward-record rule in section 11 (30 closed trades before judging a candidate) restarts at 0 for all three, as of 2026-09-27.

## 14. Order blocks, fair value gaps and the math of a prop evaluation (2026-09-27)

**Why.** The trader: the system is missing order blocks and fair value gaps, and stops are being set in vague places instead of a high-probability one ("beyond a swing leg, not internal, or a previous swept killzone, or the previous day"), and "we need our system to become mathematical." Two separate additions, both research or tooling, nothing live changes.

**Order blocks and fair value gaps, engine `candidates-2026-09-27-a`.** `engine/order-blocks.js` already existed (`findOrderBlocks`, `findFVGs`, `annotate`, `validAt`), built from the trader's own chart examples (section 5), used only by the retired `STYLES_ZONES` styles. `candidates.js` now computes these zones on the 1H and 4H timeframes in `prepare()` and offers them as stop and target references next to the existing ones:
- **Stop**: the near edge of the nearest still-valid same-direction zone beyond the entry (a demand zone under a long, a supply zone over a short) — `ob-1h`, `ob-4h`, `fvg-1h`, `fvg-4h` in `specs.js` `STOP_KINDS`.
- **Target**: every still-valid opposing-direction zone ahead of the entry (an unmitigated zone the trend would have to break to keep going) — the new `zones` group in `REF_GROUPS`.
- A zone is "still valid" exactly as `order-blocks.js` already defined it: formed before the trigger candle closed, and no candle has yet closed through its far edge (`validAt`). Nothing here reads a candle that had not closed by the moment of the trigger.

**Batch 08 (`research/plans/batch-08.json`, 294 specs, frozen 2026-09-27, complete).** Holds entry at the trigger close throughout (batches 04 and 07 already covered retrace and retest entries on the older stop and target vocabulary; mixing that with a new stop family would not say which change did anything). Seven stops (the previous-day level and the 1H / 4H swing leg already read in batch 07, next to the four new order block and fair value gap kinds) times two target rules (levels and swings as before, or the same plus zones) times the two families the trader's board already picked out (London 4H CHoCH with the 1H, NY AM Asia held with a mixed bias) plus the general mixed-bias families and two placebo controls, times the three killzones.

13 of 294 passed development. Ten of those thirteen were the baseline or a placebo family with the "zones" target group, all clustered around +0.03 to +0.04R on tens of thousands of trades: adding order blocks and fair value gaps as target references gives a small positive drift to almost any London or NY PM signal in this vocabulary, the same broad drift section 10 already found ("after any CHoCH or BOS close, price gives back part of the move"), not proof that the zones themselves are predictive. The finalist rule (placebos can never be finalists) correctly kept only the three specs with a real condition and the best 90% lower bounds:

| Candidate | Development | 2018 to 2019 | 2020 to 2022 | Other coins |
|---|---|---|---|---|
| London 4H CHoCH, stop at the previous day, target now includes zones | +0.078R, 24495 | +0.117R, 2790, p 0.028 | +0.082R, 9073, p 0.035 | +0.047R, 16345, p 0.055 |
| London 4H CHoCH, stop at the 1H swing, target now includes zones | +0.065R, 24590 | +0.092R, 2800, p 0.069 | (not read: only 2 finalists per session go to the time window) | (not read) |
| NY AM Asia held mixed, stop at a 1H fair value gap, target now includes zones | +0.073R, 15142 | +0.184R, 1988, p 0.005 | -0.019R, 5685, p 0.65 | +0.055R, 10299, p 0.036 |

None reach the significance bar (every prior read of a window counts against it, so it tightens with every batch); none is "validated" by this project's own rule. The trader's decision on each, both real:

- **London, adopted.** `research/frozen-candidates.json`'s live London candidate now points at `b08-london-h4-choch-h1-pd-z`: same entry, same family, same stop, only the target rule widened to include 1H and 4H order blocks and fair value gaps. On every one of the four windows it is as good as or better than the version it replaces (`b07-london-h4-choch-h1-c-pd-s`, kept in the ledger), with more settled trades in every window too. This is the cleanest reading in the whole batch: a genuine, evidence-backed refinement, not a coincidence of one good window. The old spec id is not kept in the live registry (nothing new should keep evaluating a retired rule forever): a trade already journaled under it before this change shows its own saved numbers, just without a live evidence chip to compare against.
- **NY AM, tried and not adopted.** The fair value gap stop turned the old version's weakest reading (ten unseen coins, -0.001R) clearly positive (+0.055R) and development stayed the same, but the 2020 to 2022 window flipped from a flat +0.013R to a real -0.019R, and the old-years reading dropped from +0.184R to (still positive but) lower than the +0.278R it had before. Trading one weak window for another is not an improvement, it is a different trade-off with no clear winner, so the live NY AM candidate stays `b07-nyam-asia-held-mixed-c-p4h-s`, unchanged. The fvg-1h variant is recorded here as a tested, honest negative, not deleted from the batch.
- London's own family ("4H CHoCH with the 1H") is one narrow slice of a broader effect: the plain baseline (every closed CHoCH / BOS, no condition at all) also passed development for London at +0.039R on 124,125 trades, about half the per-trade edge but five times the sample. London's edge is not exclusively the 4H-CHoCH picture; a future batch narrowing on other London families (not only the 4H timeframe) is a reasonable next step, not yet done.

**The math of a prop evaluation**The math of a prop evaluation, `engine/prop-math.js` and `tools/prop-math.js`.** From the trader's source video: a backtest asks "does this system make money over many trades"; a prop evaluation asks "does it reach the target before the daily cap or the max drawdown, in whatever order the wins and losses happen to land." Same trades, different order, one attempt passes and another with the identical win rate and expectancy fails.
- `expectancyR({ winRate, avgWinR, avgLossR })`: win rate times the average win minus the loss rate times the average loss.
- `breakEvenWinRate(rewardRisk)`: `1 / (1 + rewardRisk)`.
- `consecutiveLossChance(winRate, n)`: `(1 - winRate) ^ n`.
- `simulate({ sample or model, rules, runs, seed })`: a seeded Monte Carlo over reorderings (or a bootstrap) of a real trade sample or a synthetic win-rate-and-reward:risk model, applying the daily loss cap and a static or trailing drawdown floor before the profit target, reporting the pass rate, the fail rate and how many trades and days each typically takes. Deterministic from its seed (unit-tested against the video's own worked numbers: 9.2 / 4.1 / 1.5 percent chance of four losses in a row at 45 / 55 / 65 percent win rate, and the ten-trade order-reversal example).
- `KRAKEN_DEFAULTS` holds only what this project has confirmed: 1R is 1 percent, the daily loss cap is 1R (CLAUDE.md, `docs/trading-rules.md`). The profit target and the max drawdown, and whether the drawdown is static or trailing, are an open item (section 6): nobody has looked up Kraken's published evaluation terms yet, so `simulate` throws rather than guess them, and so does the CLI (`node cockpit/tools/prop-math.js --target N --drawdown N ...`). Filling in the real numbers is the next step before this tool's pass-rate answer means anything for the actual evaluation.
- Not wired into the page yet: today it is a command-line read on the journal, a backtest dump, or a hand-entered win rate and reward:risk.

**A filled candidate trade stuck in Enter now (found and fixed the same day).** `isYours` (`web/trades-view.js`) decided whether a journal row was "a trade you are already in" by checking only `source !== "auto"`. That is right for the live detector (an auto row there is a signal nobody has taken yet), but wrong for a provisional candidate: the recorder journals one the moment its order fills or its trigger candle closes (`journalEntryFor`, `tools/shadow.js`, marks it with `snapshot.state`, "entered at the trigger close" or "limit filled"), so it is already a real, running trade, also saved with `source: "auto"`. `isYours` never noticed, so `classify()` kept running `enterState()` on it forever: as long as its killzone was still open and price stayed near the entry, the trade stayed in Enter now, looking like an untaken signal, instead of moving to Open like every other running trade. This is almost certainly what the trader meant by "trades were in enter now and then they're gone after a while, there's flakiness" and "the page state is not smooth." Fixed: `isYours` now also treats a `source: "auto"` row with `snapshot.state` set as yours. A regression test spawns the exact scenario (an open candidate trade whose killzone is still running and price still near the entry) and checks it is in Open, not Enter now, from the first paint.

**Forming rows extended to the live provisional candidates (2026-09-27).** `engine/forming.js` `previewSetups` already previewed the killzone system's own setups while their trigger candle was still open. `previewCandidates` does the same for the live provisional candidates (London 4H CHoCH, NY AM Asia held), using the exact `observe` / `toSetup` the recorder and the backtest already share (`engine/candidate-runner.js`), on the data set with the forming candle appended as if it had just closed. Only a trigger-close candidate is previewed this way; NY PM's retrace entry has no result the instant its trigger candle closes, so it keeps only its own waiting-order preview, once the order exists. `tools/watcher.js` calls it every five seconds next to the killzone system's own preview, re-reading the candidate registry from `research/frozen-candidates.json` on every tick so an updated candidate needs no watcher restart. The resulting row is shaped like the waiting-candidate row `web/candidate-rows.js` already builds (`strategyStatus: "provisional"`, `candidateRule`, `candidateEvidence`, `tf`), so Enter now renders a forming candidate with the same P badge and "Provisional" evidence chip it already gives a waiting one. Tests: `cockpit/tests/forming-candidates.test.js` (5), on a real labelled event in the existing Binance BTC fixture.

**A real RSI divergence detector, and an honest read of it (2026-09-27).** `engine/rsi-divergence.js`: regular divergence (price makes a lower low or higher high, RSI makes the opposite, a reversal read) and hidden divergence (price makes a higher low or lower high, RSI the opposite, a continuation read), the textbook definitions, never the retired "RSI crosses 50" rule. A pivot is a local high or low over `pivotLen` bars each side (a null anywhere in the window, RSI's warm-up, disqualifies the candidate rather than being silently skipped, or a value sitting right next to the warm-up would pass as a pivot for free); two pivots of the same kind are compared within `maxSpacing` bars of each other, reported `tight` or `wide` by how close together they sit. `mostRecent` is the form a real scan uses: the divergence series for a timeframe is computed once (`prepare()`, next to RSI itself), and every trigger candle looks up the closest entry already knowable at its own bar (never one whose own confirmation still needs bars that, at that bar, have not happened yet: recomputing the whole series per trigger candle would also have worked but wasted the same O(n) scan at every one of tens of thousands of triggers in a backtest). Wired into `detector.js` `factsAt` (`facts.rsiDiv`) and `conditions.js` (`rsidiv-regular-with/against`, `rsidiv-hidden-with/against`, `rsidiv-tight`, `rsidiv-wide`). Tests: `cockpit/tests/rsi-divergence.test.js` (15, each of the four kinds hand-verified with an injected RSI series, plus the lookahead guard and the cheap/recomputed forms checked to agree), `cockpit/tests/rsi.test.js` (the conditions and detector wiring).

`candidates.js` (the frozen research builder behind the three provisional candidates) deliberately reads no RSI at all ("nothing here reads RSI... tests enforce it"), so this was wired into the live killzone-system's own facts instead. `scanSystem` has no `onlyWhen` / `skipWhen` hook to filter by (only the older, retired styles call `skipBy`), so rather than add one on a first pass, `tools/rsi-divergence-study.js` reads `facts.rsiDiv` on a real two-year backtest dump after the fact: does a fresh divergence at the trigger say anything about the result, without touching what is live. Killzone-system, two years, split at one year so a read never rests on one window alone:

| Bucket | Last year | Year before (holdout) |
|---|---|---|
| all trades | n=893, +0.203R | n=837, +0.142R |
| a fresh divergence with the trade | n=45, +0.089R | n=43, +0.140R |
| a fresh divergence against the trade | n=42, +0.333R | n=55, -0.045R |

Neither bucket shows a real edge. "With" is close to breakeven-vs-baseline in both windows, not better. "Against" swings from clearly the best bucket in one window to negative in the other: exactly the sign flip that means noise, not a real effect, on this project's own rule for reading two windows. RSI divergence is built, tested, and available (`facts.rsiDiv`, the `rsidiv-*` condition names), but reading it does not currently change what the live killzone-system is: not adopted, an honest negative, same finding as the old "crosses 50" rule.

**Batch 09 (`research/plans/batch-09.json`, 14 specs, complete): the top-down cascade, and London's family isolated.** Motivated directly by batch-08's own finding (London's plain baseline also passed development, about half the h4-choch-h1 family's edge on five times the sample): does a genuine top-down cascade (`cascadeOf`, an unbroken Weekly-to-1H chain, not an unordered count) beat London's live family, and which half of that family (the 4H CHoCH, or the 1H swing) is doing the work? Stop and target held fixed to each session's live combo; only the entry condition changed. NY PM was not read (its only live candidate is a retrace entry, not the trigger-close entry this line of batches reads). Two London finalists passed development, none from NY AM:

| Candidate | Development | New coins | 2018 to 2019 |
|---|---|---|---|
| 4H CHoCH alone, no condition on the 1H swing | +0.052R at n=22,430 (new coins), p 0.022 | not validated (needs p < 0.004) | +0.069R at n=4,101, p 0.097, not validated |
| Weekly agrees with the trade (the cascade at least starts) | +0.054R at n=40,206 (new coins), p 0.008 | not validated | +0.015R at n=7,822, p 0.374, not validated |

Neither clears this project's own tightening significance bar on either holdout (every prior read of these windows counts against it), so neither is adopted; the live London candidate stays `b08-london-h4-choch-h1-pd-z`. Read honestly: "4H CHoCH alone" is the more consistent of the two, positive on every window sampled (development, new coins, old years) with large samples, while "Weekly agrees" is strong on new coins but weak and inconsistent on the old years, exactly the kind of window-to-window swing this project treats as not yet a real edge. This confirms, more precisely than batch-08 could, that the 1H swing condition in London's live family is not obviously doing much: dropping it does not hurt (and may help) but does not yet clear the bar either. Genuinely promising, not validated, not adopted; the forward record and a future batch narrowing further on this family remain open.

**Batches 10 to 13 (2026-09-27): a tight stop, a real timing idea from ICT, and the retrace mechanic, read for all three killzones.** Motivated directly by the trader: measured first (`tools/hold-time-study.js`), the live killzone-system resolves in a median of 1.2 hours (99% within a day); London's provisional candidate resolves in a median of 56 hours (27% within a day). Four batches, 399 specs total, read what actually drives that gap and whether it can be closed for all three killzones without abandoning a real structural stop and target.

- **Batch 10 (189 specs).** A tight stop (`break-leg-extreme`, what the live system already uses) and a narrow target (`levels` only, new) against the wider ones already tested, on five entry families read symmetrically across all three killzones for the first time (a plain baseline, the previous killzone's own extreme already broken and held — the general form of NY AM's live "Asia held" idea, since every killzone has a previous one — a 4H CHoCH alone, the cascade starting at Weekly, no bias timeframe against). Two real NY AM families pass development on the tight stop, median 1.2 to 1.5 hours, 96 to 97% within a day, thousands of trades a year, positive on every window read (not yet clearing this project's significance bar, same as every other candidate here). London: every spec that actually made money used the wide stop; nothing with the tight stop passed at all for London. NY PM: nothing real passed; the closest, a plain baseline with the narrow target, sat at a 90% lower bound of -0.002, a genuine near miss.
- **Batch 11 (126 specs).** `engine/candidates.js` `candidates-2026-09-27-c` adds `kz.soFarKind` and `kz.prevKind`: continuation or reversal, read for the trade's own direction (the existing `kz.soFarFits` called both of these simply "fits" and could not tell them apart). This is the trader's own example: a sweep of the previous killzone's liquidity that reverses back inside, read alone, mixed with the cascade, mixed with `bias.against`, and bounded to the killzone's first 45 minutes, against a continuation comparison, with a new stop built for it (`killzone-extreme`, the sweep's own extreme). Every reversal reading came back positive (NY AM's plain version: +0.161R on 297 trades over 4 years; adding "no bias against" pushes it to +0.646R on 18) but none has enough trades to clear the development sample minimum: real, not yet provable, needs the forward record rather than more backtesting. Continuation strengthened NY AM further (up to +0.081R average, n=21,923, 6/6 folds) using the same tight stops, and gave London one more, weaker confirmation (n=30,144, 4/6 folds) still on the wide stop.
- **Batch 12 (56 specs), the ICT AMD model and the Silver Bullet window.** Two ideas from real published trading concepts, neither tried before: `kz.prevKind == "reversal"` or `"continuation"` as an entry condition (ICT's Power of Three: a session's own manipulation, a reversal, sets up the next session's distribution, a continuation of that reversal's direction), and a band in the killzone's middle third (`kz.minutesIn` 45 to 105) instead of the whole window (ICT's Silver Bullet). Two real results: `b12-nyam-after-continuation-ble-z` (London itself broke a level and held, before NY AM's own trigger) reads mean +0.104R on 10,160 trades on the new-coins holdout, p 0.001 against a 0.003 bar — the first spec in twelve batches to clear this project's own significance bar on a real holdout read. The 2018-19 window came back weaker (+0.025R, p 0.362), so under "validated only when every read passes" this is not validated, but it is the strongest single read yet. Separately, London's Silver Bullet window cut its median hold time from about 50 hours to 24.8 hours and roughly doubled same-day resolution to 49%, while staying positive on every window read (dev +0.046R, new coins +0.038R, old years +0.088R), on the same wide stop and target that is the only thing that has ever made London money.
- **Batch 13 (28 specs), the retrace mechanic.** NY PM's own live candidate is a retrace (a limit order at half the break leg), the only family in this project built that way; batches 08 to 12 read every new condition on the trigger-close entry only. This batch read the newest conditions (after-continuation, after-reversal, Silver Bullet) on a retrace entry instead, for NY PM and London. None of the new conditions helped on a retrace; the original EMA-pullback family (15m EMA against, 1H EMA not against, NY PM's own live condition, batch 04) is what works, and on a retrace entry it resolves extremely fast: median 0.7 to 0.8 hours, 100% within a day, for both NY PM and London. NY PM's version reads mean +0.14R to +0.176R on the new-coins holdout, p 0.001 both — validated on that one window, same as batch 12's NY AM find, and the same honest caveat: the 2018-19 window came back weak (+0.049R and -0.008R, neither significant), so not validated by the full rule. London's version looked identical on speed but failed both holdout windows outright (new coins flat, 2018-19 clearly negative, -0.144R): a clean case of a read that only worked on the development window, correctly not carried further.
- **A repeated pattern worth naming.** Across batches 12 and 13, the two strongest new finds (NY AM's after-continuation, NY PM's retrace EMA-pullback) both read strongly significant on the new-coins holdout (ten coins from 2022 to 2026, never used by any prior study) and weak or flat on the 2018-19 window. This project's rule requires both to pass, and neither does, so neither is called validated. Read plainly: the 2018-19 crypto market was a different, much smaller and less algorithmically traded regime than 2022 to 2026; a real edge in today's market structure is not guaranteed to have existed in that one either, and the 2018-19 sample is also the smallest window read (482 to 4,101 settled trades against 2,432 to 40,206 on new coins), so some of the weakness there is noise, not necessarily a real absence. Neither excuse changes the verdict under this project's own rule. It does mean these are the most promising unvalidated reads in the whole search, not weak ones.
- **Correction: batch 13's NY PM "finding" was the already-live candidate.** `b13-nypm-ema-pullback-n`'s entry, stop and target turned out identical in every field to `b04-nypm-ema-pullback-f50-leg`, already live since batch 04; its numbers (dev +0.13R/3409, 2018-19 +0.05R/482, new coins +0.18R/2432) match the already-recorded evidence exactly. Nothing new was found for NY PM in batch 13. What is genuinely new: this project's formal significance test (`experiments.js new-coins` / `old-years`, the p-value gate) had not been run on this exact candidate before, and its hold time had never been measured; both are worth having (new coins p 0.001, a real number now on record; median 0.7 to 0.8 hours, 100% within a day, the fastest resolution found anywhere in this whole search), but the candidate itself is not new. Recorded here so this mistake is not repeated.
- **Batch 15 (4 specs, complete): NY AM's near miss, given its own honest holdout.** `b12-nyam-after-reversal-ble-l` (the sweep-and-reversal mirror of `after-continuation`) passed development in batch 12 on its own but was not one of that batch's two declared finalists, and a batch's holdout can only be read once for its own finalists. Read fresh here: new coins mean +0.072R, p 0.103, not significant; 2018-19 mean **-0.192R**, p 0.983, a real loss, not just a miss. Unlike `after-continuation` (positive on both remaining windows even where not significant), `after-reversal` actually loses on 2018-19. This confirms `after-continuation` was the right read to adopt for NY AM, not its reversal mirror.
- **Batch 16 (24 specs, complete): the FVG-mitigation entry, an honest negative.** The trader's own ICT reading: a genuine reversal or breakout candle often leaves a fair value gap behind, and the real entry is the retracement into that gap, not an arbitrary fraction of the leg (batch 13 read the fixed-fraction version). Built for real: `engine/order-blocks.js` `legFvg` (the gap the break leg itself left, bounded to the leg and known no later than the trigger's own close, never a slice of the bars array so a candle's strength is judged against its real history), `engine/candidates.js` `candidates-2026-09-28-d` (`triggerFvg` on every event), `engine/specs.js` `retraceToFvg` (a new entry rule alongside `retraceFraction` and `retestLevel`), each tested (`cockpit/tests/order-blocks.test.js`, `candidates.test.js`, `spec-levels.test.js`). Read alone and mixed with NY PM's own live EMA condition, symmetric across all three killzones: **nothing passed development.** The condition is rare (samples of 180 to 9,157 against 12,000 to 62,000 for the broader families elsewhere in this search) and the reads that do exist are not clearly better than their own placebo controls in the same batch. Read plainly: this specific idea, as built and tested, does not show a real edge over the mechanics already in use. The infrastructure is real, tested and available (`retraceToFvg: true` on any spec), should anyone want to try mixing it with a different condition later; nothing here is adopted.
- **Applied 2026-09-27, batch 12 and 14.** `research/frozen-candidates.json`'s live NY AM candidate now points at `b12-nyam-after-continuation-ble-z` (the mirror comparison family from batch 12, stop at the break-leg extreme, target unchanged), replacing `b07-nyam-asia-held-mixed-c-p4h-s`: the new-coins holdout went from flat (-0.00R, p 0.505) to mean +0.10R, p 0.001, the first spec in this whole research program to clear this project's own significance bar on a real holdout read (2018-19 came back weaker, +0.03R, p 0.362, so it is not fully validated by the strict rule, only the strongest read found). The live London candidate now points at `b14-london-h4-choch-silver-bullet` (the stacked family from batch 14: the live family's own 4H CHoCH condition plus the Silver Bullet middle-third window), replacing `b08-london-h4-choch-h1-pd-z`: development went from +0.078R to +0.101R, median hold time from about 56 hours to 36 (same-day resolution 27% to 39%), positive and better than the version it replaces on every window read, not validated by the strict rule either. Both changes are code (`research/frozen-candidates.json`, no engine change) and take effect the next time the watcher or the page reads the registry, no restart of the detector needed. `README.md`, `docs/trading-rules.md` if it names a candidate, the How it works page (`web/index.html`) and the Evidence page's own research-status paragraph (`web/progress-view.js`) are updated to match; `cockpit/e2e/backtest.spec.js` had a hardcoded old spec id and a brittle checkbox-value selector coupled to the old ids' shared "b0" prefix, both fixed (the candidate count is now read from the "provisional" evidence tag, not the spec id's own text).

Two latent bugs turned up while wiring the earlier forming-candidates work, both fixed with their own tests, neither yet visible to the trader:
- **`candidate-runner.js` `toSetup`'s row key did not include the coin.** It built its own `${specId}|${confirmedAt}|${dir}`, while the recorder's `observe()` (and the trade it eventually journals, `journalEntryFor`) uses `${specId}|${coin}|${confirmedAt}|${dir}` as `obs.id`. Two different coins confirming the same spec at the same instant produced identical backtest-row keys, and no backtest row's key ever matched the real journaled trade's key once confirmed, quietly defeating the "same key, same setup" dedupe `NexusFormingRows` and `candidate-rows.js` rely on to hide a forming or waiting preview the moment the real trade exists. `toSetup`'s key is now `obs.id` itself, so it can never drift from the id the recorder journals again. Caught by a one-per-coin test in `candidate-runner.test.js` whose own fixture had a stale hardcoded `id` on the same bug, fixed alongside it.
- **`watcher.js` `lockStatus` judged another watcher "running" from heartbeat freshness alone.** A hard kill (Task Manager, a crash, a power loss) skips the exit handler that would mark the heartbeat `alive: false`, so its last heartbeat still reads "alive" for up to `HEARTBEAT_MAX_MS` (two minutes) after the process is really gone, and every restart attempt in that window was refused with no way out except waiting. Hit live this session restarting the watcher for this very change. `lockStatus` now also confirms the recorded pid is a real process (`process.kill(pid, 0)`, ESRCH means gone), pid check injectable for the test. `cockpit/tests/watcher.test.js` adds the case.

## 15. Three live bugs, why a stop or target sits where it does, Open ranked, and the honest hold-time numbers (2026-09-28)

The trader reported: alerts with no sound, setups not updating in Enter now or Open without a manual reload, and asked for `systematic-debugging`. Root cause first, per the skill, before any fix:

- **The page never re-fetched the journal after its first load.** `journal-dialogs.js` `loadJournal()` was called exactly once, from `main.js`'s startup sequence (`await Promise.all([loadJournal(), loadTvDrawings(), loadApprovedSettings()])`), and nowhere else. Proved live: with the Open tab showing "No open trades," `fetch('/api/journal?open=1')` in the same browser tab returned 7 real open trades the server already had. `settleOpenTrades()` and `batchAutoJournal()` both only ever touch the already-cached `journalById`; neither re-fetches. Fixed with a 10 second poll next to the existing 2 second forming/candidate poll (`trades-view.js`, gated the same way on tab visibility), plus a new e2e test (`e2e/lists.spec.js`) that seeds a trade through the real API *after* the page has already loaded and asserts it shows with no reload.
- **The watcher's toast could report success while Windows showed nothing.** `toast()` resolves `ok` from PowerShell's exit code; `.Show()` on a toast with a permission problem (a lost notification permission on the borrowed AUMID, Focus Assist, or similar) still exits 0, so `ok` came back `true` and the beep fallback, which only runs `if (!ok)`, never fired. No sound, no banner, and the watcher's own log line looked identical to a working alert, so the two cases were not even distinguishable after the fact. Fixed with `playAlertSound()` (`tools/watcher.js`): a `[System.Media.SystemSounds]::Exclamation.Play()` call on every alert, through a path that never touches the notification system, so it cannot be silently dropped the same way. Not unit tested (it spawns a real subprocess, same boundary this project already draws around `toast()` itself); verified by hand.
- **The header showed two dots.** A dedicated "Alerts on/off" pill sat beside the scan's own live dot. Merged into one: the watcher's health now overrides the scan's own dot color (green whenever the watcher is alive, even with this tab's own scan idle; red only on a real problem, the watcher down or its own last scan failing), with the reason on hover. The scan's own text and title, which several e2e tests assert word for word ("Not running", "Stopped", the coins-scanned title), are untouched.

**Why a stop or target sits where it does, recorded and shown, not thrown away.** `specs.js` `evaluate()` already computed this for every qualified event (`plan.stopReference.rationale`, e.g. "the previous day low"; `plan.targetRationale`, e.g. "the nearest opposing structure beyond the entry: 0.5 Daily") but nothing outside the research layer ever read it: `candidate-runner.js`'s `observe()`/`toSetup()` kept only the bare `kind` string, and the trade panel showed that bare kind (`Stop: break-leg-extreme`) as a small meta chip, not a sentence. Carried through end to end: `observe()`/`toSetup()` now also carry `stopRationale`/`targetRationale`; `journal-rules.js` `buildAutoEntry` saves them in the snapshot; `journal-dialogs.js` `journalToRow` reads them back from the snapshot (not only from the live scan cache, which is empty for any trade older than the current session, a second small bug this also fixes for the pre-existing `stopMethod`/`targetMethod` chip); the trade panel shows them as "Why this stop" / "Why this target" under the prices (`#dWhy`). The killzone system's stop and target are a fixed rule, not a choice among references (the Nexus protected level, a flat 2.5R), so it gets a plain-language fallback there instead of the engine repeating one sentence on every setup it makes. Tested: `spec-levels.test.js` and `candidate-runner.test.js`.

**Open is ranked too.** The trader asked: with several trades open at once, how do you tell which one the track record favors? `classify()` (`trades-view.js`) now calls the same `NexusRanking.rankSetups` on `out.open` that Enter now already used, with the same `#` and Evidence columns (`ui-kit.js` `columnsFor("open")`). It cannot change a stop or a target, which are set before entry and never moved either way; it only says what the historical model thought of the trade at the moment it entered, using the same conditions Enter now ranks by (setup, killzone, coin, coin in killzone, 4H structure, 4H trend cleanliness, volatility, higher timeframe agreement).

**Every UI string promising a future automatic "nightly run" is fixed.** The automatic schedule was retired 2026-09-27 (section 13); several strings still said "the next nightly run judges the new ones" or "queued for tonight's test" (`progress-view.js`, `trades-view.js`), which would never happen on its own. Now say "the next research run, run by hand." The "How it works" loop diagram was worse: captioned "How the Cockpit learns, night after night" and drawn as a circle with no start, exactly the picture of an automatic loop that no longer exists. Redrawn as four steps that start with the trader ("1. You run a tool, by hand, whenever you choose") and a caption stating plainly that no step runs by itself.

**The honest hold-time numbers, measured fresh, not estimated.** The trader observed the live London trades felt like swing trades, not day trades, and asked what the system's actual capabilities are. Measured with `hold-time-study.js` on one-year Binance dumps of the current live candidates (7 coins, network allowing):

| | n | median | p75 | p90 | max | within 24h | within 72h | within 1wk |
|---|---|---|---|---|---|---|---|---|
| Killzone system (`killzone-system`, NY AM + NY PM) | 434 | 1.0h | 2.2h | 7.1h | 37.4h | 99% | 100% | 100% |
| London candidate (`b14-london-h4-choch-silver-bullet`) | 167 | 41.2h | 126.9h | 310.3h | 1191.4h | 41% | 65% | 81% |

The killzone system is genuinely a day-trading system: almost every trade resolves inside the day it was entered. The live London candidate is genuinely swing-trading in character: fewer than half resolve inside a day, and the tail runs to weeks. This is not a bug; it is the structural-target rule (the first realistic reference at least 1.5R away, never a fixed same-day distance) doing exactly what it was built to do, and it is a real part of why NY AM and NY PM, not London, are the validated four-year system: London's own backtest and forward evidence are real (section 14, batch 14) but the holding period was never previously stated as a number the trader could plan around. Roughly consistent with the coarser estimate in section 14 (batch 10-13 preamble, "median 56 hours" on the pre-application candidate and a different coin mix); this table is the current live candidate, freshly measured, and is now the number to use.

**The app stopped narrating its own history the same day.** "How it works" and the Evidence page's "Research status" paragraph both explained current rules by reciting when and why they changed (dates, batch numbers, why the nightly schedule kept failing) instead of just stating the rule. Rewritten to present tense, no dates: `web/index.html`, `web/progress-view.js`. That history stays here, in this file, where it belongs; the app itself only needs to say what is true now. Also fixed: the "In pictures" pullback diagram retitled to name NY AM and NY PM specifically instead of reading as the one universal pattern, and the Evidence column's width and a stray, contradictory `word-break` rule (`web/style.css`), which really did split a sample size across two lines.

