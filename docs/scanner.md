# The Nexus scanner

Everything about the scanner in one place: what it detects, how the engine, the app and the journal work, how the detection improves from real trades, what the research found, and the detection changelog. The rules the trader follows are in [trading-rules.md](trading-rules.md).

Status: engine `2026-09-20-a`. **No style has a proven edge after fees.** The scanner is a filter and a journal, not a promise of profit.

## Contents

1. What the scanner detects
2. How it works: engine, app and journal
3. The self-improving loop
4. Backtests and edge research
5. Design log and open items
6. Detection changelog

---

## 1. What the scanner detects

![Scanner detection flow](diagrams/scanner-detection-flow.png)

The scanner watches the trader's 15 Kraken USD pairs (BTC, ETH, SOL, XRP, DOGE, LTC, ADA, ALGO, BNB, DOT, JUP, ATOM, CRV, LINK, JTO) every 45 seconds. It uses closed candles only, so a setup never repaints. There are no order blocks and no FVGs in the default detection (the trader does not want them in the app).

**Killzones.** London, NY AM and NY PM. Each is compared with the previous one: Asia for London, London for NY AM, NY AM for NY PM. NY Lunch is ignored.

**Style 1, sweep.** The killzone trades beyond the previous killzone's low (long) or high (short). A 5m or 15m CHoCH in the trade direction then closes inside the same killzone, back inside the previous killzone's range. Both timeframes are watched, the first one wins, and there is one trade per killzone per direction.
- Gate: the 1H swing agrees with the trade and neither the 15m nor the 5m EMA is against it. 1H internal, Daily and 4H never block.
- Entry at the confirmation candle close. Stop just beyond the sweep extreme. Target 1.5R (option `targetMode: "level"` uses the nearest previous killzone extreme or previous Daily or 4H level at 1.5R or more).
- Skipped when the round-trip fee would cost more than 0.15R.
- Grade: A+ when the 4H swing is not with the trade, otherwise A. That split was the only one that held in both halves of the backtest. It is a lead, not proof.

**Style 2, broken level retest (continuation).** The killzone breaks the previous killzone's high or low and a candle closes beyond it. Price comes back to the broken level (within 0.05 percent) and holds. Then a 5m or 15m CHoCH or BOS in the break direction closes inside the killzone.
- Gate: the 15m EMA at the killzone start agrees and the 1H swing agrees.
- Stop just beyond the retest wick, target 1.5R, same fee cap. Zone kind `"level"`.
- Grade: A+ when the Daily, 4H and 1H swing all agree, otherwise A.

Two more styles are built but not scanned because they lost more: **break and continue** (a pullback, then a CHoCH or BOS) and **breakout** (first 15m close beyond the level with the 15m internal structure agreeing).

**Priority.** When two styles fire in the same killzone, coin and direction, the style listed first wins: sweep, then level retest, then break and continue, then breakout.

Confluence facts (structure, EMA, reward, previous levels) are saved in every setup for the journal review but do not set the grade, because points did not predict outcomes. More points were worse.

**Risk.** A+ risks up to 1 percent, A below 1 percent, and the day never exceeds 1 percent (50 dollars on the 5,000 dollar evaluation). The fee assumption is 0.05 percent per side, the Kraken perpetual futures taker rate (September 2026; maker is 0.02 percent, spot is 0.80 percent taker so spot is not viable). The real fee the trader pays is still to be confirmed.

---

## 2. How it works: engine, app and journal

### Layers

1. **Data.** Candles for 1m, 5m, 15m, 1H, 4H, Daily and Weekly from Kraken (live) or Binance (backtest, cached in `scanner/.cache/`), in one shape.
2. **Market map.** Tested blocks in `engine.js`, `killzones.js` and `zones.js` compute, per timeframe: killzones and how each opened against the previous one, swing and internal structure (CHoCH and BOS), EMA states and levels (PDH, PDL, P4H, P4L). The blocks are checked against the real Nexus indicator on TradingView.
3. **Styles.** Short configs in `setups.js`: the confirmation, the stop rule, the target rule. No chart logic inside.
4. **Setup engine.** `setups.js` (`prepare`, `scan`, `snapshotNow`) checks every style on each closed candle, builds entry, stop and target, and saves a snapshot of the facts it used. The live scan, backtest, tests and journal all use the same engine. `live.js` loads Kraken candles and builds the three-killzone board.

