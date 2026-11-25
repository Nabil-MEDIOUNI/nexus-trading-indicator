# The Simulator: build plan

How `docs/simulator-design.md` gets built. The design says what and why. This file says in what order, how each step is
proven, and where the work stands. The wireframes are the reference for every page:
https://claude.ai/artifact/4dxuxYoWNYsPBL5b1yA3FS

## Where it stands

| Phase | What | Deciding test | State |
|---|---|---|---|
| 0 | The facts and the known history | `tests/fact-catalogue.test.js`, `tests/known-history.test.js` | Done |
| 1 | Clear the ground | `tests/test_clean_ground.py` | Done |
| 2 | One planned trade a day | `tests/test_simulator_plan.py` | Done |
| 3 | The whole day | `tests/test_simulator_day.py` | Done |
| 4 | The pages | `e2e/simulator-day.spec.js` | Done |
| 5 | How you trade, setups, families | `e2e/simulator-how.spec.js` | Done |
| 6 | Conditions and their reader | `tests/condition-reader.test.js` | Done |
| 7 | The check | `e2e/simulator-check.spec.js` | Done |
| 8 | The scout on history | `e2e/simulator-scout.spec.js` | Done |
| 9 | The honesty checks | `tests/test_exam_ledger.py`, `e2e/simulator-mine.spec.js` | Done |
| 10 | The pages as the wireframes, no dead ends | `e2e/simulator-wireframes.spec.js` | Done |
| 11 | The bodyguard | `e2e/simulator-account.spec.js` | Done |
| 12 | The design of the whole platform | `e2e/platform-layout.spec.js` | Done |
| 13 | Proof on real data: can it make a system | `tests/test_real_proof.py`, `docs/simulator-verdict.md` | Not started |
| 14 | Scan and review: his picks on a grid of blind moments | `e2e/simulator-scan.spec.js` | Not started |
| 15 | Forward and Live | `e2e/simulator-live.spec.js` | Not started |
| 16 | The whole thing under stress | `e2e/simulator-whole.spec.js` | Not started |
| 17 | A real trader's walk to a system | `e2e/simulator-walk.spec.js` | Not started |

A phase is done when its deciding test passes, its edge cases each have a test, the full suites are green, its pages were
looked at rendered at 1280 and 390 wide, and one fresh review of its diff found nothing blocking. Then it is committed on
`simulator` and the desk on 1112 is moved to that commit.

**Waiting on the trader before their phase:** whether weekends are dealt, and whether he ever enters beyond the price (a
stop entry), both before phase 2 and both with a default that holds until he says otherwise (weekdays only, limits and
entries at the price now only). The two rules of `CLAUDE.md` the bodyguard changes (phase 10). Every bar is his and is asked when its number first exists (phases 7 to 10).

## How the work is done

**The design is the source.** Nothing is built that the design does not say. When the build shows the design is wrong, the
design's decision log gets a new row first, with what was rejected and why, then the code follows. A change that touches
what the trader decided is his to make: it is asked, never assumed.

**Each phase starts with its deciding test.** It is written first, seen to fail, and it plays the phase the way he would
use it, in the browser, on a made up history where the right answer is known.

**Three tiers of checks** (the until-done skill, Keeping it fast):

| Tier | When | What runs |
|---|---|---|
| 1 | After each change | The tests of the touched files, lint. Seconds |
| 2 | After each task | The phase's deciding test. A minute or two |
| 3 | Once, at the end of the phase | Unit, server, every browser file the phase reaches, one fresh review of the diff |

After a review only what the fixes touch runs again, with the deciding test. The full suites run one more time at the
phase's last cycle. Three review cycles a phase at most, then what is left goes to the trader.

**Edge cases and stress belong to the phase that owns them.** Each phase below lists its own. None is left for the end.
Phase 12 is for what only shows when everything runs together.

**Fast for him too.** A day takes him minutes. What the system does after a submit (reading the story, counting, the check)
runs behind and never holds the next day back. Nothing is computed twice.

**Facts before code.** A step that rests on something outside the repo (how fills are judged, how agreement is measured,
how a holdout is kept honest) names its source in the design. A step that has none gets one found first.

