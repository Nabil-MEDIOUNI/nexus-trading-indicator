# The level audit: the bug report (D183, Phase 8, 2026-10-25)

The trader's question: does the system know when a level is touched or swept, the way the chart shows it? The answer is no, in
ten places. This report says what is broken, how deep it goes and why, with a real trade, a file and line and a failing test for
each bug. The rules it judges by are the trader's own, written before the audit ran (`research/autopsy/00_rules.md`, section
"Levels"). Every number below comes from `research/audit/levels_audit.py` (`01_audit_result.md` holds every table) unless it
names another script.

## 1. The verdict

**The research is broken.** 32,233 of the 46,736 backtest trades of the 347 setups (69.0 percent) broke at least one level rule:
the trade was built on a level price had already used, on the wrong day's level, or on a zone that had already been touched. In
the system's own list (`found-system.json`, one trade per take and per coin, the list the forward test and Live rank by) it is
10,004 of 14,721 (68.0 percent). Of the forward test's 232 trades that could be read, 131 are invalid; of the 7 trades the book
(D179) took, 3 are invalid.

What it means for the results:

- **The count is inflated, the win rate is not.** Without the invalid trades each year still wins about 64 percent (63.7 to 64.2
  against 63.8 to 64.3 as built). The bugs did not make losers look like winners. They made about two thirds of the trades, and of
  the R, out of setups that, read by the trader's rules, were not there.
- **31 setups have no valid trade at all**, 294 are partly broken, 22 are clean.
- **The forward test says the same, with a lead.** Of its 222 closed trades, the 95 valid ones won 66.3 percent (+62.6R), the 127
  invalid ones 53.5 percent (+43.0R). The trades that followed the rules did better.
- So the setups, the families, the backtest, the forward test's record and the best trade study (D179) are all built on wrong data
  and must be rebuilt (section 6).

## 2. Every bug

Each bug has its failing test in `cockpit/tests/level-audit.test.js` (run: `node --test cockpit/tests/level-audit.test.js`). A
fresh agent that had not seen the work tried to refute each root cause from the code (`03_root_cause_review.md`): none was
refuted; its corrections are folded in. The full write ups are in `02_findings.md`.

"Setups" and "trades" count the backtest (`found.json`, every trade of every setup); a trade can break several rules.

### B1. A reference level taken before the window is replaced by another price under the reference's name (the trader's bug)

- **What is wrong.** A setup on "yesterday's New York PM high or low" looks at the hours between that session and the window. When
  price already took yesterday's high in those hours, the system does not drop the setup: it takes the highest price of those
  hours instead, calls it "yesterday's New York PM high" and trades its sweep.
- **The trade.** `found|BTC|1791052800000|-1|o136`, "NY PM: yesterday's NY PM high or low reversal ...". Yesterday's (Friday 2
  October) New York PM high 84,887.9 was born at 16:00 New York (22:00 Berlin); a 1m wick reached it on Saturday 3 October at
  08:26 New York (14:26 Berlin), 90 one minute candles reached it before the order. The setup's take at 13:40 New York (19:40
  Berlin) was of 84,950, the gap's own high, printed as "yesterday's New York PM's high at 84950"; the order at 14:40 New York
  (20:40 Berlin) won 1.5R. The independent calculator gives the same birth and touch to the minute (Phase 6). Replay:
  `shots/found_BTC_1791052800000_1_o136-1440.png`. The same trade also read a used S/R channel (B3).
- **Root cause.** `engine/session-edge.js:192`, `const H = hiTaken ? gh : ref.high, L = loTaken ? gl : ref.low;`. The facts print
  the replaced price as the reference's own (`research/autopsy/04_setups/found_l.js:102`, `tools/detect-live.js:187`).
- **Test.** "rules 1 and 5: a window pair takes only its reference's own high or low ...": 20 such takes on five BTC days.
- **Reach.** 205 setups use an in window pair (the 138 early take setups do not go through it); 170 setups have such trades;
  17,758 backtest trades, 5,217 in the system's list, 63 forward trades, 2 of the book's.
- **Proposed fix.** The reference's own levels only; a side taken in the gap is dead for the window, so the window can take only a
  side alive at its open.

### B2. Distances and level features read levels that are already dead

- **What is wrong.** A condition like "previous week level within 10.6 percent ahead" measures to the level whether price took it
  or not, and the count of levels in the path counts taken ones. `htfLevel` compares the take with levels that are long used.
