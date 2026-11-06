# Nexus Trading Indicator: the Nexus Cockpit

Owner: Nabil Mediouni. Goal: pass the 5,000 USD Kraken prop evaluation, activate the funded account, receive the first payout.
This repo is the platform: the indicator, the Nexus Cockpit (the chart, the detector, the journal, the reviews, the Backtest
page) and the tools to study the trader's trade ideas one at a time. It holds no research results and no setups at the start.

Write in plain English. Never use an em dash. Berlin time for clock times, New York time beside it wherever sessions are
involved. **Everything is measured in R: fees are never mentioned, modeled or suggested.** In any text the application shows:
no dash as punctuation and no semicolon (`plainText` and `lab_claude.plain_text` clean what is shown, `tests/plain-text.test.js`
guards it).

## Read first

1. `docs/trading-rules.md`: the trading system the tools serve.
2. `docs/ideas/README.md`: the trader's ideas with their verdicts and the lessons every new idea keeps.
3. `docs/ideas/IDEA_TEMPLATE.md`: how a new idea is studied, from the trader's words to a backtested setup.

## The rules that must hold

- **Levels.** A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. A zone or an S/R channel
  is used on its first touch. A setup's take happens inside the window it trades. A level touched before the window opened is
  dead for that window. One reader of a level's state: `engine/level-ledger.js`. No other code decides whether a level was used.
- **The trader's words decide an idea's event, exactly**, on every level they name. The trader's example trades are checks of
  the event, never evidence. Every entry fills inside the window the idea names.
- **Honest research.** Rules and thresholds written before the run they govern, every try counted, p values from whole days
  resampled, a random entry after the event raced from its own price, every period read (the history reaches back to 2013
  for BTC), a sealed period read once at the end. A result that does not hold is reported with its numbers.
- **One code for the backtest, the forward test and Live.** `tools/live-vs-backtest.js` must give the same trades one for one.
  The one player is `server/lab_result.py` `play_strict`.
- **Nothing moves by itself.** The detector starts paused and the trader starts it. Nothing improves, retires or replaces a setup
  without the trader's word. The repo starts with no setup at all: `cockpit/setups/setups.json` holds `{"setups": []}`.
- **Done means tested.** A fix comes with a test that fails without it. Every suite runs before a step is called done: unit
  (`npm run test:unit`), server (`npm run test:server`, every server test imports `test_server` first so it never touches
  `cockpit/data`), browser one file at a time (`npx playwright test <file>`), lint (`npm run lint`).
- **Verified against TradingView.** The chart's drawings and the indicator ports are checked against MCP captures. Inspect
  TradingView through the MCP tools, never by screenshots, and never change the trader's chart without restoring it.
- **One look for every control.** Reuse the shared classes in `cockpit/web/style.css` (`.btn`, `.pill`, `.tabs`, `.lab-seg`,
  `.lab-dlg`, the global `input` and `select`), never style a control from scratch.
- **One server only, on 1111.** `python cockpit/server/server.py 1111` serves the Cockpit and keeps the Kraken history current.
  A probe server runs with `NEXUS_WARM=0` and a data copy (`NEXUS_JOURNAL_DIR`) on another port, and is stopped by its pid
  when done. Long jobs run detached. Never leave a second server running.
- **The data stays where it belongs.** Every derived or research output goes to `%LOCALAPPDATA%/nexus-trading-indicator/`
  (`server/data_home.py`, `tools/data-home.js`, `tests/test_data_home.py` guards it). The raw Kraken 1m history
  `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` is written only by the history keeper. The trader's own data (journal,
  reviews, accounts, screenshots) lives in `cockpit/data/`, never in git.
- **The Backtest page takes an idea's trades in one import** (`/api/lab/findings/import`, source "autopsy"): an import replaces
  every untouched finding of its source. Nothing goes to the Reviews page unless the trader asks.
- **Commit on the branch the trader names, push when asked.** Never check out or restore a file with uncommitted edits. Move
  data you cannot rebuild instead of deleting it.

## Layout

| Path | What |
|---|---|
| `indicator/nexus.pine` | The indicator, Pine v6, one file. Never delete or reorder an `input.*`: new inputs go at the end |
| `cockpit/engine/` | `market.js` (structure, EMA, RSI, sessions, the New York offset), `level-ledger.js` (the one reader of a level's state), `killzone-setups.js` (the session boxes, the day levels), `session-edge.js` and `session-edge2.js`, `features.js`, `autopsy-rules.js`, `fvg.js`, `order-blocks.js`, `zones.js`, `sr-channels.js`, `liquidity-swings.js`, `drawn.js`, `concepts.js`, `silences.js`, `trade-state.js`, `journal.js`, `prop-math.js` |
| `cockpit/server/` | `server.py` (the pages, the APIs, the detector's runner, the book), `data_home.py`, `kraken_history.py` (the 1m history and its keeper), `lab_result.py` (the strict player), `live_detect.py`, `lab_store.py`, `trader_book.py`, `edge_stats.py`, `trade_watch.py`, `backtest_refresh.py`, `lab_claude.py`, `lab_checks.py`, `lab_eyes.py`, `notify.py` |
| `cockpit/web/` | `main.js` (the rail: Live, Chart, Accounts, Forward, Reviews, Statistics, Backtest, Improve, Help, Settings), `today-view.js`, `lab-view.js` (every trade's page), `nexus-chart.js` and `chart-view.js`, `playbook-view.js`, `research-view.js`, `help-view.js`, `alerts.js`, `shell.js` |
| `cockpit/tools/` | `detect-live.js` (the detector), `find-setups.js`, `data-home.js`, `families.py`, `refresh-backtest.py`, `self-check.py`, `day-check.js`, `live-vs-backtest.js`, `kraken_history.py`, the TradingView bridge and parity tools |
| `cockpit/setups/` | `setups.json`, the setups the detector runs (empty at the start) |
| `cockpit/research/ideas/lib/` | The shared code of every idea: the candles (`find.js`), the session levels and every reading at a moment (`levels.js`), what price did after it (`read.js`), the swing points (`swings.js`), the exploration player (`sim.js`), the strict player's candles (`candles.py`) |
| `cockpit/research/ideas/idea-<nn>/` | One idea's own code. `idea-02/` (London touches an untouched Asia level) is the worked example: the event table and its checks, the case files, the funnel, the big picture top down, the strict player |
| `cockpit/research/` (the rest) | The research code the app, the tools and the tests import (`lib/`, `edge/`, `audit/`, `autopsy/`, `liquidity-turn/`) |
| `cockpit/tests/`, `cockpit/e2e/` | Unit tests (`*.test.js`), server tests (`test_*.py`), browser tests, fixtures and TradingView captures |
| `cockpit/data/` | The trader's data, not in git: the journal, the store, screenshots, the candle cache. Empty at the start |
| `docs/` | `trading-rules.md`, `catalogue.json` (the entries, stops and targets), `ideas/` (the template, the ideas, the families) |

## How an idea is run

Copy `docs/ideas/IDEA_TEMPLATE.md` to `IDEA_<nn>_PROMPT.md` at the root, write the trader's words in its section 1, and run
`/loop Read IDEA_<nn>_PROMPT.md and run it from where docs/ideas/idea-<nn>/progress.md says, until the idea is done.` The idea
writes its rules, progress, findings and report in `docs/ideas/idea-<nn>/` and its data under
`%LOCALAPPDATA%/nexus-trading-indicator/idea-<nn>/`.
