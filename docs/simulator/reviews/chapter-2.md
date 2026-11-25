# Review of Chapter 2: create a simulation, and split the history once

A fresh review of the commits 2e83f190 to bc6609f7 on the branch `simulator`, done on 2026-11-25. Nothing was changed
except this file. The Chapter 2 tests were run and pass: `python -m unittest test_split_routes test_simulation_settings`
(11 tests) and `node --test cockpit/tests/split-routes.test.js cockpit/tests/history-split.test.js` (8 tests).

Findings are grouped by severity: high, then medium, then low.

## High

### H1. A backtest finished before the split is served again as the Check backtest

`cockpit/server/simulator_scout.py:125` and `:541` to `:580`, `cockpit/tools/scout-run.js:21`.

The run id is `run_id(fingerprint, stamp)`. The stamp is each market's minute count over the span and the Exam's first
date. The part the run reads (`"part": "check"`, added in `_start`) is in neither. So a setup locked and backtested before
commit 0752de42 has the same run id today. Its folder already has `done`, so `route` writes `scout.asked` with that run id
and never calls `_start`. The report, the guard's account (`simulator_guard._trades_of`) and the exam's "backtest first"
check all read the old files, which hold trades from Study and Check weeks alike.

A run stopped halfway before the change is worse: `scout-run.js` skips every market whose file exists, so the resumed run
mixes markets read without a part and markets read on Check only.

Scenario: he locked a setup on 2026-11-20 and its backtest finished. Today he asks for the backtest again. He gets the old
numbers, made partly from the Study days he traded, shown as the Check result.

