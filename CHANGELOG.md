# Changelog

## 2026-11-06, the Asia level study: the event is a coin flip, no family meets the bar on discovery

- `ASIA_LEVEL_STUDY_PROMPT.md` run under `/loop`. Code in `cockpit/research/asia-level/` (events.js, forward.js, map.py,
  signals.js, play.py, pool.py, losses.py, cut.js, second_reading.py, cockpit.py), tests `asia-level-events.test.js`,
  `asia-level-forward.test.js`, `test_asia_level_play.py`, docs in `docs/research/asia-level/`.
- The event table: 3,908 events of 23,046 Asia levels on 14 coins, the ETH 2026-11-01 check at 09:33 Berlin, the cut test
  and the second reading from the words on 1,000 events each, the confirmation half sealed.
- The map (A1, A2): 49.5 percent reversal 6 hours after the touch, a random London minute of the same day 49.6, nothing of
  6,027 readings and pairs survives the correction with the day clustering.
- The families (A3 to A6): 530 tries over three rounds, the best 48.5 (reversal) and 53.1 (continuation, Mondays, not
  steady) against the bar of 60. Fresh agents doubted every phase, eight defects fixed with tests.
- `report.md`: the report to the trader. The two base variants' discovery trades on the Backtest page, source autopsy.

## 2026-11-05, idea 1 of "trades like mine" run on discovery, F19

- `MY_TRADES_PROMPT.md`: the method of the new track. `idea-01.json`: the rule, fingerprinted before the run.
- `cockpit/research/my-trades/idea01-find.js`, `idea01-play.py`, `idea01-losses.py`, `idea01-cockpit.py`: the finder on the
  engine, the player on `play_strict`, the losses by the six steps, the trades into the Cockpit.
- F19: 38 percent at 1.5R on 2,172 trades, failed. Round 2 written (`idea-01-r2.json`, 576 variants).
- Round 2 run (`296f154`): median 38.3, no variant near the bar, F20: idea 1 ends, 960 tries.

## 2026-11-05, part B of the trader's decision done, the track "trades like mine" set up

- The method frozen: the 21 changes since phase 3 and the two PBO readings in rules.md 2026-11-05 20:40 (B.1).
- The disk guard of the job queue, 50 GB (B.3). The cut test goes on from a checkpoint (B.2), running as build2-cut-3.
- The forward settle plays by the backtest's strict player, `lab_result.play_strict`, with the coin's tick and the store's
  holes (task 2.10). `lab_result.tick_of_rows` reads a tick from 1m candles.
- 201.8 GB of proven working files removed, free space 94 to 282 GB (B.4). Build 1 kept: its rebuild is not proven.
- The big search paused with its exact state in progress.md (B.7).
- `cockpit/research/my-trades/track.py`: the new track's own folder, the history read only, every target played by the
  strict player (C.1).

## 2026-11-05, the search keeps its results and rebuilds the rest (rules.md 2026-11-05 20:21 part B points 5 and 6)