Guards: unit tests on hand-drawn candles for each block, the TradingView parity test (21 of 21 readings match the Nexus table), and a no-repainting test (running the engine on data up to a candle, then with later data added, must give identical setups). A random-entry control must stay near 0R.

### The app

Run `python scanner/server.py 8000` and open `http://localhost:8000`. No build step. The UI is plain scripts: `index.html`, `style.css`, `ui-core.js`, `chart.js`, `live-feed.js`, `journal-ui.js`, `live-ui.js`, `backtest-ui.js`, `app.js`. `server.py` serves the files, proxies Kraken, stores the journal at `/api/journal` and bridges to TradingView.

Top to bottom: account and risk settings (with Risk today), the Start and Stop row with live status, three killzone cards (a clock only), then two tabs sharing one keyed table:

- **Live** shows only what the trader could take right now: a running setup, inside its 60 minute window, not yet at its stop or take profit, with at least 1.5R. It also shows the trader's own running (manual) trades.
- **Journaled** shows closed entries and auto-saved setups that can no longer be entered, with search, outcome and coin filters, totals, export, edit and delete.

Clicking a row opens a right-hand panel: entry, stop and take profit with copy buttons, an adjustable chart (drag the axes, pan, wheel and pinch zoom, double click to reset), a plain explanation, the pre-trade checklist, the journal actions and the TradingView buttons. The address bar holds the tab, view, filters, open trade and chart timeframe, so a refresh restores them.

**Alerts.** One alert per valid setup, only for a setup that is enterable right now. The setup key is remembered in the browser (`nexusAlerted`, kept 3 days), so a reload never alerts twice. There are no "waiting for confirmation" alerts. On the very first run the ledger is seeded silently so old setups do not fire.

**TradingView.** `tv-bridge.js` talks to TradingView Desktop over its debug port (`--remote-debugging-port=9222`, or the `tv_launch` tool of the TradingView MCP). The panel can draw the position (entry, stop, target) on the chart, open TradingView on that coin and timeframe scrolled to the trade once drawn, and remove the drawing. Only drawings the app made are ever removed.

### Alerts when the browser is closed (`npm run watch`)

`scanner/tools/watch.js` is a small Node process that does what the page does, without the page. Every 45 seconds it scans the 15 coins with the same engine, saves each detection of the day to the journal through the running server (`source: auto`, same key as the page, so nothing is saved twice), settles open trades from candles with the same rule, and raises a Windows toast for every new valid setup. Valid means the same as in the page: running, inside its 60 minute window, not at its stop or target, and at least 1.5R. Start the server first (`npm run dev`), then run `npm run watch` in a second terminal and leave it open.

- **One alert per setup, ever.** The alert ledger is the file `scanner/trade-journal/alerts.json`, so a restart never repeats an alert. On the very first run the setups already on screen are remembered silently.
- **No double alerts with the page.** The watcher writes a heartbeat (`watcher.json`) every loop. The page asks `GET /api/watcher`: while the watcher is running and has already alerted a setup, the page stays quiet about it, and when the page alerts first it tells the server (`POST /api/watcher/ack`) so the watcher stays quiet. While the watcher runs, the page also leaves journaling and settling to it. The server never reopens a closed auto entry, so both can save the same trade safely.
- **If something breaks.** With the server down, alerts still work and journaling waits, with one clear message. A Kraken error for a coin keeps that coin's last good data and is logged once. If the toast cannot be shown, it falls back to the console and a beep. The watcher counts as stopped when its heartbeat is older than 2 minutes.

### The journal