**One name for one thing.** Every label on a page, in a prompt and in the code is from the design's list, The words. A new
label is added there first.

**No generated look, in pages or in words.** The pages follow the wireframes: tables and hairlines, one accent, numbers in
columns, no pill on everything, no card around every block. Every page is rendered at both widths and looked at before it
is shown. Text is plain English with no dash and no semicolon, goes through `plainText`, and says exactly what is there. A
name or a number that is not his is never shown as his.

**The platform's rules hold throughout** (`CLAUDE.md`): the trader's server on 1111 is never touched, R only, Berlin time,
no lookahead, one code for the backtest, the forward test and Live, the scout and the bodyguard, nothing moves by itself.
His conditions and setups are his data and live in `cockpit/data`, never in the repo.

## Phase 0: the facts and the known history

**Goal.** Know, before anything is built, whether his way of trading can be said in the engine's facts, and have a history
where every right answer is known.

**Deciding test.** `tests/fact-catalogue.test.js` holds the list of facts (`tools/fact-catalogue.js`) to the kit both ways:
a fact named is given, a fact given is named, a missing fact is not there. `tests/known-history.test.js` proves the made
up history holds exactly what its answer key says, in its minutes and as the engine reads it.

1. Read his existing reviewed trades and their reasons, read only. There were none (the store was empty), so the first
   inventory is made from what he said before about how he trades, each statement marked: a fact exists, a fact is
   missing, cannot be a fact. It is kept in the loop's state, not in the repo. The old simulations' days hold test words
   that are not his and are not read.
2. The missing facts, written down with what each needs. Known already: a session high or low not taken yet, the previous
   day's levels, a closed candle of a timeframe.
3. The made up history: a few markets and weeks with planted setups, plans that never fill, days to pass. It grows with
   each phase and is the ground of every deciding test.

**Edge cases.** A reason that is two reasons. A reason said once. A reason about what came after the entry.

**Done when.** The facts given and missing are in the design, and the trader has seen what the engine cannot say.

## Phase 1: clear the ground

Done on 2026-11-23. A simulation from before is read only for every write, archiving too, and a system of that build
is from before as well (decision 52).

**Goal.** The folder holds only what the design uses, and everything still runs.

**Deciding test.** `tests/test_clean_ground.py`: the removed modules and routes are gone, no kept file imports one, and the
server starts and serves the first page.

1. Commit the uncommitted rule sandbox work as it is, in a commit of its own, so nothing is lost.
2. Remove the four levels: `simulator_path.py`, its routes, the level pages and forms, their tests and browser files.
3. Remove the generated rules: `rule-child.js`, `rule-host.js`, `rule-run.js`, the code parts of `system_rules.py`, the
   system branch of `detect-live.js` and `live_detect.py`, their tests.
4. What replaces graduation: a simulation becomes a system when he says so, once a setup has earned its place (phase 10). Until then the
   system pages stay as they are for the test system every browser server holds.
5. Old simulations and their events open read only and say they are from before. No data file of his is deleted.
6. `docs/simulator.md` becomes a short pointer to the design. `CLAUDE.md` and Help say what is true now.

**Done when.** The suites are green with the smaller code, and `git grep` finds no name of a removed part.

## Phase 2: one planned trade a day

Done on 2026-11-23, in the store and the server. The page's part is phase 4: its words for a plan that waits, the
plan drawn with its own entry, and Asia in the replay's sessions now that the day starts at 00:00.

**Goal.** In the store and the server: a blind day with one plan that fills, misses or expires, played by the strict
player.

**Deciding test.** `tests/test_simulator_plan.py`, on the known history: a buy planned under the price fills when the price
trades through it, a touch does not fill, an entry beyond the price is refused, a plan not reached by the day's end
expires, and a filled trade runs past the day.

1. A position has an id. A plan has an entry price apart from the price now, and its versions.
2. `play_strict` plays it, with the plans the price only touched as a new output.
3. The day's hours as a setting of the simulation: 00:00 to 23:59 Berlin. `day_bounds` reads the setting, and a simulation
   from before keeps 07:00. Four places hang on 07:00 today: the price scale (`simulator_blind.day_base`), the talk's
   prompt (`simulator_talk._candles` and its texts), two error texts in `simulator_courses.py`, and `web/simulator-day.js`.