- Part B point 5, the proof before any removal: FTime:LTA@BeforePM rebuilt from its rule into another root (the original
  untouched), recounted with the same code: every world file, the base, the traces and the counts byte identical. The world
  of HC (top down's chain) rebuilt the same way: every file it shares with the kept world byte identical.
- `planted.slim_world` and `restore_world`: after a unit's counts or heads, `joint.py` keeps `world.json` with the sha256 of
  each cell file and lets the cell lists, the base and the traces go. A rebuild is checked byte for byte before it is used.
  `--keep-world` keeps a world whole.
- `planted.Engine(trace_files=False)`: the merges of the shuffles are rebuilt from their seed, no trace files.
- `ideas.build_ideas_world`: a child world points to its parent's trade table (`tableOf`), a one factor world to the codes
  file (`codesOf`), nothing copied.
- Proven on FApproach:LTA@BeforePM and I:LTA@BeforePM: counts byte identical to the kept ones, a world from 573 MB and
  2.4 GB down to its `world.json`.

## 2026-11-05, the second pass counted and its planted tests, the third pass

- `reading.js` writes the six columns of each level and timeframe beside its table and reads the chart touches, `cut.js`
  covers them (rules.md 2026-11-04 01:01).
- `joint.py`: `kinds-derive` (the counts kind by kind of a unit of one kind), the planted test at a bar kind by kind
  (`other_heads_by_kind`, `Engine.sent` caps a unit of one kind at its share), the third pass (rules.md 2026-11-05 04:22, 06:52).
- F18: of the second pass's new parts only the trader's ideas meet the planted mark (16 of 20). One factor, the chart levels,
  top down and the chain leave the bar.

## 2026-11-04, the second pass built: the rest of the catalogue before batch 1

- rules.md 2026-11-03 23:08 to 2026-11-04 04:16: batch 1 waits for the whole catalogue, the cost and the order (task 3.23),
  the 14 named families, the second pass and its planted tests, the shuffles' check of a small unit.
- `search/ideas.py`, `ideas_check.py`: the trader's ideas as units of their own (I:<unit>), 0 differences against ideas.js.
- `search/named.py`, `london.py`, `london_orders.js`, `02_common/named_e.js`: the named families as unit N, every order
  settled by the one player.
- `02_common/chart_touches.js`, `touches.js --chart`: the 26 other chart levels (unit LBC). `02_common/topdown.js`,
  `htfchain.js` and their runner kinds (units TD and HC). `02_common/lturn_reading.js` and `search/factors.py`: one factor
  (units F<step>:<unit>). `ideas.js` reads the chart touches, top down and the chain.
- `planted.Engine.candidate`: an ideas or one factor unit's parents are never candidates. `joint.py --pass 2`: 48 units and
  more, into joint-pass2, the first pass's files kept as written.
- Fixed: a world built from another no longer copies its parent's saved base (177 GB filled the disk at 06:08).

## 2026-11-02 to 2026-11-03, the screen unit by unit on build 2, tasks 4.1, 4.3, 4.5 and 4.7 done

- `search/screen.py`: the shuffle's top band opened, a band of fewer than 2 days joins the band below, a trade takes the trade
  at the same relative place on its source day (F14, rules.md 2026-11-02 22:21).
- `search/joint.py`: the joint bar of the planted test (`Engine.set_joint`, step `planted`, rules.md 2026-11-03 04:55) and the
  PBO over every unit (step `pbo`, 06:59 point 3). F15: 131 real heads against 98.5 shuffled, planted 20 of 20.
- `search/levers.py`: task 4.3, the levers on the 100 merged heads (F16, rules.md 05:55).
- `search/exits.py`: task 4.7, the time to exit card and the 36 hour verdict, each world trade found again in its runner table.
- `search/cards.py`: task 4.5, the ablation and the shortlist cards with both PBO lines (rules.md 06:59).
- The shortlist written once, 100 cards (F17, E6): no factor dropped, 98 at 95 percent within 36 hours, the PBO of the
  pool of all 24 units 0.099 under 0.25.
- `planted.replace_soon`: a rename refused by the virus scanner is tried again for up to 10 seconds.

## 2026-11-01, the trader's additions of 2026-11-01 in the catalogue

- `tools/catalogue.py`: the liquidity turn on a closed 1m and a 4H CHoCH (parts LTX, LTAX, LTHX, 3,960 rows) and the top down
  on a 1m CHoCH, a 1m BOS and a 4H CHoCH (66 rows), all after the 6,562 rows of build 2, which keep their ids and order. The
  new kind `trader_ideas` (11 ideas, 20 factors, 90 states) and the field `card` (the time to exit, the 36 hour rule).
- `docs/research/rules.md` 2026-11-01 15:40 holds the readings, `docs/tasks.json` the tasks 3.12 to 3.23 and 4.7.
- `tests/test_catalogue.py` compares the old rows with the catalogue of commit `ae101bb` and checks the new counts and words.

## 2026-11-01, task 3.10: the verification pass of the planted edge test

- `planted.py --plan verify`: the seed 20261103 (a later pass seed is multiplied by 10^8 so no run takes a seed of pass 4),
  the pass and null pairs 20 runs each, the harder plant (`hard-p60-D150`, the complement planted at 55 percent on the odd
  runs), the weekly null copy (`null-week`, whole weeks within each year, each kind's lift beside it), the neighbours
  (`cap60`, `block3`, `block10`, `bar25`, `bar35`), the PBO on the base and on a planted world (`planted/pbo.json`),
  `--wait-for` to start after another job.
- `cap_shares` keeps one head per kind, `shortlist.cap` sends a named family beside its head outside the cap.
- Each part has its test in `tests/test_search_planted.py` and `tests/test_search_shortlist.py`. The readings are dated in
  `docs/research/rules.md` (04:50). Pass 4's run files are in `builds/1/research/search/planted-pass4/`.

## 2026-10-31, the loops of phases 1 and 2

- Phase 1's doubt step was the Fable review of the strict player (20,000 random trades, the twins agree, five flaws fixed,
  rules.md 13:00). Its completeness step ran with phase 2's on 2026-10-31: it found `docs/concepts.json`,
  `docs/experiments.jsonl` and the build's data fingerprint missing. All three are written now
  (`tools/build_fingerprint.py`, build 1's fingerprint 5d52512a). Open by design: the confirmation, validation and exam
  sets are built later (rules.md 15:30), the forward test's settle moves to phase 10 (task 2.10), `experiment.py cockpit`
  runs live with the first discovery experiment (task 2.6).
- Build 1 is proven: the cut test, the second readings and the levels against the independent calculator (rules.md 21:15).

## 2026-10-31, task 3.9: the method after the first planted edge test

- The equal split: discovery 2022-04-25 to 2024-04-24, confirmation 2024-04-25 to 2026-04-24 (`events.js` SETS, the three
  checks, `runner.SETS`, `FULL_RUN_PROMPT.md`). The runner reads build 1's discovery tables to day 2670 (`cut_day` in
  `load_table`, `load_cells`, `MemberReader`, `load_summary_run`, the per coin sums rebuilt by `build_cut`).
- Point 5 against the complement (the parent's sums minus the child's, at least 20 trades) in `ScreenRun`, `SummaryRun`
  and the planted engine. The calibration's target is the cap of batch 1 (100 heads).
- The planted edge test: the hosts in turn from three lists with point 1, found and pointed, the screen kind by kind when
  the calibration stays over, 20 runs for the pass and null pairs, the host's numbers on every point in each run file, the
  engine on the coin by coin liquidity turn (one cut world, members read from disk, the base kept and sealed). The readings
  are dated in `docs/research/rules.md` (23:30).

## 2026-10-31, phase 2 under way: the holes, one player, R only, build versions

- The holes of the history (`tools/history_holes.py`): none outside the covered ranges, but 115 exchange silences inside them
  (15 minutes or more without a BTC trade, up to 411 minutes). A silence is a hole for every coin (`engine/silences.js`,
  `server/silences.py`, the candle store's 1m holes, the builder's play cut at it). Findings F1 and F2 in `docs/findings.md`.
- The order's rules in the one player (`cancelOnTarget`, `expiresAt`, 20 strict cases), the builder held to them.
- R only: `edge-lib.js` charges no fee.
- Build versions (`NEXUS_BUILD`), the learning years split into the discovery and confirmation sets, the build driver
  `02_common/build_set.js`.
- The aim in numbers (`tools/aim.py`), computed twice: 60 percent at 1.5R with three signals a day is about 35 passes a year
  on independent trades.

## 2026-10-31, the research run starts: phase 1

- The branch `research-run`, made from `main`. `docs/tasks.json` holds every task of the twelve phases with its check.
- The position player's strict mode, in both twins (`engine/position-play.js`, `server/lab_result.py`) with its own shared cases
  (`tests/fixtures/position-play-strict-cases.json`, 11 cases): a limit and a target need a trade through by one tick, the stop
  a touch, a market entry fills at the next 1m open, both in one minute is the stop. The touch rules stay the default for the
  chart and the review page. The decision is in `docs/system.md`.
- `docs/system-map.md`: every page, API, engine module and tool, and how a setup travels through the cycle.
- The strict mode after its review (Fable, 20,000 random trades, the twins agree on all): a fill already beyond the stop or
  the target is "no trade" with its why, a limit fills on any trade through (as the builder reads it), a missing target or
  open is refused, 16 shared cases. Dated in `docs/research/rules.md`.
- A fresh start is paused (`SETTINGS_DEFAULTS`), as `CLAUDE.md` says. The top bar's status keeps room for "Connecting", so
  the first answer (Paused, Live) no longer moves the bar (the page test caught the shift).

## 2026-10-31, the liquidity turn in the research

- The trader's concept, shown on five BTC 15m shorts: an earlier session's high or low taken (before the window or inside it),
  the first 15m or 5m CHoCH against it (inside the window or after it closed), the come back entry, the stop beyond the sweep,
  1.5R, a bias that can be mixed. It is the first family of `FULL_RUN_PROMPT.md` (section 5), with the trader's answers on the
  take's age, the level's first touch, the second CHoCH and the come back.
- `cockpit/research/liquidity-turn/`: the trader's account of each trade, the simulation on the Cockpit's engine (it finds all
  five, and 12 more signals the trader did not take) and its result.
- `FULL_RUN_PROMPT.md` section 2, points 10 and 11: one position player decides every outcome (with the strict mode of point 7
  built into it), and a missing minute makes a trade unknown, never a result.

## 2026-10-31, the position tool: one player, missing minutes, TradingView's look, the risk to reward, the arrow keys

The trader: a BTC short (`/trade/mine|1793438234215|327603`, entry 78401.43, stop 78700.63, target 77952.63) showed "Entry
price not reached" and no green block, while the 15m candle at 07:30 UTC had traded through its entry.

- **Root cause.** The 1m minutes of those hours were not in the history yet (the keeper was catching up), and three players
  read missing minutes as a quiet market: the server's (`lab_result.py`), the review's badge (`chart-view.js`) and the
  position drawing (`draw-tools.js`, which also kept that first answer for good). The trade itself won: filled 07:30 UTC,
  target 07:44 UTC, +1.5R.
- **One player.** `engine/position-play.js` (`play` and `walk`) is the one rule for the chart's badge and the drawing, held to
  the same shared cases as the server's player (`tests/fixtures/position-play-cases.json`, `tests/position-play.test.js`,
  `tests/test_position_play.py`). The candle store answers with `holes`, the minutes it has no candle for. A missing minute
  gives "unknown" from that minute, never a result: the badge says the minutes are not in yet, the drawing stops there and
  asks again every 20 seconds, `lock_trade` answers `not_ready` instead of fixing a result on missing minutes.
