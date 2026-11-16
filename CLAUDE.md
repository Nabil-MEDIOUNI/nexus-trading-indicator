# Nexus Cockpit

The trading platform of one trader. Goal: pass the 5,000 USD Kraken prop evaluation, activate the funded account, receive
the first payout.

The Nexus Cockpit is a local trading desk with ten pages: Live, Chart, Reviews, Backtest, Forward, Accounts, Statistics,
Improve, Help and Settings. Its market engine (`cockpit/engine/`) is shared by the page, the backtest and Live. Its server is
`cockpit/server/`. The Pine indicator in `indicator/` is left alone unless the trader asks: the Cockpit is the platform.

The repo holds no trades, no setups, no research results, no concepts and no ideas. Live starts paused.

## Commands

| What | Command |
|---|---|
| Install | `npm ci` (Node 22 or newer, Python 3.12 or newer) |
| Run the server | `python cockpit/server/server.py 1111`, then open http://localhost:1111 |
| Run it in the background | `npm run background:on`, `background:status`, `background:log`, `background:off` |
| The tray icon | started by the server (`cockpit/tools/tray.ps1`), `NEXUS_TRAY=0` keeps it off |
| Unit tests | `npm run test:unit` |
| Server tests | `npm run test:server` |
| Browser tests, one file at a time | `PW_CHANNEL=chrome npx playwright test cockpit/e2e/<file>.spec.js` |
| Lint and format check | `npm run lint` (ruff) |
| Bundle for `--prod` | `npm run build` |
| Check the Pine script | `npm run validate:pine` |

## Writing

- Plain English, short sentences. No em dash or en dash, no semicolon in text.
- Berlin time for clock times. Put New York time beside it wherever sessions are involved.
- **Everything is measured in R. Fees are never mentioned, modeled or suggested.**
- Text the application shows goes through `plainText` (web) or `lab_claude.plain_text` (server).
  `cockpit/tests/plain-text.test.js` guards it.

## Rules that must hold

- **Levels.** A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. A zone is used on
  its first touch. A level touched before a window opened is dead for that window. Only `cockpit/engine/level-ledger.js`
  decides whether a level was used.
- **No lookahead.** A value known at a candle's close never changes when later candles arrive.
  `cockpit/tests/engine-edge-cases.test.js` holds every series to it.
- **One code for the backtest, the forward test and Live.** `cockpit/tools/live-vs-backtest.js` must give the same trades
  one for one. The one player of a position is `cockpit/server/lab_result.py` `play_strict`.
- **Nothing moves by itself.** The detector starts paused and the trader starts it. Nothing adds, changes, retires or
  replaces a setup without the trader's word.
- **Concepts before code.** Nothing is coded or backtested from a concept before the trader confirms its written rules.
  An idea is built only from confirmed concepts.
- **The trader's words decide an idea's event, exactly.** His own trades teach the checklist (the skill's
  `teacher-trades-and-checklist.md`): the checklist must find them, and is proven only on days he did not pick. Every entry
  fills inside the window the idea names.
- **Honest research.** Rules and thresholds are written before the run they govern. Every try is counted. P values come from
  whole days resampled. A random entry after the same event is the baseline. A sealed period is read once, at the end. A
  result that does not hold is reported with its numbers.
- **The Backtest page takes an idea's trades in one import** (`/api/lab/findings/import`): an import replaces every untouched
  finding of its source. Nothing goes to the Reviews page unless the trader asks.
- **One look for every control.** Reuse the shared classes in `cockpit/web/style.css` (`.btn`, `.pill`, `.tabs`, `.lab-seg`,
  `.lab-dlg`, the global `input` and `select`). Never style a control from scratch.
- **The chart matches TradingView.** The chart's drawings and the indicator ports are checked against MCP captures in
  `cockpit/tests/fixtures`. Inspect TradingView through the MCP tools. Never change the trader's chart without restoring it.
- **Done means tested.** A fix comes with a test that fails without it. Run unit, server, lint and every browser file before
  calling a step done.

## Where things are

