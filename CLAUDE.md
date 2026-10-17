# Nexus Trading Project

Owner: Nabil Mediouni. Goal: pass the 5,000 USD prop evaluation, activate the funded account, receive the first payout. Everything here serves that goal.

Write in plain English. Never use an em dash. Use Berlin time when giving clock times. In any text the application shows: no dash used as punctuation and no semicolon, ever (D105; `plainText` and `lab_claude.plain_text` clean what is shown, `tests/plain-text.test.js` and the page sweep guard it).

## Where the project stands (2026-09-28): foundations first

On 2026-09-28 every strategy and every setup detector was removed. Outside feedback said no result could be trusted yet (no honest timing, no leak test, no real concepts to enter on, rules tuned on the data they were judged on, no random baseline). The Cockpit is being rebuilt as a foundation: a chart that feels like TradingView and one market map of trading concepts, exact against TradingView, each stamped with the moment it became known, and each measured against random price levels. Strategies come back later, built on proven parts, with their rules written before any test.

**Read `docs/cockpit.md` section 0 before any work.** It holds the design, the decision log (D1 to D144, with the reasons), the phases 0 to 7, the plan with its status (0.8) and the concept findings. The old strategy system is in the git tag `archive/strategies-2026-09-28` (submodule and parent); do not rebuild any of it unless the trader asks.

## How the work is orchestrated (read this, then the plan)

1. **Load the `orchestrate` skill first** (`.agents/skills/orchestrate/SKILL.md` in the parent folder, linked into `.claude/skills/`). It is the rulebook for how the work is run and how tokens are spent.
2. **Read the plan:** `docs/cockpit.md` section **0.8 Plan and status**. It has a Handoff block (what is running, what is next), every phase with `[x]` done, `[~]` in progress and `[ ]` left, each with date and evidence. Work the first unchecked item of the current phase. Anything not in the plan goes into the plan first.
3. **Update the plan as you go and before you stop**, even when stopped early: tick items with date and evidence, add newly found work, rewrite the Handoff block. Decisions go to the decision log (0.3). A session that leaves the plan stale is unfinished.
4. **Hard problems:** design choices go into the decision log with their alternatives before building. Two failed fixes of one problem means stop and go back to the evidence (`systematic-debugging`), no third guess. Logged decisions are not reopened or overridden silently.
5. **Done means verified against TradingView** (parity with MCP captures, cut test, warm-up test, pixels in a real browser, speed measured), and a visual bug is fixed only when a test fails without the fix and passes with it.

## Repo layout

This file lives in the `nexus-trading-indicator/` git submodule. Everything project-related is inside it. Paths below are relative to it.

