# Answers

Every question PLAN.md leaves open, answered by the order of "How to work": the code, his files, the plan's default, the
best public source. "assumed" marks an answer that came from neither the code nor him. Those are also in HANDOFF.md.

| Question | Answer | Source |
|---|---|---|
| His markets, as saved today | The 73 markets of his Kraken prop list: 66 coins and 7 futures. One list every part reads | code: cockpit/engine/markets.js. CLAUDE.md |
| His session windows and their times | The engine's seven windows of the day: Asia 02:00 to 06:00, London 08:00 to 11:00, After London 11:00 to 15:30, NY AM 15:30 to 17:00, NY midday 17:00 to 19:30, NY PM 19:30 to 22:00, After NY PM 22:00 to 02:00, Berlin time. They follow the clock the Nexus indicator anchors them to, one hour earlier in Berlin in the weeks the US and Europe change clocks apart | code: tools/rule-kit.js kzOf, engine/market.js, web/simulator-view.js WINDOWS. CLAUDE.md, Writing |
| What each style sets today | The timeframe a day opens on: scalping 5m, day trading 15m, swing 1H. A trade's style label by how long it was held: scalping under 60 minutes, day trading the same Berlin day or within 24 hours, swing longer. No maximum holding time and no step of its own: a day is stepped candle by candle on the chart | code: web/simulator-view.js STYLES, engine/holding-style.js |
| What the simulator saves, and which of his past simulator trades were blind | Each simulation is an event log (events.jsonl): the day dealt, moves, positions placed, filled and closed, the talk, drawings, the end of the day. On his desk: "London reversals" (an earlier build), 4 days dealt, 23 positions placed, 17 filled, 23 closed, 55 lines said. Every one was served blind: the earlier build hid the market, the date and the price level on a dealt day. They are kept, marked blind, and their days are seen. "Day Trading": one day dealt, nothing placed, deleted by him and kept on disk | code: server/simulator_events.py, simulator_rounds.py. His desk data, read only on 2026-11-25 |
| His 27 reviewed trades | Not on this machine: the Reviews store was cleared before 2026-11-23, and no copy exists. Their days cannot be marked seen. The desk's own seen dates are kept | his data, read only (earlier ledger R5, R21) |
| Trade management | Stop or target only: no partial exit, no move to break even. Version 1 | code: server/position_result.py play_strict. His saved trades show neither |
| Entry types | At the price now (the next minute's open), and a limit that waits for the price to trade through it. No stop entry: none of his saved trades or drawings uses one | code: simulator_rounds positions (market, plan). Plan default |
| Hiding the market's name, the date and the price level in blind windows | Yes. Already done: the name and the date hidden until the day is done, the times shifted by a hidden amount, and the prices scaled so the day's first price reads 100 (a scale, never a shift, so every ratio stays true) | code: simulator_rounds.py view, shift_of. Plan default |
| Batch of 40 decisions, session limit of 20 windows | 40 and 20 | PLAN.md, its defaults are his defaults (How to work) |
| Gate 3 | Agreement on 80 percent of windows, over two batches in a row | PLAN.md, its defaults are his defaults |
| Gate 4 | +0.20R a trade, 300 trades, 150 days | PLAN.md, its defaults are his defaults |
| Gate 5 | Accounts passed at least twice accounts failed | PLAN.md, its defaults are his defaults |
| Gate 6 | 50 forward trades and 8 weeks | PLAN.md, its defaults are his defaults |
| The exact Exam year dates | 2025-11-01 to 2026-10-31: the last 12 full calendar months before the build day 2026-11-25. Forward is every day from 2026-11-26. The 25 days between them belong to no part: never served blind, never in a backtest. Conflict 13 | PLAN.md Chapter 2. conflicts.md 13 |
| Which pages move or merge | Decided in Chapter 12 and logged in DESIGN.md. Every old route keeps working | to be answered in Chapter 12 |
| His next idea after London sweeps Asia | Left empty. Only he names ideas | PLAN.md |
| docs/trading-rules.md | Missing from the repo. In its place: the firm's three limits (+10 percent passes, the static floor at -6 percent, a day losing 3 percent of its start) and riskPct in settings.json, and his own rules as PLAN.md Chapter 9 states them: 1 percent risk, the day stops at -1R, at most 5 trades a day, 3 on the same side, one trade open, risk halves once the account is down 3 percent. His own rules are his settings in cockpit/data, never fixed in the code | PLAN.md Chapter 9 (My rules), CLAUDE.md, cockpit/data/settings.json |

## The five checks of Chapter 1, by test

| Check | Answer today | Test | What it means later |
|---|---|---|---|
| 1. Can a blind request return anything from after the cursor? | No. Every GET a blind day answers, the candles of all seven timeframes asked past the cursor, the answers to a move and a position, and both talk prompts are the same when the history after the cursor is wild, also when it was wild before the setup was locked and the day dealt (a seal is worked out at the deal) | test_simulator_leak.py | The windows of an idea (Chapter 4) keep this test |
| 2. What the chat receives, and its cut | The day with its name and date hidden, prices from 100, the candles closed by the cursor, the talk so far, the position and how it stands. No picture on the simulator's talk (the Reviews page still sends one, conflict 3). The cut holds: check 1 covers both prompts | test_chapter1_checks.WhatTheChatReceives, test_simulator_leak.py | Chapter 5 gives the chat the engine's data at the cursor |
| 3. The strict player | A minute touching the stop and the target counts the stop. A limit fills only on a trade through its price, a touch is not a fill. A limit past its end time is not triggered. There is no close at a set time: a trade cut short is "open" with no R | test_chapter1_checks.TheStrictPlayer | Chapter 4 adds the time exit at the max holding time |
| 4. What a take and a skip save | A take saves its order (side, entry, stop, target) and its moment (round.placed), then its fill and close. A skip saves nothing of its own: a day ended with no position is the only trace | test_chapter1_checks.WhatATakeAndASkipSave | Chapter 4's record adds the grade, the why as the first message, the drawings and the engine's entry state at commit, the limit's end time, the cursor minute, and a skip with its one line reason |
| 5. The same R on every page | Yes for the simulator: a stopped trade reads -1R on the day, the simulation and the first page | test_chapter1_checks.TheSameREverywhere | The system pages (Reviews, Statistics, Accounts) are checked when Chapter 10 puts the simulator's trades on them |