- **Auto journaling.** Every detection of the day is saved automatically as `source: "auto"` with a frozen snapshot: coin, killzone, direction, grade, entry, stop, target, reward in R, scenario, confluences, the rule settings, candles around the entry, ATR, previous levels and the engine version. Auto entries never use the trader's risk.
- **Manual trades.** A trade the trader takes is saved as `source: "manual"`. Only manual trades count toward Risk today.
- **Settling.** `outcome.js` decides how an open trade ends from closed 5m candles: stop first (if one candle touches both), then target, or the 16:00 New York day end (no overnight), fees included. `journal-core.js` builds the close request. The app runs this on startup and every minute, with or without the chart open, so the trader is never asked who won.
- **Autopsy (what happened after the entry)**: `autopsy.js` is a pure module that reads the 5m candles after a trade's entry and reports the best and worst move in R, the stop width in ATR (14 candles before entry), the time to the result, whether a stop was only a wick with the target reached within 36 candles, and whether price reached 1R before the stop (a near miss). It gives at most three plain findings, observations only, never a verdict on the rules. The trade panel shows it as **What happened** using candles the app already loads (the 5m candles load once per coin if missing, otherwise it says Not enough candles), and `scanner/tools/review.js` adds an Autopsy line per closed trade plus the table **What went wrong across trades** from Binance 5m candles (approximate, not Kraken). Under 20 trades it is observation only.
- **Missed trades and unique trades**: the Add missed trade button saves a setup the scanner did not find (`origin: missed`, `taken` true or false). Only a taken one uses risk, none of them sit in Live, and price settles them like any other trade. Trades never share a key, so two trades of one coin on one day stay separate, numbered #1, #2 in the table, and the review lists missed trades in their own section.
- **Lifecycle rules** (all in `journal-core.js`, unit tested): auto never counts toward risk, an open auto entry stays in Live while it is enterable, a manual or closed entry leaves Live, and the entry time is the confirmation candle, not the save time.
- **Storage.** `scanner/trade-journal/journal.json` (one step back in `journal.json.bak`), screenshots, `tv-drawings.json` and reviews. The whole folder is kept out of git because it holds the trader's own trades. Kraken and Binance prices differ slightly, so tests compare structure, not exact prices.

### Files

| Folder or file | What it is |
|---|---|
| `scanner/engine.js`, `killzones.js`, `zones.js`, `setups.js`, `live.js` | The engine (zones are research only) |
| `scanner/outcome.js`, `journal-core.js` | How a trade ends and the journal lifecycle, pure and tested |
| `scanner/index.html`, `style.css`, `*-ui.js`, `ui-core.js`, `chart.js`, `live-feed.js`, `app.js`, `asof.js` | The UI (`asof.js` is a test hook) |
| `scanner/server.py`, `tv-bridge.js` | Server, journal API, Kraken proxy, TradingView bridge |
| `scanner/tools/` | `backtest2.js` (backtest, `--write-coverage` writes `coverage.json` shown in the app), `review.js` (journal review), `control_sweep.js` (random-entry control), `check_norepaint.js` (real-data no-repainting check), `parity_table.js` (refreshes the parity fixtures), `evolve.js` (evolutionary tournament of detector settings, proposes only) |
| `scanner/research/` | `killzone_study.js`, `research_styles.js`, `research_sweep.js` and the walk-forward pipeline |
| `scanner/test/` | Unit tests (`*.test.js`) and `test_server.py`, with saved candles in `fixtures/` |
| `e2e/` | Browser tests. Each test starts its own server with a temporary journal |

Tests: `npm run test:scanner` (202 unit tests), `npm run test:server` (77), `npm run test:e2e` (214 browser tests), `npm run lint`.

---

## 3. The self-improving loop

Every setup the scanner finds becomes a lesson. Over time the A and A+ detection gets better at picking trades that pay, using real price data and the trader's real trades, with the trader approving each change.

![The self-improving loop](diagrams/self-improving-loop.png)

### The principle: judge the process, not the result

A loss where the rules were followed is a good trade. Professional trading is not when you stop losing, it is when losing stops changing the way you trade. So the review checks the process first (`scanner/tools/review.js`, "Process check", your own trades only):

- The **rules followed rate**.
- **After every loss**, did the size grow, did the re-entry come within 30 minutes, or was a rule broken? Any of these is a tilt sign.

A tilt sign is discussed with the trader before anything else. One loss never changes the detector, and it never changes how the trader trades.

### What the agent does

Ask "I took trades this week, review them". The `trade-review` skill runs `node scanner/tools/review.js` (it writes `scanner/trade-journal/reviews/<date>-review.md`) and follows these steps:

1. Read the Process check first, then every closed trade, the notes and the screenshots.
2. Separate behaviour from detection. Trades where the rules were broken are the behaviour pile and never change detection. Auto detections are the unbiased sample of what the detector does and say nothing about behaviour.
3. Judge by price, not opinion. A trade is never re-graded afterwards.
4. Find one repeated pattern in several detection-pile trades. Below 20 trades in a group the answer is "not enough data yet".
5. Test it on the long history: one setting change, `node scanner/tools/backtest2.js --days 700 --set "<changed setting>"` against the same command without it. Read the older 70 percent and newer 30 percent separately, with trade counts. Fees included. Reject a change that helps only one half.
6. Propose ONE change in plain English: which trades prompted it, how many setups it touches, expectancy in R before and after on both halves, and the number of trades behind each number.
7. Wait for the trader's yes. Nothing is applied before that.