4. The days of the week and the windows as settings that bind the system too. Weekdays only until he says otherwise.
5. A plan is a limit on the pullback side or an entry at the price now. A stop entry is refused.
6. The day's moment never goes back. A new plan is at the day's moment.

**The known history grows here:** a minute that opens away from the last close, a fast minute that holds an entry and a
stop, a known move in the day's last minute, and the day's prices by the Berlin day (the key has `berlinStart`). The
server's tests build it with `node tests/fixtures/known-history.js <dir>`.

**Edge cases.** The price gaps through the entry. The target reached before the entry. The entry and the stop in one
minute. A fill in the day's last minute. A trade that runs for days: the days it ran through are never dealt for that
market. A retry of every write. Two tabs.

## Phase 3: the whole day

Done on 2026-11-23, in the store and the server, with Submit the trade on the day's page. The rest of the page is
phase 4: cancel with its reason, the grade, End the day, No trade today, I know this day, the note seen in hindsight.

**Goal.** A day holds everything he does in one.

**Deciding test.** `tests/test_simulator_day.py`: a day with a filled trade, a plan never reached, a plan cancelled with
its reason and a hindsight note, a day passed, a day set aside with "I know this day".

1. Several trades: a new one after the one before closed or was cancelled. While a plan waits he can cancel it and plan
   again. "Never reached the entry" is the day's end only. A trade past the day ends the day.
2. Cancel with its reason. "Seen in hindsight, not counted". The pass with its reason.
3. The grade before the result.
4. "I know this day". Days dealt at random across years and markets, with how his days are spread.
5. What he opened and in what order, recorded, never a reason.
6. The talk in two halves, on `simulator_talk.py`. The candles Claude is given end at the trade's order moment, where
   today's prompt gives them to the day's moment with the position's result.
7. A talk a trade. A later talk is given the day's earlier trades: plans, stories, what was kept, outcomes. It asks what
   changed and how the trades relate, and never asks twice for what he already said. Words about an earlier trade are
   added to it as review, never as a reason. A reason resting on an earlier result goes to what the system cannot check.
8. A trade is finished, with its outcome and submitted, before "Another trade this day" is offered.

**The known history does not grow here.** The plan first asked for a day with missing minutes and a week in which the
clocks change. Neither can be dealt: a day with a gap is never readable (`tests/test_readable_days.py`), and the clock
changes on a Sunday, which is never dealt. So both are tested where they bite: the 23 and 25 hour days and the deal that
leaves the Sunday out in `tests/test_simulator_day.py`, the weeks the clocks differ in `tests/test_simulator_times.py`.

**Edge cases.** A second trade asked for while the first is open. A talk with no answer, then the next trade. A later talk
that speaks of an earlier trade. A day when the clock changes. He plans, cancels, plans again. He changes a plan before the fill. He passes every day. Every past day
dealt. A day never dealt twice. A day with a gap never dealt. The clock change weeks. Claude down, slow, stopped mid
answer.

**Stress.** A day with 20 trades. 500 days in one simulation.

## Phase 4: the pages

Done on 2026-11-23, with the frame split into home and a system (decision 57): every address leads somewhere, and
`e2e/shell-context.spec.js` walks each place in three contexts. Left for the phases that make them: the system's call
and what was kept from a day on the saved day (phases 5 to 7), and the steps of a simulation's page after its days (how
you trade, the check, the backtest).

**Goal.** The first page, a new simulation and the day, as the wireframes draw them.

**Deciding test.** `e2e/simulator-day.spec.js`: from "New simulation" through a day of several trades to the saved day, in
the browser, with the fake Claude.

1. The first page as a table: empty state, rows, "Trade day N", "Continue day N".
2. New simulation: name, style, windows all on, chart layers with RSI, S/R channels and Volume off.
3. The day: plan, Go, the story, several trades, no trade, saved, on the Reviews page's web parts.
4. The saved day: results, the market and the date, edit with the earlier one kept.
5. A test that fails when a page shows a label that is not in the design's list, The words.