- **TradingView's position tool, read through the MCP.** It fills on the first bar from its start whose range holds the entry,
  closes on the first bar from the fill that reaches the stop (checked first) or the target, on the chart's own timeframe, and
  draws a block from the fill bar to the close bar in the zone's colour with its transparency cubed. The Cockpit decides on the
  1m minutes, so every timeframe shows the same trade. The block now has TradingView's colour, an arrow at the end of its
  dashed line, and at least one candle's width (a trade that filled and ended inside one 15m candle drew a few pixels; on
  TradingView it draws nothing).
- **The risk to reward box.** "Risk/reward ratio: 1.50" beside the entry line in the target zone, as TradingView's middle
  label, while the position is hovered or selected, so it never covers the chart at rest.
- **The arrow keys** move the selected drawing as in TradingView: one candle sideways, one price tick up or down, the whole
  drawing at once, one undo a press, never a locked one. Shift moves ten. While a drawing is selected the arrows are its own.
- **Locking on missing minutes.** On the trader's server (a history there) a lock waits for the minutes (`not_ready`), except
  a system trade still on the system's own position, which keeps the result the scout measured live. A server with no history
  at all (tests, probes) keeps the lock with the result "unknown", which the page says in words. The browser fixtures answer
  1m as stored and empty instead of failing.
