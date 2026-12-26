# Nexus Cockpit

The trading platform of one trader. Goal: pass the 5,000 USD Kraken prop evaluation, activate the funded account, receive
the first payout.

The Nexus Cockpit is a local trading desk. Since 21 December 2026 the Simulator and Search are hidden (the trader: the
Simulator is proven only once a full system exists that it can rebuild without AI). Every page then opens in one built in,
empty system, `/systems/c_nexusdesk/`, and home is its Live (`server/desk_mode.py`, `e2e/desk-mode.spec.js`). The switch
`simulator` in his settings (Settings, Trading) brings the Simulator back, and test servers keep it on (`NEXUS_SIMULATOR=1`).
With the Simulator shown, its home is the Simulator (`/`, built along `docs/build/PLAN.md`, tracked in
`docs/build/PROGRESS.json` and `PROGRESS.md`, `docs/simulator-design.md` kept as a reference): his simulations (a course in the code), where he trades past days played blind and says why,
so the system learns how he trades. The rail holds the Simulator, Search, Trials, the Chart, Settings and Help. A
simulation he makes a system has its own pages, and those (Live, Reviews, Backtest, Forward, Accounts, Statistics, Improve) answer under `/systems/<id>/`:
`web/system-path.js` reads the prefix off for their code and writes it back. Their old addresses lead to the Simulator.
Its market engine (`cockpit/engine/`) is shared by the page, the backtest and Live. Its server is `cockpit/server/`. The Pine indicator in `indicator/` is left alone unless the trader asks: the Cockpit is the platform.

The repo holds facts and platform features only: no trades, no setups and no trading rules. The trader's own limits
(one trade at a time, which setups earned their place) are his settings and data in `cockpit/data`, never fixed in the
code. The platform measures the chart and plays positions, and knows nothing about how to trade. The only limits it knows are
the firm's three: the account passes at +10 percent, ends at its static floor of -6 percent, and ends on a day that loses 3
percent of the balance that day started with. Live starts paused.

## Commands

| What | Command |
|---|---|
| Install | `npm ci`, `python -m pip install -r requirements.txt` and `-r requirements-dev.txt` (Node 22.13 or newer, Python 3.12 or newer) |
| Check this computer | `npm run doctor` (one line a check, changes nothing) |
| Rehearse a fresh clone | `npm run rehearse -- --from newest` (clone, install, restore the newest backup set, a second desk to ready and its own backup, never 1111) |
| Run the server | `python cockpit/server/server.py 1111`, then open http://localhost:1111 |
| Run it in the background | `npm run background:on`, `background:status`, `background:log`, `background:off` |
| The tray icon | started by the server (`cockpit/tools/tray.ps1`), `NEXUS_TRAY=0` keeps it off |
| Unit tests | `npm run test:unit` |
| Server tests | `npm run test:server` |
| Browser tests, one file at a time | `PW_CHANNEL=chrome npx playwright test cockpit/e2e/<file>.spec.js` (never two runs at once: they share `e2e/.tmp`) |
| Lint and format check | `npm run lint` (ruff) |
| Bundle for `--prod` | `npm run build` |
| Check the Pine script | `npm run validate:pine` |

## Writing

- Plain English, short sentences. No em dash or en dash.
- **Never a semicolon in any text a person reads**: the interface, the server's messages, the docs, the code's comments,
  commit messages and the replies to the trader. Two sentences instead. A semicolon is only ever code.
- Berlin time for every clock time, and only Berlin time. The sessions stay on the clock the Nexus indicator anchors them to,
  so their Berlin hours are one hour earlier in the weeks when the US and Europe change clocks on different dates. The
  offsets are worked out per date (`cockpit/tests/session-clock.test.js`, `cockpit/tests/test_session_clock.py`).
- **Everything is measured in R. Fees are never mentioned, modeled or suggested.**
- Text the application shows goes through `plainText` (web) or `reviews_replies.plain_text` (server).
  `cockpit/tests/plain-text.test.js` guards it.