**Edge cases.** A day left open and continued. The browser closed after Go. A reload during Go, the talk, submit.

**Stress.** 500 days on the first page inside its speed budget. Every page at 320, 390, 768, 1280 and 1920 wide.

## Phase 5: how you trade, setups, families

**Goal.** The simulation's page says back how he trades, in his words, with what each line rests on.

**Deciding test.** `e2e/simulator-how.spec.js`: after a scripted run of days the page shows the right lines with the right
counts, proposes one setup at 3 alike and one family, lists the trade that fits none and what was never a reason.

1. The lines, in six parts, proposed by Claude from what he said and drew, each with its evidence. He confirms each.
2. "Correct it" on a line, "Fix this" on a saved day.
3. A setup proposed at 3 alike, shown side by side, named by him. It starts from what the three share, the rest is listed
   as "varies". A family at 2 setups of one idea, holding their shared lines once.
4. Trades that fit no setup: point it to a setup, a new setup, not my way.
5. What is on his chart and was never a reason.
6. A saved day, a line and a plan each keep their earlier ones, with their dates and what caused each.
7. "Its lines settle": a setup's new days add nothing new, confirmed by 2 or 3 more. Claude proposes it, he confirms.

**Edge cases.** A setup that never reaches 3. Two setups merged. A setup renamed. A trade moved to another setup: the
evidence of both is counted again. A setup moved to another family. A line that stops holding. Two setups
that fit one trade. An edit of an old day changes the counts. Claude down while the lines are read.

**Stress.** 300 days and 12 setups on the page inside its budget.

Done on 2026-11-24. The server reads a submitted trade's story into its six parts once he asks, and never over the parts
he fixed. A reading of his days proposes lines, setups and families. The server checks every proposal: three free trades at
least for a setup, a trade in one proposal of a reading, no line he already has. A later reading adds only new evidence to
a line he has, never new words. The counts are his: the trades he pointed, the lines he kept. Its lines settle when the
last two trades he pointed to a setup are covered by every kept line of its other trades, and none of those lines changed
since. A trade placed by a merge or by the naming is never a later one. Every write answers a retry with its key as it did.
Tests: `tests/test_simulator_how.py` (25), `e2e/simulator-how.spec.js` (4), the label walk in `e2e/simulator-words.spec.js`.

## Phase 6: conditions and their reader

**Goal.** A confirmed line is a condition the engine checks, the same way everywhere.

**Deciding test.** `tests/condition-reader.test.js`, on the known history: the reader finds every planted setup with its
forming, its entry and its cancel, and a run cut at any moment equals the whole run up to that moment.

1. The format: checks and levels. A setup as steps in order, each with how long it may wait.
2. The reader with memory, its state rebuilt from the candles alone. One reader for the check, the backtest and Live.
3. The facts phase 0 found missing, each with its no lookahead test.
4. A line to a condition, proposed once by Claude, said back in plain words, kept or corrected by him.
5. "What the system cannot check yet", counted as a gap.
6. The count with no outcomes, as a rate a year and a market, each run counted as a version.
7. The lock: the fingerprint as the design defines it, the moment, what it was checked on. A version is a new fingerprint.
   A try is a fingerprint that produced a number. "Exploring" runs on a copy, marked and counted.
8. A family's line with one open value that each setup fills.
9. His bar for a plausible count, asked before the count is first shown.

**Edge cases.** A condition asked about a time after its close is refused. The hours, the days of the week and the windows
bind the reader. The reader's memory carries over midnight, and a setup still standing at the next day's first close
forms there as a new plan. "The previous day" is the Berlin day. The same setup locked again unchanged is nothing new. A
locked setup is changed on a copy. A family line corrected gives every setup under it a new version. A cancel at a
5m close against a fill on a 1m candle: the earlier minute wins.

**Stress.** The reader over ten years of one market inside a time budget, the same answer twice.

