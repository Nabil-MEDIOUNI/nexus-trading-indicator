# Nexus Trading Project

Owner: Nabil Mediouni. Goal: pass the 5,000 USD Kraken prop evaluation, activate the funded account, receive the first payout.
Everything here serves that goal.

Write in plain English. Never use an em dash. Berlin time for clock times, New York time beside it wherever sessions are
involved. **Everything is measured in R: fees are never mentioned, modeled or suggested.** In any text the application shows:
no dash as punctuation and no semicolon (`plainText` and `lab_claude.plain_text` clean what is shown, `tests/plain-text.test.js`
guards it).

## Read first

1. `docs/system.md`: how the system works, what runs, the bar a family must pass, what is open.
2. `docs/trading-rules.md`: the trading system the tools serve.
3. `cockpit/research/autopsy/00_rules.md`: the rules of the research. A rule is written before the run it governs and never
   changed during it. A change is a new dated section with its reason.
4. The `orchestrate` skill (`.agents/skills/orchestrate/SKILL.md` in the parent folder): how work is run and handed over.

## The rules that must hold

- **Levels.** A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. A zone or an S/R channel
  is used on its first touch. A setup's take happens inside the window it trades; a level touched before the window opened is
  dead for that window. One reader of a level's state: `engine/level-ledger.js`. No other code decides whether a level was used.
- **Honest research.** Rules before the run, a random baseline, a shuffled control counted beside the real result, every rule
  tried counted, the four years judged year by year, and a final exam on months the search never read. A family runs live only
  when it passes all of it. No setup under 60 percent to reach a number.
- **One code for the backtest, the forward test and Live.** `tools/live-vs-backtest.js` must give the same trades one for one.
- **Nothing moves by itself.** The detector starts paused and the trader starts it. Nothing improves, retires or replaces a setup
  without the trader's word.
- **Done means tested.** A fix comes with a test that fails without it. Every suite runs before a step is called done: unit,
  server (every server test imports `test_server` first so it never touches `cockpit/data`), browser one file at a time, lint.
- **Verified against TradingView.** The chart's drawings and the indicator ports are checked against MCP captures (parity, cut
  test, warm up, pixels in a real browser). Inspect TradingView through the MCP tools, never by screenshots, and never change
  the trader's chart without restoring it.
- **One look for every control.** Reuse the shared classes in `cockpit/web/style.css` (`.btn`, `.pill`, `.tabs`, `.lab-seg`,
  `.lab-dlg`, the global `input` and `select`), never style a control from scratch.
- **One server only.** The trader's runs on 8000 and owns the history and the detector. A probe server runs with `NEXUS_WARM=0`
  and a data copy (`NEXUS_JOURNAL_DIR`), and is stopped when done. Long jobs run detached. Never leave a second server running.
- **Do not commit or push unless asked.** Never check out or restore a file with uncommitted edits.
- **Back up before a bulk read or a destructive step**, outside OneDrive, and move data you cannot rebuild instead of deleting it.

## Layout

| Path | What |
|---|---|
| `indicator/nexus.pine` | The indicator, Pine v6, one file. Never delete or reorder an `input.*`: new inputs go at the end |
| `cockpit/engine/` | `market.js` (structure, EMA, RSI, sessions, the New York offset), `level-ledger.js` (the one reader of a level's state), `killzone-setups.js` (the session boxes, the day levels), `session-edge.js` and `session-edge2.js` (a window against its reference session: the take, the turn, the features, the stops and targets), `features.js` (the master table, every column known at its candle's close), `autopsy-rules.js` (a setup's rule read the same in the research and live), `fvg.js`, `order-blocks.js`, `sr-channels.js`, `liquidity-swings.js`, `concepts.js`, `trade-state.js`, `journal.js`, `prop-math.js` |
| `cockpit/server/` | `server.py` (the pages, the APIs, the detector's runner, the book), `kraken_history.py` (the 1m history and its keeper), `live_detect.py`, `lab_store.py`, `trader_book.py`, `edge_stats.py`, `trade_watch.py`, `backtest_refresh.py`, `lab_claude.py`, `lab_checks.py`, `lab_eyes.py`, `notify.py` |
| `cockpit/web/` | `main.js` (the rail: Live, Chart, Accounts, Forward, Reviews, Statistics, Backtest, Improve, Help, Settings), `today-view.js` (Live), `lab-view.js` (every trade's page), `nexus-chart.js` and `chart-view.js` (the chart), `playbook-view.js` (the families), `research-view.js`, `help-view.js`, `alerts.js`, `shell.js` (the top bar, Start and Pause) |
| `cockpit/tools/` | `detect-live.js` (the detector), `find-setups.js` (the candles' loader), `families.py` (the setups file from the search), `refresh-backtest.py` (the backtest rebuilt, used only on the trader's word), `self-check.py`, `day-check.js`, `live-vs-backtest.js`, `stress-forming.js`, `check_entries.py`, `kraken_history.py`, the TradingView bridge and parity tools |
| `cockpit/research/` | `autopsy/00_rules.md` (the rules), `02_base/` (the candidates of the four years), `03_judge/grow.py` (the search and the judge), `04_setups/` (the families: `setups.json` the detector runs, `found.json` their trades, `family-backtest.json`, `setups.md`, the builders), `05_improve/` (the gate, the rejudge, the versions), `06_picks/` (the account study), `edge/` and `session-edge2/` (the master table and the window rows builders), `audit/` (the level audit of 2026-10-25: the report, the bug report, the independent calculator, the replay page), `lib/harness.js` |
| `cockpit/tests/`, `cockpit/e2e/` | Unit tests (`*.test.js`, `tests/level-audit.test.js` holds the level rules), server tests (`test_*.py`), browser tests, fixtures and TradingView captures |
| `cockpit/data/` | The trader's data, not in git: the journal, the store, screenshots, the candle cache |

The history, the research data and the detector's zone cache live in `%LOCALAPPDATA%/nexus-cockpit/`.

## How the work is run

Read `docs/system.md` and take the first open item of its "What is open" list. Write a decision with its alternatives and the
reason into `docs/system.md` before building it. Hard bugs go through the `systematic-debugging` skill: root cause first,
evidence, one hypothesis at a time, a failing test, two failed fixes mean back to the evidence. Update `docs/system.md` and
`CHANGELOG.md` before stopping, even when stopped early: what was done, what runs in the background and where its output is,
the exact next step.