## Rules that must hold

- **No lookahead.** A value known at a candle's close never changes when later candles arrive.
  `cockpit/tests/engine-edge-cases.test.js` holds every series to it. In a replay the open candle of every timeframe holds
  each minute closed by the moment and none after it, and the live chart draws what a replay of the same moment draws
  (`e2e/chart-truth.spec.js`). A month in a replay is its calendar month (`closeOf`).
- **One code for the backtest, the forward test and Live.** `cockpit/tools/live-vs-backtest.js` must give the same trades
  one for one. The one player of a position is `cockpit/server/position_result.py` `play_strict`. Every trade the detector
  enters counts: the forward test and the records leave none out. The account may leave a trade out only through the
  choosing (below), and every trade it leaves out is logged with its reason and how it did.
- **The scout and the bodyguard.** The detector, the forward test and the backtest (the scout) find and measure every
  trade and know nothing about the account. `cockpit/server/trader_book.py` plays the list it is given in entry order at
  `riskPct` on one or several Kraken accounts at once (`account.count` in his settings, 1 to 20), each on its own balance
  and its own firm's day, against the firm's three limits and nothing else. A trade goes to one free account, never to
  two. A trade no account can take is parked with its reason, and a pass starts the funded account in its slot. A take
  and a cancel on Live name their account. The choosing above it (the bodyguard,
  docs/simulator-design.md decision 31) hands it a shorter list: only setups that earned their place, one trade at a
  time, as the trader's own settings in `cockpit/data` say. It only reads the scout's rows and never changes them.
- **A style is a label.** `cockpit/engine/holding-style.js` names a trade with a result by how long it was held: Scalping
  under 60 minutes, Day trading when it closed the same Berlin day or within 24 hours, Swing trading when it ran longer.
  The thresholds live in that file only. The pages filter and group by the label, nothing decides by it.
- **Nothing moves by itself.** The detector starts paused and the trader starts it. Nothing adds, changes, retires or
  replaces a setup without the trader's word.
- **The Backtest page takes its trades in one import** (`/api/backtest/trades/import`): an import replaces every untouched
  trade of its source. Nothing goes to the Reviews page unless the trader asks.
- **One look for every control.** Reuse the shared classes in the stylesheets of `cockpit/web` (`style.css` and the `style-*.css` after it: `.btn`, `.pill`, `.tabs`, `.review-seg`,
  `.review-dlg`, the global `input` and `select`). Never style a control from scratch.
- **Every drawing is its own, on every chart** (`web/draw-tools.js`). Its id is unlike any other, its style is its own: a template,
  a setting or an undo touches that one only, and the next new one of the tool starts from the last style. A save sends what
  changed (`put`, `drop`, and `back` for an undo that brings a deleted one back) and the server merges it by id. Two tabs on one chart take over each
  other's changes (`hear`). A trial, a playground day, a lab day, a Simulator day and a review keep
  their drawings to themselves, never with the coin's (`e2e/chart-mix.spec.js`, `tests/test_chart_drawings.py`). A change the
  desk did not take is kept in the browser and sent again, after a reload too (`DrawTools.unsaved`, `DrawTools.box`). The
  server remembers a deleted id (`server/drawing_changes.py`), so an older kept change never brings it back
  (`e2e/reviews-drawings.spec.js`, `tests/test_drawing_changes.py`).
- **A drawing's own menu, his templates and the link to one drawing** are in the shared chart code, so on every chart. His
  templates are his data (`server/drawing_templates.py`, `chart-templates.json`), and a built in one he deletes is only hidden.
  Putting on, changing or deleting a template never touches another drawing. A link (`draw=<id>`) in a replay keeps the replay's
  moment, and one of a playground or Simulator day never names a date (`e2e/chart-templates.spec.js`,
  `tests/test_drawing_templates.py`).