Done on 2026-11-24. The reader is `tools/condition-reader.js`: a setup as data (steps in order, three levels, what calls it
off, the windows and weekdays that bind it), read close by close with its memory rebuilt from the candles alone. The kit
gives every fact phase 0 found missing (decision 58 names the format's choices). The server (`server/simulator_conditions.py`)
asks Claude once for each kept line's condition, the reader checks it and says it back, he keeps it or says what is wrong.
A line the facts cannot express is a gap. His bar comes before the count, the count runs the reader on the history as a
background job, the lock is a fingerprint of the conditions, the markets and the versions of the reader, the engine's code
and the player. Tests: `tests/condition-reader.test.js` (deciding, 14), `tests/rule-kit-facts.test.js` (6),
`tests/test_simulator_conditions.py` (14), `e2e/simulator-conditions.spec.js`, `npm run test:stress` (ten years in about
32 s a run, the same answer twice).

## Phase 7: the check

**Goal.** The system's own call, sealed before he sees a day, compared with his.

**Deciding test.** `e2e/simulator-check.spec.js`: the seal is written before the day's chart is served, the agreement shows
trades found, passes left alone and the forming, sealed apart from rerun, each with its range.

1. The sealed call for each new day: forming, entry, cancel or nothing, stored with the version of the conditions.
2. Plans and calls matched one to one. The window, with the spread of his real gaps beside it.
3. Sealed and rerun, never mixed. Only sealed moves a setup forward.
4. His bars: asked before a number is first shown, written with their time.
5. He says the system is right on a day.

**Edge cases.** The conditions change mid simulation: a seal already written stays and counts for its version. A day
dealt before a change and finished after it. He ends a day early: the day must reach its end to count. A call made while
his position was open is counted apart.

Done on 2026-11-24 (decision 59). `server/simulator_check.py` seals each new day inside its deal with every locked
setup's calls, and the day's chart waits for the seal. Once a day reaches its end his plans and the calls are matched one
to one. The page shows his trades found, his passes left alone and the forming, each with its range, the agreement by day
beyond chance, the calls made while his position was open apart, his gaps beside the gap allowed. Nothing shows before
his bar. A run again is shown apart. "The system is right" is offered where they differ. Tests:
`tests/test_simulator_check.py` (10), `e2e/simulator-check.spec.js` (the deciding test, with the label walk).

## Phase 8: the scout on history

**Goal.** His way, run on every past day before the sealed 12 months.

**Deciding test.** `e2e/simulator-scout.spec.js`: a scripted simulation whose backtest numbers are known in advance, by
setup and by year, his own days reported apart.

1. The backtest protocol of the design, step by step: the scout locked, his bars written, the history's stamp recorded.
2. The report a setup: by year, by market, by window, with ranges, his own days apart, "too few" where it is.
3. Against chance: the random baseline of the same side, windows and years, a fixed seed.
4. Fast: a market's facts built once. A pool with a named memory floor, built here as `cockpit/tools/pool.js` with its own
   test. The baseline on the engine's own strict player, with its own time budget. A run kept under its fingerprint and
   the history's stamp (each market's minute count, the exam year's first date), stop and pick up.
5. Numbers out of date after an edit or a corrected line, said on the page.

**Edge cases.** A setup with few trades shows no number. A backtest that loses a market to an error says so. The history
grows while it runs. It is stopped half way. The baseline run twice gives the same answer.

**Stress.** 50,000 trades: the page lists the newest, the numbers count all. A reload during the backtest. Every market
over ten years inside a time budget and under the memory floor. The same locked setup asked twice is computed once.

Done on 2026-11-24 (decision 60). `tools/scout.js` finds a locked setup's trades on a market with the reader and plays each
with the strict player, then the baseline from a seed. `tools/pool.js` runs the markets three at a time over a 6 GB floor.
`server/simulator_scout.py` keeps a run under the fingerprint and the history's stamp, a file a market, picked up where it
stopped, and reports by year, market and window with ranges, his days apart, "too few" under 20. The stress on the real
history (`tools/scout-stress.js`): 73 markets, 214.5 market years, 23,442 trades in 22 minutes, the free memory never
under 6.6 GB. Its budget is 30 minutes. Tests: `tests/pool.test.js` (5), `tests/scout.test.js` (7),
`tests/test_simulator_scout.py` (13), `e2e/simulator-scout.spec.js` (the deciding test, with the label walk).

## Phase 9: the honesty checks

**Goal.** The numbers of phase 8 cannot be fooled, by him or by the system.

**Deciding test.** `tests/test_exam_ledger.py`: the sealed months are taken once, and a copy, a rename, a merge and a
second simulation are refused. `e2e/simulator-mine.spec.js`: a marked trade's result is never shown.

1. One exam ledger for the trader, keyed by the conditions, its two dates written at the freeze.
2. Mine or not mine: a random sample, cut at the order moment, only the totals shown.
3. Each number of a condition moved one step up and down.
4. The count of tries, a family: every version and every variant, shown.
5. An edit never changes a frozen version.

**Edge cases.** The newest 12 months move as real time passes. Days he watched live are left out of an exam. A family with
one earned setup and one still learning. A setup moved to another family keeps its tries.

**Stress.** 40 versions of one setup: the page still shows which number belongs to which, and the count of tries.

Done on 2026-11-24 (decision 61). `server/simulator_exam.py` holds the trader's exam ledger, `server/simulator_mine.py` the
sample and its marks, `server/simulator_variants.py` the variants and the tries. A chart address with `cut=1` and `asof` at
the order never shows what came after it. The family with one earned setup and one learning waits for phase 10, which
builds the states. Tests: `tests/test_exam_ledger.py` (deciding, 6), `tests/test_simulator_mine.py` (2),
`tests/test_simulator_honesty.py` (5), `e2e/simulator-mine.spec.js` (deciding, with the variants, the exam and the labels).

## Phase 10: the pages as the wireframes, no dead ends

**Goal.** Every page looks like its wireframe and every thing on it can be acted on. Asked by the trader on 2026-11-24: the
pages did not look like the wireframes, the spacing slipped again, and everything was read only.

**Deciding test.** `e2e/simulator-wireframes.spec.js`: each page state of the wireframes (the first page, a new simulation,
a day's plan, story, several trades, second trade, pass and saved day, a simulation learning, its setups, checked and
backtested, mine or not mine) is opened on the real app with the wireframe's own data, at 1280 and 390, and held to the
layout rules below. A deliberate break of each rule fails it.

1. The layout rules, one check each, run on every page: one spacing scale, equal padding on a surface's sides, nothing
   touching an edge or a divider, no border under a table's last row or over its first, a row that leads somewhere
   clickable on its whole width with hover and focus, numbers right aligned and tabular, nothing overflowing at 320.
2. The first page as its wireframe: the table in a surface, each row clickable, its own action at its end (Trade day N,
   Continue day N), and a menu a row: rename, archive, delete (with a confirm, and an undo for archive). A simulation from
   before can be archived or deleted, never only looked at.
3. A simulation's page as its wireframe: the four steps on top, How you trade and Your days side by side, the setups as a
   table (your trades, found by the system, would have appeared, backtest a trade, sealed 12 months, state, Open), the
   trades that fit no setup and what the system cannot check yet. A setup opens its own page (its versions, checked
   against your days with sealed and run again side by side, the backtest's stats, year table and the three honesty
   lines, its variants, its exam). Mine or not mine is a page of its own, one trade at a time, its market hidden, its
   chart stopped at the order, the result shown as hidden.
4. A day as its wireframe: the side's sections split by hairlines, the four figures in one row, the day's trades as rows
   that open their trade, its story and its talk, Another trade this day and End the day, a position changed or cancelled
   while it waits, a saved day with its result, the system's call beside his and what was kept, Edit the day.
5. Settings: every part that shows a value can change it, Start fresh and Archive where they belong.
6. The phase 9 review's findings: no sample trade's result anywhere on the page or in the answer, the exam against the bar
   of its run, a lost ledger rebuilt from the simulations' events, the chart's cut never loading what came after, the
   sample marked once per trader, the exam's dates written at the lock, the variants a version, the family tries a
   family, Berlin time on every clock.

**Done so far (2026-11-24, first slice).** Items 1 to 6 built: the layout rules as a test, the first page, a day's side,
a simulation's page, a setup's page, Mine or not mine's page, Settings, every finding of the phase 9 review (decision 62).
Left: the stress of every page at 320 to 1920 with the most data, and the walk.

**Edge cases.** The longest name, the smallest width, an empty table, a table of a hundred rows, a day with ten trades,
a simulation from before, a simulation archived and opened by its address, a slow server, a refused write.

**Stress.** Every page at 320, 390, 768, 1280 and 1920, with the most data the stress lists allow: no overflow, no layout
shift, every rule held.

## Phase 11: the bodyguard

**Before it starts:** the trader's word on the two rules of `CLAUDE.md` it changes.

**Goal.** The account played the way he trades it, from setups that earned their place.

**Deciding test.** `e2e/simulator-account.spec.js`, on a known trade list: one trade at a time, only earned setups, each
skipped trade logged with its reason, and the accounts started on every day give the known share passed.

1. The three states of a setup. Earned on his word, against his bar.
2. The choosing as a layer above `trader_book.py`, which stays as it is.
3. One trade at a time. Two earned at one moment: the stronger record.
4. The log of what it left out, with how those trades did.
5. Accounts started on every day, the daily limit included, labelled "on the years it was chosen from".
6. Against no choice. Shuffled orders. Set on older years, tested on later ones.
7. "Make it a system", on his word, once a setup has earned its place: a release.

**Edge cases.** No setup has earned its place. An earned setup falls away. An account that ends on a day's loss.

**Done (2026-11-24).** His yes on the two rules, CLAUDE.md changed. simulator_guard.py, the states on his word, the account page,
Make it a system with its release (decision 63). test_simulator_guard.py 8 of 8, simulator-account.spec.js. An earned
setup falling away forward belongs to phase 12, where the forward numbers exist.

**Stress.** An account started on every day of ten years inside a time budget, the same result twice.

## Phase 12: the design of the whole platform

**Goal.** Every page of the platform, the Simulator first, looks right and works on every device he uses, the laptop in
front of him above all, with no slip of alignment, spacing or wording. Asked by the trader on 2026-11-24 after three more
slips: an action column out of line, an error shown for a button that should not have been offered, the day's figures in
the Reviews page's uppercase and indented.

**Deciding test.** `e2e/platform-layout.spec.js`: many simulations in every state (new, a day open, a plan placed, a day
done, many days, an earlier build, archived, deleted, with setups, locked, backtested, marked, earned, a system), and
every page of the platform (the Simulator's pages, a day, the Chart, Settings in all its parts, Help, a system's pages),
each at 320, 390, 768, 1280, 1536 by 864 (his laptop) and 1920, held to the layout rules. A report lists every slip by
page and width, and the test passes with none.

1. The layout rules gain: a table's column lined up across its rows (left or right as the column is set), no uppercase
   label on the Simulator's pages, the blocks of one column starting at one left edge, a button never offered when its
   action would be refused.
2. The root cause of each slip found, fixed once where it starts (the shared style or the shared piece), never a patch on
   one page. A component of another page reused only with its look checked against the wireframe.
3. Every page's content read as he reads it: what it says is needed, nothing on it is filler.
4. The docs of the Simulator read again and kept true.

**Edge cases.** The longest names and numbers, an empty state of every page, a slow answer, a refused write.

**Stress.** Every page, every scenario, every width, inside the browser tier's time.

## Phase 13: proof on real data, can it make a system

**Goal.** Before more polish, prove the Simulator can make a system from his real trades and the real history, and say
early whether an edge exists. Asked by the trader on 2026-11-24.

**Deciding test.** `docs/simulator-verdict.md`, a one-page verdict written from real runs only: his reviewed trades replayed
as blind days with his own words, read by the real Claude, the strongest setup locked and run by the real scout on the
full Kraken history, with every number named by its version and every try counted.

1. His reviewed trades from the Reviews page replayed, each as a blind day of a simulation made for the proof, with his
   real story and his real levels. On a copy of his data, never on 1111's.
2. The real Claude (not the fake one) reads them into lines and conditions.
3. A report: how many of his reasons became checkable conditions and how many stayed gaps, each gap in his words. The
   engine facts the most frequent gaps need are added, each with its test against the chart.
4. The strongest setup locked and run by the real scout on the full Kraken history.
5. Its win rate, average R, trades a year, accounts passed and days to pass, against random entries, with each number
   moved a step, and the count of tries.
6. The verdict on one page: is there an edge, what is missing, how many more blind days he needs to trade.

**Rules.** Decided alone and logged in the ledger. The real Claude and the real history are read only. Nothing of his is
sent anywhere but the Claude the platform already calls.

## Phase 14: scan and review, his picks on a grid of blind moments

**Goal.** His own trades in an hour instead of weeks. Asked by the trader on 2026-11-24: he says a condition in his
words, the engine finds every moment it formed on every market, and he takes or passes each one on a grid of blind
charts. Every pick is his, with his reason, so the setups are learned from him and his eye is measured.

**Deciding test.** `e2e/simulator-scan.spec.js`: a condition confirmed, its moments counted, a grid of blind charts each
cut at its moment with nothing after it loaded and no market or date shown, his take or pass with his story on each, and
his picks measured against taking every moment and against random moments.

1. A scan: a condition in his words, written by Claude, confirmed by him, run by the reader on every market. The count
   by market and year, the moments kept.
2. The grid: 6 to 12 moments a screen, from years he has not seen, each chart blind and cut at its moment (the cut
   candles of Mine or not mine), its talk as a blind day's.
3. His picks teach the Simulator exactly as a blind day does: lines, setups, families.
4. What price did after the moments is shown only once his session is done, never before a pick.
5. His picks against every moment and against random moments of the same markets and years. Every scan is a try,
   counted with the others.

**Edge cases.** A condition that never forms, one that forms ten thousand times, a grid left half done, a reload in the
middle, a moment on a market with a gap in its history.

**Stress.** A scan of every market over ten years inside its time budget, the grid of twelve charts fast on his laptop.

## Phase 15: forward and Live

**Goal.** The frozen pair on new days, as alerts he trades by hand.

**Deciding test.** `e2e/simulator-live.spec.js`: a forming alert in his terms, an entry, a cancel, "not my trade" turning
into a day to talk through, and a setup that falls away sent back on his word.

1. Live paused until he starts it. Forming, entry and cancel as alerts, each in his terms.
2. Its numbers beside what the backtest said to expect.
3. "Not my trade". A setup that falls away: back on watch, or back to the Simulator.
4. A change to a system is a new release, and its forward record starts again.

**Edge cases.** The prop desk's price differs from Kraken's. The history has a gap. The computer slept.

## Phase 16: the whole thing under stress

**Goal.** Everything together, the way he will use it for weeks.

**Deciding test.** `e2e/simulator-whole.spec.js`: one simulation from its first day to a system with a live alert, in the
browser, on the known history.

1. Every edge case of the design's table has a test, and the table says which.
2. Every stress test of the design's list.
3. Help and Settings say what is true.
4. A walk of every page at 320, 390, 768, 1280 and 1920 wide.
5. One fresh review of the whole.

## What can stop the work

Only these: a decision that is his (a threshold, a name, a look, a change to what he decided), a design row that the build
proves wrong and that touches his decisions, or a phase whose third review cycle still finds something blocking.
Everything else is decided from evidence and written in the ledger.

## Phase 17: a real trader's walk to a system

**Goal.** The Simulator produces a real system, proven by using it as the trader would, from nothing to Live.

**Deciding test.** `e2e/simulator-walk.spec.js` and a walk by Claude on the desk: a new simulation, days traded blind with
several positions each, plans changed and cancelled, talks with Claude on each trade, passes with their reasons, lines kept
and corrected, a setup named from three alike trades, a family, the conditions kept, the count, the lock, the check on
sealed days, the backtest, the honesty checks, the exam, the account, Make it a system, and Live paused. Every step is
done through the page, never by a request written by hand, and every page is looked at.

1. The walk scripted in the browser, on the made up history, from the first click to Live.
2. The same walk by Claude on the desk, on the real history, written down step by step with what was seen.
3. Every dead end, wrong word, slow page and confusing step found on the way is fixed and walked again.

**Edge cases.** A reload at every step, a second tab, a refused write, Claude down, a day with no trade at all, a setup
that never reaches three.

**Stress.** The walk of a hundred days, done by a script through the page, inside its time budget.