- **The trade.** `found|ATOM|1669398300000|1|m44`, Friday 25 November 2022 12:45 New York (18:45 Berlin), a buy: its "previous day
  level within 0.69 percent ahead" was met by a high of 9.95 below price, taken on 23 November at 20:46 New York (02:46 Berlin).
  `found|BTC|1672699500000|-1|l117`, replay `shots/found_BTC_1672699500000_1_l117-1024.png`: "previous day level within 3.1
  percent behind" read a taken level.
- **Root cause.** `engine/features.js:217` to `219` and `:260` write the distance whatever the state; `engine/autopsy-rules.js:50`
  to `:56` turn the distance into the feature, `:27` (`path`) counts every distance; `engine/session-edge2.js:241` (`htfLevel`).
- **Test.** "rule 5, read later: a distance column never measures to a dead level".
- **Reach.** 129 setups, 8,436 trades, 2,867 in the system's list, 47 forward.
- **Proposed fix.** A dead level has no distance (the column absent); `htfLevel` only with a living level.

### B3. Zones stand until a close goes through them, not until their first touch

- **What is wrong.** An FVG, an order block, an S/R channel or a Liquidity Swings level counts as fresh until a candle closes
  through it, though price came back into it and wicked it. The trader: a zone is used on its first touch. It touches the
  conditions on zones, "the sweep came into a zone", the clear path, and above all **the stop past a zone**: of 3,945 such stops
  checked by the stop pass, 3,213 sit past a zone already touched before the take, and 2,705 have no untouched zone at all (no trade
  by the rules).
- **The trade.** `found|ATOM|1680804300000|1|m81`, Thursday 6 April 2023 14:05 New York (20:05 Berlin): "S/R channel 15m within
  0.344 percent ahead" read the channel 11.468 to 11.4832, touched at 07:40 New York (13:40 Berlin). `found|BTC|1669043100000|-1|m41`,
  replay `shots/found_BTC_1669043100000_1_m41-1440.png`.
