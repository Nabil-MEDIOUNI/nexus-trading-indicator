# Inventory

Two parts: the plans and trackers that existed before PLAN.md (Chapter 0), and the sweep of the repo (Chapter 1).

## Part 1. Plans, specs, trackers and notes (Chapter 0)

| File | What it was | Now |
|---|---|---|
| docs/simulator-plan.md | The earlier build plan, phases 0 to 15, with done notes for 0 to 12 | replaced: by PLAN.md. Deleted. Its done phases are listed as "exists" in Part 2 |
| docs/simulator-design.md | The earlier design: the cycle of blind random days, "The words", the decision log 1 to 63 | still a reference: its decision log is carried into DECISIONS.md, "The words" is read by the label test until Chapter 13's strings file replaces it. Its random-day cycle is replaced by the funnel |
| docs/simulator/plan-additions.md | His additions to PLAN.md, A1 to A15 (2026-11-25) | part of the plan: where it says more than PLAN.md, it wins. Its Done when lines are a1-001 and on |
| docs/simulator.md | What was measured and decided about the market data | still a reference: the Kraken history facts stand (PLAN.md, never change the history) |
| CLAUDE.md (repo) | The repo's rules | still a reference: its account and Kraken rules always stand. It now points to PLAN.md |
| ~/.claude/CLAUDE.md | The trader's global rules: plain words, no dash, the layout rules | still a reference |
| Memory (MEMORY.md and its entries) | The trader's standing statements and corrections | still a reference: read each session |
| ~/.agents/handoff/until-done/simulator-build (goal.md, ledger.md, handoff.md, inventory.md) | My tracker of the earlier plan | replaced: by PROGRESS.json, PROGRESS.md, DECISIONS.md. Moved to ~/.agents/handoff/until-done/_retired/. Its open findings are carried into Part 2 and conflicts.md |
| ~/.agents/handoff/until-done/simulator-foundation, simulator-level1 to 4, simulator-path | Trackers of older Simulator builds | replaced: moved to _retired |
| docs/trading-rules.md | Named by PLAN.md | missing: not in the repo. answers.md says what stands in its place |
| .agents/skills/studying-trade-ideas | The method of studying an idea | still a reference |
| ~/.agents/skills/until-done | The loop skill | carried over: rewritten in Chapter 0, step 2 |

## Part 2. The sweep (Chapter 1)

What exists on the branch simulator at commit 05ab7ebf, against the cycle and the road of PLAN.md. "Exists" means it runs
and has tests. "Half" means part of it exists. The funnel column says what the new path does with it.

### The cycle, step by step

| Step | State | Where | The gap | Funnel |
|---|---|---|---|---|
| 1. The Simulator page with no simulation | exists | web/simulator-view.js listPage, emptyState | none | reuse |
| 2. Create a simulation: name, windows, style, markets | half | server/simulator_courses.py _create, web/simulator-view.js newPage | No choice of markets (every market of the list is dealt). The history is not split into Study, Check, Exam and Forward when it is made: only the sealed months (the exam) and watched_live_from exist | reuse, extend |
| 3. Pick a window and say what I look for: the idea card | missing | | No idea card. Today the reasons come after the trades, from the talk | build |
| 4. Write the idea with Claude, read back as a condition | half | server/simulator_conditions.py ask and proposal, tools/condition-reader.js (say) | Exists per line of a trade, not for an idea before any trade. No open choices returned as questions | reuse the writer and reader |
| 5. Confirm it on examples: clear cases, near misses, edge cases | missing | | No examples, no near misses | build |
| 6. The count of possibilities | half | server/simulator_conditions.py _count ("would have appeared", a year a market) | Counts a setup's conditions, not an idea's windows. No split by Study and Check, no 150 days check | reuse the count |
| 7. Serve blind windows | half | server/simulator_rounds.py (deal, blind, shift, moves), web/simulator-day.js, web/chart-view.js (cut) | Serves random days, not the windows of an idea. Commit (Go), reveal and the talk exist | reuse serving, replace the source |
| 8. Groups from my trades, named by me | half | server/simulator_how.py (lines, setups proposed at 3 alike, families) | Groups by lines read from the talk, not by the claims of Chapter 5 | reuse |
| 9. The system trades and I review | half | server/simulator_check.py (sealed calls, agreement), server/simulator_mine.py (mine or not mine) | No side by side stage, no "the system trades a window and I judge before the outcome", no 1 in 4 still mine first | extend |
| 10. The next setup | exists | several setups and families in one simulation | none | reuse |
| 11. Families, backtest, Exam, accounts | half | server/simulator_scout.py, simulator_variants.py, simulator_exam.py, simulator_guard.py, tools/scout*.js | Backtest on history before the exam, the exam once, accounts. No random baseline as Chapter 8 frames it (the backtest has one against chance), no pre-run file of gates, no try ledger as one file (tries are counted a setup and a family) | reuse, extend |
| 12. Graduate, live, forward | half | simulator_guard.graduate (a release), /systems/<id>/ pages, live_detect.py, live_runner.py | The release is written, but Live still runs the old detector's setups.json, not the release | extend |
| 13. Review the losing trades | half | the Reviews page (reviews_*.py, reviews-*.js) | Live losses do not fill it by themselves | extend |
| 14. The cycle again, AI only on demand | half | claude_runner, the talk, conditions | Several steps call Claude on their own (the talk opens with Claude). Not proven with AI off | change |

### The road: stages and gates