### The evolutionary tournament (`npm run evolve`)

The journal is slow evidence. Alongside it, `scanner/tools/evolve.js` lets the detector settings compete like an evolving population, the way a strategy would be selected by survival, but with the guards that stop it from fooling itself. It only proposes. It never edits the detector.

1. **Population.** The current settings (the control) plus about 11 variants, each one small random change of an allowed setting: stop buffer, retest tolerance, confirmation window, minimum stop distance, fixed target multiple, fee cap, the gate and confirmation modes, the sweep mode, the target mode and the execution timeframe. Only settings that change which trades are taken or how they end are allowed.
2. **Selection.** The history (700 days, 15 coins, one scan per variant) is cut by time into three blocks that never overlap: the oldest 50 percent to train, the next 25 percent to select, the newest 25 percent as the holdout. A variant's fitness is its net expectancy in R after fees on the train block minus one standard error, and it needs at least 100 trades or it cannot win.
3. **Reproduction.** The top 25 percent become parents. The rest of the next generation is filled with copies of the parents that each get one more small mutation. The control always stays in. The default is 4 generations.
4. **Three exams for the best.** The top 3 by train fitness must beat the control on the select block with at least 100 trades. The best of them is then scored one time on the holdout, together with the control. It passes only if it beats the control there by more than one combined standard error. Otherwise the run ends with NO CHANGE.
5. **Report.** A plain English report is printed and saved in `scanner/.cache/evolve/` (not committed): the generation table, the settings that differ from the current ones, train, select and holdout results with trade counts for the champion and the control, how many variants were tested and a multiple testing note (the best of N random variants looks good by luck), and one verdict line, PASS (propose to the trader) or NO CHANGE.

Guards: fee, the 1.5R minimum (the fixed target never goes below it), killzones, no overnight and risk per grade are locked and cannot appear in a variant. The fee cap can only move down from 0.15R and never off. The holdout is never used to choose anything and is scored only when a champion reaches it. A PASS is still only a proposal: the trader says yes, then the detector is edited and the changelog gets a new engine version, exactly as for a journal based change.

First real run (seed 1, 15 coins, 700 days, 36 variants, 97 seconds): NO CHANGE. The champion improved on train and select but not on the holdout, and even it stayed negative after fees (holdout -0.022R over 1828 trades against -0.038R over 1155 for the control, a gain inside one standard error). That fits the research in section 4: fees decide the result.

### Acceptance rules

A change is applied only when all are true: at least 20 trades in the backtest group on each half (and the journal pattern confirmed by more than one trade), it is better on both the older and the newer half, `npm run test:scanner` passes (including parity and no-repainting), the random-entry control (`node scanner/tools/control_sweep.js`) still gives about 0R, the trader approves, and it is recorded in the changelog below with a new engine version string (for example `2026-09-19-a`). The version is saved in every journal snapshot, so a trade always says which detector made it. Any change can be reverted by undoing its entry. The agent never edits the live detector on its own.

### Locked rules the agent may never change

Minimum target of 1.5R. Risk per grade: A+ up to 1 percent, A below 1 percent, the day never above 1 percent. Tradable killzones London, NY AM and NY PM only. No overnight positions. One stop loss and one take profit, set before entry. Only detection logic is open to change: what counts as a setup and how it is graded.

### Dangers and guardrails

| Danger | Guardrail |
|---|---|
| The score rewards cheating, or the loop tunes itself to the last few trades | Win or loss comes from price. One change at a time, a minimum sample, and a change must help both the older and the newer data. Corrections for many comparisons (section 4) |
| The agent grades itself kindly | Results come from the journal and price data. The report shows every trade with its screenshots |
| Small samples look like signals | The report prints a sample size warning under any group with fewer than 20 trades |
| The owner stops asking why | Each proposal states its evidence in plain English and waits for a yes |
| The loop rewrites itself faster and faster | The agent proposes, it does not edit. Every accepted change is versioned and can be reverted |
| Losses change how the trader trades | The Process check comes first. The locked risk and timing rules cannot be changed by the loop |

---

## 4. Backtests and edge research

### Backtest results (Binance, 15 watchlist coins, 700 days, fee 0.05 percent per side)