| Path | What it is |
|---|---|
| `indicator/nexus.pine` | The Nexus indicator, one file, Pine v6. The specification of every concept (decision D7: where concepts overlap, Nexus wins). |
| `indicator/liquidity.pine`, `sp-rs.pine` | The trader's Liquidity Swings [LuxAlgo] and Support Resistance Channels: the references the Cockpit ports exactly (D29). `smc.pine` was deleted on 2026-10-03. |
| `indicator/rsi.pine` | TradingView's built-in RSI, the reference for the RSI pane (D16). |
| `indicator/validate.sh` | Run after every Pine edit: `npm run validate:pine` (v6 files only). |
| `cockpit/engine/` | Pure logic: `market.js` (coins, structure, EMA, sessions, RSI), `nexus-overlay.js` (what the Nexus indicator draws, as data, tested against TradingView captures), `concepts.js` (the market map: every concept as events with a drawn time and a known time, `drawnSwings` for the chart), `fvg.js` (the trader's FVG, D19, and the chart's filter, D30), `liquidity-swings.js`, `sr-channels.js`, `rsi-divergence.js` (ports of the pines), `trade-state.js`, `journal.js`, `canonical.js` (hashes, for research rule fingerprints), `stats.js`, `prop-math.js`, `reports.js` (the Analytics page's numbers in R, D92). `killzone-setups.js` (D134: the trader's setups as rules, the sessions and their levels, the Found list's finder and the killzone study share it). `session-edge.js` and `session-edge2.js` (D137, D139: every killzone and the windows outside them labelled with what Nexus knew at the time, the zones, volume and the trades of the session edge program; its setups fill Found). `order-blocks.js` is the validated reference the FVG test checks against and the order block of the strategy work. |
| `cockpit/web/` | The page, plain scripts, no build step: `index.html`, `style.css`, `ui-kit.js`, `indicators.js` (NEXUS with every module and its settings, plus Volume, D30), `candle-client.js`, `nexus-chart.js` (the chart on Lightweight Charts in `vendor/`, the Nexus layers, replay, positioned by the library's own time-axis slots), `chart-view.js` (the Chart tab, legend, settings, the Nexus table, the Playbook's lab session), `lab-view.js` (the Playbook), `draw-tools.js` (the 7 drawing tools, templates, magnet, undo), `price-feed.js` (Kraken WebSocket), `killzones.js`, `journal-view.js` (the Journal tab and the trade panel), `watchlist.js` (the Chart's right panel: the coins with Kraken's ticker, D91, and the market strip over the chart, D95), `alerts.js` (the price alerts and the live setup poll, D143), `markdown.js`, `research-view.js`, `playbook-view.js`, `plan-view.js` (the Research, Playbook and Plan pages, read from the research folder, the rules and the live data, D143), `settings-view.js` (Settings: your data, privacy, terms, credits, D91), `main.js` (the pages and their addresses, D91, D93), `shell.js` (the tooltip layer and the killzone in the top bar, D93), `dev-reload.js`, `fake-clock.js` (test hook). |
| `cockpit/server/` | `server.py` (serves the page and `/engine/`, the journal API for trades logged by hand, `/api/candles`, `/api/map`, `/api/drawings`, the Kraken proxy, TradingView through one persistent bridge), `kraken_history.py` (every 1m candle since each market started, from Kraken's archive and trades, the keeper that keeps it current), `market_map.py` (reads the map), `lab_store.py` (the Playbook's trades, log and bin), `lab_claude.py` (the entry read, Claude's prompt and what it offers to do), `lab_checks.py` (the entry checklist, D83, D89, D90, D117: eleven checks from the trading rules, each a fact with its minute), `lab_eyes.py` (what Claude sees around a trade, in Berlin time: the sessions, every name of a level, each timeframe, how the trade went; and `moments`, the line of moments of the trade's page, read from the market map and the candles), `live_detect.py` (D143: the validated setups on the live candles every five minutes, into Found's Live list), `candle_store.py`, `http_utils.py`. The research file API (`/api/research/list`, `/api/research/file`, `/api/research/question`) reads `cockpit/research` and `docs` only. The history and map databases live outside OneDrive (D22). |
| `cockpit/tools/` | `kraken_history.py` (`npm run history`: import, fill, agg, check-archive, check-live, repair, status), `build-map.js` (`npm run map`), `tradingview.js` and `tv-switch.js` (the bridge), `tv-capture.js` and `tv-parity.js` (capture what Nexus drew on TradingView and compare), `parity-stress.js` (D97: fresh captures of the three indicators on coins and timeframes, the candles, the drawings, the live levels and the cut test checked), `entry-state.js` (D103: every indicator on every timeframe at a trade's entry, for Claude; the pure part is `engine/entry-state.js`), `find-setups.js` (D134: the Found list's finder, one year, every coin), `vet_findings.py` (D135: the second look, every finding read to the order and judged, `--post` to the running server) and `killzone-fixture.js` (its test fixture), `parity-table.js`, `chart-speed.js` (open and switch times on the real server), `price-stream.js`, `build.js`, `cli-flags.js`, `prop-math.js`. |
| `cockpit/research/` | `lib/harness.js` (candles, measures, splits, the findings ledger that refuses changed rules) and `findings/`: each study's script, raw results and output, `ledger.json`. The 2026-09-28 Binance scripts are kept as the record; their data is gone. The plain-English summary is `docs/cockpit.md` section 0.5, the road ahead 0.6. |
| `cockpit/tests/` | Unit tests (`*.test.js`), server tests (`test_*.py`), saved candles and TradingView captures in `fixtures/`. |
| `cockpit/e2e/` | Playwright browser tests. Each test starts its own server with a temporary journal and fake Kraken data. |
| `cockpit/data/` | The journal, screenshots, candle store, TradingView drawing records and backups (41 MB: old journals, snapshots, trade backups; the old strategy research output was deleted on 2026-10-05). Not in git. The Binance cache was deleted on 2026-10-03 after the studies were re-run on Kraken. |
| `docs/` | `trading-rules.md`, `cockpit.md` (section 0: the foundation), `diagrams/` (Mermaid `.mmd` plus PNG). |

Outside the submodule, in the parent folder: `.agents/skills/` (project skills, linked into `.claude/skills/` so Claude finds them) and a one-line `CLAUDE.md` that imports this file. The submodule has its own commits (conventional commits, husky and commitlint). Commit inside it first, then update the pointer in the parent repo.

## 1. The Nexus indicator

TradingView overlay, `NEXUS`. It draws observations. The trader makes every decision.

Modules:
- **Market structure**: internal and swing HH / HL / LH / LL. Wick or body pivots. Swing pivot length 10 (the trader's chart, also below 1H; the input's default is 8), internal CHoCH / BOS length 1 (D20: no other length did better in the 2026-09-28 test).
- **CHoCH / BOS**: confirmed structure breaks with sensitivity and display limits.
- **EMA channel**: fast and slow EMA. Execution confluence only, never the Daily bias.
- **Sessions**: Asia, London, NY AM, NY Lunch, NY PM boxes, midpoints, high/low extensions. Default timezone America/New_York.
- **Previous-period levels**: previous Daily, 4H and Weekly high and low.
- **Equal highs / lows**: ATR-based sensitivity.
- **Market Direction Table**: rows for Weekly, Daily, 4H, 1H, 15m, 5m, 1m. Each row shows internal structure, swing structure, EMA state and session context, built with `request.security`.
- **In the Cockpit, also part of NEXUS (D30)**: FVG (the trader's definition), Liquidity Swings, S/R channels and the RSI pane, each with a Show switch and its own settings page. Volume is the only other indicator.

Pine rules that must hold:
- Never delete or reorder an `input.*`. TradingView maps saved settings by position, so new inputs go at the end (see the "declared last" comment near `ses_box_limit`).
- Indicators use `lookahead_on` for higher-timeframe data. Strategies use `lookahead_on` plus a `[1]` shift. The Market Direction Table's live `lookahead_on` shows unfinished higher-timeframe candles on past bars: fine for watching, never a source for history (the Cockpit's market map records when each value became known instead).
- The table is a thin projection of existing modules. Do not write a second copy of any logic for the table.
- Continuous signals (EMA) show live values. Discrete events (CHoCH, BOS) show only on a confirmed bar. Guessing an event mid-bar causes false signals.
- The drawing and the table must use the same pivot length.
- TradingView limits: 500 lines, 500 labels, 500 boxes. Session box history is capped separately from session pivot lines; FVGs and S/R channels will need their own caps.

## 2. The Nexus Cockpit

- **Chart**: the first tab. Lightweight Charts with the trader's TradingView theme, 15 coins, timeframes 1m to M, the Nexus layers drawn from the market map (`/api/map`), the Nexus table, an RSI pane and the 7 drawing tools (saved per coin; they draw in the RSI pane too, D75). Every drawing must sit on its candle: positions come from the library's own slots (D24).
- **Journal**: trades the trader logs by hand (Add trade: coin, side, entry, stop, take profit, time, optional screenshot and notes), `source: "manual"` only. A trade closes the second price touches its stop or take profit (the forming 5m candle and the live Kraken price count; one candle touching both counts the stop; no time limit). Closed by hand: the exit price gives the result. Open and History lists, the trade panel with the chart and the Nexus drawings, Draw on TradingView, edit, delete, export.
- **Review** (D45 to D79; called Playbook until 2026-10-05; the address is `/review`; `/playbook/<trade>` forwards to it, bare `/playbook` is the Playbook page since D93; the code says LabView): the second tab. The trader's own trades (D68; the rules' setups left the data on 2026-10-05, their code stays for a later iteration), each with its own address; the chart borrowed and replayed from the entry; the page reads as the trade's story: the trade and its result, what happened, told by Claude in a few lines at their exact minutes, written after the talk (D77, D84) from the trader's words and the system's own line of moments (D70: read from the market map and the candles, each level only from when it exists; structure, levels, EMA, RSI, volume, FVG; Claude's input, not drawn as a second telling, D99), the talk with Claude in a window of its own beside the chart (D72, D73: Opus 5.5, high effort; it sees the chart, the same line, the whole conversation, the setup's script and the trader's other trades, keeps a list of what is settled, never asks twice, says when it is done, and the trader can finish it), the verdict (D76: Claude proposes the quick answers and a grade from the whole review and the other trades, the trader picks; the grade A+, A or Skip, the name and the why), and last the setup's script (D69: steps in order, must or nice to have, when the setup still counts and when not; the trader writes it, Claude drafts and checks each trade against it), then Submit. Journal is the first tab, the Chart the third; Forward Testing, Backtesting and Evidence are gone (D47).
- **R only**: no dollars, no position sizes. The Journal's trade state still deducts the 0.05 percent round-trip fee from R results; the Playbook shows R without fees (D52).