- **Stress tool.** `cockpit/tools/position-play-stress.py --n 300`: random positions on the real history, the two players
  agree, holes never give a wrong result, a 15m touch of the entry is a 1m fill: 0 failures.

## 2026-10-27, the screenshot reader removed

- The trader: no screenshots, the Cockpit works as data. The chart reader that judged screenshots (`03_reader/shoot.js`,
  `s32_draw.py`, `judge.py`) and its four test files are removed, kept outside the repo in
  `%LOCALAPPDATA%/nexus-research/retired/screenshot-reader/`. Every check that the research reads the chart the way the
  Cockpit draws it now compares the chart's own data (`snapshot()` and the direction table on the Cockpit's replay, or the
  same engine modules in node) with the research's numbers.

## 2026-10-27: the clean start

A clean copy of the Nexus Cockpit for the killzone research from zero, exported with `git archive` from the first Cockpit
(`nexus-trading-indicator`, branch `concepts-research`, commit `d0974d9`). The first Cockpit was not changed.

### Kept

The indicator, the engine, the server, the page, the tools, the unit, server and browser tests with their fixtures, the
package and lint settings, CI, the hooks, `.gitignore`, `LICENSE` and `docs/trading-rules.md`. From `cockpit/research` only
the 31 files of code the app, the tools and the tests import, with their tests: `lib/harness.js`, `edge/lib/edge-lib.js` and
`runner.js`, `edge/00_master_dataset/build.js`, `audit/check/` (the calculator and its test), `autopsy/06_picks/accounts.py`,
and of `autopsy/09_concepts` the builders of `02_common`, `03_reader/shoot.js`, `s32_draw.py`, `judge.py`, `08_loop/wald.py`,
`check.py`, `run_detached.ps1` and `01_audit/accounts_extra.py`. `package-lock.json` is now in git, so `npm ci` works from a
fresh clone.

