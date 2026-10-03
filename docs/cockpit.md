# The Nexus Cockpit

The Cockpit in one place: why it was reset to its foundations on 2026-09-28, the design it is being rebuilt on, every decision with its reasons, and the concept findings. The rules the trader follows are in [trading-rules.md](trading-rules.md).

Status: the journal of trades logged by hand, with each trade's chart and the Nexus indicator. No strategy and no setup detection run. Forward Testing, Backtesting and Evidence are empty until a strategy exists. The strategy system that ran until 2026-09-28 (the killzone system, the provisional candidates, the research batches, the ranking, the AI review) is described in this file as it was at the git tag `archive/strategies-2026-09-28`.

---

## 0. Foundation reset: design, decisions and concept findings (2026-09-28)

### 0.1 Why

Outside feedback said no result of the Cockpit could be trusted yet: nothing guaranteed honest timing (the Market Direction Table reads unfinished higher-timeframe candles with `lookahead_on`; swings are drawn at the high or low but confirmed later), there was no automated leak test, the entries had no real concepts to stand on, the rules kept changing on the same data they were judged on (the self-improving loop, 400+ research specs), and there was no random-entry baseline or a forward test running the same code as the backtest. The trader decided to remove every strategy and every setup detector and build the foundation first: a chart that feels like TradingView and a system that knows the trading concepts exactly, knows when it knew them, and has measured what each one does. Strategies come back later, built on proven parts.

### 0.2 Understanding summary