Fix direction: put the part (and the split file's hash) into the stamp or the run id.

How sure: confirmed by reading. Not run, since it needs the trader's scout folder.

### H2. A setup locked before 2026-11-01 takes its Exam on Study and Check weeks

`cockpit/server/simulator_exam.py:162` (`window`).

The split's Exam is used only when `exam_to <= locked_on`. Otherwise the old window stands: `sealed_months` back from the
lock's day. On the trader's own split, a lock dated before 2026-11-01 falls into that branch. I ran it against
`docs/simulator/split.json`:

- `window("2026-10-10", 12, None)` gives `("2025-10-10", "2026-10-10")`.
- `part_of` says the week of 2025-10-13 is Study and the week of 2025-10-20 is Check.

So the Exam of such a setup reads days he traded and days the backtest used. It also skips the split's last Exam weeks
from 2026-10-10 to 2026-11-01. DECISIONS.md says the split's Exam is used "on his server, always". That only holds for
locks made from 2026-11-01 on. Every lock already in his data is older.

Scenario: a setup locked on 2026-10-15 takes the Exam today. Its result comes partly from Study weeks of October 2025.

How sure: confirmed by running `simulator_exam.window` against the real split file. Whether the trader has such locks
was not checked (his data was not opened).

### H3. "Every data route refuses dates outside the part it was given" does not hold, and its test tests no route

`cockpit/server/history_split.py:98`, `cockpit/tests/test_split_routes.py:106`, `cockpit/tests/split-routes.test.js:64`.

`refuse_outside` says in its docstring "the routes call it". No route calls it. The only callers are `in_part` and the two
tests. No server route takes a part name. The deal filters days with `in_study`. The backtest job gets a part from an
environment variable. The count route (`simulator_conditions._count_route`) and the Exam run pass no part. The general
candle route and the Chart page serve any day of Check or Exam.

The two "refused" tests call the helper directly. If every route's check were deleted, both tests would still pass. The
only route level checks are `test_blind_days_come_from_study_only` and `test_the_backtest_of_a_frozen_setup_reads_check`,
and the second one reads `job.json`. It does not run the backtest.

PROGRESS.md marks c2-003 passed with "spans refused outside their part". That is true of the helper only.

How sure: confirmed by reading (a grep for `refuse_outside` and `refuseOutside` finds no route caller).

## Medium

### M1. The backtest drops trades by when they really closed, not by their longest hold

`cockpit/tools/scout.js:107` to `:112`.

PLAN.md says "A window whose max holding time would cross into another part is dropped". The filter keeps a trade when
`formed`, `at || filled` and the span between them fall inside the part. `at` is the real exit. So whether a trade is kept
depends on its outcome. Near the end of a Check week, a trade that hit its stop or target fast is kept. The same setup's
trade that ran on into the next Study week is dropped. That is a choice made with the result in hand. It biases the Check
numbers toward fast exits.

No hold reaches the scout at all. The job has no `hold`, and the style's hold from the plan's table is not in the code.

How sure: read only. The direction of the bias depends on the setup.

### M2. The copy of his account rules is saved but never read

`cockpit/server/simulator_courses.py:125` (`_his_rules`), `cockpit/server/simulator_guard.py:293`.

`c["rules"]` and `c["gates"]` are stored on creation. Nothing reads them. `simulator_guard.account` calls
`accounts(taken, starts)` with no settings, so `trader_book.book` plays every simulation on `trader_book.DEFAULTS`. That
means neither his Settings nor the copy. Today a Settings change cannot rewrite an old result, but only because his rules
are never used. If someone later wires the account to `load_settings()`, nothing stops that.

`test_a_setting_changed_later_never_rewrites_the_copy_it_was_made_with` checks the stored dictionary only. It would pass
if the account read live Settings.

How sure: confirmed by reading.

### M3. The tools read everything when no part is given

`cockpit/tools/search.js:65` (`partFilter`), `cockpit/tools/scout.js:87`, `cockpit/tools/search-run.js:35`,
`cockpit/server/simulator_exam.py:189` (`_run`).

`count`, `examples` and `market` read the whole span when `part` is missing. The default is "no split". Only a caller
that remembers to pass a part is kept inside it. Today `search-run.js` and the Exam run pass none. The Exam run is safe
only because its span is cut by hand.

`examples` refuses `check` and `exam` but serves any day when `part` is left out. Chapter 3 will call it from the server.

Related: `simulator_scout._start` takes any value of `NEXUS_BACKTEST_PART`. `study` would backtest on Study with no
warning.

How sure: confirmed by reading.

### M4. The page cannot change windows, style or markets before the first window, and creating deals one at once

`cockpit/web/simulator-view.js:271` to `:273`, `cockpit/web/simulator-api.js`.

PLAN.md says each setting "can be changed in the simulation's own settings until its first window is served". The server
route `/courses/<id>/settings` exists, but no page calls it. `simulator-api.js` has no call for it. "Create and trade day 1"
deals the first day right after creating, so the simulation is frozen the moment it exists. The only way to change a
setting is to copy the simulation.

How sure: confirmed by reading.

### M5. Tests that pass with the guard removed

- `cockpit/tools/scout-run.js:24`, `part: job.part`. If it is deleted, every test still passes. The JS test calls
  `scout.market` directly. The Python test reads `job.json`. `test_simulator_scout.py` runs `scout-run.js` with no part.
- `cockpit/server/simulator_courses.py:419` to `:428`, the fold's `if c["rounds"]: return c`. The route refuses first, so
  `test_windows_style_and_markets_change_until_the_first_window_then_freeze` never reaches the fold guard. If the guard
  is deleted, the test passes. A hand written or replayed `course.configured` after a round is untested.
- `test_a_setting_changed_later_never_rewrites_the_copy_it_was_made_with` (see M2).
- `test_the_backtest_of_a_frozen_setup_reads_check` (see H3).

How sure: read only. No mutation was run, because files outside this review may not be edited.

## Low

### L1. A paused simulation still offers "Trade day N"

`cockpit/web/simulator-view.js:67` to `:72` (`action`). The row says "Paused", but its primary button is still
"Trade day N". The simulation page header shows the same button. Clicking it gets the 409 `course-paused` as a toast. The
one next action shown should be Resume.

How sure: read only.

### L2. Server words in the third person reach the form

`cockpit/server/simulator_courses.py:149`. `_markets_of` refuses with the detail "one or more markets of his list, each
once". `create()` shows `r.problem.detail` in the form's error line, so the trader reads "his list". The 422 details of
`_configure` ("is not a setting a simulation changes") read the same way.

How sure: read only.

### L3. A copy of a simulation made before trades fewer markets than the original

`cockpit/server/simulator_courses.py:1235`. A simulation made before has `markets` None, which means every market. Its copy
gets `_his_markets()`, his Settings list. Copying should keep what the original traded.

How sure: read only.

### L4. The blind chart shows Check days as context

`cockpit/server/simulator_courses.py:2517` (`_round_candles`). A Study day's chart reaches back up to 4,000 candles: about
166 days of 1H and years of 1d and 1w. Those candles include Check weeks, so he sees their price, though PLAN.md calls
Check "code only". This is likely accepted, since a chart needs its past. It is worth one line in DECISIONS.md.

How sure: read only.

### L5. The Exam's "key" is the request key

`cockpit/server/simulator_exam.py:236`. PLAN.md says "Reading Exam outcomes needs a key". The route needs only the
idempotency key that every POST carries. The one-use rule is kept by the ledger, but nothing marks the Exam as a
deliberate unlock.

How sure: read only.

### L6. Chapter rules not built (not "Done when" lines)

These rules are not in the code: the warning when purging drops more than 1 swing window in 5, markets under 12 months
before the Exam left out of gates, thin windows (95 percent of minutes) and silences tagging a window thin, markets marked
"added later", and the style table's hold limits and step sizes. The style picker says swing trades "run for days", but a
blind day ends at 23:59 Berlin.

How sure: read only (a grep finds none of them).

### L7. Small things

- The empty list's button says "New simulation". PLAN.md says "Create a simulation".
  (`cockpit/web/simulator-view.js:16`)
- Sometimes a create succeeds but its answer is lost. `create()` then clears `draft.key`, so the retry is refused as
  "Another simulation has this name". In fact his simulation was made. (`cockpit/web/simulator-view.js:280`)
- The Exam's span starts at Berlin midnight of 2025-11-01, which is one hour inside the week of 2025-10-27. That week is
  in no part. Harmless, but it is not the split's Exam to the minute.
- `NEXUS_SPLIT_FILE` and `NEXUS_BACKTEST_PART` are read with no log line. A server started from a shell that still has
  them set runs on the test split without a word. A missing split file makes every deal fail with an error 500.
- `_his_rules` reads Settings without `strict`. A Settings file that cannot be read at that moment saves the defaults as
  his copy.

## Checked and found sound

- `split.json` is the seed's own answer. The Python and JS readers agree at 2,000 moments. Every whole week before the
  Exam is in exactly one part. The straddle week and the gap before the build day are in no part.
- Blind days are dealt only when their whole Berlin day lies in Study. A Monday needs the week before to be Study too,
  which is stricter, never looser. A blind day ends at 23:59 Berlin, so no blind trade crosses a week.
- Seen days are shared across simulations (`_seen_everywhere`), so a copy never serves a day seen in its original.
- The Exam ledger refuses a second exam on overlapping months for any version or merge in the lineage.
- The freeze holds through the only route that changes windows, style or markets. Rounds set aside stay in
  `c["rounds"]`, so they keep it frozen. The copy is a deep copy and is not linked to its source.
- A simulation made before still folds: `markets`, `rules` and `gates` are None, and the deal falls back to every market.
- Pause and resume refuse a repeat. A paused simulation deals no day.
- Keyboard paths: Next focuses the step heading, an error focuses its field, Back keeps every pick, and the row menu works
  by Tab, arrows and Enter (`simulator-life.spec.js`, read, not run).
- No en dash, em dash or semicolon in the new text the page or the server shows.

## Nothing rebuilt (c1-003)

Checked after the fixes, against docs/simulator/inventory.md, on the commits 2e83f190 to e6608a16 (1,080 lines added, 66
removed, in 19 files of cockpit/server, tools, web and engine).

| Chapter 2's work | The inventory says | What was done |
|---|---|---|
| Create: name, windows, style, markets | half, reuse and extend (`_create`, `newPage`) | `_create` takes markets, `newPage` became the steps. Same routes, same calls |
| The split | missing | new: `history_split.py`, `history-split.js`, `split.json` |
| The count by part | half, reuse the count (`_count`) | `_count` and the count tool take a part |
| Retire | the archive exists | the archive under the plan's word, its route and event unchanged |
| The backtest on Check, thin windows, purging | the scout exists | `scout.js`, `scout-run.js`, `simulator_scout.py` extended |
| The Exam's window | exists | `simulator_exam.window` reads the split |
| The account on his rules | the bodyguard, half | `simulator_guard` plays on the simulation's copy |
| Silences | `server/silences.py` exists | its JS twin restored from git (removed in a cleanup when unused), held to the same fixture |

Nothing the inventory marks "exists" was written again beside it. Every later chapter's review checks the same.