| Path | What |
|---|---|
| `cockpit/engine/` | The market engine: `markets.js` (the 73 markets of the trader's Kraken prop list, 66 coins and 7 futures, the one list every part reads), `market.js` (structure, EMA, RSI, the New York offset), `nexus-overlay.js` (what the indicator draws), `killzone-setups.js` (sessions, killzones, day levels), `level-ledger.js`, `fvg.js`, `liquidity-swings.js`, `sr-channels.js`, `rsi-divergence.js`, `drawn.js`, `concepts.js`, `entry-state.js`, `order-blocks.js` (the zone reference the tests hold Claude's reading to), `silences.js`, `position-play.js`, `trade-state.js`, `journal.js`, `reports.js`, `prop-math.js`, `styles.js`, `canonical.js` |
| Chart layers | The RSI pane and the S/R channels are chart layers only, off by default, one setting away. Nothing else reads them: no detector, no research, no Claude reading. Volume and the FVGs stay on |
| `cockpit/server/` | `server.py` (pages, APIs, the detector's runner), `kraken_history.py` (the 1m history and its keeper), `candle_store.py`, `lab_result.py` (the strict player), `live_detect.py`, `lab_store.py` (Reviews, the Backtest and Forward lists), `lab_claude.py`, `lab_eyes.py` and `lab_checks.py` (what Claude reads about a trade), `trader_book.py` (the account's day), `edge_stats.py` (each setup's record), `market_map.py`, `notify.py`, `trade_watch.py`, `styles.py`, `data_home.py`, `console_log.py` |
| `cockpit/web/` | The page, plain JS with no framework. `index.html` holds the rail and `main.js` switches its pages |
| `cockpit/tools/` | The detector (`detect-live.js`), the candle loader (`history-candles.js`), the history keeper (`kraken_history.py`), the market map builder (`build-map.js`), the entry read (`entry-state.js`), the TradingView bridge (`tradingview.js`, `tv-capture.js`, `tv-switch.js`), the parity tools (`tv-parity.js`, `parity-table.js`, `parity-stress.js`) and the stress tools (`live-vs-backtest.js`, `day-check.js`, `stress-forming.js`, `position-play-stress.py`, `chart-speed.js`) |
| `cockpit/styles/styles.json` | The trading styles (Quick, Intraday, Multi-day) and their numbers. See `docs/styles/design.md` |
| `cockpit/setups/setups.json` | The setups the detector watches, `{"setups": []}` until the trader adds one. Each setup names the module that reads it (`tools/detect-live.js` says the format) |
| `cockpit/research/ideas/lib/` | The shared code of every idea: `find.js` (the candles and the direction table), `read.js` (what price did after a moment), `sim.js` (the fast player), `swings.js`, `candles.py` (the strict player's candles), `pool.js`, `state.js`, `idea_desk.py`, `post_books.py` (posts every idea's book to the Backtest page in one import, source `backtest`) |
| `cockpit/tests/` | Unit tests (`*.test.js`), server tests (`test_*.py`), fixtures and TradingView captures |
| `cockpit/e2e/` | Browser tests. Each test starts its own server on a free port with a temporary journal |
| `indicator/nexus.pine` | The indicator, Pine v6, one file. Never delete or reorder an `input.*`: new inputs go at the end |
| `docs/trading-rules.md` | The trader's rules: the account, the windows, the tools, the trade |
| `docs/concepts/` | The trader's concepts, one file each, `README.md` the index and the states |
| `docs/ideas/` | One folder per idea, `README.md` says what it holds |
| `docs/styles/design.md` | The trading styles: what is shared, what is per style |

## Data

- The raw Kraken 1m history of the 73 markets is `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (7 GB or more), every
  market from its first trade (a futures market from the day Kraken listed it). Only the history keeper inside the server
  writes it. Everything else opens it read only. A new spot market comes in with
  `python cockpit/tools/kraken_history.py import <COIN>` then `fill`.
- The account rules are in `cockpit/data/settings.json`. Never delete it.
- The trader's own data (journal, reviews, accounts, the chart's candle cache) lives in `cockpit/data/`, never in git. No
  picture of any kind goes into git.
- Everything the repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/` through `server/data_home.py` and
  `tools/data-home.js`. `tests/test_data_home.py` guards it.

## Gotchas

- **The trader's server is the one on 1111.** An idea worked in its own folder has one server of its own, on its own port
  with its own data (`python cockpit/research/ideas/lib/idea_desk.py on|status|off <idea> <port>`, no history keeper and no
  detector). Any other probe server runs with `NEXUS_WARM=0` and a copy of the data (`NEXUS_JOURNAL_DIR`) on another port
  and is stopped by its pid when done.
- The server serves `cockpit/web` live: a web change needs a reload. Started by hand, it restarts itself when a file in
  `cockpit/server` changes, so editing the server restarts the trader's running server.
- The server's log is `server/console_log.py`: a background job gets `console_log.job("<name>")`, and its level is read from
  its words ("failed" is an error). Routine ticks are `debug` (file only). A server with `NEXUS_JOURNAL_DIR` logs inside that
  folder, never into the trader's log.
- Every server test imports `test_server` first, so it never touches `cockpit/data`.
- Browser tests share nothing, but run them one file at a time, with `PW_CHANNEL=chrome`.
- Anything that changes size while a page loads must wait hidden until it has its first real value (see `html.booting`
  and `html.top-wait`). `page.spec.js` fails on a layout shift of 0.001 or more.
- Commit headers are 100 characters at most (commitlint). Husky runs the hooks, never skip them.
- Never check out or restore a file with uncommitted edits. Move data you cannot rebuild instead of deleting it.
- Long jobs (history downloads, stress runs, an idea's runs) run detached and write their log to a file.
- An idea's long runs go through `cockpit/research/ideas/lib/pool.js`: one job a coin, side by side, a new one only while
  the free memory stays above the floor, below normal priority. `lib/state.js` answers the chart state from memory for a
  run that asks it for every event. A faster path is used only after it gives the slow path's files byte for byte.

## How the trader teaches

1. He draws his own trades on the Reviews page and writes why in the trade's conversation. His first message is the why.
2. The skill `studying-trade-ideas` (the workspace's `.agents/skills/`, its `references/learning-from-reviews.md`) learns
   each trade into `docs/concepts/`, one file a concept. His words come first, a rule from one example is never coded, an
   open question goes back to him in chart words.
3. A concept is coded only after he confirms it.
4. An idea is built only from confirmed concepts, worked by the same skill in its own git worktree beside the main folder
   (`<workspace>/play-<name>/`, its own branch, server and data). Its files are `docs/ideas/<idea>/`, its code
   `cockpit/research/ideas/<idea>/`, its data `%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`. It comes into the main
   folder only when the trader confirms. See `docs/ideas/README.md`.

The research method, the bar an idea must pass and the honesty rules live in the skill, in one place. Read
`docs/trading-rules.md` before any trading work.