- **What:** a Cockpit that opens TradingView-like charts (Lightweight Charts, the trader's 7 favorite drawing tools, their defaults and 13 templates, weak magnet) over one market map of trading concepts: every timeframe at once, built from Kraken 1m candles, exact against TradingView, every item stamped with the moment it became known. Every concept is backtested alone, inside the Nexus context of the timeframes above it, and in planned combinations, and the findings are kept in a ledger.
- **Who:** the trader alone, locally on one PC.
- **Constraints:** Nexus is the authority where concepts overlap and the Pine file is the specification; new Pine inputs go at the end; R only; every concept has a TradingView parity test and a cut (leak) test in `npm test`.
- **Not now:** strategies, setup detection, setup alerts, ranking, AI review, automatic journaling, LuxAlgo order blocks, Binance data.

**Non-functional requirements (accepted):** a chart opens in under 1 second, timeframe or coin switches in under 0.3 seconds, live candles update on every tick, and all concepts for all 8 timeframes are precomputed. 15 coins, 8 timeframes, 1m history back to each listing (a few GB). Everything local; outside connections are Kraken (data) and TradingView through the MCP (tests only). A data gap is flagged, never filled. One owner, plain scripts with no build step, Lightweight Charts vendored in the project.

**Assumptions:** TradingView's `KRAKEN:` candles come from the same Kraken trades (the first candle parity test confirms it). The Nexus sessions, EMA channel, previous-period levels and table stay as they are and each gets a study.

### 0.3 Decision log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| D1 | The chart is built on TradingView Lightweight Charts | improve the hand-drawn chart; apply for Advanced Charts | TradingView's own engine for feel and speed; the hand-drawn feel is hard to match; the Advanced Charts licence is unlikely for a personal tool |
| D2 | Drawing tools: cursor, horizontal ray, path, rectangle, fib retracement, short and long position, with the trader's saved defaults and all 13 templates (Available Liquidity; path 4H and D; Demand Zone, Supply Zone, FVG 1min to M), an Apply template menu, weak magnet | TradingView factory defaults | read from the trader's TradingView through the MCP; it is how they trade. The position tool shows R and R:R, not money |
| D3 | The journal keeps only trades logged by hand, with their chart. The 18 auto entries are archived | remove the journal; keep as is | the records were all made by the removed strategies |
| D4 | Forward Testing, Backtesting and Evidence stay as empty pages ("no strategy yet") | build the plumbing now; hide the tabs | the trader's choice; the strategy contract, the bar-by-bar runner and the random baseline come with the first strategy |
| D5 | 15 Kraken coins; timeframes 1m, 5m, 15m, 1H, 4H, D, W, M | fewer | matches the trader's FVG templates |
| D6 | Kraken-only history back to each listing. Parity tests start at TradingView's first loaded candle; each concept has a fixed, documented warm-up | keep Binance for old ranges; live feed only | TradingView's `KRAKEN:` candles come from Kraken trades, so only Kraken can match exactly; some concepts depend on where history starts |
| D7 | Where concepts overlap, Nexus is the definition | one concept with presets per Pine file; keep duplicates | the trader's call: Nexus is the better definition |
| D8 | No order-block concept and no order-block drawing. The origin of a clear CHoCH (the last opposite candle before the move) is used only as a zone by the CHoCH retracement concept | LuxAlgo order blocks; Nexus-based order blocks | the trader's call |
| D9 | FVGs move into `nexus.pine`; `smc.pine` is deleted | keep an FVG-only `smc.pine` | one indicator, one reference |
| D10 | Every timeframe is built from the same Kraken 1m candles | fetch each timeframe separately | a higher-timeframe candle is exactly its lower candles, so every higher-timeframe event has an exact lower-timeframe moment ("nothing happens on a higher timeframe unless it happened on a lower one first") |
| D11 | Higher-timeframe FVGs: confirmed when the third candle closes (the only state that is an event), plus a faded forming preview while the third candle is open, never an event | confirmed only | LuxAlgo's higher-timeframe FVG reads the new candle's final high and low with `lookahead_on` on past bars, which is a leak; the preview keeps the "see it coming" view honest |
| D12 | Liquidity levels are the Nexus swings (and EQH / EQL as Nexus draws them) on every timeframe, with the states untaken, swept (a wick beyond, the same candle closes back inside) and taken (a close beyond) stored as facts. `liquidity.pine` is retired. The app makes no claim that a level is strong | LuxAlgo's 14-bar pivots with touch count and volume | the 4-year backtest (0.5.1): no definition holds or rejects better than random levels; LuxAlgo never beats Nexus |
| D13 | One market map at every moment; the chart, the table and future strategies read it | each view computes its own | the system does the top-down analysis on every timeframe at every moment, without switching timeframes |
| D14, D17 | The concept research program (0.6): every concept studied alone, inside the Nexus context above it, and in planned combinations; rules written before the run; distance-matched random baseline; 4 yearly windows and 2 coin groups; comparisons counted; unplanned findings are hypotheses only; a findings ledger | test only when needed | the trader wants the system to understand every concept, and results only mean something with fixed rules and a baseline |
| D15 | The CHoCH retracement concept on 1H and higher: after a clear CHoCH (the breaking leg left an FVG and no wick has come back into the origin area), the three zones are the leg's 0.5 (equilibrium), the FVG and the order block (the origin). Price reaching one is good, two is better, all three is best. Fib stays a drawing tool; the app computes the same levels internally | a separate order-block concept | the trader's own reading, checked on ETH 1H 2026-09-28: CHoCH at 2660.00, broken by the 13:00 Berlin candle (close 2668.07), FVGs 2658.46 to 2664.07 and 2668.61 to 2679.70, order block 2636.03 to 2653.32, leg 2635.57 to 2697.53 so 0.5 = 2666.55; the 16:00 candle closed at 2666.32 and its wick reached 2650.71 |
| D16 | RSI is a separate pane exactly like TradingView's built-in (14, SMA 14, regular and hidden divergence), with parity, map entries and a study | leave out | standard, cheap to verify |
| D18 | S/R channels move into `nexus.pine` with parity and a study; `sp-rs.pine` is retired | drop | a zone where price turned several times is a different idea from a single swing, worth measuring |
| D19 | FVG definition: the trader's (middle candle body at least 1.3 times the 20-candle average body, gap at least 0.1% of price). LuxAlgo's rule stays only as a measured variant | LuxAlgo auto threshold; any gap | 0.5.2: the trader's definition passes, LuxAlgo never beats it by the margin in all years and both coin groups |
| D20 | Pivot lengths stay as on the trader's chart: internal CHoCH / BOS 1, swing structure 10 | 2, 3, 5; 8, 14 | 0.5.3: no other length beats them |
| D21 | One JavaScript concept engine, precomputed on the server; the market map stored as events that each carry a drawn time and a known time | Python engine with JS drawing; compute in the browser | one engine and one truth for the chart, the tests, the studies and future strategies; honest timing lives in the data |
| D22 | The Kraken history lives outside OneDrive (`%LOCALAPPDATA%\nexus-cockpit\kraken-history.sqlite`, `market-map.sqlite`; `NEXUS_KRAKEN_DB`, `NEXUS_MAP_DB`) | inside `cockpit/data` | tens of millions of rows; OneDrive would sync a multi-GB database that can be rebuilt in an hour |
| D23 | The 1m history is kept in the map for the last 400 days only; 5m and up for the whole history | 1m for the whole history | the 1m event store would be the largest part of the map by far; studies on 1m use the history database directly |
| D24 | Drawings are positioned by the chart library's own time-axis slots (`timeToIndex`), never by an assumed index; the EMA and RSI lines only get points that have a candle | index = array position | found 2026-10-03: map lines started 3 candles early and every drawing sat 3 candles left of its candle; guarded by `e2e/chart.spec.js` and `tests/chart-swings.test.js` |
| D25 | Work is orchestrated by the `orchestrate` skill: the plan in 0.8 is the memory every agent reads first and updates last (2026-10-03: the trader works with Opus 5.5 only; the earlier split between two models is dropped) | plan only in chat | the trader's call (2026-10-03): best token use at high quality, and any agent can continue |
| D26 | The history keeps itself current while the server runs: the keeper tops coins up from Kraken's OHLC API and fills any larger gap from the trades API in slices | a manual fill command only | long fills cannot depend on one terminal session; the CLI stays for a first full fill |
| D27 | The Chart tab's Nexus table is computed like TradingView's table with "Live Table Updates" on: each timeframe's candles including the one still forming. The market map (history, research) stays closed candles only, stamped with the moment each value became known | the table read from the map (`/api/map/state`, closed candles only) | measured 2026-10-03: the map's table differed from TradingView on the 4H and 1H rows, only because TradingView reads the forming candle; with it, 63 of 63 cells equal on JTO, ATOM, CRV. The trader watches the table live, the honest history stays separate |
| D28 | The chart computes every Nexus drawing from the candles it shows with `engine/nexus-overlay.js` (the port proven equal to TradingView on the captures), with the forming candle like the indicator; the higher-timeframe candles it needs (1H, 4H, Daily, Weekly) load with the chart. The market map stays the honest history for research and replay | the chart drawing from the market map | 2026-10-03: the trader saw no Nexus drawings at all; the map is only as current as the history fill and its last build, and the chart had drawn previous levels from the period start instead of the candle tip. TradingView computes from its candles; so does the chart now |
| D29 | Follow the pines (the trader, 2026-10-03): S/R channels stay the port of `sp-rs.pine` (D18 changed) and liquidity stays the port of `liquidity.pine`, LuxAlgo's Liquidity Swings (D12 changed), both equal to TradingView and on the chart. The CHoCH retracement (D15) is a strategy, not a concept: it waits for the strategy work. FVG is the concept still to build | move S/R channels into nexus.pine, replace LuxAlgo with Nexus liquidity states, build the CHoCH retracement now | the trader: "we follow the pine", "choch retracement is just a strategy not a concept", "liquidity is also done" |

### 0.4 Design

**Layers.** (1) Candles: Kraken 1m in `cockpit/data/candles.sqlite`, the higher timeframes built from them and stored. (2) Concept engine: `cockpit/engine/concepts/`, pure JavaScript, one file per concept, candles in and events out, no network, storage or clock. (3) Market map: `cockpit/data/map.sqlite`, the events per coin and timeframe; a background builder extends it as candles arrive; the map at time t is every event whose known time is at most t. (4) Server: candles and map events for a range, the live Kraken price, the manual journal. (5) Page: the Lightweight Charts chart, the concept drawings as plugins, the drawing tools, the Nexus table as a view of the map, the RSI pane, the manual journal, the three empty strategy tabs. (6) Research: the studies in Node on the same engine and map, the findings ledger. Pine stays the specification: `nexus.pine` gains FVG, liquidity states and S/R channels; TradingView is read only for tests.

**Candles.** Kraken's published 1m OHLCVT archives are imported once per coin; the range from the last archive to today is rebuilt from Kraken's trades API; the live feed adds each closed 1m candle, and the forming candle is never stored as final. A minute without trades is covered but has no candle; a missing range is a flagged gap, never filled. Higher timeframes use UTC boundaries (days at 00:00, weeks from Monday, calendar months), confirmed by the first parity test. The rebuilt candles must equal Kraken's own candles on the overlap and TradingView's candles; any difference stops the build. The Binance cache stays until the three studies in 0.5 have been re-run on Kraken, then it and the Binance code are deleted.

**Engine and events.** Each concept is a step function that takes candles one at a time (like Pine), keeps its own state and returns events. Objects with a life (swing, CHoCH / BOS, FVG, liquidity level, EQH / EQL, session range, S/R channel, CHoCH retracement) have an id and events: born (when it became known), changed (swept, taken, mitigated, 0.5 reached, and so on) and ended; every event carries coin, timeframe, concept, id, drawn time, known time, prices and state. Continuous values (EMA channel, RSI) are one value per closed candle, known at its close. Forming values are computed live for display only, marked forming, never stored, never used by studies or alerts. Each concept runs on each timeframe's own candles; a 4H event appears on a 5m chart at the exact 5m candle of its known time. Each concept declares its warm-up; the builder saves concept state so it resumes after new candles or a restart; parity runs start at TradingView's first candle.

**Chart and drawing tools.** Lightweight Charts v5 vendored at a pinned version; the trader's TradingView theme copied through the MCP; coin and timeframe switchers; only the visible range plus a margin loaded, candles paged on scroll, the live price updating the forming candle. The favorites toolbar holds the 7 tools with their defaults, the Apply template menu, weak magnet snapping, select, move, drag points, delete, undo and redo, a small settings panel; drawings belong to a coin, not a timeframe, and are saved on the server. Nexus concepts are drawn from the map with toggles per concept and per higher timeframe; the Nexus table sits top right (the last candle, or the crosshair in replay); RSI has its own pane.

**Research and the ledger.** A shared harness in `cockpit/research/lib/` reads candles and map events, watches each object on 1m from its known time, builds matched random baselines (same timeframe, side, distance from price in ATR, size), splits by 4 yearly windows and 2 coin groups (BTC ETH SOL XRP DOGE LTC ADA ALGO against the rest) and counts comparisons. Each study (`cockpit/research/studies/<name>.js`) states the concept, the questions and the decision rules in its header; the rules are frozen before the first run and their fingerprint is stored with every result; changed rules mean a new study. Results go to `cockpit/research/findings/` (one JSON record per run, never edited) and a plain-English table in this section (0.5). Research never changes the app.

**Tests and errors.** In `npm test`: parity with TradingView per concept and timeframe (captures from several coins, every timeframe, stored as fixtures, re-captured when `nexus.pine` changes; same times, prices to the tick, labels); the cut test per concept (the map built with the future removed must be identical up to the cut at several random cuts); candle tests (Kraken overlap, higher timeframes, empty minutes against gaps); Playwright page tests (open under 1 second, switch under 0.3 seconds, every tool, template, magnet, undo, saving, toggles, table, RSI, journal). A data gap shows as a gap and in `/api/health`; Kraken unreachable keeps stored data with a "live data paused" marker; an engine error stops only that concept for that coin and timeframe with a visible warning; a concept failing parity or the cut test is marked "not verified"; a stale map catches up in the background with visible progress.

**Order of work.** The live checklist with dates and evidence is 0.8; this table is the design. Each phase ends with tests green and the trader's review.

| Phase | What | Done when |
|---|---|---|
| 0 Cleanup | git tag `archive/strategies-2026-09-28`, data backup, branch `foundation`, remove the strategy layer in stages, empty strategy tabs | the app runs, remaining tests pass, the file list approved |
| 1 Candles | Kraken archives, gap from trades, live feed, higher timeframes | equal to Kraken and TradingView; empty-minute rule and boundaries confirmed |
| 2 Engine and map | event model, map store and builder, cut-test harness, the existing Nexus concepts ported | parity with the captures and the cut test pass for every concept |
| 3 Chart | Lightweight Charts, theme, timeframes and coins, concept drawings, toggles, table, RSI pane | feels like TradingView; open under 1 s, switch under 0.3 s |
| 4 Drawing tools | the 7 tools, defaults, 13 templates, weak magnet, editing, undo, saving | each tool matches TradingView on the same candles |
| 5 New concepts | FVG (confirmed and forming, multi-timeframe), liquidity states, S/R channels, CHoCH retracement in `nexus.pine` and ported; RSI ported; `smc.pine`, `liquidity.pine`, `sp-rs.pine` retired | parity and cut tests pass for each |
| 6 Research base | harness and ledger; the three studies of 0.5 recorded and re-run on Kraken; Binance data deleted | verdicts recorded for both sources |
| 7 Concept studies | layer 1 per concept, layer 2 in the Nexus context, layer 3 planned combinations | every concept has a ledger entry |

**Risks.** The drawing tools are the largest piece of work (Lightweight Charts has none; position and fib are the hardest). Kraken's archive format and update schedule must be verified before phase 1. TradingView's 500-box limit on `nexus.pine` once FVGs and S/R channels are added needs per-concept caps. The map store size over 13 years of 1m on 8 timeframes is measured in phase 2, with low-timeframe events thinned if needed.

### 0.5 Concept findings (ledger, first entries)

All three studies below ran on Binance 5m candles (2022-08-12 to 2026-09-20, 15 coins; higher timeframes built from 5m, UTC) because the Kraken rebuild does not exist yet. They are re-run on Kraken in phase 6. Each level or zone was watched on 5m from the close of the candle that confirmed it. Rules were written into each script before its first run.

**0.5.1 Liquidity levels.** Question: which definition of a liquidity level carries information beyond a random price level? Level sets on 5m, 15m, 1H, 4H and D: N Nexus swings (pivot 10), L LuxAlgo pivots (14), F Nexus internal 3-bar fractals, E Nexus EQH / EQL (3-bar legs within 0.1 ATR(200)). Each level was paired with a random candle extreme of the same timeframe, side and confirmation delay, not exceeded until its known time, and in the same distance bucket from price (in ATR). Reach: price trades through within 50 candles of the level's timeframe. Rejection: after the first touch, 0.5 ATR back away before 0.5 ATR beyond. Rules: R1 a set behaves like liquidity if it holds (is reached less) or rejects more than random by at least 2 points in all 4 years; R2 Nexus unless LuxAlgo beats it by 2 points in all years; R3 F and E only if they pass R1; R4 "swept" is meaningful only if it separates reversal from continuation 3 points better than on random levels in all years. About 4 million levels.

| TF | N holds | N rejects (every year) | L rejects | F rejects | E rejects |
|---|---|---|---|---|---|
| 5m | +1.4 | -2.3 | -2.1 | -0.2 | -2.6 |
| 15m | -0.7 | -3.5 | -3.3 | -0.3 | -3.2 |
| 1H | 0.0 | -5.4 | -6.1 | -1.4 | -5.9 |
| 4H | +1.1 | -6.9 | -6.6 | -2.0 | -7.0 |
| D | +1.7 | -6.0 (mixed) | -8.2 | -2.1 | small sample |

Verdicts: R1 no set holds or rejects better than random; R2 Nexus stays (LuxAlgo within about 1 point everywhere); R3 fractals behave exactly like random levels, EQH / EQL stay a Nexus drawing only; R4 swept is recorded as a fact, not a signal. An earlier 3-month check that suggested "4H swings hold more" came from not matching the distance to price and disappears when it is matched. **Hypothesis (not planned, not a rule):** Nexus swing levels, once touched, continue through 2 to 7 points more often than random levels, every year, 5m to 4H, growing with the timeframe; it fits "liquidity gets taken". To be tested again on Kraken with the rule written first.

**0.5.2 FVG definition.** T the trader's (strong middle candle, gap at least 0.1% of price), X LuxAlgo (auto threshold, a cumulative average of candle % moves times 2), P any three-candle gap. Known at the close of the third candle. Continuation: 1 ATR with the gap before 1 ATR against, against random candles of the same timeframe and direction. Rejection: on the first return into the gap (within 50 candles), 0.5 ATR away in its direction before 0.5 ATR beyond the far edge, against random zones of the same width, side and distance. Rules: F1 a definition carries information if it beats its baseline by 2 points in all 4 years; F2 T is kept unless X or P beats it by 2 points on rejection at 1H and higher in all years and both coin groups. About 2.8 million gaps.

| Rejection minus random, all timeframes | y1 | y2 | y3 | y4 | F1 |
|---|---|---|---|---|---|
| T (trader) | +3.4 | +2.8 | +3.4 | +2.1 | passes |
| X (LuxAlgo) | +4.0 | +3.0 | +3.8 | +2.7 | passes |
| P (any gap) | +3.2 | +2.5 | +3.1 | +1.9 | fails |

Verdicts: FVGs are real but mild (price turns away from a gap about 2 to 4 points more often than from a random zone, for example 65% against 62%, every year); F2 keeps the trader's definition (X minus T at 1H and higher: group A -1.1 +2.1 -0.6 +1.4, group B -1.3 -0.5 +0.8 -1.4). FVGs alone do not make price continue in their direction (about 0 on every timeframe).

**0.5.3 Pivot lengths.** Internal CHoCH / BOS length 1 against 2, 3 and 5 (event: a confirmed break), swing structure length 10 against 8 and 14 (event: a change of the swing bias). Continuation as in 0.5.2, against random candles of the same timeframe and direction. Rules: P1 keep internal 1 and P2 keep swing 10 unless another length beats them by 2 points in all years and both coin groups. About 2 million events. Verdicts: keep 1 and 10 (no length beats them; differences within about 1 point). **Finding:** a CHoCH or BOS alone gives no follow-through from 5m to 4H at any length (-1 to 0 points against random): the break describes structure, it is not a direction signal. **Hypothesis (not planned, not a rule):** a change of the swing bias carries more direction the higher the timeframe (length 10, per year: 1H +0.7 +2.7 +1.1 +1.5; 4H +1.4 +1.9 +8.1 +8.4; D -2.2 +3.8 +9.9 +4.8 on about 100 events a year). First candidate for the layer 2 studies.

### 0.6 The concept research program

Every concept gets a study: Nexus swings, internal structure, EMA channel, sessions and killzones, previous-period levels, EQH / EQL, FVG (confirmed and forming), liquidity states, S/R channels, the CHoCH retracement, RSI and its divergences. Layer 1: each concept alone, per timeframe. Layer 2: each concept split by a fixed Nexus context from the timeframes above (swing bias, internal state, EMA state, session). Layer 3: planned combinations only, starting with the CHoCH retracement (0.5, FVG, order block; one, two or three together). Studies describe what a concept does; its rule always comes from the Pine file or the trader. Nothing in research changes the app.

### 0.7 Phase 0 log (2026-09-28)

Done on the branch `foundation`, after the git tag `archive/strategies-2026-09-28` (submodule and parent) and a copy of `cockpit/data` in `cockpit/data/backups/2026-09-28-foundation-reset/` (with the Pine files that were never in git).

- Removed: the strategy engine (detector, killzone groups and comparison, candidates, specs, settlement, candidate runner, conditions, ranking, evidence, forming, journal rules, trade story, trade context, after exit, AI review, post review), the strategy tools (backtest, evolve, shadow, watcher, nightly, review, test-change, the studies, the audits, the TradingView auto drawing, the AI tools), all of the old `cockpit/research/` (the new one holds `findings/` only), the server's AI review, What if and every strategy endpoint, and the tests of all of these.
- Kept: `market.js`, `nexus-overlay.js`, `trade-state.js`, `canonical.js`, `stats.js`, `prop-math.js`, the TradingView tools, the candle store and the parity captures. `order-blocks.js` and `rsi-divergence.js` stay in the engine, unused, until the FVG and RSI concepts replace them in phase 5.
- New: `engine/journal.js` (the entry moment, the trade, settling and the exit kind of a hand-logged trade, the part of the old journal rules a journal still needs) and an interim page: `web/journal-view.js`, `web/killzones.js` and a new `main.js` and `index.html`, with the same header, cards, tables, trade panel, chart and dialogs as before, compared side by side in a browser. `web/url-state.js` was removed too (it described the old lists); `main.js` keeps the address bar state itself.
- The journal accepts `source: "manual"` only. The server no longer has `/api/journal/annotate`, `/api/journal/restore`, the dismissed list or `?open=1`.
- Browser tests: the old suite (about 176 tests, built around starting the scan and the detected ALGO setup) was replaced by 26 tests of the journal page (`e2e/journal.spec.js`, `panel.spec.js`, `page.spec.js`): the lists, adding, editing, closing by hand and at a level, deleting, filters, export, the trade panel and its chart timeframes, the address bar, TradingView, the keyboard, axe at 320, 768 and 1440 px and no sideways scrolling. The chart's own behavior (axes, zoom, hover) gets its full suite in phase 3 with Lightweight Charts. On narrow screens the four main tabs now wrap onto a second row (`style.css`, last rule).

### 0.8 Plan and status (the memory of the project: read first, update last)

Legend: `[x]` done with date and evidence, `[~]` in progress, `[ ]` left. Who does what and how: the `orchestrate` skill (`.agents/skills/orchestrate/SKILL.md`). Update this section when you finish an item, not at the end of the day. A phase is done only when its "done when" in 0.4 holds and every item below is `[x]`.

**Handoff (rewrite at the end of every session)**
- Updated: 2026-10-03 evening (Opus 5.5). Since the afternoon: the trader's fourth and fifth reviews done (timeframe switch keeps the view, right-click quick actions, fullscreen, tooltips, magnet before the click and 30 px reach, labels kept apart, KZ plain text, coin picker, indicator registry with settings, delete and the Indicators menu, position tool, drawing settings dialog, lock, hide, shortcuts, copy-paste, Save as default, replay with a scissors cut, countdown under the price, thin device-pixel lines, centred toolbar icons, roomier table); Liquidity Swings and SRchannel parity; Nexus parity on 1m to M; switches swap candles and drawings in one frame (coin 0.08 to 0.35 s, timeframe 0.05 to 0.28 s); drawings correct on every timeframe (a library quirk collapsed fractional slots to 0). Suites: unit 165, server 96, e2e 55, lint clean.
- Running in the background: `python cockpit/tools/kraken_history.py fill ETH,BTC,LINK,DOT,ADA,DOGE` (log `fill4.log` in the session temp folder; resumable: rerun the same command if it stopped at the 2-hour limit). JTO, BNB, JUP, CRV, ATOM, ALGO, SOL, LTC, XRP are complete; ETH was at 2026-08-20. The server's keeper fills the rest by itself whenever `npm run dev` runs. After the fill: `python cockpit/tools/kraken_history.py agg`, `npm run map`, `check-live`, the BTC candle check.
- The bug the trader reported on 2026-10-03 (swings on the wrong candles) is fixed and guarded (D24). Nothing else is known broken.
- **Next step:** after the fill, the phase 1 and 2 items that wait on it (check-live, BTC candles, map size). Then phase 5 (FVG, liquidity states, S/R channels and the CHoCH retracement in nexus.pine, RSI divergences), which needs design decisions written into the decision log first. RSI value parity needs the RSI study on the trader's TradingView chart: ask the trader. Restore the trader's TradingView chart to `KRAKEN:SOLUSD` 15m after every comparison (it is restored).

**Phase 0, Cleanup: done 2026-09-28** (`163d39e`)
- [x] Tag `archive/strategies-2026-09-28`, data backup, branch `foundation`; strategy layer removed; interim Journal page; docs and memory rewritten. Tests then: unit 95, server 78, e2e 26.

**Phase 1, Candles (Kraken only)**
- [x] 2026-09-28 Archive format probed: 5 parts of about 2 GB, HTTP range reads work, Kraken's file server needs a browser user agent (`kraken_history.py` `RemoteParts`).
- [x] 2026-09-28 1m candles of all 15 coins imported from the archive to 2026-06-30 (BTC back to 2013-10, LTC 2013-10, ETH 2015-08, XRP 2017-05, ADA 2018-09, ATOM 2019-04, LINK 2019-09, DOGE 2019-12, ALGO 2020-01, DOT 2020-08, CRV 2020-09, SOL 2021-06, JTO 2023-12, JUP 2024-01, BNB 2025-04).
- [x] 2026-09-28 Higher timeframes built from 1m (5m to 1M, UTC days, Monday weeks, calendar months) and compared with Kraken's own 5m, 15m, 1h, 4h and 1d files over the whole archive: 15 coins x 5 timeframes, 0 differences (`kraken_history.py check-archive`: PASS).
- [x] 2026-09-28 Trades-API fill with the trade-id fix (a page repeats the last trade of the page before; found when the live check showed small volume differences), purge command, tests (`tests/test_kraken_history.py`, 11).
- [x] 2026-10-03 Keeper: tops up from the OHLC API and fills any gap from the trades API in slices, by itself while the server runs (D26, tested: 6 hours, 360 minutes, none missing or doubled).
- [x] 2026-10-03 The candle store serves ranges Kraken's API no longer has from the local history (exact, not "approx"); weekly and monthly candles from `/api/candles?tf=1w|1M`; Binance is no longer used by the app.
- [~] Fill the gap 2026-07-01 to now for the 11 coins that are not complete (see Handoff).
- [ ] `check-live` PASS for every coin (our candles equal Kraken's OHLC API on its last 720 per timeframe) after the fill. The first attempt on JTO failed with small volume differences before the trade-id fix; re-run after the fill.
- [x] 2026-10-03 Candles equal TradingView's `KRAKEN:` candles (MCP `data_get_ohlcv`), JTO, to the last digit on open, high, low, close and volume: 1m (7 sampled), 4H (3), Daily (2), Weekly (2), Monthly (2). TradingView draws no candle for a minute without trades and neither do we. Boundaries equal: 4H at 00, 04, 08 UTC; days at 00:00 UTC; weeks Monday 00:00 UTC; months the 1st 00:00 UTC. Repeat on BTC once its fill is done (item below).
- [x] 2026-10-03 Database sizes (outside OneDrive, D22): history `kraken-history.sqlite` 3.1 GB, map `market-map.sqlite` 2.5 GB, with 11 coins still filling from 2026-07-01.
- [ ] After the fill: repeat the candle check on BTC (1m, 4H, Daily, Weekly, Monthly) and `check-live` for every coin.

**Phase 2, Engine and map**
- [x] 2026-09-28 `engine/concepts.js`: events with drawn time and known time for swing, internal (CHoCH, BOS), equal highs and lows, sessions (ended ranges and taken highs and lows), previous-period levels; series for the EMA channel and RSI. Pure, no clock.
- [x] 2026-09-28 Tests `tests/concepts-map.test.js` (26): parity with the overlay (which equals TradingView), the cut test at three cuts per capture, the warm-up test, the map at a moment.
- [x] 2026-09-28 `tools/build-map.js` (continues from where it stopped; equals a full rebuild: `tests/build-map.test.js`), `server/market_map.py` with `GET /api/map` (only what was known by `at`) and `/api/map/state` (the Nexus table), a refresher while the server runs (`tests/test_market_map.py`).
- [x] 2026-10-03 The chart's swing labels equal TradingView's labels, candle and price, on all 8 captures (`tests/chart-swings.test.js`); the swing drawing logic is `concepts.js drawnSwings`.
- [ ] Event-level parity for the previous-period levels, the internal breaks' kept list, and equal highs and lows against fresh TradingView captures on Kraken-history candles (end to end: history, map, then compare with `tv-capture.js`), for BTC and ETH on 5m, 15m, 1H, 4H.
- [ ] RSI parity: our RSI(14) equals TradingView's RSI values (`data_get_study_values`) on 3 coins and 3 timeframes; the divergence part waits for phase 5.
- [x] 2026-10-03 The Chart tab's Nexus table equals TradingView's table (`data_get_pine_tables`): 21 of 21 cells on JTO, ATOM and CRV (63 of 63), read in a real browser at the same minute. The cause of the earlier differences: TradingView's table reads the forming candle ("Live Table Updates" on), the map only closed candles; the table now computes like TradingView (D27). The candle store now serves every candle the local history covers without asking Kraken (it hit Kraken's rate limit before; `test_candles_the_history_covers_are_served_without_asking_kraken` fails without the fix).
- [ ] Map size measured; 1m thinning decision (D23) confirmed or changed.
- [~] First full map build done 2026-10-03 for the history as filled then; it grows as the fill completes (`npm run map`).

**Phase 3, Chart (Lightweight Charts)**
- [x] 2026-10-03 Lightweight Charts 5.2.1 vendored (`web/vendor`, Apache-2.0), the trader's TradingView theme read through the MCP, 15 coins, 8 timeframes (1m to M), live candles from the Kraken socket, older candles load as you scroll back, layers (swings, CHoCH and BOS, EMA with its fill, sessions, levels, EQH and EQL, table, RSI pane) with toggles remembered, the Nexus table, the trade panel of the Journal on the same chart (`web/nexus-chart.js`, `chart-view.js`).
- [x] 2026-10-03 Drawings sit on their candles: offset 0.00 px at 5m, 15m, 1H, 4H; regression guards `e2e/chart.spec.js` "drawings sit on their candles" (fails without the fix) and `tests/chart-swings.test.js`.
- [x] 2026-10-03 Higher-timeframe context drawn the way the indicator does it (D28: the overlay engine on the chart's candles with 1H, 4H, Daily, Weekly; previous levels from the candle tip, sessions, the live leg), equal to TradingView on every timeframe capture.
- [x] 2026-10-03 Speed measured on the real server and real history with `node cockpit/tools/chart-speed.js` (Edge, JTO, 5 rounds): open 130 ms warm (first cold open 880 ms), timeframe switch 50 to 75 ms on all 8 timeframes (worst 119 ms), coin switch 13 to 17 ms. Targets (open under 1 s, switch under 0.3 s) hold. Not measured: BTC with its 12 years on 1m/5m (waits for the fill).
- [x] 2026-10-03 Side by side with TradingView (screenshots 2026-10-03): legend, price scale with last price and countdown, Berlin time axis, crosshair, candle colors, volume; the differences found were fixed (see the trader's experience items).
- [x] 2026-10-03 Fresh TradingView captures JTO 5m, 15m, 1H, 4H and ATOM 5m, 15m, 1H, 4H against the overlay engine (`tv-parity.js`): swings, lower-timeframe overlay, CHoCH and BOS, sessions (lines and boxes), previous levels, EQH and EQL, EMA 14 and 8 equal on 31 of 32 comparisons. The 32nd (JTO 15m, one extra 1H swing) had a root cause: on a thin market TradingView skips a 1H event when no chart candle closes while its hour is the newest closed one (`hourSeen`, nexus-overlay.js); fixed, fixtures JTOUSD-5, JTOUSD-15, ATOMUSD-60 added. The same fixtures showed a session event stamped known too early (look-ahead on thin markets); fixed (known when the next candle closes). Unit 146 of 146.
- [ ] **The trader's TradingView experience, exactly** (the trader, 2026-10-03, two messages). Compare each with TradingView through the MCP and screenshots of both, list every difference, fix, test:
  - [x] 2026-10-03 Opening and navigating: the newest candle at the right with a 10-candle margin, the view kept across timeframe switches, older candles load ahead of the left edge, the chart stops at the oldest candle; wheel, drag and double-click are the library's, as on TradingView.
  - [x] 2026-10-03 Legend like TradingView: symbol, timeframe, exchange, OHLC and change under the crosshair, rows for Nexus, Volume, RSI with eye (hidden rows grey) and Nexus settings (e2e).
  - [x] 2026-10-03 Nexus drawn from the chart's candles by the overlay engine (D28) with TradingView's styles from the captures; previous levels from the candle tip. Labels sized 8 and 10 px and kept apart.
  - [x] 2026-10-03 Every timeframe against TradingView captures: 1m (BTC), 5m, 15m, 1H, 4H, Daily (BTC, JTO), Weekly (ATOM) in `tests/nexus-overlay.test.js`, swings, overlay, CHoCH and BOS, sessions, levels, EQH and EQL, EMAs equal. Monthly (BTC, 157 candles) compared on 2026-10-03 with `tv-parity.js`: equal (few objects after the warm-up, so no fixture).
  - [x] 2026-10-03 The trader's other indicators on the chart, each a legend row with its eye: Volume (the trader's settings); Liquidity Swings [LuxAlgo] ported bar by bar (`engine/liquidity-swings.js`), zones, levels and volume labels equal TradingView on JTO 15m, ATOM 1H, LINK 5m (`tests/liquidity-swings.test.js`); SRchannel ported (`engine/sr-channels.js`), hidden by default like on TradingView.
  - [x] 2026-10-03 SRchannel parity: the same channels and colors as TradingView on JTO 15m, ATOM 1H, LINK 5m (`tests/sr-channels.test.js`). Open: on LINK 5m the order of one channel differs (first here, last on TradingView); it changes nothing on screen, cause not found yet.
  - [x] 2026-10-03 Drawing toolbar as a left column, weak magnet before and during drawing, settings dialog per tool (see Phase 4).
  - [x] 2026-10-03 The chart fills the window in the Chart tab (full width, down to the bottom, no footer).
  - [x] 2026-10-03 Clicks and hovers: right click ends a tool or opens the quick actions, tooltips next to their button, legend buttons on hover in their own strip, double click opens settings.
  - [x] 2026-10-03 Right click ends the active tool and goes back to the cursor; a path of two points or more is kept (e2e, fails without the fix).
  - [x] 2026-10-03 A refresh never loses a drawing: the waiting save is sent when the page closes; a coin whose drawings failed to load is never saved over (e2e reloads straight after drawing). Root cause of the trader's loss: a path could not be ended, so it was never saved.
  - [x] 2026-10-03 Coin picker like TradingView's symbol search (filter, arrows, Enter, Escape; e2e).
  - [x] 2026-10-03 The floating bar of a drawing like TradingView's: template (with Save as default), colors, width, style, text, settings, lock, hide, delete.
  - [x] 2026-10-03 The table styled from nexus.pine (background, borders, small text, orange neutral diamond, KZ plain text); the RSI pane like rsi.pine.
  - [x] 2026-10-03 Every pine on the chart: nexus.pine (overlay and table, parity on 1m to M), liquidity.pine (parity on 3 captures), sp-rs.pine (parity on 3 captures), rsi.pine (the pane; value parity open, see Phase 2); smc.pine deleted.
  - [x] 2026-10-03 A timeframe switch keeps the right-edge moment and the candle spacing; from the live edge it stays live (e2e, fails without the fix).
  - [x] 2026-10-03 Right-click quick actions: reset chart view (Alt+R), remove drawings, hide or show all indicators, fullscreen; the fit and reset buttons left the bar (e2e).
  - [x] 2026-10-03 Tooltips sit next to their tool (the buttons were not positioned).
  - [x] 2026-10-03 The magnet snaps before the first click: dot and dashed price line, the draft follows (e2e, fails without the fix).
  - [x] 2026-10-03 Labels placed last and moved right of any label they would cover; labels 8 and 10 px; the table smaller.
  - [x] 2026-10-03 KZ plain text (the cell had taken the app's killzone card style through a class name clash).
  - [x] 2026-10-03 Coin switch: measured 13 requests each waiting on Kraken; one shared candle client (web/candle-client.js), closed candles at once from the local history, live candle from the socket. JTO 0.5 s to 0.12 s; coins whose history is not filled yet still wait on Kraken until the fill ends.
  - [x] 2026-10-03 The chart back to the page width under the top bar; a fullscreen button.
  - [x] 2026-10-03 Smaller timeframe buttons and coin picker; the Indicators menu lists every indicator with a check, a click adds or removes it.
  - [x] 2026-10-03 Indicator registry (web/indicators.js): every indicator adjustable in a settings dialog (live, Cancel, Defaults), legend rows with show or hide, settings and remove on hover, double click opens settings (e2e).
  - [x] 2026-10-03 Drawing tools against the trader's TradingView tools (read through the MCP, a test holds the defaults); settings dialog (Style, Coordinates in Berlin time, Visibility per timeframe), lock, hide and show hidden, Alt+J / Alt+F / Alt+Shift+R, copy and paste, double click opens settings (e2e).
  - [x] 2026-10-03 Position tool like TradingView's (properties read through the MCP): 1.5 R:R by default, zones rgba 0.22, the trade filled along price until stop or target, stats in R on hover or selection (e2e checks 1.5).
- [ ] Replay mode: step through bars with the map at that moment (what each concept knew then).
- [ ] The three empty strategy tabs stay empty (D4); nothing to do unless the trader asks.

**Phase 4, Drawing tools**
- [x] 2026-10-03 The 7 favorites (cursor, horizontal ray, path, rectangle, fib retracement, long and short position) with the trader's saved defaults and the 13 templates, weak magnet, select and move, drag a point, delete, undo and redo, saved on the server per coin (`web/draw-tools.js`, `/api/drawings`; 8 browser tests).
- [x] 2026-10-03 Each tool compared with TradingView on the same candles: placement, handles, labels (fib levels and prices, the position tool's percent and R:R), line styles. List and close the differences.
- [x] 2026-10-03 The settings panel of each tool as complete as the trader uses it (line style, width, extend left and right, text size and alignment, the position tool's risk fields in R only).
- [x] 2026-10-03 TradingView's shortcuts for the tools (Alt+H and the like), copy and paste of a drawing, lock and hide.
- [x] 2026-10-03 Save as default and Reset default per tool in the template menu (e2e); the TradingView defaults stay underneath.

**Phase 5, New concepts** (Pine first, then the port, each with parity and cut tests)
- [ ] FVG in `nexus.pine` (the trader's definition D19; confirmed, forming, per timeframe from 1min to M, drawn in the trader's FVG template style) and its port. `smc.pine` deleted 2026-10-03 on the trader's request (FVG, fib and order blocks to be designed better).
- [x] 2026-10-03 Liquidity: the port of `liquidity.pine` (Liquidity Swings [LuxAlgo]) on the chart, equal to TradingView (D29 replaces D12's plan).
- [x] 2026-10-03 S/R channels: the port of `sp-rs.pine` on the chart, equal to TradingView (D29 replaces D18's plan).
- [ ] The CHoCH retracement (D15) moves to the strategy work (D29): not a concept.
- [ ] RSI pane exactly like TradingView's built-in, with regular and hidden divergences (D16).

**Phase 6, Research base**
- [ ] Study harness (`cockpit/research/lib/`) and the findings ledger; rules fingerprinted before a run.
- [ ] Re-run the three studies of 0.5 on the Kraken history; record both sources; then delete `cockpit/data/cache` (Binance).

**Phase 7, Concept studies** (layer 1 alone, layer 2 inside the context above, layer 3 planned combinations, 0.6)
- [ ] Layer 1 for every concept. [ ] Layer 2, first the swing-bias hypothesis of 0.5.3. [ ] Layer 3, first the CHoCH retracement.

**Process**
- [x] 2026-10-03 `orchestrate` skill (D25) and this plan.
- [ ] Commit phases 1 to 4 (submodule first, then the pointer in the parent) once the Handoff steps are done.
