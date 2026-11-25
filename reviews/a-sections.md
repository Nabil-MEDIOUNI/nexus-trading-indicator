# Review of the A sections and Chapter 15 parts 1, 2 and 4 (4070aaa9..HEAD, branch simulator)

Reviewed on 2026-11-25 by a fresh reviewer, from my own runs and reading only. Some checks were cut short because time ran out. They are marked "not checked".

## What I ran

- Unit tests, all green: condition-reader-legs 4 of 4 (5 s), facts-index 4 of 4 (2 s), search 3 of 3 (19 s), test-world-shapes 3 of 3, test-world-moments 4 of 4, test-world-tool-clock 4 of 4, pool 5 of 5.
- Server tests, all OK: test_condition_by_hand 2 (21 s), test_translation_set 3 (48 s), test_simulator_courses 35 (12 s), test_mock_chat 6, test_clock_only 11.
- Slow test: `tests/slow/one-condition.test.js` passed 1 of 1 in 2 min 35 s.
- One deliberate break in `cockpit/tools/rule-kit.js`. I copied the file to the scratchpad and back, and the sha256 is the same before and after (79c60953...).
- Two read-only probes in the scratchpad: `probe-review-2026-11-25-a.js` on the test world and `probe-review-2026-11-25-b.js` on his real history.
- `git status --short` at the end shows only ` M cockpit/server/market_candles.py`. That line was already there before I started (see finding 9). Nothing new.

## Blocking findings

### B1. The no-lookahead test of the chosen leg cannot see a leg known half a candle early (a2-001)

`tests/condition-reader-legs.test.js:51-66` reads the 1H leg only at whole-hour closes, and only on candles that are already closed. As a test, I changed the moment a swing pivot becomes known in `rule-kit.js:231` from `bars[l.confirmedAt].time + ms` to `... + ms / 2`. That marks it known 30 minutes before its 1H candle closes. Result: all 4 tests still passed.

With the internal kind broken the same way, only test 3 failed, because it checks the exact `at` on a hand-made list. The no-lookahead test (test 2) passed both times. The backtest and Live read at every 5m close, so a leak inside an hour is exactly the one that matters.

The code as committed is correct (`+ ms`, the close of the confirming candle). The test does not guard it, so a2-001's "passes the no-lookahead test" is not shown for the swing leg.

Fix: read the leg at 5m closes inside the hour too. Cut the history at that 5m close, and include the forming higher-timeframe candle the way Live builds it. Also add a known-at check for the swing kind like test 3 has for the internal kind.

### B2. a11-001 does not meet its own words: the set has no drawings

A11's "Done when" says "The set of sentences and drawings exists". `tools/test-world/translation-set.json` holds 17 items with only `id, part, words, expected`. None of them is a drawing (I counted: 0 items mention a drawing).

The score "15 of 17" in `reviews/a11-translation.md` also counts the 5 CANNOT items as hits. Judged by behaviour, the score is 10 of 12 checkable statements.

Fix: add drawings with their right conditions, or set a11-001 back to not passing until they exist. Report the behaviour score (10 of 12) apart from the honest refusals (5 of 5).

### B3. A8's backtest leg is tested as a subset, and only on a condition that cannot show the differences (a8-001)

`tests/slow/one-condition.test.js:46-47` only asserts that every scout plan is among the search's windows. It never asserts the reverse, and never asserts that the counts are equal. If the scout lost windows, the test would still pass.

My probe shows the scout does find 36 plans in that span, so the subset is not empty today. But "one for one" is not what the test asserts. Entry, stop and target are not compared either, only the times.

The condition, "London takes the Asia low", reads one 5m session fact. Nothing in it depends on structure, legs, a fib level, the facts index or the warm-up. So the test cannot tell whether the search, the backtest and Live agree on the facts A1 and Chapter 3 will build on.

Fix: assert that the three lists are equal, with their levels. Add a second condition that uses a 1H leg with a fib entry and a 4H swingBias check.

## Other findings

### 4. The facts index parity test compares the index with itself, not with Live (a5-001)