**One server keeps the data (D58).** The server that holds the lock next to the history database runs the candle warmer, the history keeper (with its hourly check against Kraken's own candles) and the map builder; a second server on the computer only reads. When you need a server of your own for a probe, start it with `NEXUS_WARM=0` and a copy of the data (`NEXUS_JOURNAL_DIR`), and stop it when done.

**Run and test.** `npm run dev` (or `python cockpit/server/server.py 8000`), then open `http://localhost:8000`. `npm start` builds and serves the minified bundle. Hot reload is on for `cockpit/web` and `cockpit/engine` (`NEXUS_DEV_RELOAD=0` turns it off); a change to `cockpit/server` needs a restart. Tests: `npm run test:unit`, `npm run test:server` (every server test must import `test_server` first so it never touches the real `cockpit/data`), `npm run test:e2e`, `npm run lint`, `npm run build`.

**Concept research (D14, D17).** Every concept gets a study: alone per timeframe, then inside the Nexus context of the timeframes above, then in planned combinations. The decision rules are written into the study before its first run; each object is watched from the moment it became known; the baseline is distance-matched random levels; results are split into 4 yearly windows and 2 coin groups (BTC ETH SOL XRP DOGE LTC ADA ALGO against the rest); comparisons are counted; anything unplanned is a hypothesis, never a rule. Findings (layer 1 done, 0.5.1 to 0.5.5): no concept alone carries information (liquidity levels, FVG at most mild, CHoCH / BOS, EMA flip, RSI divergence, previous-period, session and S/R levels). Hypotheses for layer 2: the swing bias change on 4H and Daily, the 4H RSI divergence, touched levels traded through. Volume (0.5.10, D98): the leg with the trend carries more volume than the leg against it on every timeframe, true as a description, but the louder leg's direction continues no more often than random; a read, never a trigger. The road from here to a strategy (hold-out, layer 2, strategy S1 from the trading rules, the replay study, forward test): `docs/cockpit.md` 0.6.

## 3. The trading system (the rules the tools serve)

Full text and the entry checklist: `docs/trading-rules.md`.

- Daily, 4H and 1H swing structure set direction. The killzone sets timing. A closed 5m or 15m flip is the trigger.
- Entry only from a retracement zone. Never chase. EMA is confluence, never the bias. The trader's retracement concept on 1H and higher (D15): after a clear CHoCH (the breaking leg left an FVG and no wick came back into the origin area), the zones are the leg's 0.5 (equilibrium), the FVG and the order block (the last opposite candle before the move); one is good, two better, all three best.
- Minimum 1.5R on the first realistic target. One SL and one TP set before entry, not moved. No adding, no averaging. The trade runs until the stop or the take profit is touched (no time exit, decided 2026-09-23). One trade per coin at a time.
- Kraken prop account rules: think in percentages, never EUR or pips. 1R is 1 percent of nominal capital, which is 50 USD on the 5,000 USD evaluation. Daily loss cap is 1R. Target 3 to 4 percent a week, 1.2 to 1.5R per trade.
- Market structure means the last leg and the one before it. HH+HL is up, LH+LL is down. A live leg that breaks the prior extreme overrides.
- Psychology: no FOMO, no revenge trades, no forced trades, no risk increase after a win or a loss. No clear story means no trade.
- **Process first.** A loss where the rules were followed is a good trade. Professional trading is when losing stops changing the way you trade.

## 4. What we are building

1. **Payout path**: a repeatable, rule-based process the trader can follow without discretion drift. The tools remove decisions, they do not add signals.
2. **Foundations before strategies**: the phases in `docs/cockpit.md` 0.4. Each phase ends with its tests green and the trader's review.
3. **Indicator and Cockpit stay in step**: the Cockpit is a port of the Pine math. Validate against real candles and TradingView captures (parity and cut tests) instead of reasoning about it.
4. **Honest research**: rules before the run, a random baseline, results on windows and coins they were not chosen on. A strategy version must keep backtests honest, and its backtest and forward test run the same code.

## Working agreements

- Inspect TradingView through the MCP tools (`data_get_*`, `draw_*`, `pine_*`). Avoid screenshots and hand-rolled OHLCV math for anything numeric. Check the chart symbol first, drawings are per symbol, and only remove your own drawing ids.
- Screenshot any HTML in a real browser before sharing it.
- **One look for every control, on every page (the trader, 2026-10-13: "continue using same style, make sure this is a global rule ... styling of buttons text inputs tabs and all elements").** Never style a control from scratch. Reuse the shared classes in `cockpit/web/style.css`: buttons `.btn` (`.primary`, `.danger`, `.plain`, `.sm`; in the Review `.lab-side .btn` sizes them to `--ctl`), text inputs and dropdowns the global `input` and `select` rules (in the Review the shared rule of `#labSearch` and `.lab-filters select`), switches `.lab-seg`, tabs `.tabs`, states `.pill`, dialogs `.lab-dlg`, links `.lab-link`, the tooltip `data-tip`. A new page or dialog adds its elements to those shared selectors instead of writing new values; a look that is truly new goes into the shared rules so every page gets it. A browser test compares a new control with its twin on the page (height, font, border, radius, colour), as the System fixes test does (D129).
- Diagrams live as `.mmd` under `docs/diagrams/`, rendered with the `design-doc-mermaid` skill.
- Keep markdown to `README.md`, this file, `docs/trading-rules.md` and `docs/cockpit.md`. Add to those instead of creating new files.
- Do not commit or push unless asked.
