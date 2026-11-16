# Nexus Trading Indicator: the Nexus Cockpit

Owner: Nabil Mediouni. Goal: pass the 5,000 USD Kraken prop evaluation, activate the funded account, receive the first payout.

This repo is the trading platform: the TradingView indicator and the Nexus Cockpit, a local trading desk with the chart, the
detector, the journal, the reviews and the Backtest page. It also holds the tools to study the trader's trade ideas one at a
time. It starts with no research results, no setups and no trades. Live starts paused.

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

- **Levels.** A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. A zone or an S/R
  channel is used on its first touch. A level touched before a window opened is dead for that window. Only
  `cockpit/engine/level-ledger.js` decides whether a level was used.
- **No lookahead.** A value known at a candle's close never changes when later candles arrive.
  `cockpit/tests/engine-edge-cases.test.js` holds every series to it.
- **One code for the backtest, the forward test and Live.** `cockpit/tools/live-vs-backtest.js` must give the same trades
  one for one. The one player of a position is `cockpit/server/lab_result.py` `play_strict`.
- **Nothing moves by itself.** The detector starts paused and the trader starts it. Nothing improves, retires or replaces a
  setup without the trader's word. `cockpit/setups/setups.json` starts as `{"setups": []}`.
- **The trader's words decide an idea's event, exactly.** Their own trades teach the checklist (the
  skill's `teacher-trades-and-checklist.md`): the checklist must find them, and is proven only on days they did not pick.
  Every entry fills inside the window the idea names.
- **Honest research.** Rules and thresholds are written before the run they govern. Every try is counted. P values come from
  whole days resampled. A random entry after the same event is the baseline. A sealed period is read once, at the end. A
  result that does not hold is reported with its numbers.
- **The Backtest page takes an idea's trades in one import** (`/api/lab/findings/import`): an import replaces every untouched
  finding of its source. Nothing goes to the Reviews page unless the trader asks.
- **One look for every control.** Reuse the shared classes in `cockpit/web/style.css` (`.btn`, `.pill`, `.tabs`, `.lab-seg`,
  `.lab-dlg`, the global `input` and `select`). Never style a control from scratch.
- **Indicators match TradingView.** The chart's drawings and the indicator ports are checked against MCP captures in
  `cockpit/tests/fixtures`. Inspect TradingView through the MCP tools. Never change the trader's chart without restoring it.
- **Done means tested.** A fix comes with a test that fails without it. Run unit, server, lint and every browser file before
  calling a step done.

## Where things are

| Path | What |
|---|---|
| `indicator/nexus.pine` | The indicator, Pine v6, one file. Never delete or reorder an `input.*`: new inputs go at the end |
| `cockpit/engine/` | The market engine shared by the page, the backtest and Live: `markets.js` (the 73 markets of the trader's Kraken prop list, the one list every part reads: 66 coins and 7 futures), `market.js` (structure, EMA, RSI, the New York offset), `killzone-setups.js` (sessions, day levels), `level-ledger.js`, `fvg.js`, `order-blocks.js`, `sr-channels.js`, `liquidity-swings.js`, `concepts.js`, `features.js`, `position-play.js`, `journal.js`, `prop-math.js` |
| `cockpit/server/` | `server.py` (pages, APIs, the detector's runner), `kraken_history.py` (the 1m history and its keeper), `lab_result.py` (the strict player), `live_detect.py`, `lab_store.py`, `trader_book.py`, `data_home.py` |
| `cockpit/web/` | The page, plain JS with no framework. `index.html` holds the rail and `main.js` switches its pages: Live, Chart, Reviews, then Backtest, Forward, then Accounts, Statistics, Improve, then Help and Settings |
| `cockpit/tools/` | The detector (`detect-live.js`), the candle loader, the history keeper, the TradingView bridge, the parity and stress tools |
| `cockpit/research/ideas/` | `lib/` is the shared code of every idea. `lib/post_books.py` posts every idea's current book (each idea's `book_post.py`) to the Backtest page in one import |
| `cockpit/research/` (the rest) | Research code that the app, the tools and the tests import (`lib/`, `edge/`, `audit/`, `autopsy/`) |
| `cockpit/tests/` | Unit tests (`*.test.js`), server tests (`test_*.py`), fixtures and TradingView captures |
| `cockpit/e2e/` | Browser tests. Each test starts its own server on a free port with a temporary journal |
| `docs/` | `trading-rules.md`, `catalogue.json` (entries, stops, targets), `concepts/` (the trader's concepts learned from his reviewed trades, one file a concept, `README.md` the index and states), `ideas/` (one folder per idea) |

## Data

- The raw Kraken 1m history is `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (7 GB or more), every market from its first
  trade (a futures market from the day Kraken listed it). Only the history keeper inside the server writes it. Everything
  else opens it read only. A new spot market comes in with `python cockpit/tools/kraken_history.py import <COIN>` then `fill`.
- Everything the repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/` through `server/data_home.py` and
  `tools/data-home.js`. `tests/test_data_home.py` guards it.
- The trader's own data (journal, reviews, accounts, screenshots, the chart's candle cache) lives in `cockpit/data/`, never in
  git. No picture of any kind goes into git.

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
- Browser tests share nothing, but run them one file at a time.
- Anything that changes size while a page loads must wait hidden until it has its first real value (see `html.booting`
  and `html.top-wait`). `page.spec.js` fails on a layout shift of 0.001 or more.
- Commit headers are 100 characters at most (commitlint). Husky runs the hooks, never skip them.
- Never check out or restore a file with uncommitted edits. Move data you cannot rebuild instead of deleting it.
- Long jobs (history downloads, stress runs) run detached and write their log to a file.
- An idea's long runs go through `cockpit/research/ideas/lib/pool.js`: one job a coin, side by side, a new one only while
  the free memory stays above the floor, below normal priority. `lib/state.js` answers the chart state from memory for a
  run that asks it for every event. A faster path is used only after it gives the slow path's files byte for byte.

## How a concept is learned

The trader teaches his methods through his own trades: he draws them on the Reviews page and writes why in the trade's
conversation. The skill `studying-trade-ideas` reads each into `docs/concepts/` (`references/learning-from-reviews.md`):
his words first, a rule from one example is never coded, an open question goes back to him in chart words. A concept is
coded only after he confirms it, and an idea uses only confirmed concepts.

## How an idea is run

Everything of an idea lives in its own folder, `docs/ideas/<idea>/`: the prompt with the trader's words, the rules, the map,
the ledger, the progress, the rounds and the report. Nothing of it sits at the root or outside the repo. A confirmed idea is
`idea-<nn>`, an experiment is `play-<name>` (its prompt says "Status: experiment"), with the same files, and keeps its folder
when it ends, as its closed record. An experiment is worked on its own branch, in its own folder beside the main folder
(`<workspace>/play-<name>/`, a git worktree), with its own server and its own data, and comes into the main folder only when
the trader confirms they want it. Every idea has a real name (its window and its event), never only a number.
The trader tells the idea in one prompt in a session opened in the workspace. The skill `studying-trade-ideas` (the
workspace's `.agents/skills/`) creates the idea's folder and files from its own templates, counts every possible trade,
reads what the market did, and gives the `/loop` line. The trader's criteria in that skill are the bar for every idea:
The research protocol, the
reading, the conclusions, the honesty and the clean implementation rules live in the skill, in one place.
Its code is `cockpit/research/ideas/<idea>/` and its data
`%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`. Read `docs/trading-rules.md` and `docs/ideas/README.md` first.
