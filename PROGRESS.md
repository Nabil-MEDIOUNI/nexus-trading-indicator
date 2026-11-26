# Progress

The short log of the build. What the last turn did, what is next, and what a fresh reader must know. The full list of
items is PROGRESS.json, the plan is PLAN.md, the choices are DECISIONS.md.

## Must know

- The [trader experience plan](docs/simulator/trader-experience.md) gives first-launch history status its own gate (H1). Keep the active item in place. Review the X1 to X6 journeys with the chapters that own them and track new evidence independently of older passes.

- Search UX is planned in [Search starts on the chart](docs/simulator/search-experience.md). Finish the active item in its existing order. Use this plan before expanding Search. The speed benchmark and existing tracker results keep their status.

- Each A section's whole text in docs/simulator/plan-additions.md is its spec, not only its Done when lines. The rules
  no item tests yet are listed in reviews/plan-additions.md (point 6). Before an A section is called done, its reviewer
  checks those rules too: the days shown while searching are marked seen, a fact sheet split counts as a try, a window
  across the Study border is never served, a trade under 1R is a recorded skip, each year on its own, and the rest.
- The trader's server is on 1111: never touched, never written. The Simulator desk he uses is on 1112, a checkout of the
  last green commit of the branch simulator.
- Everything is built and tested in the test world (Chapter 15), never on his data. His Kraken history is opened read only.
- The loop: a scheduled task every 5 minutes, the text of .claude/loop.md. Check it exists at the start of every turn.
- Before PLAN.md (2026-11-25) the branch held phases 0 to 12 of the earlier plan, committed up to 6d9f4444, and an
  uncommitted proof (the condition reader's grammar for his words: a value a side, either one, a trigger on the entry).

## Log

### 2026-11-25
- PLAN.md saved from the build prompt, .claude/loop.md written, the 5 minute task scheduled.
- PROGRESS.json: 131 items from every "Done when", the test world's worlds, traders, runs, page questions, faults and
  laws, the layout tests and the known-answer tests. All failing.
- Chapter 0, step 1: plans brought together (docs/simulator/inventory.md Part 1). docs/simulator-plan.md removed
  (118643b9), its last edits committed first (e3983abb). Old trackers moved to ~/.agents/handoff/until-done/_retired.
- Chapter 0, step 3: the folder set up (c5439807).
- Chapter 0, step 2: the skill written beside the old one (~/.agents/skills/until-done-next: SKILL.md, checks/,
  decisions.md, scripts/ fast-tests, layout-check, shots). .until-done.json gives this repo's commands (05ab7ebf). A
  fresh agent runs its three test tasks in a worktree. Swap in after its report.
- c1-001 passes (a2aa92f5): inventory, answers, conflicts.
- c1-002 passes (0fca05bd): the leak test. The blind routes leak nothing today.
- The skill test's report: 3 tasks done with no question, but it waited on the full server suite. Its 13 findings are
  fixed (tiers fast, change, full in .until-done.json, workers never run over 15 minutes, a phone width in shots, the
  layout page names, the review after each change). Its three fixes are in the branch (cherry-picked, tests pass).
  The new skill is swapped in. The old one is in ~/.agents/skills-retired/until-done-2026-11-25.
- The cold list's speed test runs alone (DECISIONS.md, IDEAS.md).
- c0-001 and c0-003 pass.
- c0-004 passes: the 5-minute task deleted by hand at 11:31, the turn at 11:38 found none and created d6634d2a.
- c0-002 passes: the second skill test asked nothing, skipped no review, waited on no slow test. Its 12 findings are in
  the skill (every tier command runs and reports, reviewers read the callers, screenshots only when something visible
  moved, no timing test beside other runs). Its three fixes are in the branch, change tier green in 196 s, the
  wireframes file 5 of 5. Chapter 0 is done.
- Chapter 1 review (reviews/chapter-1.md): not holding yet. Fixed: B3 engine rows, O2 to O5 in the docs, c1-003
  reopened (0912bca0). B1 fixed (c31bee01): the leak test builds a full blind day twice, the second on a history copy
  wild after the cursor before the deal, and fails when the open day's seal guard is taken away.
- B2 fixed (7412bfb6): the four other checks by test, their answers in answers.md. O6 fixed (a738212e): 42 headers
  name the old plan by its place in git. O7 (ef62b1b6): the skill test reports in reviews/. O8 waits for Chapter 10.
- The second review (reviews/chapter-1-second.md) found two small gaps, fixed in 526be372: check 4 now tests a take's
  grade and a skip's why, and the full-day leak test fills and closes its position before the cursor. Chapter 1 holds.
  c1-003 waits for Chapter 2's reviewer.
- Chapter 15 part 1, the mock markets (a7109867): cockpit/tools/test-world/markets.js and its test (6 of 6, 12 s, in the
  fast tier). The known-answer check fails when nothing is planted, so it proves the plant. The guard inside a planted
  path never has to act at these sizes (a backstop).
- Part 1's calibration (c199c9ce): calibrate.js measured 3 months of 6 markets read only into shape.json (a minute's
  move 0.000527, NY AM 1.64 and London 0.85 of the day, weekend 0.76, clustering 0.25, together 0.63). The generator
  reads it, a test holds a measured world within a tolerance. 7 of 7, fast tier 452 green.