- **The chart is a canvas he and Claude read together.** Every tool is a drawing like the rest: `web/draw-shapes.js` says what
  each new one looks like, its key and its group, `web/draw-tools.js` draws and saves them all, `web/tool-rail.js` holds the
  groups' buttons. The list of tools the server takes is `DRAWING_TOOLS` in `server/drawing_changes.py`, one list for every
  store. A selection (`select`) is candles by time: its `run` holds the count, the first open and the last close, and in a replay
  it says nothing of a candle after the moment. A drawing shows in a replay once its first point is reached
  (`e2e/chart-canvas.spec.js`, `e2e/chart-select.spec.js`, `tests/draw-shapes.test.js`).
- **A picture he copies** (`web/chart-share.js`): a PNG of at most 1568 px and 4 MB, opaque, with its own caption, never the
  date of a day that hides it. With every copy the desk keeps the picture and its exact facts (`server/shown_charts.py`: a
  playground day's in `playground/shown`, any other chart's in the data home's `shared`, the newest 50), and
  `tools/playground.py where` prints both. No button sends anything to Claude (the trader, 23 Dec 2026). A deleted selection
  gives its letter back. No drawing wears a mark of who made it, and nothing of Claude's ever changes one of his
  (`tests/test_shown_charts.py`).
- **The flashlight** (`web/chart-light.js`, on every chart): Claude points at a candle, a level, a zone or a part of Nexus and says one line
  (`tools/playground.py light`). The name and the number are read from what the chart drew, a thing it does not show is never lit and its words are
  not shown. It is no drawing, takes no click, is in no picture and goes at his click or Escape. Keep it this simple (`e2e/chart-light.spec.js`,
  `tests/chart-light.test.js`, `tools/light-stress.js`, never on 1111).
- **The chart's right click menu is one shared piece** (`web/chart-menu.js`): rows, a list at the side of any row, a bin beside
  a row, a field in place of a row. A choice or a name in the menu is a side list or that field, never a new dialog.
- **The position he sees is the position he holds.** Its right dot, its reach and its body follow the painted box, to where the
  trade stands or ended (`positionLook`, `e2e/chart-position-edge.spec.js`). Once he drags the right edge the width
  is his (`own` on its point), narrower than the trade too, never held by the stop or the target. The colour follows the
  candles past a stretch without any, and the state names that gap. The records stay strict: a trade open over a gap has no
  known result.
- **The replay never lags** (the trader, 23 Dec 2026). Play moves at the press, and a playing replay writes the page's address
  once a second at most (`e2e/chart-replay.spec.js`).
- **One empty state.** A page or a panel with nothing to show draws `emptyState({ icon, title, text, action })` from
  `cockpit/web/ui-kit.js` (an icon of the sprite, its title, one line of text, at most one button). A "no match" line in a
  search list or a menu is `emptyLine`. Each page writes its empty texts once, in its own `EMPTY` table, and the screen
  shows one at a time. Reviews, Backtest, Forward and Live show no chart while no trade is open
  (`cockpit/e2e/empty-states.spec.js`).
- **One head for every page** (`pageHead` in `web/ui-kit.js`): the title, its text under it, its controls apart at the right
  edge or in a row under the head. Never the three on one line. An empty page is one card down to the window's foot, its
  words in the middle. A page scrolls with the window, never in a box of its own, and its block stands in the middle
  (`e2e/page-frame.spec.js`). Going from one list to another keeps the layout a fresh load has.
- **The chart matches TradingView.** The chart's drawings and the indicator ports are checked against MCP captures in
  `cockpit/tests/fixtures`. Inspect TradingView through the MCP tools. Never change the trader's chart without restoring it.
- **Pixel care.** An icon beside text sits on the text's first line (`align-self: start; height: 1lh`), never centred on
  words that wrap. Nothing touches: spacing comes from the stylesheet's steps (4, 8, 12, 16, 24 px), a row has 8 px or more
  above and below, controls 8 px or more apart. A date and its time, a day and its month, a number and its unit of time never
  part at a line's end (`plainText` joins them). A change of the look is seen in screenshots at 1440, 1024 and 390 px wide,
  read and judged before it is shown or called done, and what a screenshot found wrong gets a test that measures it. Every
  control stays inside its panel at every width (`history-status.spec.js` measures the status panel).
- **Dialogs.** The title and its close icon (`.icon-btn sm`, "Close (Esc)") on one line, the focus on the title when it opens,
  each action a `.btn` with its icon and a verb. The actions are one bar at the foot that wraps, never a button inside a row
  of facts. An action shows only when it can act. A click on the backdrop closes every dialog (`ui-kit.js`). A tooltip is a
  popover (`shell.js`), painted above a dialog and its backdrop (`desk-status.spec.js`).
- **Real facts only.** Every date, time and count the page shows is read from data, never guessed. A duration says when it
  ends ("about 4 hours left, until 23:10"). A fact not known says so, never a made-up date. Each fact once on a screen.
- **Words.** Interface text, documents and messages follow the `plain-english` skill (`~/.claude/skills/plain-english`)
  where this file says nothing more.
- **No window.** A program the background desk or the first load starts opens no console window (`server/no_window.py`,
  `tests/test_no_window.py`). A probe never starts a tray icon (`server/tray.py` `enabled`).
- **Done means tested.** A fix comes with a test that fails without it. Run unit, server, lint and every browser file before
  calling a step done.

## Where things are

| Path | What |
|---|---|
| `cockpit/engine/` | The market engine: `markets.js` (the 73 markets of the trader's Kraken prop list, 66 coins and 7 futures, the one list every part reads), `market.js` (structure, EMA, RSI, the sessions' clock), `nexus-overlay.js` (what the indicator draws), `fvg.js`, `liquidity-swings.js`, `sr-channels.js`, `rsi-divergence.js`, `drawn.js`, `map-events.js` (the market map's events), `entry-state.js`, `position-play.js`, `trade-state.js` (Live's open result in R), `statistics.js` (the Statistics page's numbers), `holding-style.js` (a trade's style label) |
| Chart layers | The fair value gaps, the liquidity swings, the S/R channels and the RSI pane are off by default on every chart (the trader, 23 Dec 2026), one setting away. Of the RSI and the S/R channels nothing else reads: no detector, no backtest, no Claude reading. Volume stays on. A browser test that needs the gaps or the liquidity starts with `partsOn` (`e2e/chart-helpers.js`) |
| `cockpit/server/` | `server.py` is the entry point: the handler, the route table and the start. Each area is a module beside it, and none imports `server.py` (see the rows below). The rest: `candle_store.py`, `position_result.py` (the strict player), `live_detect.py`, `trader_book.py` (the accounts, one or several at once: every trade played on one account against the firm's three limits), `setup_stats.py` (each setup's record), `market_map.py` (read in process for Claude's reading), `desk_mode.py` (the desk with the Simulator hidden), `silences.py` (the exchange's silences), `notify.py`, `markets.py`, `http_utils.py`, `tls.py`, `data_home.py`, `console_log.py` |
| The server's areas | `shared.py` (the paths, the detector, the notifier, the map and the port: what every area reads), `market_candles.py` (the candle store, the stored minutes, the candle route), `settings_store.py` (the settings, the trader's data exported or deleted), `chart_drawings.py`, `drawing_templates.py` (his own templates), `price_alerts.py`, `static_files.py` (the page's files, hot reload), `setup_trades.py` (the backtest and forward trades by setup, each setup's record), `statistics_api.py`, `accounts_api.py` (the book played, a fresh start), `live_runner.py` (the detector's runner, the open trades ended, the day's log), `tray.py` |
| The server's Reviews | `reviews_api.py` (a trade read, locked, its flags and order), `trade_picture.py` (what Claude is shown of a trade), `claude_runner.py` (one call of Claude), `reviews_ask.py` (the trader's questions to Claude). The stores: `reviews_store.py` (the reviews' trades, versions and bin), `backtest_store.py` (the Backtest and Forward lists), `reviews_files.py` (what the stores share), `reviews_flags.py`. What Claude reads: `reviews_claude.py` (the prompts), `reviews_entry.py` (the entry read), `reviews_replies.py` (Claude's answers read back), `reviews_eyes.py` (the chart's reading), `reviews_clock.py` (Berlin time and the sessions), `reviews_moments.py` (the line of moments) |
| The history | `kraken_history.py` (the 1m history) and `history_keeper.py` (its keeper and lock) |
| `cockpit/web/` | The page, plain JS with no framework. `index.html` holds the rail and `main.js` switches its pages. A page's script carries the page's name (`live-view.js`, `chart-view.js`, `reviews-view.js`, `statistics-view.js`, and so on). The Reviews page is ten scripts that share the `ReviewsParts` object, loaded in this order: `reviews-core.js`, `reviews-backtest.js` (also the trade page of Backtest, Forward and Live), `reviews-list.js`, `reviews-trade-parts.js`, `reviews-story.js`, `reviews-trade.js`, `reviews-claude.js`, `reviews-events.js`, `reviews-flags.js`, and `reviews-view.js` last (`ReviewsView`). The stylesheet is seven files in the order of the cascade, `style.css` (the base and the shared controls) first, then `style-tables-and-chart.css`, `style-reviews.css`, `style-settings-and-shell.css`, `style-live.css`, `style-live-head-and-help.css`, `style-screens.css`: a later file overrides an earlier one, and the build joins them into one |
| `cockpit/tools/` | The detector (`detect-live.js`), the candle loader (`history-candles.js`), the history keeper (`kraken_history.py`), the market map builder (`build-map.js`), the entry read (`entry-state.js`), the TradingView tools (`tradingview.js` draws a position, `tv-capture.js`, `tv-switch.js`), the parity tools (`tv-parity.js`, `parity-table.js`, `parity-stress.js`), the chart held against the raw minutes by a second build of every drawing (`chart-check/check.js`, on a probe desk, never 1111), the stress tools (`live-vs-backtest.js`, `day-check.js`, `stress-forming.js`, `lead-forming.js` (how much warning a card's near alert gives), `position-play-stress.py`, `chart-speed.js`), Claude's flags from the command line (`flags.py`), the Blind Trial (`trial.js`, one command a step of the `blind-trial` skill, its trials in `<data home>/trials/<id>/`, `trial_book.py` plays its accounts through `trader_book.book()`, `trial-stress.js` its stress on made up markets), the background server (`background.py`, `tray.ps1`), the bundler (`build.js`) and the trader's settings as the node tools read them (`trader-settings.js`: the near warning) |
| `cockpit/setups/setups.json` | The setups the detector watches, `{"setups": []}` until the trader adds one. Each setup names the module that reads it (`tools/detect-live.js` says the format) |
| The Trials page | `/trials` and `/trials/<id>`: `web/trials-view.js` draws a trial's folder as `server/trials_api.py` reads it, `web/trial-chart.js` opens an example (blind, under an id, cut on the server) or a trade of a result (named) on the chart (`?trial=<id>&n=<k>` or `&trade=<part>:<k>`). Tests: `tests/trial.test.js`, `tests/test_trial_book.py`, `tests/test_trials_api.py`, `e2e/trials.spec.js` |
| The day playground | `/play` deals a random Study weekday of his 7 markets onto the chart. **Every day is blind** (the trader, 23 Dec 2026): `server/blind_days.py` gives it an id, moves its time back whole weeks into 1996 to 2005 (the same Berlin and New York clocks), its price to 100 and its volume to a usual candle, starts the chart 52 weeks before it, ends it 26 weeks after it (before the exam year) and has no month. The market's name on the chart is `BLIND`, its candles come from `/api/playground/candles`. The truth stands only in `cockpit/data/playground/sealed.txt`: never open it, never name a day's market or date, not to him either. Address: `/chart/BLIND/5m?play=1&b=<id>&d=<the shown day, base 36>&t=<minutes from its 00:00>`, and one of before leads to its blind day. The chart alone, no side, every control in the replay bar (Start over at 01:00, previous, next and random day, Leave, no flag). The replay goes back and forward past the day, to those 26 weeks, and there is no way out of it. He talks with Claude outside the platform. The page keeps his drawings with the day, each save only what changed, so two pages on one day never write over each other. `tools/playground.py` is Claude's side, by commands and never by clicks, behind a wall (Claude knows old charts by heart, so a blind day shows it no candle, no price and no screenshot, until he is done with it: `open`): `deal`, `where`, `read` (`tools/read-chart.js` says what the chart's own code sees, `engine/supply-demand.js` is his zone rule), `candles`, `go`, `zone`, `near` (the closest demand and supply, by code), `map` (every timeframe's zones, none on another, and the ways A and B), `watch` (plays on to the next step of his way of reading, by code, `lab/reader.js`: a 4H turn, a zone that holds, a zone that breaks, only to a clean zone, noted in `playground/reads.jsonl`. `lab/reader_count.py` counts the same script on every Study week, beside random entries), `show` (Claude's own reading by purpose, `tools/clean_drawings.py`: places, ways, entry, trade, each on the timeframes where it has a size, refused when names or boxes would lie on each other), `script --show` (the day traded by code in front of him like a tutorial: his chart plays instead of jumping, each zone comes once the chart is on its own timeframe, one box a side with the bigger zone as an outline, A and B always both, a line of words under the candles, `engine/supply-demand.js` `near`), `say`, `deal school` (a calm day in one more disguise, stretched and half of them upside down, the only blind day Claude may look at in his Chrome, its weekly in words only), `yes` and `no` (his word, kept in `playground/zones.jsonl`), `pos`, `play`, `score` and more (`-h`). The open page follows within a second. A day played further says NOT BLIND. `tools/blind_stress.py [days]` holds random days against the truth. The Blind Trial's examples are blind the same way. Tests: `tests/test_day_playground.py`, `tests/supply-demand.test.js`, `tests/read-chart.test.js`, `e2e/day-playground.spec.js` (`seedBlind` in `fixtures.js`) |
| `cockpit/lab/` | The lab: the scripts that count an idea on the history (`npm run test:lab` runs its tests), the school (`school.py`: a Claude reads random charts in disguise and decides, its results in the `blind-trial` skill's `references/school.md`), its watch on live candles (`watch.js`, kept by `server/lab_watch.py`) and its playground (`PLAYGROUND.md`, read by `server/lab_playground.py` and `web/lab-playground.js`). The training, concept by concept (the `blind-trial` skill, `references/where-we-are.md`): `train.py` and the played rounds `played.py` (structure), `swings.py`, `levels.py`, `taken.py` (liquidity), dealt by `deal.py`, and `story.py`, a finished chart told as a tutorial. Each concept has one reader (`concepts.js`, `swing.js`, `levels.js`, `sweeps.js`, `turns.js`, `vees.js`), a judge that shares no code with it and reads the raw minutes (`*-check.js`), and a count over years (`*-years.js`) |
| `cockpit/tests/` | Unit tests (`*.test.js`), server tests (`test_*.py`), fixtures and TradingView captures (`fixtures/`) |
| `cockpit/e2e/` | Browser tests, several files a page: `reviews-*.spec.js` (page, talk, story, position, replay, backtest), `desk-*.spec.js` (live, trades, chart, pages, shell), `frame.spec.js` (the rail, the system addresses, the footer), `simulator.spec.js` and `simulator-day.spec.js`, `simulator-status.spec.js` (the status line, panel and strip in this frame, the days not ready yet, a day kept over a restart), `chart-truth.spec.js` (the chart against a made up market whose every minute the test knows), `chart-controls.spec.js` (the keys, the settings dialog, the picture, a drawing kept while the desk is away), `chart*.spec.js` (chart, drawings, replay, speed, edge cases, stress), `empty-states`, `trials` (the Trials page), `history-status` (the top bar's loader and the status panel's history), `page`, `app`, `alerts`, `speed`, `dev-reload`. Helpers are in `fixtures.js`, the `*-helpers.js` files and `fake-coins.js` (made up coins that break indicators, for the chart's edge case and stress files). Each test has its own server on a free port with a temporary data folder. A worker starts its next test's server while a test runs (`serverPool` in `fixtures.js`). Each server holds a graduated test system: a system page's address in a test is `${SYS}/live` (`test.use({ system: false })` leaves it out) |
| `indicator/nexus.pine` | The indicator, Pine v6, one file. Never delete or reorder an `input.*`: new inputs go at the end |
| `indicator/` (the rest) | The Pine sources the chart's ports are checked against: `liquidity.pine`, `rsi.pine`, `sp-rs.pine`, and `validate.sh` |
| `docs/` | Notes for people, never read by the code but for three files. `simulator.md` (how the Simulator and its data work) and `simulator-design.md` (its design and decision log, read by `e2e/words-helpers.js`). `design.md` (the look's standing decisions). `build/` (the Simulator's build: `PLAN.md`, `UPDATE-1.md`, `plan-additions.md` and the plans after them, the tracker `PROGRESS.json` and `PROGRESS.md`, the decision log `DECISIONS.md`, and `split.json`, the history split the server and the tools read). `research/` (the trader's idea register and each idea's folder: `london/LEDGER.md` is read by the playground) |
| Root | `README.md`, this file, `LICENSE` and the tools' configs only. A note goes under `docs/`. Notes of finished work sessions are kept on the branch `archive/notes-2026-12`, never in the tree |

## Data

- The raw Kraken 1m history of the 73 markets is `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (7 GB or more), every
  market from its first trade (a futures market from the day Kraken listed it). Only the history keeper inside the server
  writes it, and the first load (`tools/first_load.py`), which the server starts by itself when there is no history or a
  load did not end: archives, trades, the higher candles, the check against Kraken's own candles, then the map
  (`npm run first-load` says its state and starts it when it has not ended, `npm run first-load -- status` only says). Everything else opens it read only. A new spot market comes in with
  `python cockpit/tools/kraken_history.py import <COIN>` then `fill`. After any break the keeper fills the gap by itself.
  A backup set (`server/desk_backup.py`) is the whole desk of one moment: the history, the map, the trader's data
  (`cockpit/data` less the candle cache) and the setups, every file's SHA-256 in its record. The desk makes one once every
  market is ready, then one a week, the newest kept beside the history, and copies it to the folder named in
  Settings (`backupCopyTo`, Google Drive for the trader), checked file by file. `kraken_history.py backup [FOLDER]` makes one by
  hand, `verify SET` checks one. `python cockpit/tools/kraken_history.py restore SET` checks every file, then puts the set
  back with the desk stopped, moves what was there aside (asking first) and leaves the gap to the keeper.
- **The gate.** Every page but Help and Settings opens only when every market is loaded, checked, mapped and current
  (`/api/status` `ready`, `status_api.desk_ready`). Until then one screen says what is under way and the time left, and the
  page asked opens by itself (`e2e/gate.spec.js`). Nothing reads a market's map before it is built (`MarketMap.built`). What was measured and decided about the data is in `docs/simulator.md`, The market data.
- The firm's account numbers (`size`, `passPct`, `floorPct`, `dayLossPct`) and the risk a trade (`riskPct`) are in
  `cockpit/data/settings.json`. Never delete it. A key the file still has from before is ignored.
- The trader's own data (reviews, accounts, the chart's candle cache) lives in `cockpit/data/`, never in git. No
  picture of any kind goes into git. The reviews and the Backtest and Forward trades are in `cockpit/data/reviews/`
  (`trades.json`, `backtest-trades.json`). The folder under its name of before is moved there once when the server
  starts (`reviews_files.move_old_data`, `tests/test_data_move.py`).
- One name for one thing: a page's files, classes, ids and routes carry the page's name, and an API path starts with its
  area (`/api/reviews/...`, `/api/backtest/trades...`, `/api/statistics/...`, `/api/setups/records`). A page address of
  before (`/stats`, `/review`, `/backtest/found`) forwards to the page's own. Browser storage keys keep their names.
- Everything the repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/` through `server/data_home.py` and
  `tools/data-home.js`. `tests/test_data_home.py` guards it.

## Gotchas

- **The trader's server is the one on 1111.** Any other probe server runs with `NEXUS_WARM=0` and a copy of the data
  (`NEXUS_JOURNAL_DIR`) on another port and is stopped by its pid when done.
- The server serves `cockpit/web` live: a web change needs a reload. Started by hand, it restarts itself when a file in
  `cockpit/server` changes, so editing the server restarts the trader's running server.
  New code is started on trial first, and while it cannot start the running server goes on. Windows looks every minute that the
  background server runs (`server.Supervisor`, `tools/background.py`). Still, save a server file whole, never halfway through a change.
- The server's log is `server/console_log.py`: a background job gets `console_log.job("<name>")`, and its level is read from
  its words ("failed" is an error). Routine ticks are `debug` (file only). A server with `NEXUS_JOURNAL_DIR` logs inside that
  folder, never into the trader's log.
- Every server test imports `test_server` first, so it never touches `cockpit/data`. A test that replaces a function or a
  path replaces it on the module that owns it (`server.shared.REVIEWS_DIR`, `server.reviews_api.play_position`).
- Browser tests share nothing, but run them one file at a time, with `PW_CHANNEL=chrome`. Three workers by default
  (`PW_WORKERS` sets another number): the laptop's cores are full at three, more workers are not faster and hold more
  memory (6.5 GB at the peak with six).
- A value the server keeps in memory is kept until its file changes (the file's time, size and id), and has its test in
  `cockpit/tests/test_speed_guards.py`: write, then read gives the new value. The review trades (`reviews_store._read`),
  the Reviews list's answer (`reviews_api.reviews_trades_answer`) and the backtest trades are kept this way.
- Anything that changes size while a page loads must wait hidden until it has its first real value (see `html.booting`
  and `html.top-wait`). `page.spec.js` fails on a layout shift of 0.001 or more.
- The rail has two states from 768px wide: its icons only (`html.rail-icons`, the default) or open with the names. Only the
  fold button switches it, remembered as `nexusRail` (`"full"` open, anything else the icons). `index.html` sets it before
  the first paint. No page and no width may fold or open it (`desk-shell.spec.js`).
- The Nexus table says whose it is: `#cvTable` carries `data-for` (coin, the chart's timeframe, the moment or `live`) and
  `aria-busy` while its rows come, and the chart keeps `state.full` once its drawings use every higher timeframe. The speed
  tests wait on them (`chart-speed.spec.js`, `chart-stress.spec.js`). `CandleClient` keeps an answer 5 s and lets go of
  older ones at the next request. A replay asks windows of the past wider so its steps share them
  (`tests/candle-client.test.js`).
- A live answer that reaches now waits on Kraken (seconds on a slow network). Nothing on a live switch waits for it before
  its first paint: the chart and the live table paint from `fetch=0` (the stored candles, at once, its forming candle built
  from the stored minutes, never a Kraken call), then the full answers fill in. Between full reads the live table folds the chart's own price into each timeframe, with no request (`chart-view.js` `followPrice`). The table's `data-stage` is `stored`, then
  `full` (and `aria-busy` false). `CandleClient` sends at most three full answers at a time, so a stored one always finds
  one of the browser's six lines free (`chart-speed.spec.js` delays every full answer 3 s).
- A watchlist row opens its coin wherever it is clicked (`chart-watchlist.spec.js` clicks every cell). Test a click on a
  cell with the mouse and with `element.click()`: an element laid over a row takes the mouse but not a click on the cell.
- Commit headers are 100 characters at most (commitlint). Husky runs the hooks, never skip them.
- Never check out or restore a file with uncommitted edits. Move data you cannot rebuild instead of deleting it.
- Long jobs (history downloads, stress runs) run detached and write their log to a file.