- Both default styles together (engine 2026-09-19-e): 5672 setups, about 8 a day across 15 coins (3 A+ a day). Net -0.06R per trade (older 70 percent -0.05R, newer 30 percent -0.07R).
- Sweep alone: 2789 trades, +0.02R before fees, -0.06R after. Broken level retest alone: 2927 trades, +0.05R before fees, -0.05R after (older -0.04R, newer -0.08R). Break and continue -0.08R, breakout -0.13R after fees.
- Random-entry controls give -0.01R to 0.00R before fees and -0.09R to -0.10R after, so the styles are only about +0.05R better than random before fees.
- A+ (4H swing not with the trade, sweep): +0.05R net (older +0.05R over 732 trades, newer +0.07R over 230), +0.14R before fees. A: -0.12R. The A+ result is about 1.3 standard errors above zero and was found among about 20 conditions, so treat it as a lead.
- The old order block and FVG engine was 0.00R before fees and -0.12R after over the same 700 days.
- The killzone study ([research/killzone-behavior.md](research/killzone-behavior.md)): breaking a side and holding (45 to 55 percent of killzones) is more common than sweeping and reversing (24 to 28 percent). After the previous low is pierced, price reaches the previous high only 6 to 13 percent of the time. Daily, 4H and 1H swing alignment does not predict which way a killzone closes (about 50 percent up in every group).
- What blocks an edge ([research/what-blocks-an-edge.md](research/what-blocks-an-edge.md)), ranked: fees (0.08R to 0.10R per round trip at 0.05 percent, break-even fee 0.024 percent per side for the retest), setups that carry almost no direction information, tight stops, and Nexus features that each help by only 0.04R to 0.07R. Pullback limit entries are worse, and no fixed reward from 1R to 3R makes a style net positive. 362 combinations of scenario and Nexus feature were screened and 1 held in both halves (not adopted).
- Confluence points do not predict outcome. Never trust points for grading without a new backtest.
- No-repainting is proven on real BTC, SOL, DOGE and LINK data. Killzone ranges match TradingView on ALGO and Kraken against Binance.
- Never judge anything on under about 700 days or fewer than about 100 trades.

### Edge research: the deep search (2026-09-20)

Plain result: **no rule survived. The scanner keeps its current rules.**

Engine 2026-09-20-a is unchanged from 2026-09-19-e, with one backtest change: a trade that has not hit its stop or target by 16:00 New York is closed at that time (the no overnight rule). Set `holdMode: "hours"` for the old 48 hour hold.

**What was tested.** A table of every 5m and 15m CHoCH or BOS inside London, NY AM and NY PM: 15 coins, 700 days, about 300,000 rows (each break traded both with and against the break). Each row has features known at the candle close and the result of 5 stop styles and 3 rewards. The table reproduces the engine exactly (2,778 trades, same result).

| Idea from the strategy | Tested as |
|---|---|
| Daily bias | Daily swing, previous day and week candle direction |
| Premium and discount | Position in the previous day, previous week, last 24 hours and 4H ranges |
| True day open, Judas swing | Side of the New York midnight open, London sweep against it |
| Liquidity taken earlier | Previous day or week extreme already swept, sweep depth |
| Asia compression | Small or large previous killzone range |
| First candles not a trap | Skip only the first 30 and 60 minutes |
| BTC leads | BTC EMA, 1H swing and killzone direction agree |
| Room to run | Distance to the next level in ATR |
| Also | volatility, volume spike, day of week, EMA slope, killzone, 5m or 15m |

About 7,500 rule combinations plus 6 written "stories". Stops: killzone extreme, last 20 candles, 1, 1.5 and 2 ATR. Rewards: 1.5R, 2R, 3R. Entry at the close versus a limit at 50 percent of the leg.

**How we avoided fooling ourselves.** Rules were found on the first 80 percent of days only, and the last 20 percent (holdout) was scored once. A second test used 799 older days (13 coins, 1500 days of history) that no rule had seen. A month by month walk-forward picked the best rule on the past and traded the next month. Corrections for many tests (Benjamini-Hochberg, permutation, Bonferroni) and standard errors grouped by day were used.

