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
| Hiding the market's name, the date and the price level in blind windows | Yes. Already done: the name and the date hidden until the day is done, the prices shifted by a hidden amount | code: simulator_rounds.py view, shift_of. Plan default |
| Batch of 40 decisions, session limit of 20 windows | 40 and 20 | assumed: the plan's default |
| Gate 3 | Agreement on 80 percent of windows, over two batches in a row | assumed: the plan's default |
| Gate 4 | +0.20R a trade, 300 trades, 150 days | assumed: the plan's default |
| Gate 5 | Accounts passed at least twice accounts failed | assumed: the plan's default |
| Gate 6 | 50 forward trades and 8 weeks | assumed: the plan's default |
| The exact Exam year dates | 2025-11-25 to 2026-11-24, the last full 12 months before the build day 2026-11-25. Forward is from 2026-11-25. Fixed in Chapter 2's split, written once | assumed: the plan's default (fixed on the build day) |
| Which pages move or merge | Decided in Chapter 12 and logged in DESIGN.md. Every old route keeps working | to be answered in Chapter 12 |
| His next idea after London sweeps Asia | Left empty. Only he names ideas | PLAN.md |
| docs/trading-rules.md | Missing from the repo. His account rules stand in its place: the firm's three limits (+10 percent passes, the static floor at -6 percent, a day losing 3 percent of its start), riskPct in settings.json, and his own: 1 percent risk, one trade at a time, a day stop. The bodyguard's example of the plan (one trade open, 5 a day, the day stops at -1R) is taken as the default of his own limits, his settings to change | CLAUDE.md, cockpit/data/settings.json, memory (kraken_prop_account), PLAN.md "The words" |