- Next: part 2, the mock clock (one clock for server, engine and page, a test that fails on a read of the system time
  outside it, jump, run fast, stop).

## Build order (rewritten 2026-11-25 from docs/simulator/plan-additions.md, Order)

The simulator stays usable at every step. Each step reuses what the inventory marks "exists" or "half", never rebuilds it.

1. The rest of Chapter 1: done (c1-003 waits for Chapter 2's reviewer).
2. Chapter 15, the first parts: the mock markets (done), the mock clock (the server and its tools done, the page and the
   moments still to come), the mock chat, and a known-answer world for each idea shape of A1 (the session level event,
   the higher timeframe leg with a fib entry, the retest of a zone, a combination).
3. A2 (legs at a chosen pivot length, fib levels at any ratio), A5 (the search engine on a facts index), A8 (one
   condition from the search to Live), A11 (the translation set). Then Chapter 2 (the split of the history at creation).
4. Chapter 3 with A1, A3 and A4 (every shape, an idea from a chart, the example loop both ways). Then A9 (the Search
   page) and A10 (charts that look like this one).
5. Then Chapters 4 to 14, with A6 inside Chapters 7 and 8, A7, A13 and A14 inside Chapters 9 to 11, and A12 and A15
   inside Chapter 12. The rest of Chapter 15 grows beside each chapter: part 3 (the mock Kraken feed, before A13 and
   Chapter 10), part 5 (the scripted traders), part 6 (one command), the full-cycle runs, page stress, faults and the
   random journeys. Chapter 13's tokens file is read from the design values in the inventory. Chapter 14's fresh
   reviewer runs at the end of every chapter and every A section.

## Log, 2026-11-25 afternoon

- His note in FROM-ME.md (2026-11-25) applied: steps 0 to 6. The additions are docs/simulator/plan-additions.md, their
  23 items a1-001 to a15-001, the build order above, his day decision in DECISIONS.md. A fresh review found them applied
  faithfully (reviews/plan-additions.md) and six smaller points, fixed. FROM-ME.md cleared to his one line.
- The mock clock: the server (3dedc1bd, the whole server suite 783 OK) and the page (e72ff956). In the test world every
  answer carries the clock as a cookie, the page follows a jump within 2 s. The page's test found a server bug, a body
  no route read spoiling the next request on the connection: fixed, with a test. The Kraken code keeps the system clock.
- The whole server suite after the dispatch change: 786 OK. The four tools the server starts load tools/clock.js,
  their durations on performance.now() (a stopped test clock never ends the scout's budget otherwise).
- The moments (95311386): tools/test-world/moments.js and its known-answer test. The clock jumping back and the machine
  sleeping a day are faults of part 9 (c15-048): tested on the full runs, with the live system.
- The mock chat (part 4): tools/test-world/mock-chat.py, a stand-in for Claude through NEXUS_CLAUDE_CMD. Ten modes
  (good, long, slow, cut, error, rate limit, false claim, look past, draws, silent), a script plays them in order, each
  call logged. tests/test_mock_chat.py runs each through claude_runner: refusals carry their reason, a slow answer is
  stopped and the page never hangs. What the platform does with a false claim, a look past and a drawing is Chapter 5.
- The shapes world (A1's known-answer worlds): kind "shapes" in tools/test-world/markets.js, a quiet world with planted
  shape 2 legs and shape 3 gap retests, keys read back through the engine's swings, gaps and strict player, exact on 8
  seeds (tests/test-world-shapes.test.js). Shape 1 is the marker. Shape 4's key comes from the others' with the scout.
- A2, the facts the shapes need: a fib level at any ratio of a leg ({ ref: leg, fib }) and the swing or internal leg at a
  chosen pivot length, read through rule-kit's legAt at the close only. tests/condition-reader-legs.test.js: the planted
  leg and its 0.5 and -0.236 exactly, no lookahead on 600 reads, the internal pivot rule, the grammar. Unit 467 green.
- The cold list's defect fixed: list-summary.json, the cold list 25 ms after a restart (was up to 477 ms against 400).
- A5, first slice: tools/facts-index.js, the engine's events, series and liquidity levels per market and timeframe, built
  read only from a history, tagged with the engine's code, read by rule-kit's prep in place of working them out. a5-001
  passes (parity at 1,000 moments).
- A5, the search: tools/search.js, the count (the reader's full run a market, from the facts index, kept by its
  fingerprint, progress, a stop) and examples (seeded months with a two day warm up, within 5 s, each a window of the
  full count). tests/search.test.js, unit 474 green twice.
- a5-002 passes: the index of his 73 markets over five years in 6.0 min (361 MB), the count in 5.8 min, the desk's answers
  unchanged during it (5 ms and 4 to 5 ms). Index and log under %LOCALAPPDATA%/nexus-trading-indicator/search.
- a5-003 passes: a condition written part by part (/lines/<id>/condition/write), checked and said back by the reader, kept
  and counted with Claude off, no call made. The card's editor comes with Chapter 3. A5's three items pass.
- A8: tools/condition-live.js runs a simulator condition in the live detector with the same reader. a8-001 passes: the
  search, the backtest and Live replayed minute by minute agree one for one (tests/slow, in the full tier).
- A11: the translation set and its judge. a11-001 reopened by the review: no drawing in the set yet (A3). The real Claude:
  10 of 12 judged by what they find, 5 of 5 CANNOT right (reviews/a11-translation.md).
- The review of the A sections (reviews/a-sections.md): fixed a2-001's test (29b16db2), a8-001's test and the two bugs it
  found (2d373890: a limit plan that could never fill live, a re-read plan counted twice by the scout), the list summary's
  hash and race and the count's fingerprint (a1c08465). Left for the chapters that build on them:
  - A2: a part with no fact becomes a proposal for a new fact (Chapter 3 with A3).
  - A8: the search's fingerprint and a setup lock's fingerprint as one object, a change a new version (Chapter 3).
  - A5: the server and the page call the search and the index (A9, the Search page). An AI off setting of the app.
  - The examples' two day warm up against windows that last days (with A1's long windows).
- Chapter 2: the split (c2-002 passes, 2e83f190). The tools take a part and keep nothing outside it (the search's count
  and examples, the scout), with tests/split-routes.test.js.
- c2-003 passes: the server enforces the split (blind days from Study, the backtest on Check, the Exam the split's Exam,
  spans refused outside their part). Test servers read a test split and backtest with no part (DECISIONS.md).
- c2-004 passes: settings change until the first window, then frozen. A simulation keeps its markets, a copy of his rules
  and the gate numbers.
- c2-001 passes: a new simulation in four steps and a summary (name, windows, style, markets from his list), filled in
  from his last one, by keyboard. Copy, pause, resume, retire and bring back from its menu.
- The fresh review of Chapter 2 (docs/simulator/reviews/chapter-2.md) found 15 problems. H1 to H3, M1, M3, M5, L1 to L3
  and L7 are fixed (DECISIONS.md). M4, M2 and L6 are the items c2-005, c2-006 and c2-007.
- c2-005 passes: Create opens the simulation's page, its settings change there until day 1.
- c2-006 passes: a simulation's account plays on the copy of his rules saved with it.
- c2-007 passes: thin windows, young markets, the purge warning, markets added later.
- Chapter 2's seven items pass. c1-003 passes: nothing rebuilt (reviews/chapter-2.md). Each later chapter's
  reviewer is asked the same.
- Chapter 3, in slices (c3-001 passes when all of 1 to 3 do):
  1. The idea card: a window and his words, Claude's card, its questions asked, his answers make the next card, the card
     in his data. Done (simulator_ideas.py, tests/test_simulator_ideas.py, e2e/simulator-life.spec.js).
  2. The card's parts read into one condition by the writer that exists (simulator_conditions ask and proposal). The
     reader's windows mode is done: an idea's steps alone, no side or levels, one window a market a Berlin day, the same
     windows when cut at each window's open (tests/condition-reader.test.js). The card's parts are read into one
     idea, said back whole, or each part with what it cannot check yet. Done.
  3. The examples (3 clear, 3 near misses, 2 edge cases, from Study, yes or no with why, 8 of 8), kept as fixtures (A4),
     then the count by part (search.js exists).
  4. The facts sheet with its baseline (c3-004), the scout's cut-off test (c3-002), live-vs-backtest (c3-003).
  5. A1's four shapes with their known-answer worlds, A3 (from a drawing), A4's missed case.
- Slice 3 in part: the examples are found (tools/search.js ideaExamples, POST /ideas/<id>/examples, each day marked
  seen). His yes or no with why, 8 of 8, each kept as a fixture a new reading is held to (a4-002 passes).
  On the page: each example opens on the chart cut at its moment, judged by keys, the agreement and each
  disagreement said (e2e/simulator-life.spec.js). Slice 3 done but the count: the count of an idea's windows by part
  on the page is what c3-001 still needs.
- c3-001 passes: from his sentence to a confirmed condition and a count, all on the simulation's page.
- c3-002 passes: the scout of an idea finds the same windows cut at each window's open.
- c3-003 passes: Live finds an idea's windows one for one with the scout (live-vs-backtest.js --ideas).
- c3-004 passes: the fact sheet with its baseline. Chapter 3's four items pass.
- a1-001 three of four: shapes 1 to 3 find exactly their planted windows. The leg and the gap say their size, an idea
  says `once` (a window a leg). The edge world's key now holds every London take.
- a1-001 passes: all four shapes find exactly their planted windows. Shape 4: an idea inside a condition.
- a1-002 passes: a shape 2 idea from his sentence to a count of every planted leg.
- a4-001 passes: a case he says it missed gets the failed part, by how much, and the change.
- a3-001 passes: an idea from his drawing to a confirmed condition, no sentence typed. Chapter 3's items all pass.
- The fresh review of Chapter 3 (docs/simulator/reviews/chapter-3.md) found 14 problems. Fixed: H1 (edge cases of an
  idea of any time of day), H2 (a confirmation tied to its reading, a set judged once, his changed words), M1, M2 (the
  facts in their own session and inside Study), M3 (the answer hidden and shuffled), M5 (one path from a sentence to a
  count), M6 (a refusal keeps his work, focus on the next action), L2 (a fresh seed).
- H3 fixed: a value known before a reading began opens no window, and Live warms as the scout does.
- The rest of the review fixed: M4 (days on every figure), M7 (his drawing up to his moment), M8 (a failed count
  says why, the archive guard), L1, L3, and the copied month walk of the examples (c1-003). The review is closed.
- A9 server: the search space (POST /api/v1/search, kept off his list), each reading's fingerprint, an idea carried into a
  simulation with its condition, fingerprint, examples, fixtures and confirmation (tests/test_simulator_ideas.py SearchPage).
- a9-001 and a9-002 pass: the Search page in the rail (e2e/search.spec.js).
- Found: e2e/empty-states.spec.js fails on Live's box of 0 height, on the commit before too (fix-001).
- fix-001 passes: Live's detections box has its height again.
- a10-001 passes: charts like this one, Study only, never past the cursor, the same list twice.
- Chapter 4: a window of his confirmed idea is served as a blind round at its open (kind window, spread over years and
  markets, never a seen day). c4-001 passes.
- c4-002 passes: one trade, one R in the simulator, the chart, the backtest and the account.
- c4-003 passes: a window by the keys, l and s take a long or a short at the price now, a b c grade, Enter is Go,
  x is No trade today. The ? list names them.
- c4-004 passes: a scripted batch of 40 with every record complete. A result now saves the worst and the best
  point in R and the stop in percent, and a take freezes the engine's entry state beside it (server only).
- For HANDOFF.md: his own first batch of windows is a step there.
- The Chapter 4 review (docs/simulator/reviews/chapter-4.md): 1 high, 7 medium, 6 low. Fixed: H1 (the facts read half of
  Study, the windows are served from the other half), M1 to M7, L1, L2, L3, L5, L6. L4 (the grade A+ or A) waits for
  Chapter 5's commit form, which rebuilds the grade. One window a calendar day stays (stricter than the plan's two).
- fix-002 passes: a day stepped into a quiet stretch stands at its latest candle.
- Chapter 5: c5-001 passes (Claude's context in a window: no name, no date, nothing past the cursor).
- c5-004 passes: his why as claims, 94.2% of 103 sentences on a made up fixture. For HANDOFF.md: his own 40 whys.
- The check of each claim against the engine (simulator_claims.check, levels_at) is built and unit tested.
- The why route (POST /rounds/<id>/why) checks and saves his claims at the cursor, /outcome settles a disagreement one
  of three ways, and a day ends only once each has its outcome. Server only so far.
- c5-005 passes: his why on the page before Go, each claim beside the chart's value, the three outcomes.
- c5-003 passes: Claude switched off in Settings, a day and a batch still complete, claims picked from lists.
- fix-003 logged: the flake in e2e/simulator.spec.js (1 of 9, now and then).
- c5-002 passes: 30 questions with known answers answered from the engine's lookups, which Claude asks in a talk.
  Chapter 5's done when items all pass. Its review is next.
- Speed to look at: a step in a quiet stretch costs a server move and an empty fetch (the plan: a step under 100 ms).
- Next: then c5-005 (the three outcomes), c5-003 (AI off,
  claims from lists), c5-002 (30 questions).
- A flake to watch: e2e/simulator.spec.js failed 1 of 9 once (a 10 s wait), run right after simulator-day. Green 9 of 9
  twice after, alone. Then Chapter 3 with A1,
  A3 and A4.

## Update 2 (2026-11-26): how we build

FROM-ME.md holds his ten rules, applied from the item after Paths piece 3 (67b3886b). The first item under them: the
change tier made to fit the change. Done: .until-done.json "reaches" maps each changed server file to the test modules
whose top-level imports reach it, or that are named for it, a tool to the server modules that run it by name. A change
the map does not cover, or to server.py or test_server.py, runs the whole list as before. Measured: before, 272 to 351 s
whatever changed (today's logs). After, 94 s for docs and config, plus a module's own tests for a server change (the
claims: test_simulator_claims, 8 s). The full tier still runs everything at each chapter's end. Rule 10 done: rules 1 to
9 copied into the until-done skill (SKILL.md, references/rounds.md, the reaches map in scripts/fast-tests.js) and noted in
its decisions.md, left uncommitted in the skills folder, which holds other work of his. Then U1-1 goes on: Paths piece 4
(the count stores Paths and the comparisons, the idea page shows them).

## Update 1 (2026-11-26): Chapters 16 and 17, in this order

UPDATE-1.md beside PLAN.md wins where the two differ. 43 items added to PROGRESS.json, all failing, each with its stage:

1. U1-1, next, before the rest of Chapter 4: the search and Paths. c16-001, c16-002, the stress tests c16-s01 to s04 and
   s07 to s15, the laws c16-l1, l2, l3, l5.
2. U1-2, with Chapter 4: c16-005 (how many decisions I need), c16-l6 (a window keeps the versions that served it).
3. U1-3, with Chapter 6: c16-004 (Plain, Selection and Execution, typical or unusual).
4. U1-4, with Chapter 7: reasons as searches (Chapter 16, Part 3, point 5). No item of its own: built with c7.
5. U1-5, with Chapter 8, extended at 9 and 10: c16-s05, s06 (slice hunter, definition tuner), c16-l4 (every look in
   the try ledger), c17-l5 (a run's fingerprint).
6. U1-6, with Chapters 9 and 11: c17-005 (both stages, 37.5 percent), c17-l6.
7. U1-7, with Chapters 10 and 11: c17-004 (the Chart page with two ideas), c17-m2, c17-l1 to l4.
8. U1-8, with Chapters 12 and 13: c17-006 (the ladder), c17-m1, m3, m4, m5.
9. U1-9, the test world as each part lands: c16-003 (every stress test), c17-001 (the week at the desk on 20 seeds),
   c17-002 (five tasks by a fresh reviewer), c17-003 (every measure on the full-size world).

The Chapter 5 review (docs/simulator/reviews/chapter-5.md, 3 high, 8 medium, 6 low) is closed: fixed but L1's
snapshot, L2 and L4, logged. c5-003 is open again until c16-002. With an idea from the form (Claude off), c5-003 passes again.
Next: U1-1, c16-001 (from a sentence to confirmed examples, a count, paths and a plain backtest).
Paths, piece 1 of 4: tools/paths.js, the pure part (a path in yardsticks, the fan, which came first with the stop first
inside a minute, the range of luck from days). Piece 2: the yardstick (the last whole range of the session
the idea names, else the 1H range) and the paths of an idea's windows (search.js ideaPaths). Next: the three
comparisons and the range of luck, then the count and the page.