- **Root cause.** `engine/session-edge2.js:59`, `:60`, `:118` (`zonesAt`, `endAt` the close through), `:124` (`srAt`, no state),
  `:133` (`liqAt`, the pine's `live`); `engine/features.js:93`, `:94`, `:155`, `:156`. The first touch was computed and never read
  (`fvg.js:46`, `order-blocks.js:65`), and on the zone's own timeframe only.
- **Test.** "rule 4: a zone (FVG, order block) stands only until its first touch": 393 hourly readings on one BTC day.
- **Reach.** 251 setups, 16,443 trades (stops included), 5,429 in the system's list, 52 forward, 1 of the book's.
- **Proposed fix.** The level ledger: each zone's first touch on the 5m candles (the minute on the 1m), channels from the close at
  which the pine first drew them; the pines keep drawing as on TradingView.

### B5. A wick that reaches a level exactly does not take it

- **What is wrong.** Most checks count a level as taken only past it by a tick; the window's take counts the touch. The same price
  two ways.
- **Root cause.** Strict comparisons: `engine/features.js:214`, `:95`, `:110`; `engine/session-edge.js:46`, `:254`, `:255`, `:261`,
  `:262`; `engine/session-edge2.js:180`; `engine/killzone-setups.js:82`.
- **Test.** "rule 1: a wick that reaches a level exactly takes it": the previous 4H high reached to the tick on 3 October 2026 08:30
  UTC leaves `p4hTaken` at 0.
- **Reach.** 7 setups, 11 trades, 3 in the system's list. Rare, but the rule is the rule.
- **Proposed fix.** One touch test, `>=` for a high and `<=` for a low, in the ledger.

### B6. The previous day columns read the day before yesterday

- **What is wrong.** On 3 October the "previous day high" is 1 October's. Every condition on the previous day's levels and
  "position in the previous day's range" reads a day too old (the take features read the right day: two previous days in one system).
- **The trade.** `found|ATOM|1672614900000|1|l113`, Sunday 1 January 2023: "position in the previous day's range" read 30
  December's range (1.34); 31 December's gives 0.95 and the condition fails.
- **Root cause.** `engine/features.js:216`, `pd = days[dayAt(todayStart) - 1]` (`dayAt` already returns yesterday).
- **Test.** "the previous day is yesterday": 85,238.6 read, 2 October's high is 87,229.
- **Reach.** 57 setups, 3,018 trades, 1,057 in the system's list, 6 forward, 1 of the book's.
- **Proposed fix.** `days[dayAt(todayStart)]`.

### B7. Equal highs and lows are marked taken at their candle's open, before the wick that takes them

- **What is wrong.** A 15m or 1H equal high taken inside an hour is marked taken at the hour's open: a reader in that hour sees it
  taken before it was. A look ahead.
- **Root cause.** `engine/session-edge.js:46`, `engine/features.js:95` and `:110`.
- **Test.** "rules 1 and 2: an equal high or low is taken at the 1m minute a wick reaches it": 11 on the BTC days.
- **Reach.** 26 setups, 68 trades, 22 in the system's list.
- **Proposed fix.** The ledger's touch, on the 5m candles.

### B8. On the Sunday New York moves its clock forward, the London box starts an hour early

- **What is wrong.** London's box starts at 06:00 UTC, an hour before its first candle, once a year: the first 30 minutes rule
  and the minutes into the window are read from the wrong start that day.
- **Root cause.** `engine/killzone-setups.js:55`.
- **Test.** "the clocks: every session box of March, October and November 2022 to 2026 ...": the five spring Sundays.
- **Reach.** 5 days in four years (not counted per trade).
- **Proposed fix.** The start from the wall clock, the first minute of the session that exists that day; the end stays at 05:00
  New York.

### B9. Orders after midnight UTC in a window that started before it read the day before yesterday

- **What is wrong.** After New York PM runs to 01:00 UTC in winter. Its previous day is fixed at its start, so an order after
  midnight reads the day before the one that just ended (the target ladder, `premium`, `htfLevel`, `takesPD`).
- **Root cause.** `engine/session-edge.js:195` read once per window, used at `session-edge2.js:183`, `:234`, `:241`.
- **Test.** "the previous day at an order after midnight UTC is the day that just ended" (the winter week).
- **Reach.** Setups with a level target or the clear path, `premium`, `htfLevel` or `takesPD` among their conditions, in After New
  York PM in winter, after midnight UTC only (counted by exposure in `01_audit_result.md`, not per trade).
- **Proposed fix.** The previous day read at the moment of each read.

### B10. The reference's opposite side stays a target after price touched it

- **What is wrong.** A reversal's first level target is the other side of the reference; the ladder never asks whether price
  already touched it.
- **Root cause.** `engine/session-edge2.js:181` (and `engine/session-edge.js:128`, the first round).
- **Test.** "rule 5, read later: the ladder of targets never holds the reference's opposite side once price touched it": 16.
- **Reach.** Setups with a level target or the clear path (by exposure).
- **Proposed fix.** The opposite side through the ledger's state, alive from the reference's end.

### S. The stop past a 15m swing goes past a swing price had already touched

- **What is wrong.** The stop is placed past the last 15m swing beyond the sweep, touched or not.
- **Root cause.** `engine/session-edge2.js:208`.
- **Test.** "rule 5: the stop past a 15m swing goes past a swing price had not touched before the take": no case on the two
  fixture weeks; the stop pass finds 19 of 5,627 swing stops moved, and the trade audit 42 trades in 29 setups.
- **Reach.** 29 setups, 42 trades, 10 in the system's list.
- **Proposed fix.** The swing through the ledger: untouched from its confirmation to the take.

## 3. The bug classes of Phase 4

| Class | Result |
|---|---|
| 1 Used levels still alive | Found: B1, B2, B3, B5, B10, S |
| 2 Wrong session or wrong day | Found: B6, B9. The sessions themselves read the right day (`session-edge2.js:91`, previous trading day; Phase 6: 0 disagreements) |
| 3 Time zones and clock changes | Found: B8 (5 days). Every other session box of March, October and November 2022 to 2026 is right to the candle (the clocks test); the Europe only weeks are right because the sessions are New York clock times and Berlin is only shown |
| 4 Looking into the future | Found: B7. The rest is held by the cut tests in the suite (`tests/session-edge2.test.js`, `tests/concepts-map.test.js`, `tests/features.test.js`), which pass |
| 5 Timeframe cuts | Clean: the stored 5m to daily candles equal the 1m candles cut on UTC boundaries (BTC, DOGE, JTO, September 2025, every candle); the backtest and the detector read the same store |
| 6 Touch on one timeframe, missed on another | Found inside B3 (zones read on their own timeframe) and B7 (equal levels) |
| 7 Data gaps | Clean: one candle per minute at most (primary key), read in time order; a missing minute has no price, so it hides no touch; a jump over a level counts |
| 8 Day boundary | Found B6 and B9; levels use the UTC day and the New York trading day, the loss limit midnight Berlin (`server/trader_book.py`), never mixed |
| 9 Live and research disagree | Clean as code: `tools/live-vs-backtest.js --days 5` (15 to 20 October 2026): 164 trades in both, 0 differ, 0 missed. They share the bugs |
| 10 Anything else | B9, B10 and S, found by the second look |

## 4. The audit and the independent check

- **The audit tables** (counts, per bug, per year, the 20 setups that change most, every setup with what it reads):
  `01_audit_result.md`. How it judged: every trade rebuilt by the engine (all 46,736 rebuilt, every base L rule holds on its base
  row), its rule read again with each bug corrected (`lib/fixed.js`, the rules' reading of every level column), a condition counted
  broken only where the audit's reading of the code equals the base row's value (607 trades have a condition the audit could not
  read like the code: no verdict on that condition). The stops by `levels_audit_stops.js` (every zone and swing stop of six coins
  checked again after a fix of the audit's own stop reading; the other nine coins ran with it).
- **The independent check (Phase 6).** A fresh agent wrote `check/second_calc.py` from the rules alone (it never read the level
  code). On 30 days (the clock change weeks of all four years, the FTX, August 2024, April 2025 and October 2025 sweeps,
  weekends, the Phase 3 day), the system's sessions, yesterday's range, the previous UTC day, the 4H candles and the previous week
  agree with it on all 778 levels: price, the minute it was made, its birth and its first touch, to the minute
  (`compare_days.py`, `check_days/result.json`). A level sheet and a 1440 px replay screenshot per day are in `check_days/`. The
  zones are not in this check: their definitions are the trader's pines, not words.

## 5. The replay chart (Phase 7)

`research/audit/replay/index.html`, opened from disk (`?d=<name>`), changes nothing and is not linked from the app. For a trade:
the 5m candles, every level with its birth and first touch drawn as alive (green), dead before the take (red) or dead before the
order (grey) with the candle that took it marked, the windows shaded with their New York and Berlin times, the zones as boxes
from birth to first touch, the setup's conditions as the code read them and as the rules read them, and the audit's verdict in
plain words. A check day shows that day's levels. Screenshots at 1440, 1024 and 390 px of the Phase 3 trade and two flagged trades
are in `shots/`.

## 6. What must be rerun once the fixes are in, in order

| Step | What | Time (measured on the last runs) |
|---|---|---|
| 1 | The master dataset (`research/edge/00_master_dataset/build.js`, 15 coins, 5m to weekly, from 2017): its level and zone columns change | measured on this run |
| 2 | The window rows (`research/session-edge2/label.js`, 15 coins, 3 at a time) | about 35 minutes |
| 3 | Base L and base C (`02_base/base_l.js`, `base_c.js`) | about 2 minutes |
| 4 | The old setups rescored unchanged (`04_setups/found_l.js`, `found_c.js` and the judge) | about 10 minutes |
| 5 | The search for new setups (Phase 11) | hours |
| 6 | The families, the system gate, `found-system.json`, `family-backtest.json` | minutes |
| 7 | The final exam on the months after the four years | minutes |
| 8 | The best trade study (`06_picks`) on the new families | minutes |
| 9 | The forward test restarts on the new families (the old record archived) | from the day they go live |

## 7. What changed, file by file (Phases 1 to 8: nothing in the system's behaviour)

- `cockpit/research/autopsy/00_rules.md`: the section "Levels" (Phase 2).
- `cockpit/tests/level-audit.test.js` and its fixtures `tests/fixtures/level-audit-btc-2026-10-03.json`,
  `level-audit-btc-2026-01-winter.json`: the failing tests.
- `cockpit/research/audit/`: `00_progress.md`, `01_level_map.md`, `02_findings.md`, `03_root_cause_review.md`, this report,
  `01_audit_result.md` and `01_audit_summary.json`; the audit (`levels_audit.js`, `levels_audit_c.js`, `levels_audit_forward.js`,
  `levels_audit_stops.js`, `levels_audit.py`, `run_audit.ps1`, `lib/ledger.js`, `lib/fixed.js`); the probes (`probe_substitution.py`,
  `story.py`, `probe_trade.js`, `probe_stops.js`, `symptoms.js`); the independent check (`check/`, `mine_levels.js`,
  `compare_days.py`, `check_days/`, `check_day_shots.py`); the replay page (`replay/`, `replay_data.js`, `replay_day.js`, `shots.js`,
  `shots/`).
- `cockpit/engine/level-ledger.js`: the ledger, written in Phase 8 for Phase 9, read by nothing yet.