`tests/facts-index.test.js:30-40` compares the kit fed by the index against the kit fed by `X.candles` over the same span. That shows the stored events read back the same, which is useful.

Live loads its candles another way. `tools/detect-live.js:41-42` loads 50, 70, 140, 430, 610 and 1600 days back. `tools/facts-index.js:46` loads 10, 20, 60, 240, 700 and 1400 days back. The header comment says "the index's span and Live's alike", and that is not true. The test world is 30 days long, shorter than every warm-up, so no test can see this difference.

On his real history (BTC, June 2025, 60 moments, read only) I found 0 moments that differ, including the 1H legs. So it holds there. Fix: test against `D.candlesOf` on a world longer than the warm-ups, or use one shared warm-up table.

### 5. The cold list summary can show a stale line

Code: `simulator_courses.py` `_light_of` and `light_list`.

- **Code hash too narrow.** `_summary_code` hashes `_light, _counts, _fold, course` only. It does not hash `_fold_one` (where almost all folding happens), `S.closed_day`, `S.drawings_of`, or the set of known event types that turns a simulation into status "before". An upgrade that changes any of these keeps the old lines after a restart, until each simulation's file changes. Fix: hash the whole module plus the modules it folds with, or add a manual version number that a change must bump.
- **A race between two threads.** In the slow path, `c = course(cid)` reads version 1. Then `_FOLD.get(path)` is read again. If another thread wrote an event and folded version 2 in between, the line is saved with version 2's stat and version 1's light. After a restart that stale line matches the file and is shown until the next write. Fix: have `course()` return the stat it folded with, and pair them under one lock.
- **Two writes in one clock tick.** The events file is only ever appended to, so its size changes and the stat key catches it. The one gap is a repaired cut last line followed, in the same tick, by an append of exactly the cut length. That is unlikely, and the same weakness is already in `_FOLD`.
- **Rename between a list and a restart.** It appends an event, so the size changes and the line is read again. This is fine and tested by `test_a_rename_is_on_the_next_list_after_a_restart`.
- **Deleted simulation.** An event marks it, and a removed folder drops its line (`set(saved) - set(got)`). Fine.
- **Where it is written.** The summary goes under `shared.JOURNAL_DIR/simulator`, so the trader's own server writes `cockpit/data/simulator/list-summary.json`. That is derived data beside his records and it is not in git. I accept it, but it is a new file in his data folder.

### 6. a5-003 uses a failing Claude, not an AI-off switch, and does not check what was counted

`tests/test_condition_by_hand.py:47-77` sets the mock chat to "error". The mock logs every call, so "never asked" is real. But the app has no AI-off setting (grep found none).

The count asserts only that some count exists. It does not check that the count ran on his hand-written stop. Also, A5's "every part he can say, he can also pick" (pickers on the card) is not built. The note puts the card editor in Chapter 3.

### 7. Examples and the count can disagree for longer conditions

`tools/search.js:94-97` reads each month from two days before it (`LEAD`). That is enough for the test condition. It is not enough for A1's windows that last days, or for the "one per leg, never twice" rule: a window standing from before the warm-up can suppress or duplicate one. The test (`search.test.js:52`) checks one condition only.

Facts for a month piece come from the index built over the whole span. That is not lookahead: every event is cut by `knownAt`, and gaps and liquidity by `touchAt`, `end` and `from` in `rule-kit.js:149-180`.

### 8. Rules of the four sections that nothing implements or tests yet

- **A2.** A part with no fact becomes a proposal and is never forced into the nearest fact: not built. Fib levels work as entry, stop and target levels, but not inside a check, so p5 stays CANNOT. The default pivot comes from the overlay settings (10 on every timeframe), but the plan's default of "8 below 1H" is not offered anywhere.
- **A5.**
  - Examples within 5 seconds are tested only on a 4-market, 90-day world, never on his 73 markets.
  - The full count's progress and stop exist in `search.js`, but nothing in the server or the page calls `search.js`, the index or the examples (grep: no caller outside `tools/`). So "shows its progress, can be stopped" exists only at the code level.
  - The cheapest part first is only the reader's existing check of session and weekday (`condition-reader.js:199-200`). There is no order between checks.
  - The index's engine hash covers the engine files only. It does not cover `history-candles.js` (how 4H and 1D candles are built). The kept counts' fingerprint does not cover the rule kit (only `R.VERSION`, a manual number). A fix to the kit leaves a kept count stale.