| Test | Result |
|---|---|
| Unfiltered contexts, development | 4 of 105 net positive at 0.05% fee, none significant |
| About 7,500 concept rules, development | 289 net positive, 0 pass the correction |
| Best 3 frozen rules, holdout | net -0.08R, -0.02R, -0.03R (0.05%); maker 0.02%: -0.02R, +0.04R, +0.03R, none significant |
| Same rules, older 799 days | net -0.10R each at 0.05%, negative at 0.02% too |
| Walk-forward month by month | net -0.32R, positive in 3 of 13 months |
| Entry on a pullback limit | Not better per signal in any context |
| Skip first 30 or 60 minutes | Slightly worse |
| Wider ATR stops, 2R or 3R | Gross moves by under 0.05R, not enough |
| Engine rule (sweep, 1H gate) | Holdout net +0.00R, older years -0.10R |

**The main finding.** After a sweep, the trade with the CHoCH earns about +0.1R gross for some months, then the opposite trade (continue the sweep) earns +0.1R for other months. The sign flips every half year (table in `scanner/.cache/research/out/regimes.txt`). Switching by trailing results (15 variants) was not positive at 0.05% and only marginal at maker fees (best net +0.00R, t 0.0). So no fixed direction is safe.

**Fees.** Gross edge is at most +0.05R. A round trip costs 0.08R to 0.10R at 0.05% per side, and about 0.04R at 0.02%. Limit (maker) orders are the one lever left.

**Adopted:** only the same-day close in the backtest. **Rejected, do not retest:** every idea in the table above, direction switching, pullback entry, skipping the first minutes, ATR stops.

**How to rerun.**

```
npm run research:walkforward
node scanner/research/download.js --days 1500 --coins BTC,...
node scanner/research/build_dataset.js --days 1500 --coins ... --name candidates_long
node scanner/research/frozen.js       rules written before scoring, on dev, holdout and older years
node scanner/research/switching.js    regime switching
```

Rule for any future change, including trades from the journal or auto-journal: write the rule down first, score it once on the holdout and on older years, need at least 150 trades in each, positive net at 0.05 percent (report 0.02 percent), positive in most coins and months, and a corrected p under 0.05. Auto-journaled detections are a new, honest out-of-sample set: score them the same way, separately from the trades the trader took.

---

## 5. Design log and open items

### Decision log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| 1 | Study how killzones behave against the previous one first, as one confluence layer | Fix the style list first | The trader uses it together with bias, structure and EMAs, not alone |
| 2 | The killzone comparison labels each setup and picks which styles are checked | Label only. Label plus score | Setups are never hidden |
| 3 | No fixed Daily and 4H alignment. Gate is the 1H swing plus the 15m and 5m EMAs | Full alignment. Nothing must agree | Daily and 4H varied between trades. The lower block did not |
| 4 | One skeleton: a market map plus short style configs | One detector per style | One definition for live, backtest, tests and journal |
| 5 | Stop beyond the sweep extreme or retest wick. Target the nearest level giving 1.5R, or a fixed 1.5R | Beyond the last 5m swing | Chosen by the trader, then simplified by the backtests |
| 6 | Grade by the 4H rule (sweep) and by alignment (retest), not by points | Confluence points | Points did not predict outcomes |
| 7 | Journaling is automatic: every detection is `auto`, a trade the trader takes is `manual`, price settles the outcome from candles. Only manual trades use risk | Manual click and manual close (the first version) | The trader is not asked who won, the system already watches price |
| 8 | Daily risk is 1 percent in total. A+ up to 1 percent, A below | 3 percent cap | Prop account rule |
| 9 | Data evidence beats instinct on switches (first-candle skip, NY AM reference for NY PM) | Follow the instruction | Both cost results on four years |
| 10 | Live shows only enterable setups and alerts once per setup, kept in a browser ledger | Show expired setups, alert on pending setups | The trader wants only valid trades with valid R:R |

### Research: the old zone design (not used by default)

The first design used a CHoCH on 1H, 4H or Daily to create an order block, an FVG or the 0.5 of the leg, then a retest and a 15m or 5m confirmation. It is kept as `STYLES_ZONES` in `setups.js` and in `zones.js` for research, with unit tests on saved Kraken candles (`zones.test.js`).