### Dropped, and why

The other 181 files of `cockpit/research`: the old stages `02_base` to `08_deep`, `04_setups` with `setups.json`, `found.json`
and `family-backtest.json`, the session edge scripts, the audit's reports and replay, every report, result, ledger and rules
file. They are the old research and its data, and the run starts from zero. Also `cockpit/data` (the trader's data),
`docs/system.md`, `README.md` and this changelog of the first Cockpit, rewritten fresh. The research program and its rules are
kept as documents: `docs/research/program.md` and `docs/research/rules.md`, with `FULL_RUN_PROMPT.md` at the root.

### Changed

- **The setups home.** The setups live in `cockpit/setups/setups.json`, which holds `{"setups": []}`. The detector
  (`tools/detect-live.js`), the server (`SETUPS_DIR`: the setups file, `found-system.json`, `make_version.py`,
  `import_found.js`), `tools/day-check.js`, `tools/live-vs-backtest.js`, `tools/self-check.py`, `tools/refresh-backtest.py`,
  `tools/families.py` and the Improve page's `losses.py` read there. Every environment override stays (`NEXUS_AUTOPSY_SETUPS`,
  `NEXUS_HOLDS`, `NEXUS_MAKE_VERSION`, `NEXUS_IMPORT_FOUND`, `NEXUS_SETUPS_DIR`).
- **No setups, said plainly.** `/api/backtest/setups` answers an empty list and a sentence, `/api/edge/families` answers empty
  lists, the Improve jobs, a setup's change and a proposal answer 409 with the sentence "No setup runs yet. The research builds
  the first one, and until then there is nothing to rebuild, change or check." The nightly refresh never starts while no setup
  runs (`backtest_refresh.Refresher.missing`).
- **The data home.** Every derived or research output goes to `%LOCALAPPDATA%/nexus-research/` (`server/data_home.py`,
  `tools/data-home.js`): the market map, the zone cache, the refresh records and the research tables. Only the raw Kraken 1m
  history stays shared at `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite`. The journal folder is this repo's own
  `cockpit/data`.
- **The port.** The server's default port and every tool's default address are 1111, never the first Cockpit's 8000.
- **The Research page** reads `docs/research/rules.md`, `docs/research/program.md`, the trading rules and `docs/system.md`. The
  families page reads its notes from `cockpit/setups/setups.md` when the research writes one.

### Tests

- New: `tests/test_clean_start.py` (the empty setups file, the empty answers and the sentences) and `tests/test_data_home.py`
  (the one home, the shared history, the scripts agree, no code names the first Cockpit's folder but for the history).
- `tests/edge-diagrams.test.js` reads a fixture of two setups, `tests/fixtures/two-setups.json`, instead of the old setups.
- `tests/level-audit.test.js`, the trap turn: the check that `02_base/base_l.js` also lists `trapTurn` is removed with that
  file. The test still checks the feature against a direct scan of the 5m events.
- `tests/test_research_api.py` reads `docs/research/rules.md` instead of the old rules file.
- `tests/test_cycle.py`: the classes Gate, Apply, ForwardRule, ImproveFromTheLosses and TraderChoice are removed, because
  they tested the old research scripts `05_improve/system_gate.py`, `apply_gate.py`, `make_version.py` and `losses.py`, which
  are not in this repo. The routes, the jobs and the guards stay.
- `tests/found-span.test.js` is removed: it tested `04_setups/found_l.js`, the old research's trade builder.
- `tests/test_concepts_check.py` names the new home in its temp folders.
- The Settings table keeps five rows and names both homes.

Every suite passes: 468 unit tests (2 skipped), 514 server tests, lint, the build, and 259 browser tests (4 skipped), one file at a time.