- **A8.** A condition with the same fingerprint at every step, and a change making a new version that every later step starts from: the search fingerprint (`search.js:31-34`) is not the setup lock's fingerprint, and nothing links them. `condition-live.js` is never written to `setups.json` by any path.
- **A11.**
  - "Said back in his words and shown by what it finds (the examples and the count)": the saying back exists, the examples are not wired.
  - Refused before the search with the reason: partly tested (`test_condition_by_hand.py` second test, and the conditions tests' "moon").
  - The drawings in the set: B2.

What matters before Chapters 2 and 3 build on these:
1. B1, the leg lookahead test at 5m closes. Shape 2 and the fib entry rest on it.
2. B3, a structure and leg condition in the A8 test.
3. The A2 "proposal, never forced" rule, because Chapter 3's translation starts from it.
4. The search fingerprint and the setup lock fingerprint becoming one object (A8).
5. The kit's code inside the count fingerprint, so a fix to the kit does not leave a stale count.

### 9. The "Never" list and CLAUDE.md

- **Kraken code.** `git diff 4070aaa9..HEAD` does not touch `kraken_history.py`, `history_keeper.py` or `market_candles.py`. The working tree shows ` M cockpit/server/market_candles.py`. Its content hash on disk equals HEAD's (`5291e757...`). It was rewritten with CRLF line endings at 13:29 today (core.autocrlf true), so no content changed. Still, something rewrote a Kraken file on disk, and it is worth knowing what did.
- **His history, read only.** `facts-index.js:58` and `search.js:39` open it with `{ readOnly: true }`, the same at commits 6ef45d34 and e3aedaa8 (the 5-year run). The index, its log and the request sit under `%LOCALAPPDATA%/nexus-trading-indicator/search/` (361 MB), not in his history and not in cockpit/data.
- **cockpit/data.** Tests use temporary folders. The only new file in his data folder is the summary (finding 5).
- **Market list.** `engine/markets.js` and `server/markets.py` are unchanged.
- **Pictures.** No image files in the diff.
- **Dashes and semicolons.** None in the added lines of docs, JSON or comments (scripted scan of the diff).

### 10. Tests that are slow or pass for the wrong reason

- `test_translation_set.py`, 48 s, and `search.test.js`, 19 s, sit in the fast tier. Each is a large share of the 2-minute fast budget. The translation test spawns a Node judge on a 90-day world for each item. Move it to the chapter tier, or cut the world down.
- The slow test, 2 min 35 s, is within its tier.
- Pass for the wrong reason: B1, B3 and finding 4 above.
- Not checked: flakiness over repeated runs. I ran each file once.

### Not checked

- The mock clock in the page and server (`fake-clock.js`, `/api/clock`, the Set-Cookie) and its browser test `test-world-clock.spec.js`.
- The mock chat's ten modes, beyond the test run.
- The shapes world and the moments beyond their passing tests.
- The 5-year run's claim that the desk answered unchanged: it was measured on 1112 and I did not repeat it.

## Verdict

Not yet. The code I read has no lookahead: the chosen leg, the fib level, the index's events, the month pieces and condition-live.js each read only what was known at their close. His history was opened read only.

But three items marked passing do not show what their words say:
- a2-001: the leg's no-lookahead test misses a leak inside an hour (B1).
- a11-001: the set has no drawings (B2).
- a8-001: it asserts a subset on a condition that touches none of the new facts (B3).

Fix B1 to B3 and the summary's code hash and race (finding 5). Then Chapter 2 may build on this work. The work is sound enough that these are test fixes plus two small code fixes, not a rebuild.