| Piece | State | Where | The gap |
|---|---|---|---|
| Gate 1 (8 of 8 examples, 300 windows on 150 days in Study and in Check, the count can reach the goal) | missing | | Examples and the split are missing |
| Stage A, I trade and it records, 50 takes a read | half | blind days, positions, talk, submit | Windows of an idea, the batch of 40, the read |
| Gate 2 (to leave the simulator) | missing | | |
| Stage B, the rules are written | half | conditions per line, the lock | Rules a read, signed |
| Stage C, side by side | missing | | |
| Stage D, the system trades, I review | half | sealed calls, agreement | |
| Gate 3 (80 percent agreement over two batches) | half | simulator_check agreement with his bar | Two batches in a row, fresh windows |
| Freeze (version and hash) | exists | simulator_conditions lock (fingerprint, version) | none |
| Gate 4 (Check backtest: +0.20R, 300 trades, 150 days) | half | simulator_scout backtest with his bar | The gate numbers written in a pre-run file before the run |
| Gate 5 (Exam year, accounts passed at least twice failed) | half | simulator_exam, simulator_guard accounts | The accounts on the Exam year |
| Gate 6 (50 forward trades, 8 weeks) | missing | | Forward of a release |

### The engine pieces the plan leans on

| Piece | State | Where | The gap |
|---|---|---|---|
| The level ledger | missing | engine/map-events.js has a session high or low "taken" event and an FVG's end, server/market_map.py reads them | No ledger of a level's 1m touches. PLAN.md Chapter 3 needs "no 1m wick on either level between Asia close and London open": built in Chapter 3 beside map-events, never a second map |
| The market map | exists | tools/build-map.js, engine/map-events.js, server/market_map.py, tests map-events*.test.js, test_market_map.py | none |
| Entry state | exists | engine/entry-state.js, tools/entry-state.js, tests/entry-state.test.js | none |
| The strict player | exists | server/position_result.py play_strict, tests/fixtures/position-play-strict-cases.json | No exit at a set time: a trade ends at its stop, its target or the end of the rows given. Chapter 4 needs a close at a time |
| The bodyguard | half | server/simulator_guard.py (setups that earned their place, one trade at a time), tests/test_simulator_guard.py | His limits of PLAN.md (5 a day, 3 on one side, the day stops at -1R, risk halves at -3 percent) as his settings |
| Prop math (the account) | exists | server/trader_book.py (every trade played at riskPct against the firm's three limits), accounts_api.py, tests/test_trader_book.py | The plan's name prop-math.js is this: no new file. Chapters 9 and 11 read trader_book |
| The detector | half | tools/detect-live.js, server/live_detect.py, live_runner.py | Reads setups/setups.json, not a released system (step 12 above) |
| Live against backtest | half | tools/live-vs-backtest.js, tests/live-vs-backtest-idle.test.js | Only the idle case is tested. Nothing proves the same trades one for one on a day with trades: Chapter 10's test |
| The Reviews chat and drawing tools | exists | reviews_ask.py, reviews_claude.py, trade_picture.py, web/reviews-claude.js, the chart's drawing tools (chart_drawings.py, engine/drawn.js) | Claude is shown a picture of the chart (trade_picture.py). Conflict 3: the engine's data replaces it |

### The test world (Chapter 15)

| Piece | State | Where | The gap |
|---|---|---|---|
| Mock markets | half | tests/fixtures/known-history.js (a made up history with a known answer, in the Kraken history format) | No sizes, no world kinds (null, edge, fading, hostile), no calibration, no TEST- names |
| Mock clock | half | NEXUS_TODAY, the page's asof (web/fake-clock.js) | Not one clock for server, engine and page, no jump or run fast |
| Mock Kraken feed | missing | | |
| Mock chat | half | e2e/fake-claude.py (scripted answers by prompt) | Not the streams of part 4 (slow, cut, false claim, look past the cursor) |
| Scripted traders | half | e2e/simulator-helpers.js scripted, lockedSetup | Not the eight traders |
| One command | missing | | |
| Own instance | exists | every test server: its own port and data folder (fixtures.js serverPool) | A banner with the seed |

### The other pages

| Page | What it shows | Where it reads |
|---|---|---|
| Live (/systems/<id>/live) | The account, today, the forward test, the trades, all detections | live_runner.py, trader_book.py, live_detect.py |
| Chart (/chart) | The chart with the Nexus layers, replay, drawings, alerts | market_candles.py, chart_drawings.py, price_alerts.py |
| Reviews, Backtest, Forward (/systems/<id>/...) | Trades, their review and talk | reviews_*.py, backtest_store.py |
| Accounts, Statistics, Improve | The book played, numbers, lessons | accounts_api.py, statistics_api.py |
| Settings, Help | Settings parts and the simulations, the help pages | settings_store.py, settings-view.js, help-view.js |

### His choices today

cockpit/data/settings.json holds the firm's account numbers and riskPct. The markets are engine/markets.js (73). The
session windows are the engine's killzones (rule-kit kzOf, engine/market.js). These are never changed by this build.

### The design values

To be written into docs/design-tokens.md in Chapter 13 from cockpit/web/style*.css: the spacing in use (4, 8, 12, 16, 24),
the colours (--ink, --ink2, --ink3, --line, --surface, --hover, --accent, --pos, --neg), the text sizes (--text-xs, -sm,
-base, 16, 18, 20), the radii (6, 8, 10), the borders (1 px --line).