- **Order block:** the last opposite candle or run of candles before the impulse, wick to wick. It stays valid until a candle **closes through** it. Wicks are fine.
- **FVG:** a three-candle gap where the middle candle is strong (body at least 1.3 times the average of the previous 20) and the gap is at least 0.1 percent of price. Same expiry rule.
- **Golden set (Kraken 4H, candle times in UTC):** valid order blocks were bearish 4 Sep 08:00 (80480.9 to 81400) and bullish 17 Sep 16:00 (76200 to 76900). Six others were closed through. The trader's drawn box, bullish 16 Aug 16:00 to 20:00 (62660 to 63310), matches exactly. All 8 FVGs the trader confirmed are found.
- **Killzone comparison (4 coins, 4 years, about 5,600 sessions each):** London breaks the Asia range and holds 42 percent of the time, sweeps and comes back 28 percent, stays inside 25 percent. NY AM after London: 55, 23 and 10 percent. NY PM after NY AM: 53, 26 and 16 percent. A previous session that closed in its top third breaks that high and holds 36 to 40 percent of the time. These are frequencies, not profit.
- The old design's styles 2 to 4 (retracement to the 0.5, sweep then CHoCH then retest at the next killzone, the 1H reversal pullback) were never built.

### Open items and questions for the trader

- The trader's real Kraken fee and typical spread (the biggest open item).
- Parity is proven for the Market Direction Table (21 of 21 readings). Swing labels drawn on the 15m chart could not be matched bar by bar, because the TradingView label tool reports times, not bar indexes. The Daily label sequence does match.
- Not detectors yet: hand-drawn demand and supply zones, Asia high or low sweeps, the 4H POI reversal. The Daily 0.5 fib is only one target candidate.
- The 4H-not-with-the-trade grade needs more journal trades before it can be trusted.
- Who runs the analyst: the mechanical report is automatic, the written review needs Claude (one command after the trades, or a scheduled routine). Journal storage: keep `journal.json`, or move to a small database once there are hundreds of entries.
- Questions from the edge research: is "Daily bias" the Daily swing, the previous day close, or the trader's own reading of the story? Which levels exactly count as "important" (equal highs, previous week, 4H order block)? Without order blocks, is the "retracement zone" the 0.5 of the leg, a fair value gap, or something else? Is the "first realistic target" the nearest level or a fixed R? Does the trader use limit orders (maker fee)?

---

### Trade state, page state and journal rules (2026-09-21)

- **One trade state.** A trade stood as "stop hit" in the table while the chart still drew it running. Causes found: a live price or a forming candle could set a result that was never saved (and was lost on reload), the chart box always ran to the right edge, a saved result had no candle time so no marker was drawn, and for a 15m setup the 5m candles inside the confirmation candle (before the entry) were counted. Now `tradeState` in `outcome.js` is the only rule: waiting, running, stop, target, day end or unknown. Only closed 5m candles that open at or after the entry decide, a candle that contains the entry moment is ignored, and the stop counts first. The live price only adds an "at the stop now" hint. A saved result keeps `resolvedTime`, the chart box ends on that candle and the marker sits on it in every timeframe.
- **Page state.** `app-state.js` reads and writes the address bar: tab, list, journal filters, sort of each list, open trade and chart timeframe. Tabs, lists and a newly opened trade add a history entry so Back and Forward work, filters and sorting replace it. Invalid values fall back to the default. The chart timeframe, the chart zoom (stored by candle time), the backtest form and the settings are remembered on this computer.
- **Journal rules (server).** A save is atomic and one at a time. An automatic save is only ever a first save, so a repeat, a race, a trade you took, a closed trade or a trade you deleted is left alone. Deleting adds the id to `dismissed.json`, and `POST /api/journal/restore` brings a detection back. A result you set by hand (`manualOverride`) is never overwritten by the settling. A broken `journal.json` is kept aside as `journal.corrupt-*` and restored from `journal.json.bak`. Bad prices, a coin name that is not letters and digits, and an entry time in the future are refused.
- **Checks.** `tools/audit_rules.js` tests all 5731 setups of the 700 day backtest against 14 rules (killzone, confirmation candle inside it, 1.5R, fee cap, sides, no overnight, one trade per coin killzone and direction, unique keys): all pass, and 974 coin-days had two or more trades. `tools/verify_candles.js` compares the app's candles with Kraken: 9 series (BTC, ETH, ALGO at 5m, 15m, 1h) match exactly, aligned, no gaps or duplicates. The killzone cards agree with the engine on every day of 2026 (the card was wrong on 8 March, when New York skips 2 o'clock).
- **Speed** (`tools/perf_profile.js`, 500 entry journal, Edge): the Journaled list draws 50 rows and pages the rest, a list render went from 77 ms to 15 ms, a tab switch from 431 ms to 61 ms median (Journaled 94 ms), the load long tasks from 648 ms to 149 ms, a live candle message reaches the canvas in 2.4 ms and a chart redraw takes 1 ms. The engine scan of 15 coins still runs on the main thread (single blocks up to about 100 ms, 250 ms before); a Web Worker would remove that.

### The page: panel, tables and dialogs

- **Trade panel:** a wide side panel (760 to 1100 px on a desktop, full screen on a phone) with a sticky header (coin, side, grade, style and a status pill), a status banner from the one trade state function, three price cards, the chart with a legend, "What happened", a numbered "Why this setup" checklist and a sticky action bar (take, draw on TradingView, open in TradingView, edit, delete).
- **Tables:** trades are grouped by Berlin day (Today, Yesterday, then dates like Fri 18 Sep) with the number of trades and the day's result in R and dollars. Groups fold and stay folded after a reload. Sorting by any other column drops the groups and says so. Live shows day headers only when it holds more than one day.
- **Source and grade:** the Source column says Auto, Taken, Missed or Backtest. Grades A and A+ use the same bordered badge and differ only in emphasis.
- **Dialogs:** add missed trade, edit and delete are grouped into Trade, Prices, Result, Notes and Screenshots, with a live strip (reward to risk, stop distance, risk, result) and plain warnings (wrong side, below 1.5R, above the daily limit). Deleted detections are listed under Dismissed trades in the Journaled tab, with a Restore button.
- **One scrollbar:** while a dialog or the panel is open the page behind is locked and only the dialog body scrolls (`e2e/dialogs.spec.js`).

### Performance and first paint

- **Production bundle:** `npm run build` concatenates the ordered plain scripts into one minified file and the stylesheet into one, with content hashes and gzip and brotli copies in `scanner/dist/` (ignored by git). `npm start` builds and serves it with `--prod`. `npm run dev` serves the sources with hot reload.
- **Server:** threaded, gzip or brotli for text, ETag and 304, long cache for fonts and hashed files, a short cache on the Kraken proxy, input limits on the journal.
- **Measured on 2026-09-21 (Edge, localhost):** development sources need 24 requests and 238 KB, DOMContentLoaded 302 ms cold and 120 ms warm. The production bundle needs 8 requests and 195 KB, DOMContentLoaded 169 ms cold and 69 ms warm. The JavaScript is 132 KB minified, 47 KB gzip, 41 KB brotli. Most of the remaining bytes are the fonts.
- **No layout jump on reload:** a small script in `<head>` sets the tab and view from the address bar and the saved inputs before the first paint, the last journal is drawn from a local copy immediately and refreshed from the server, and the areas filled by scripts have reserved heights. Layout shift is 0 on reload of Live, Journaled and Backtest at 1280 and 1440 (`e2e/first-paint.spec.js`).

## 6. Detection changelog

One entry per accepted change to how setups are detected or graded. Newest first. The engine version is saved in every journal snapshot, so each trade shows which detector made it. To revert a change, undo its entry. The locked rules (1.5R minimum, risk per grade, 1 percent daily total, killzones London, NY AM and NY PM only, no overnight, one SL and one TP) are never changed here.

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
- Checks: 101 unit and parity tests passed including a test per style and the ALGO golden trade, no-repainting identical on synthetic data for every style and on real BTC, SOL and DOGE data for every style and all four together (`node scanner/tools/check_norepaint.js BTC SOL DOGE`).
- Approved by: the trader asked for this work on 2026-09-19.
- To revert: set `STYLES` in `setups.js` back to `[STYLE_SWEEP]`.

### 2026-09-19-d Zone-free killzone sweep then CHoCH (replaces order block and FVG detection)

- What changed: the default style no longer uses order blocks or FVGs. A setup is: the current killzone pierces the previous killzone's low (long) or high (short), a 5m or 15m CHoCH in the trade direction closes inside the same killzone back inside the previous range (first confirmation wins, one trade per killzone per direction), the 1H swing agrees and neither the 15m nor the 5m EMA is against it, stop just beyond the sweep extreme, target 1.5R, skipped when the round-trip fee would cost more than 0.15R. Grade A+ when the 4H swing is not with the trade, otherwise A. The old zone styles remain as `STYLES_ZONES` for research. Engine version string 2026-09-19-d (`setups.js` `ENGINE_VERSION`).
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
