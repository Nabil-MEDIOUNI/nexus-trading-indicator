# Decisions

Every choice taken in the trader's place: the question, the options, the choice, the reason, the source, and how to undo it.
Newest first under "Log". The decisions taken before PLAN.md are carried over below with their source and stand unless a
later entry says otherwise.

## Log

### 2026-11-26. The plain version of an idea, the next item's design (U1-1, c16-001)
- Question: UPDATE-1.md Chapter 16 Part 2, The plain version: the simplest trade of the idea, try number one of its
  family, played by the strict player on Study days. How is it played, and against what?
- Choice: in at the next 1m open after the trigger, in his card's direction (long when none), stop one yardstick away,
  target one yardstick away, out at the window's end, on the facts' half of Study (never a day served blind). Played by
  the engine's strict player (engine/position-play.js strict, held to server/position_result.py by the 20 shared strict
  cases): it is given the minutes up to the expiry only, so a trade it leaves open is closed at the last close before
  the expiry, in R. The result: R a case, its mean and win share, each with its range of luck from days. Beside it the
  same plain trade at the normal moments of the comparisons, until Chapter 8's random baselines exist.
- Named by him before the grid: when his card names where in and where out, those are used. Until then, the default.
- Undo: revert the commit that builds it.

### 2026-11-26. Update 2: how we build (FROM-ME.md), applied from the item after Paths piece 3
- His ten rules, kept as written in FROM-ME.md: light ticks, checks by risk at three moments only (a module while
  building, the change tier and the pages' browser files once an item ends, the full tier and the reviewer once a
  chapter ends), never idle while a run goes and never edit cockpit/server, cockpit/web or an existing test while a run
  is live, small things grouped, the Edit tool only, reviews at a chapter's end, one rerun under load, a checkpoint for
  him at each chapter's end, the pace measured, the rules copied into the until-done skill.
- First item under it, its own: the change tier made to fit the change (.until-done.json maps each file to its test
  modules), measured before and after in PROGRESS.md.
- Undo: his next note in FROM-ME.md.

### 2026-11-26. An idea from the form, with Claude off
- The form gives each part's line in the reader's own language, and the same check, said back words and assembly run as
  for a line Claude writes (simulator_ideas._form, then _condition with the given lines). The card is written by code
  with no open question.
- The page offers the facts that give a direction or a word: the session, the swing direction, the last break's
  direction and kind, the EMA state, each on a timeframe. A price comparison (under the Asia low) waits for the search
  language of Update 1, Part 1, which builds the full form.
- Undo: revert the commit.

### 2026-11-26. After the Chapter 5 review
- A trade's talk looks up the day only to its order (H1). Every prompt forbids an opinion and a suggested level (H3).
- Claims: two of one type in a sentence stay two when they differ (H2). Loose sentences read right: small letters,
  "not" and "no longer" (a bias of "not up" agrees with any state but up), the direction its structure names, spelled
  timeframes, no skip from "passed through" or "news", no sweep from "took profit" (M1).
- A trigger agrees only when its break is one of the last 12 candles of its timeframe, said with its age. A swing break
  has no answer: the engine reads internal breaks only (M4). A level said "close" agrees within one Asia range, "far"
  beyond it, and a level with neither has no verdict (M5). A stop's side is checked against its level (L6).
- His levels are read from 15 days of minutes, the previous week whole from any cursor (M2). "crossed" looks only after
  the level was made (M3).
- Go places the trade first, then sends his why, checked against the trade (M6, L5).
- c5-003 is open again: a window with Claude off needs an idea from the form, c16-002 (M7). The batch now proves the
  switch.
- Left for later: a bug kept with a snapshot of the chart (L1, the claim and its value are kept), the page learning the
  switch only from its settings call (L2), a day set aside while a claim is open (L4: a set aside day counts nowhere).
- Undo: revert the commit.

### 2026-11-26. Update 1: its names matched to the ones built (one name per thing)
- The update's "search" is the idea's condition (simulator_ideas, tools/condition-reader.js): its parts (Where, When,
  Before, Trigger, Order, Size, Expiry, Repeat) map onto the condition's markets, bind windows, steps and checks, once
  and its window. Its "version and fingerprint" are the condition's reading number and fingerprint.
- Its "read-back" is the idea card and its reworded condition. Its "examples to confirm" are the idea's examples
  (clear, near, edge) and verdicts. Its "count" is the idea's count.
- Its "fact sheet" and "Paths" grow from the idea's facts (tools/search.js ideaFacts): the name Paths is the update's
  for the full view, and the facts stay the facts.
- Its "mark a moment, like this" is the idea from a drawing (A3) beside the shape search (A10).
- Its "funnel" builds on the missed case's reasons (search.js whyNot).
- Kept: my names in the code and on the pages. The update's words are used where it adds something not built yet.

### 2026-11-26. Claude switched off
- The switch: Settings, a card of its own, "Ask Claude", one key added to settings.json (claude, on by default). Off, the
  one door every call goes through (claude_runner.ask_claude) refuses with claude-off, so the talk, the idea cards, the
  readings and the how page all say Claude is off, each the way it already says a failed call.
- His why, with Claude off: picked from lists, one claim at a time. Each pick is written as a sentence the claims reader
  knows ("5m swing is bullish.", "Target 1.5R."), so the same route reads and checks it. One way in, one record.
- Undo: revert the commit. settings.json keeps the key, and an older build ignores it.

### 2026-11-26. His why on the day, and a disagreement settled before the day ends
- Where: a "Your why" box beside the grade, sent with the draft when he presses Go, before the trade is placed (the
  plan: the why before commit). Each sentence is shown first, then how it was read and what the chart says. A sentence
  read as nothing says so.
- A disagreement shows the plan's three answers as buttons. "We mean different things" asks what the word means to him
  and keeps it in the simulation's glossary. "The engine is wrong" keeps the claim with its value as a bug. The day
  ends only once each disagreement has its answer, as it ends only once each trade is submitted.
- The replay test's fast play now starts at New York AM: ALGO had no trade from 09:00 to 12:00 on its test day, and a
  step through a quiet stretch costs a server move and an empty fetch, slow under the load of three test workers. The
  quiet stretch has its own test (fix-002). Its speed is a point for the speed work.
- Undo: revert the commit.

### 2026-11-26. His why read as claims in plain code
- Question: PLAN.md Chapter 5 maps each sentence of his why to claims of a fixed list. By Claude or by code?
- Choice: by plain code (server/simulator_claims.py), so it works with AI switched off, gives the same claims every
  time, and costs nothing. A sentence is cut into clauses, and each clause is read once in a fixed order: a stop, a
  target or a skip takes it whole, a fib or ratio is a tool, else bias, trigger, level and zone side by side. A sentence
  no type covers is a candidate for a new type. Claude may later restate or ask about a missing field, never decide the
  claims.
- The fixture of 40 whys is made up in his way of talking (his reviews stay in his data, never in git), and was written
  beside the parser: it measures the parser on my picture of his words. His own 40 whys are the real measure: a step of
  HANDOFF.md.
- Undo: revert the commit.

### 2026-11-26. After the Chapter 4 review
- The facts and the served windows: Study's dates are split in two by a fixed hash of the date. The fact sheet reads
  one half, the windows are served from the other, never the same day (H1). Half the facts' sample, kept honest.
- A window keeps every day rule of a blind day, and the day's own hours (M1, M2). Its pick is a draw weighted towards
  the years and markets served least, never the least served one itself, so the card's counts never name it (M7).
- The grade stays A, B or C until Chapter 5's commit form: the plan's A+ or A changes his past grades' meaning, so it
  goes with the form that asks it (L4).
- One window a calendar day, where the plan allows two: a day once served is seen. Stricter, leaks nothing (L6).
- Undo: revert the commit.

### 2026-11-26. What a complete record holds
- Question: PLAN.md Chapter 4 asks that every record of a batch of 40 is complete. Complete against what?
- Choice: against the plan's own lists. Commit: the minute, the side, entry, stop and target, the grade, the fill and
  the engine's entry state at that minute. Reveal: the exit, R, minutes held, the worst and the best point in R and the
  stop's distance in percent. A pass: its reason. The worst and the best count the exit's minute only up to the exit
  (a stop's minute adds no best, the strict player's rule). The entry state is frozen in the background after the take
  (tools/entry-state.js takes seconds) and kept on the server only: it holds true prices. The why as his first chat
  message is Chapter 5's.
- Undo: revert the commit. Records written before keep no worst, best or state.

### 2026-11-26. The keys of a window
- Question: PLAN.md Chapter 4 asks for a whole window from the keyboard: step, take long, take short, skip, commit.
- Choice: Shift and the right arrow step (the replay's key, kept). l and s place a long or a short at the last candle's
  close with the tool's own stop and target, exactly as a click there does, and replace a draft not placed yet. a, b and c
  grade, Enter is Go, x is No trade today. None fires in a field, in a dialog or with Ctrl, Alt or Meta. Letters, not
  arrows: l for long and s for short, and the arrows already move the chart.
- Undo: revert the commit.

### 2026-11-26. A window is served on the blind day's machinery
- Question: PLAN.md Chapter 4 serves windows of an idea. The inventory says the serving of blind days exists: reuse it,
  replace the source.
- Choice: a round of the kind window: the deal picks one of the idea's Study windows (from its count on the confirmed
  reading), on a day never seen, of the year and the market served least so far (a seeded draw between equals). The
  round is the day it falls on, its cursor at the window's open: the hiding, the moves, the positions, the reveal and the
  talk are the day's own. Not yet: the unmarked repeat of 1 window in 10 (Chapter 6 reads it), the secret price factor
  beyond the shown percent, the session limit of 20 windows or 90 minutes.
- Undo: revert the commit.

### 2026-11-26. The shape search
- Question: plan-additions A10 asks for charts shaped like the one he picked, by the matrix profile's distance.
- Choice: the shape is the last 24 1H closes closed by his cursor, each window scaled to the same size (mean out, divided
  by its spread), the Euclidean distance between two. Every window of Study on his markets is measured (a plain scan:
  five years of 73 markets in 1H is about three million windows), no two overlapping on a market, never the shape
  itself, ties by market then time. On the Search page, proposals only, each day shown seen.
- Undo: revert the commit.

### 2026-11-26. Live's empty detections box: its height, and the short look kept
- Question: e2e/empty-states.spec.js failed since 2026-11-24. Live's detections box became a size container then, and
  with flex none it stood 0 high, so its empty state always took the shortest look (no icon, no text).
- Choice: the box fills what Live's column leaves under the account. The short look of a short box (2026-11-24, for a
  laptop screen) stays: at 1440 by 900 the box is 129px and shows it. The test measures the shared look at 1440 by 1100,
  where the box has room, and a new test holds the box to its height and the short look to a short box.
- Undo: revert the commit.

### 2026-11-26. The Search page is a space of its own kind
- Question: plan-additions A9 wants the search with no simulation open, and its ideas carried into a simulation.
- Choice: one search space, a simulation of the kind "search" made the first time the page opens (its id from a fixed
  key), never on his list or in Settings. Every idea route works there unchanged: Study only, every day shown seen in
  every simulation. "Make it an idea" (POST /courses/<id>/ideas/import) writes the card, the condition with its
  fingerprint, the examples, the confirmation and every judged example into the simulation's own log.
- Reason: nothing built twice (c1-003). The counts by part of Check, Exam and Forward are already counts only.
- Not yet: the unseen windows each idea has left, and splits of the fact sheet counted in the try ledger (no splits
  exist yet).
- Undo: revert the commit.

### 2026-11-26. Live of an idea, and where it stops for now
- Question: the review of Chapter 3 (H3) found Live opening windows the scout did not, for an idea of one window a leg,
  and found that no live detector reads an idea's windows yet.
- Choice: a value its window is named by (once) that was known before the reading began opens no window: the leg was
  found by an earlier reading. Live reads warm two days, as the scout does. live-vs-backtest.js --ideas now checks that
  each window is seen by the first replay after its close (late), the check it had could never fail. Live reading an
  idea's windows from the detector and telling him in time is plan-additions A13 (the live end): condition-live.js
  windows is the function it will call.
- Undo: revert the commit.

### 2026-11-26. The review of Chapter 3, first part
- Question: a fresh review found 14 problems (docs/build/reviews/chapter-3.md).
- Choice: an edge case is a window in the first or last 15 minutes of the session it opens in, whatever the idea is
  bound to. Each reading of a condition has a number: examples, verdicts and the confirmation name it, a set is judged
  once, and the count needs the reading he confirmed, standing now and losing none of his examples. His changed words
  write a new card (POST /ideas/<id>/words). The examples are shuffled with their set's seed, and their kind is sent
  only once he judged that set. The facts read each window in its own session and only when 9 hours after it stay in
  Study.
- Source: PLAN.md Chapter 3, the review. Undo: revert the commit.

### 2026-11-26. An idea from a drawing: the readings as words, the chart one link away
- Question: plan-additions A3 shows each reading of his drawing "on the chart side by side".
- Choice: each reading is shown as its name and parts on the card, with one link that opens his drawing on the chart at
  that moment, cut there. His drawings are read from the Chart page's store, in the three days up to the moment he
  picks, with the engine's facts at that moment as data (never a picture). The day is marked seen.
- Reason: a side by side chart of each reading needs the chart to draw a condition, which the chart cannot yet. The
  reading he picks is still his, from his own drawing.
- Undo: revert the commit.

### 2026-11-26. What the shapes needed
- Question: A1's shapes 2 and 3 need a leg of 4 percent and a gap of 0.5 percent, and one window a leg. The grammar
  compares a field with a number but has no sizes, and the windows mode opened one window a day.
- Choice: the leg and the gap give `size`, in percent of where the leg started (its high for a fall, its low for a
  rise) and of the gap's bottom: a plain field of a fact the engine has, not a new fact. An idea may say `once`, a ref
  whose value names its window (the leg's moment: one a leg). Windows open at 5m closes, the reader's grain: an event at
  minute m opens at the close of its 5m candle.
- Found on the way: the edge world's key left out London takes made while a planted trade still ran. Every take is now
  in it, unplanted, its prices as they were (no random number drawn).
- Source: plan-additions A1. Tests: tests/idea-shapes.test.js. Undo: revert the commit.

### 2026-11-26. The fact sheet in percent until the shapes come
- Question: PLAN.md Chapter 3's facts are in Asia ranges (back inside the range, how far in ranges). That needs the
  range the idea keeps, which A1's shape 1 scout gives.
- Choice: for any idea now, measured forward from the price at its open at 30 minutes, 1 hour, 3 hours and the
  window's end: how often price is higher, the middle return and its spread, how far it ran up and down, in percent of
  price. Each line with its cases and days, beside one random minute of the same session window a Study day a market.
  The units in ranges and the splits by tag (100 windows on 50 days) come with A1.
- Reason: a fact sheet every idea can have today, honest about its sample, and the baseline the plan asks for.
- Undo: revert the commit.

### 2026-11-26. The count says weeks, not a verdict
- Question: PLAN.md Chapter 3 compares the windows a week with the trades passing his account "in my target time"
  needs. His target time is not in his settings.
- Choice: the card says the trades passing needs at +0.20R a trade (pass percent over risk percent over 0.20, from the
  simulation's copy of his rules: 50 today) and the weeks that takes taking every window and taking 4 in 10. It passes
  no verdict until he writes a target time.
- Reason: the repo holds no limits of his own (CLAUDE.md). The weeks let him judge at a glance.
- Undo: revert the commit.

### 2026-11-26. How the examples are found
- Question: PLAN.md Chapter 3 asks for 3 clear cases, 3 near misses that fail in exactly one way, and 2 edge cases
  "where the wording is stretched", found by code.
- Choice: clear cases are the idea's windows away from its session's edges. A near miss is a window of the idea with
  one of its checks left out, on a day the whole idea opens none: it fails exactly that check, named by its card part.
  Edge cases are windows that open in the first or last 15 minutes of the session (assumed: the code has no measure of
  a stretched wording). One a market a day, never a date seen in any simulation, and each shown date marked seen.
- Source: PLAN.md Chapter 3 step 2, plan-additions A4. Tests: tests/idea-examples.test.js checks each case against the
  reader's own windows, tests/test_simulator_ideas.py IdeaExamples.
- Undo: revert the commit.

### 2026-11-26. An idea's windows come from the one reader, in a windows mode
- Question: PLAN.md Chapter 3's scout has no opinion about entries, but the reader forms a window only with an entry,
  a stop and a target. Write a second reader for ideas, give ideas made up levels, or teach the one reader?
- Choice: the one reader takes windowsOnly. Its steps alone are read, no side is needed, and a window opens at the close
  its last step holds, one a market a Berlin day, with what the steps kept. The backtest and Live never pass it, so
  their path is unchanged (its 19 tests pass as they were).
- Reason: one reader for every part, as CLAUDE.md asks. Made up levels would put an entry into an idea that has none.
- Undo: revert the commit.

### 2026-11-26. An idea card lives in his data, not in the repo
- Question: PLAN.md Chapter 3 saves an idea card as docs/families/<name>/card.md. CLAUDE.md says the repo holds no
  setups and no trading rules, and his data never goes into git.
- Choice: the card is kept in his data beside the simulation, cockpit/data/simulator/<id>/ideas/<idea>/card.md, and
  shown on the simulation's page. The repo keeps only the code that writes it.
- Reason: an idea card is his trading idea. CLAUDE.md, the project's rules, wins over a path in the plan.
- Undo: write the same file under docs/families instead (simulator_ideas._write_card).

### 2026-11-25. Thin windows, young markets, the purge share
- Question: PLAN.md Chapter 2's edge rules: what is thin, what is young, and where the silences come from.
- Choice: a backtest trade is thin when under 95 percent of the minutes from 24 hours before it forms to its expiry
  have a trade (its expiry: the style's longest hold, else its own end), or when an exchange silence falls inside. The
  silences are read once a run from BTC and ETH by engine/silences.js, brought back from git (it was removed in a cleanup
  when nothing read it) and held to the same fixture as server/silences.py. A market is young when Kraken listed it
  less than 12 months before the Exam's first day (markets.json "since"). Both are shown in the report and left out of
  its whole, its years and windows, and the account. The share purging dropped is in the report, and a swing simulation
  is warned past 1 in 5.
- Source: PLAN.md Chapter 2, Edge cases. Undo: revert the commit.

### 2026-11-25. Create no longer deals day 1
- Question: PLAN.md lets a simulation's windows, style and markets change until its first window is served, but
  "Create and trade day 1" served it at once, so nothing could change (review of Chapter 2, M4).
- Choice: the summary's button is Create. It opens the simulation's page, whose one action is Trade day 1, and whose
  Settings card changes them until then (/simulator/<id>/settings). After day 1 the card says they froze and how to copy.
- Reason: the plan's freeze rule means something only with a moment before the first window.
- Undo: revert the commit.

### 2026-11-25. The review of Chapter 2, acted on
- Question: a fresh review found 15 problems (docs/build/reviews/chapter-2.md).
- Choice: fixed now. H1: a backtest's run id carries its part, the split's hash and the hold, so a run made before the
  split is never served as the Check backtest. H2: the Exam is the split's Exam for every lock once that Exam is over by
  today. H3: the count route takes a part (study, check or exam, Study by default) and refuses any other, and the tests
  run the routes. M1: the backtest keeps a trade when its style's longest hold from forming stays in Check, never by its
  real exit. The holds are assumed, the code has none: 1 day for scalping and day trading, 7 days for swing
  (simulator_scout.HOLD). M3: NEXUS_BACKTEST_PART takes only check or empty. M5: tests that fail when each guard goes.
  L1, L2, L3, the create retry of L7.
- Made items: M4 (c2-005), M2 (c2-006), L6 (c2-007).
- Accepted: L4, a blind day's chart reaches back into Check weeks for its context. A chart needs its past, and Check is
  kept from outcomes, not from price. L5, the Exam's key is its request key: the ledger refuses a second use per version,
  and the Exam page asks first.
- Source: PLAN.md Chapter 2. Undo: revert the commit.

### 2026-11-25. Pause, copy and retire a simulation
- Question: PLAN.md Chapter 2 names the states paused and retired, and asks for copy, pause and retire from the page.
- Choice: Retire is the page's word for the archive that already worked (same route, same event, its list "Retired",
  its way back "Bring back"). Pause is a flag beside the state, not a new state: a paused simulation deals no new day,
  and everything that reads "is it playing" works as before. Copy makes a new simulation with the windows, style, markets
  and chart of the first, none of its days, and his rules as Settings hold them now, and it is not frozen.
- Reason: no feature that works is removed, and no check of the state had to change.
- Source: PLAN.md Chapter 2, "Its states" and "What is frozen". Tests: tests/test_simulation_settings.py PauseAndCopy,
  e2e/simulator-life.spec.js.
- Undo: revert the commit. The route /archive never changed.

### 2026-11-25. The split on test servers, and the Exam's window
- Question: the server's tests deal days of a made up history dated 2024, half of which his split puts in Check. And the
  Exam's window was counted back from each setup's lock.
- Choice: a test server reads a test split (NEXUS_SPLIT_FILE, tests/fixtures/split-all-study.json, every week Study up
  to 2030) and backtests with no part (NEXUS_BACKTEST_PART empty). His server reads docs/build/split.json and
  backtests on Check. The Exam is the split's Exam once it is over by the lock's day (on his server, always), cut where he
  began to watch live. On a test server, whose split holds its Exam in 2030, the window of before stands.
- Reason: the rule is tested where it is the subject (tests/test_split_routes.py with splits of its own,
  tests/split-routes.test.js), and the older tests keep testing what they were written for.
- Source: PLAN.md Chapter 2. The whole server suite: 4 failures without NEXUS_BACKTEST_PART, none with it.
- Undo: drop the two settings from tests/test_server.py and e2e/fixtures.js.

### 2026-11-25. The split of the history (Chapter 2)
- Question: where the history starts, what happens to the week that straddles the Exam's start, and how weeks are dealt.
- Choice: from Monday 2013-10-07, the first after Kraken's BTC archive begins. Whole UTC weeks Monday to Sunday before
  the Exam, each quarter's weeks shuffled by seed 20261125 and cut in half, an odd quarter's extra week going to Study and
  Check by turns. The week of 2025-10-27, which straddles the Exam's start, belongs to no part, and so do the days from
  2026-11-01 to the build day 2026-11-25. Every market of a day is in the same part.
- Reason: PLAN.md Chapter 2's rules, the Exam months of conflicts.md 13, and no week cut in two.
- Source: PLAN.md Chapter 2. docs/build/split.json, tests/history-split.test.js.
- Undo: write the file again with other dates: nothing has been counted on it yet.

### 2026-11-25. How the search counts and finds examples (A5)
- Question: a condition's reader carries state from close to close (a step that waits, a plan that stands). How can a
  search be fast and still find only the windows the backtest finds?
- Choice: the count is the reader's own full run of each market over the span, its facts read from the facts index. The
  examples are months of markets in an order the seed sets, each read from two days before it so what the reader
  carries is warm, one window a market and a month, as many markets as it can, inside 5 seconds. A finished count is kept
  under a fingerprint of the condition, the reader's and the engine's versions, the span and the markets.
- Reason: measured, a month of one market reads in 68 ms with the index (102 without): a 5 year count of 73 markets is
  minutes in the background, examples are seconds. The test holds every example to be a window of the full count.
- Source: plan-additions A5 and A8. tests/search.test.js.
- Undo: tools/search.js is new: drop it.

### 2026-11-25. The first list after a start reads one summary file
- Question: the cold list of 50 simulations (one of 20,000 events) took 323 to 477 ms against its 400 ms budget and
  failed in two tier runs.
- Choice: list-summary.json beside the simulations holds each one's line on the first page, with its events file's size
  and time and a hash of the code that made it. A line that does not match is not used: that simulation's events are
  read again. Only the list writes it, never a change to a simulation. The speed test now times the list after a
  restart (memory emptied, files kept, the summary there) and checks it equals the list read from the events.
- Reason: measured after the change, the cold list takes 25 ms, the cached list 7 to 24 ms. One file and not one a
  simulation: a just written file is slow to open the first time on this machine (20 ms an open, then 0.5 ms).
- Source: the measures of 2026-11-25. IDEAS.md, "The cold list of simulations, faster". The repo's rule for anything kept
  (a write and then a read gives the new value): tests/test_simulator_courses.py TheListsSummary.
- Undo: route the list back to courses() and delete list-summary.json. Nothing else reads it.

### 2026-11-25. How a fib level and a chosen leg are read (A2)
- Question: how a condition names "the 0.5 of the 1H leg", "the -0.236 extension", and a leg at a chosen pivot length,
  swing or internal.
- Choice: a level { ref: a leg, fib: ratio } is the leg's end plus the ratio times its start minus its end, as the fib
  tool draws it: 0 the leg's end, 1 its start, 0.5 its half, -0.236 the extension beyond its end. A ref { tf, fact:
  "leg", kind: "swing" | "internal", pivot } reads the engine's swing structure at that pivot length (a pivot known at
  the close that confirms it), or the internal pivots with that many candles each side by the engine's own rule (known
  when the last of them closes). No pivot given: the market map's own (10 on every timeframe, the trader's chart).
- Reason: the grammar's level and ref already carry these shapes. One reader, the engine's own structure, no second map.
- Source: plan-additions A2, engine/market.js, engine/map-events.js. tests/condition-reader-legs.test.js: the planted leg
  and its levels exactly, 600 reads at 100 moments unchanged when later candles arrive.
- Undo: drop fib from the level and kind and pivot from the ref.

### 2026-11-25. The pool test's time limit, measured
- Question: tests/pool.test.js failed three runs in three in the whole unit suite, never alone.
- Choice: its job limit goes from 400 ms to 2,000 ms, its total from 3 s to 6 s. The pool itself is unchanged.
- Reason: the limit counts from the worker's start. Measured: a fresh worker answers in 82 ms median (117 ms at most)
  alone and in up to 526 ms beside the whole unit suite. 400 ms fell inside a slow start, not a hung job. Real jobs run
  for minutes.
- Source: the measure of 2026-11-25 (479 starts alone, 264 under load).
- Undo: set the test back to 400 ms.

### 2026-11-25. The known-answer worlds of the idea shapes
- Question: A1 asks each shape to pass a known-answer test: the scout finds exactly the planted windows. How can a world
  make "exactly" checkable when noise makes structures of its own?
- Choice: a quiet world kind, "shapes": noise at 0.15 of the calibrated size and no drift, so only planted structures
  reach an idea's size rule (a 1H leg of 4 percent, a 5m gap of 0.5 percent). Plants walk in bounded segments, so a
  planted high or low is exact, and each ends settling so the next swing turns cleanly. A win of shape 2 falls from
  the pullback to the extension, itself a leg of the size: it is a second leg in the key. The keys are checked through
  the engine's own readers (swings, gaps) and the strict player, on 8 seeds. Shape 4 (one idea as a condition of
  another) takes its key from the others' keys when the scout of A5 exists.
- Reason: an exact count needs a world where nothing but the plants can match.
- Source: docs/build/plan-additions.md A1. tests/test-world-shapes.test.js.
- Undo: drop the shapes kind from tools/test-world/markets.js.

### 2026-11-25. Which tools read the test world's clock
- Question: 11 tool files read the time. Which must follow the test world's clock?
- Choice: the four the server starts (detect-live.js, live-vs-backtest.js, build-map.js, scout.js) load tools/clock.js
  first. Every duration in them (a time budget, "built in n s") is measured with performance.now(), the system's
  clock. The tools run by hand (the stress runs, chart-speed, the TradingView tools) keep the system's clock: their
  reads are durations or a real chart's time.
- Reason: a stopped test clock would never end the scout's time budget. The server keeps the same rule (clock.py).
- Source: PLAN.md Chapter 15 part 2, tests/test-world-tool-clock.test.js.
- Undo: remove the require line from a tool.

### 2026-11-25. His account's day (his decision)
- Question: PLAN.md, from Kraken's page, measures the 3 percent daily loss from the balance at 00:30 UTC. trader_book.py
  turns the day at midnight Berlin. Which day counts for which limit?
- Options: the firm's day for both, his day for both, or each limit on its own day.
- Choice: his, in FROM-ME.md on 2026-11-25. Kraken's 3 percent daily loss is measured from the balance at 00:30 UTC, as
  Kraken's page says. His own limits (the day stop at -1R, 5 trades a day, 3 on one side) run on the Berlin day from
  midnight. The bodyguard is built to it.
- Reason: his word. Each rule is measured against the day it is checked on.
- Source: FROM-ME.md, 2026-11-25. PLAN.md Chapter 9. docs/build/plan-additions.md A14.
- Undo: only by his word.
- Note: A14's sentence "it is never changed by the build" and the account memory's "day from midnight Berlin" are
  overridden by this later word of his, for the firm's 3 percent rule only. trader_book.py changes to it in Chapter 11,
  with its test (a14-001's note).

### 2026-11-25. Money beside R, where the additions ask for it
- Question: A13 shows a position size and A14 has him enter the desk's real balance. CLAUDE.md says everything is
  measured in R.
- Choice: results stay in R everywhere. The size on an alert and the balance he enters are facts of his account, shown
  where the additions name them and nowhere else. No result, gate or report is turned into money. Fees are never shown.
- Reason: the additions win where they say more, and they name only those two places.
- Source: docs/build/plan-additions.md A13 and A14. CLAUDE.md, Writing.
- Undo: hide the size and the balance.

### 2026-11-25. The plan additions are part of the plan (his decision)
- Question: how docs/build/plan-additions.md (A1 to A15) stands beside PLAN.md.
- Choice: his, in FROM-ME.md on 2026-11-25. PLAN.md stays unchanged. Where the additions say more than PLAN.md, they win.
  Their 23 Done when lines are items a1-001 to a15-001 in PROGRESS.json. The build order follows their Order section.
  When the product asks him something on the idea card (which leg, which reading), that is the product working. The
  build still asks him nothing and waits for nothing.
- Reason: his word.
- Source: FROM-ME.md, 2026-11-25. The additions were read in full before they were copied: nothing in them changes his
  account, his Kraken code, his markets or his data (A7 says the Kraken code does not change, A14 leaves his day to him).
- Undo: only by his word.

### 2026-11-25. The mock chat comes with the first parts of the test world
- Question: the additions' Order says "Chapter 15, parts 1 and 2 only (the mock markets, clock and chat)". In PLAN.md the
  mock chat is part 4.
- Choice: the mock chat is built with parts 1 and 2, before A2, A5, A8 and A11. The translation set of A11 needs it.
- Reason: the Order names it, and A11 is measured with the mock chat.
- Source: docs/build/plan-additions.md, Order and A11.
- Undo: move the mock chat after A11 in the build order.

### 2026-11-25. A name that differs only by letter case or by spaces at its ends
- Question: is "London " the same name as "london" when he renames a simulation?
- Options: the same name, refused while the other is in the list. Two names, both allowed.
- Choice: the same name. A rename to it is refused with "name-taken" while the other one is in the list. A simulation may
  take its own name in another case ("london" to "London"). The ends are trimmed before the name is kept, and a name an
  earlier build kept with spaces at its ends is trimmed before it is compared. Names are compared by Unicode's canonical
  caseless match (NFD, casefold, NFD), so "STRASSE" is "Straße" and "Café" with its accent as one letter or as two is one
  name. A rename gets the same name check as a new simulation (no tab, new line or zero width space), and holds the same
  lock as a new one while it checks and writes the name.
- Reason: the code already compared `name.strip().lower()` and kept the name trimmed, and a test already refused "second"
  beside "Second". `lower` misses some letters and two spellings of one accent. The fresh review of the change found the
  other ways to two equal names: a rename skipped the new name's check, and two renames at once did not share a lock.
  Spaces inside a name are not touched: the question names only the ends.
- Source: the code, `cockpit/server/simulator_courses.py` `_name_free` and `_life`, `cockpit/tests/test_simulator_lifecycle.py`.
  The Python documentation, `str.casefold` (https://docs.python.org/3/library/stdtypes.html#str.casefold). The Unicode
  Standard, chapter 3.13, D145, canonical caseless match.
- Undo: in `_name_free`, compare `name.strip().lower()` with the stored `c["name"].lower()` and drop `_name_key`. In `_life`,
  the length check alone for a rename and `LOG.hold(cid)` alone. Remove the two tests "a name differing only by case or by
  spaces at its ends" and "an earlier build's name kept with spaces at its ends is the same name".

### 2026-11-25. A value the same on both sides, said once: which values
- Question: the item names a by-side value ("up on a buy and up on a sell"). A by-side field and a by-side `where` value
  are said by the same reader. Do they follow the same rule?
- Options: the compared value only. Every by-side thing the reader says: the value, the field, the `where` value.
- Choice: every by-side thing. Two equal sides are said once, two different sides are said for each side as before.
- Reason: the reader's own header names all three as one form ("wherever a field, a `where` value or a compared value
  goes"). An equal `where` value was said as "[object Object]", so leaving it out would keep a broken sentence.
- Source: the code, `cockpit/tools/condition-reader.js`, its header "By side". The probe of 2026-11-25.
- Undo: remove `once` and `refOnce` in `condition-reader.js` and the test "a value with the same thing on both sides is
  said once".

### 2026-11-25. The cold list's speed test fails after other test files
- Question: test_simulator_courses.SpeedBudgets (the list of 50 simulations, one of 20,000 events, cold, under 400 ms)
  failed in two runs of a group of server files (404 ms, 430 ms). Raise the budget, rerun, or move it?
- Options: raise the budget. Rerun until green. Run it alone. Make the list faster.
- Choice: it runs alone, in its own process, in the change tier. The budget stays at 400 ms. Making the cold list faster
  goes to IDEAS.md.
- Reason: measured alone, 323 to 375 ms over four runs. After other files, 430 to 477 ms. The folder is emptied before each
  test, so no file is left over: the cost is the process, not the list. Reading the lines in one call saved too little to
  keep (undone). The skill's rule: never raise a budget without a measure, never rerun until green.
- Source: the runs of 2026-11-25. The skill's checks (until-done-next, Tests stay fast).
- Undo: put SpeedBudgets back in the group command of .until-done.json.

### 2026-11-25. A deleted simulation's name used again
- Question: can a new simulation take the name of a deleted one, and what happens when the deleted one is restored?
- Options: the name stays held by the deleted one until it is gone for good. Or the name is free, and a restore asks for it
  again.
- Choice: the name is free, as an archived one's is. A restore, and a take out of the archive, is refused while another
  simulation in the list has the name. A restore's refusal says to rename that one first (a deleted one cannot be
  renamed). Taking one out of the archive says to rename this one or that one first.
- Reason: the code already did this for a new simulation (`_name_free` reads `courses()`, which leaves deleted ones out)
  and a test already relied on it (`test_a_restore_whose_name_was_taken_meanwhile_is_refused`). A name held by something
  he cannot see on the Simulator page would be refused with no way to see why. Taking one out of the archive did not
  check the name at all, so two simulations could share one: now it checks as a restore does.
- Source: the code and its tests, `cockpit/server/simulator_courses.py` `_name_free` and `courses`,
  `cockpit/tests/test_simulator_lifecycle.py`. Decision 62 below: no dead end.
- Undo: in `_name_free`, also refuse a name held by a deleted simulation (`courses(deleted=True)`), and drop "unarchive"
  from the check in `_life`.

### 2026-11-25. Where the Chapter 0 and 1 preparation files live
- Question: "How to work" puts inventory.md, answers.md, conflicts.md and cleanup.md in the simulator folder. Chapter 1 puts
  inventory, answers and conflicts in docs/build/.
- Options: the simulator folder, or docs/build/.
- Choice: docs/build/ for all four, as Chapter 1 names the paths exactly. inventory.md there holds both the plans of
  Chapter 0 and the sweep of Chapter 1.
- Reason: one place, the more exact instruction wins.
- Source: PLAN.md, Chapter 1, "Write three files".
- Undo: move the four files to the folder root.

### 2026-11-25. The loop
- Question: /loop 5m cannot be typed by the builder.
- Choice: a recurring scheduled task every 5 minutes with the text of .claude/loop.md (CronCreate), checked at the start
  of every turn. The old self-paced wakeup of the earlier plan was stopped, so one loop runs.
- Source: PLAN.md, Start here, point 3.
- Undo: delete the task and run /loop 5m by hand.

### 2026-11-25. The build branch
- Question: "One local branch for this work".
- Choice: keep the branch simulator, where the work already is. No push, no merge.
- Source: PLAN.md, How to work, Git. The session's standing rule: never merge or push.
- Undo: none needed.

### 2026-11-26. The third comparison of Paths
- Question: "a level that means nothing" for an idea, and how a cell "differs".
- Choice: the level the idea names (the first session high or low in its checks) moved by a seeded random 25 to 75
  percent of that session's range, up or down. Its trigger is the first 1m that trades through it inside the same window,
  read from the next 5m close like any case. A cell differs only apart from all three. An idea that names no level
  has no third comparison, and its cells say "apart from both".
- Source: UPDATE-1.md Chapter 16, Part 2, the comparisons. Measured directly, so the reader needs no offset.
- Undo: drop the `named` block and `level` in tools/search.js ideaComparisons, and its line on the idea page.

### 2026-11-26. What random searches found in the language's checker
- Question: c16-s12, "each one runs, or is refused with a reason".
- Found: steps that were not a list threw inside the checker, and an "op" of null passed it and broke the reading. An
  "is" took any value, so a session named "Tokyo", a word where a price belongs, or a whole record compared with a word
  ran and never matched (or always did). An idea with a slip looked like an idea that never happens.
- Choice: the checker refuses each with its reason in words, reading the kind each field gives from the fact catalogue.
  A null field, timeframe or wait means the same as leaving it out and still reads. The reader's VERSION stays: what a
  readable setup finds is unchanged, only setups that could never be read right are now refused.
- Source: UPDATE-1.md Chapter 16, stress test Random searches. tests/random-searches.test.js, 2000 searches a seed.
- Undo: drop valueProblems and the "op" key check in tools/condition-reader.js.

### 2026-11-26. "within" reads a moment
- Question: an idea "taken within the last 5 minutes" found nothing (c16-s02).
- Found: within on a whole record or a price never holds. The same silent never-match as c16-s12.
- Choice: the checker refuses it and names the field that gives the moment ("within reads a moment: taken's at").
- Source: UPDATE-1.md Chapter 16, stress tests. tests/random-searches.test.js holds it.
- Undo: drop the within block in tools/condition-reader.js checkProblems.

### 2026-11-26. The worlds Paths is stress tested on
- Question: c16-s01 (no edge) and c16-s02 (planted edge) on the Chapter 15 worlds.
- Found: (1) the edge world planted a push of 0.6 percent while the day's Asia range, Paths' unit, was 1.75 percent: Paths
  could not see it by construction. (2) The null world walks in trends of 2 to 8 days: a real edge for an idea that reads
  the trend. On it 16 of 44 invented ideas differed even at ranges of 99 percent, nearly all trend following. Paths was
  right: the world is not without an edge.
- Choice: two options on tools/test-world/markets.js, their defaults unchanged so every answer key stays the same.
  plant "yardstick" sizes the marker trade by the day's Asia range (stop half, target one) from the 5m close that ends
  the take's candle, landing in 10 to 30 minutes, inside the window Paths follows. trends false walks with no drift: the
  "no edge" world. The stress tool keeps both (null is flat, trend keeps the trends).
- Result so far: the edge world's gap is found at every width on seeds 1, 2 and 3, and the planted win share lies inside
  the cell's range of luck each time. The year check (c16-s02, c16-s04) is not built yet.
- Source: UPDATE-1.md Chapter 16, the stress table. tools/test-world/stress-ideas.js.
- Undo: drop the plant and trends options in tools/test-world/markets.js.

### 2026-11-26. Comparisons chosen by what was known at their moment
- Question: on the flat world (no drift) 4 of the first 5 invented ideas still differed, 2 at ranges of 99.5 percent.
- Found: a lookahead in how Paths picked its comparisons. A normal moment, and the same move without the idea, were left
  out on any day the idea fired at any time of the window. For a structure idea that picked the days its structure never
  turned, so they rose 73 percent of the time against the idea's own even split, and the idea "differed" by that alone.
- Choice: a comparison moment is left out only when the idea had already fired at or before it that day. On the same
  idea the comparisons now rise and fall evenly (48 and 53 percent) and no cell differs.
  tests/idea-paths.test.js holds it: before the fix the tilt is -0.43, after it under 0.15.
- Source: PLAN.md, no lookahead. UPDATE-1.md Chapter 16, stress test No edge.
- Undo: put back the set of fired days in tools/search.js ideaComparisons.

### 2026-11-26. Nothing from his words runs before its read-back
- Question: UPDATE-1.md Part 1, "Nothing runs until I confirm the read-back".
- Choice: a condition Claude wrote from his words holds its examples, and so the count and Paths, until he says "This
  is what I mean" naming the reading he saw (an older number is refused as stale). One from the form, from marked
  moments, or a reading he chose between two is his own lines and runs at once. A reading recorded before this rule
  names no source and is not held, so nothing he already made is blocked.
- Source: UPDATE-1.md Chapter 16, Part 1 and stress test Translator.
- Undo: drop _needs_read_back in server/simulator_ideas.py _examples.

### 2026-11-26. Hindsight words leave the search
- Question: c16-s07, "reverses", "fails", "the high of the day".
- Choice: the card's prompt asks Claude to split them, and the server enforces it on any answer: a condition part
  holding such a word moves to the card's outcomes, said with its word on the idea page. A card with nothing known at
  the moment is refused (hindsight-only). "The day's high so far" is the day fact, known at the moment, and stays.
- Source: UPDATE-1.md Chapter 16, Part 1, "Hindsight words are refused".
- Undo: drop HINDSIGHT and hindsight_only in server/simulator_ideas.py.

### 2026-11-26. The third comparison is the same move at a level that means nothing
- Question: c16-s03, a world where any fast move turns back, level or not.
- Found: the moved level took its first crossing, mostly a slow drift. On that world the idea stood apart from it (27
  against 11 percent) though the level means nothing there: it compared a smaller move, not another level.
- Choice: a crossing counts only with a move like the idea's own (0.75 to 1.25 times, the same rule as comparison 2).
  Up to twelve random levels are tried and up to three such crossings kept a case, as the other comparisons keep. On the
  move world nothing differs and the page says the level adds nothing. On the planted edge world 4 cells still differ.
  The count carries the verdict (search.js comparisonVerdict), the page says it in words.
- Source: UPDATE-1.md Chapter 16, stress test Move, not level. tests/idea-paths.test.js.
- Undo: drop the move rule in the level comparison of tools/search.js ideaComparisons.

## Carried over from docs/simulator-design.md, the decision log (decisions 1 to 63)

Source: docs/simulator-design.md, "Decision log", as of commit 6d9f4444. Where PLAN.md replaces one, a dated entry under
"Log" says so.

| # | Decided | Rejected | Why |
|---|---|---|---|
| 1 | Several trades a day, each its own story, talk and submit | One trade a day | How he really trades a day |
| 2 | A reason is what he said or drew | Reading reasons off the indicators | Indicators are always there, so they tell nothing apart |
| 3 | The day is the Reviews page without its list and without Real time | A day page of the Simulator's own | Reviews already tracks and talks the way he trusts |
| 4 | Every day ends with a trade or a pass with its reason | Skipping days freely | Passes tell his trades apart from look alikes |
| 5 | He teaches first, then the system shows what it learned | The system leading | It must learn from him, not steer him |
| 6 | He is right by default, can say the system is right, repeats are flagged | The system must match every trade | A system that copies every trade learns his mistakes |
| 7 | No bar is set yet | A fixed target now | Bars come from numbers that do not exist yet |
| 8 | He takes trades by hand, Live is alerts | Orders through the API now | His choice, a later aim |
| 9 | Scout and bodyguard checked apart, then together | One number for everything | A failure then says where to look |
| 10 | The bodyguard holds one trade at a time | One trade a day, or every trade | How he really trades an account |
| 11 | Best means a setup that earned its place | The next trade when free, or a score a trade | Few choices, little to overfit, the choice desks make |
| 12 | A condition is data over the engine's facts | Code written by Claude | Four reviews broke every fence, data needs none, numbers become visible |
| 13 | The position is committed before its result, a reason must be visible at or before the entry | Reasons locked before the result, or reasons at any time | He replays a trade fully then talks. The condition's moment is the guard |
| 14 | The sealed 12 months once a version, every version counted | Reusing the exam | A reused exam becomes training data |
| 15 | Agreement shown as two rows with a range | One percent | A raw share flatters when passes are rare |
| 16 | Things open on evidence, not on a count of days | Day counts | His rule of 2026-11-22 |
| 17 | The entry is inside the day, a filled trade runs past it | The plan stays alive for days | No fill that day means no trade in his style that day |
| 18 | A new trade starts at the latest candle seen. Later noticed ones are hindsight | Counting hindsight trades | He saw what came after them |
| 19 | The day is the Reviews flow, nothing rebuilt | A day page of the Simulator's own | Order moment, entry, Go, story, lock, history already exist |
| 20 | A setup has six parts and can hold an order of events. The system has his stages: forming, entry, cancel | A flat list of things true at once | He reads a chart as an ordered story, and acts on the forming |
| 21 | A fill needs the price to trade through | Fill on touch | Touch fills overstate results |
| 22 | A grade before the result, "I know this day", days dealt at random | None of them | Each closes a known way a trader fools himself in replay |
| 23 | A count with no outcomes before any backtest | Backtest straight away | Shows whether a setup is too rare or too loose without tuning to results |
| 24 | The day reuses the Reviews page's web parts on the Simulator's own store, talk and the strict player | Reusing the Reviews store and prompts | They carry the real coin and dates and fill on a touch |
| 25 | A new trade comes after the one before closed. A trade past the day ends the day | Hiding results until the day's end | It is how he trades an account, and it keeps "replay it fully" |
| 26 | Checks and levels, read by a reader with memory | One yes or no a fact | A setup needs prices and an order of events |
| 27 | The facts are checked against his existing trades before anything is built | The inventory in a later phase | The riskiest question first |
| 28 | Agreement counts plans and days, sealed apart from rerun | One mixed number | Only a call made before he saw the day is a fair test |
| 29 | Every bar is his, written before its number is shown | Bars in the repo, or none at all | A state needs a rule to be tested, a bar set after the number means nothing |
| 30 | One exam ledger across simulations, keyed by the conditions | An exam a simulation | A copy or a rename would retake it |
| 31 | The choosing sits above `trader_book.py`, two rules of `CLAUDE.md` change on his word | Changing the account play | The firm's limits stay one dumb player |
| 32 | The day's hours bind the system too | Hours only on his days | One code for his days, the backtest and Live |
| 33 | Claude proposes, he confirms, nothing Claude judged enters a number | "AI once a line" | It was not true of lines, groups and families |
| 34 | A lock is a fingerprint with its moment, and only locked things are tested | Numbers on whatever the lines are now | A number must belong to one version, as a registered study does |
| 35 | A family holds its shared lines once, and is the unit the tries are counted in | Every setup alone | Variants of one idea are tries of one idea |
| 36 | A setup starts from what its 3 trades share, the rest is listed as "varies" | Claude writing a full rule from 3 trades | Nothing is guessed into a rule |
| 37 | One backtest protocol, with a random baseline of the same side, windows and years | A backtest alone | A setup has to beat chance, not only be positive |
| 38 | A run is kept under its fingerprint and the history's stamp | Running again each time | Fast, and a run on newer data can never be read as the old one |
| 39 | A day is 00:00 to 23:59 Berlin | 07:00 to 23:59, as the code deals today | He trades every session |
| 40 | Each trade of a day has its own talk, and the talks know the day's earlier trades | One talk a day, or talks that know nothing of each other | A later trade is read in the light of the earlier one, without asking twice |
| 41 | A trade is finished, with its outcome and submitted, before the next opens | Several plans open at once | How he trades: one at a time |
| 42 | One list of labels, one name for one thing | Names chosen page by page | The repo's rule, and a label must mean what it says |
| 43 | A plan is a limit on the pullback side, or an entry at the price now | Any order | It is the order he described, and the one the strict player fills on a trade through |
| 44 | The days of the week and the windows bind the system, as the hours do | Hours alone | The scout must not trade a Saturday or a window he never sees |
| 45 | A version is a new fingerprint, a try is a fingerprint that produced a number | Counting every lock and every run | The same thing twice is not a second try, and a number must have one owner |
| 46 | A family's line has one open value that each setup fills | Setups sharing conditions word for word | A short and a 15m variant share the idea, not the condition |
| 47 | The baseline matches each trade by market, year, window and side, with its own stop and target | "Random entries" | It has to be exact to be run twice and give one answer |
| 48 | Words about an earlier trade are review. A reason resting on an earlier result cannot be checked | Later talk feeding earlier reasons | They come after that trade's entry |
| 49 | The pool with a memory floor is built, it does not exist | Naming `lib/pool.js` | The file was never there |
| 50 | The first inventory is made from his standing statements, and again from his real lines | Reading his reviewed trades | There were none: the store was empty |
| 51 | The facts are a tested list in the repo, the inventory of his lines stays out of it | The inventory as a table in the design | The repo holds platform facts, never how he trades |
| 52 | A simulation whose log holds events this code no longer knows is "from before": read only, its file untouched, never archived. A system of that build too | Letting it play on, or deleting it | Its days were dealt and judged by other rules than today's, and no data of his is deleted |
| 53 | Weekdays only (a setting) and no entry beyond the price (refused, with no setting yet), until he says otherwise | Stopping to ask | He said to pick the best and not stop for questions (2026-11-23) |
| 54 | A plan's entry that is a hair from the market's price step is put on it on the server, and an entry he set between two steps stays where he set it. A plan is void from the minute the price trades through its target while it waits. A touch counts for the plan as it stood at the day's end, not for an earlier one. A day moves by whole minutes. A plan is played as a limit that ends with the day's last minute and is void when the price reached its target first. The day's start hour is a setting of the simulation | Keeping the entry as the page sent it | The page shows prices on a scale where the day's first price reads 100, so an entry comes back off by a hair, and a price the market only touched would fill. Found by the phase 2 test of a touch |
| 55 | The talk of a trade is given the chart to the trade's order moment and never its own result. A position is found by its id, since a plan cancelled and one placed after it can share a moment. "Finished before the next" is held within a day, and a log written before trades were submitted still reads. A day set aside with "I know this day" stays seen and is counted nowhere. The spread counts only the days he ended and gives years, weekdays, a count of markets and the days passed, never a market's name. A later talk is given only what he said about earlier trades before the later trade was placed. Nothing is drawn on a day he ended or set aside, and nothing is said on one set aside. A trade's talk can still be finished after the day is ended, as the design says of a talk Claude could not answer | The result in the talk as before. Positions found by their moment | A reason is what he saw at or before the entry (decision 13). The fill of a second plan landed on a cancelled first one in the phase 3 test |
| 56 | The pages of phase 4. No other day is dealt beside one left open. A day's chart shows the layers the simulation was made with, fixed, as a Backtest trade's are. A plan is drawn on the chart: an entry more than a hundredth of a percent on the pullback side of the price waits, any other enters at the price now. A waiting plan is changed by its three numbers in the panel, not by dragging a placed drawing. Edit the day changes the day's own words, and the earlier ones are kept. The first page counts only the days he ended. The label test reads headings, buttons, field labels and table heads. A form's choices (a style, a window, a chart layer) are values, and the chart is the Chart page's own | Dragging a placed plan. Counting open days | A placed drawing is locked so the day's record matches the chart. A day he has not ended has no result to count yet |
| 57 | Home and a system are two places, and the frame shows only what fits the one he is in. Home (the Simulator, the Chart, Help, Settings) shows nothing that needs a system. A system's own rail, its detector's state, Pause, the account, the Chart's Live trades and Plan of the day, the keys of Reviews, Settings' Trading part and Help's cycle, what to do and scout and bodyguard show only inside it, under its name. The bell's filters of setups and trades show once any system exists, since its alerts reach him anywhere. Today's session shows where today's market is on screen. A locked page leads to the Simulator, a simulation's system address to its own page while it is not a system, a part of Settings or Help that is not there to that page's first, and an address of nothing to a page that says so, answered 404. Settings' Trading part still saves to the one settings file: a store for each system is decided with phase 10 | Every part on every page. A store for each system now | The trader, 2026-11-23: "a simulator creates a system and we enter the system to see all needed features". The account and the detector are for one trader, and phase 10 decides how systems share them. Sources: Nielsen Norman Group, "Progressive Disclosure" (show a feature where it is needed, defer the rest), and Google Search Central on soft 404 errors (a page that says it is not found answers 404) |
| 58 | The condition format as built (phase 6). A check compares one fact, or a value an earlier step kept, with is, isnt, exists, within, or a comparison to one number or one other reference. A level is a price and at most one offset in percent of it. The target may also be N R from the entry, and the entry the forming close itself. Steps pass one a close, each at a later close than the one before. A fill needs the price to trade through, read from the 5m candle first and its minutes only when the candle crossed. A cancel is read at a close after that close's minutes, so the earlier minute wins. A plan still standing at the next Berlin day's first close inside the windows is called off there and forms again. The weekly structure is a fact of its own, not a sixth timeframe | An offset in the market's own price. A target only as a fact's price. The weekly timeframe beside the other five | A percent says the same on BTC at 100,000 and on a coin at 0.5. A target in R is how a trader states one and holds no market's number. The made up history is too short for a weekly timeframe's gaps and swings, so a sixth timeframe would hold facts no test can show |
| 59 | The check as built (phase 7). A day is sealed inside its deal, under the simulation's hold, with each setup's latest locked version, and only when a setup is locked. The day's chart waits for its seal. The gap allowed starts at 30 minutes and is his setting. Each share is shown with its 95 percent range (Wilson), and beside them the agreement by day with chance taken out (Cohen's kappa). A day counts for a setup when he traded it or passed: a day of his other setups says nothing of this one. "The system is right" is his word only on a day where they differ. A run again reads every finished day, the first ones he learned on too | A seal written after the deal answers. A fixed gap. A share alone. Every day for every setup | A seal written after the answer leaves a moment where the day is served unsealed. His real gaps decide the gap. 18 of 20 can truly be 70 to 97 percent. A day he spent on another setup is no evidence for or against this one |
| 60 | The scout as built (phase 8). A run is kept under the fingerprint and the history's stamp, one file a market, shared by every simulation, and is done only when no market was lost. The exam's first date comes from the day the setup was locked, so a run keeps its id from one day to the next. The pool runs three markets at once at most, never one under 6 GB of free memory, and ends a worker that gives no answer in three hours. The tick of a trade is read as the server reads it: the 30 days of minutes before the order. Each cell's trades a year are over its own years. His bar is written with the run it was asked under. The ten year stress on the real history is its own tool (tools/scout-stress.js), run detached | A run keyed by the simulation. The exam's dates from today. A tick read from the minutes after the order. One divisor for every cell | Two simulations of one locked setup on one history must share the work. Dates moving with today would start a new run every day. A minute after the order is lookahead. A year's cell divided by every market's years shows a tenth of its trades |
| 61 | The honesty checks as built (phase 9). The exam ledger is one file beside the simulations, keyed by a hash of the conditions, each setup with its line of descent (every version, every setup merged into it): an exam is refused when any of it spent months that overlap, so the same months are never taken twice by a later version, a rename, a merge or a second simulation. The months are spent the moment the exam starts. Mine or not mine draws 20 trades of the version's backtest with the run's seed, shows each without its levels or result, takes each mark for good, and shows the totals only once every one is marked. Its chart link sets the page's now at the order (asof) and cuts the replay there. A variant moves an offset by 0.05, a target by 0.25R, a wait, a time or a compared number by a tenth. A try is a fingerprint that produced a number (a count, a backtest, a variant), summed a family over every setup ever under it | Totals after each mark. A chart that can play on. One ledger a simulation | A total that changes with each mark gives each trade's result away. A chart that plays on shows the result. A ledger a simulation lets a second simulation take the same months again |
| 62 | The pages as their wireframes, with no dead end (phase 10, asked 2026-11-24). A simulation's page is one surface: the four steps, How you trade beside Your days, Your setups as a table, the trades that fit no setup, what the system cannot check yet. Correct it opens the workshop (/how): his lines, the setups to name, the trades to point. Each setup has its own page, and Mine or not mine its own page, one trade at a time. A simulation is renamed, archived and taken out again, deleted and restored: a delete keeps every event on disk, Settings restores it. One from an earlier build is renamed, archived or deleted like any other. Every page is held to the layout rules in a test (e2e/layout-rules.js) at 1280 and 390. A sample's mark is his across simulations. A cut chart's candles stand as they were at the cut (the candle route's cut) | Everything on one long page. A simulation from before kept read only and untouchable. A real delete | He could not find what to do next, and an untouchable simulation was a dead end. A real delete loses what cannot be rebuilt |
| 63 | The bodyguard as built (phase 11). The two rules of CLAUDE.md changed on his word on 2026-11-24. server/simulator_guard.py chooses above trader_book.py, which plays the shorter list it is given: only setups in the state Earned, one trade at a time, two at one moment to the stronger record (its average R on the history before its exam). Every trade left out is logged with its reason and its average R. A state is his word: on watch once its backtest ran, earned once it passed its exam, back to learning any time. An account starts on every day of the backtest's span, each played on a window of the trades after it that doubles until its first account ends before the window does: the same answer as the whole list, ten years in 23 s. Against no choice, shuffled orders (5th to 95th in a hundred) and the choice set on older years tested on later ones. Make it a system writes a release: each earned setup at its locked version | The book choosing by itself. A state set by numbers alone | The book stays one dumb player of the firm's limits. A state is his word, against his bar |

## Answers to the questions the plan left open

Every question PLAN.md leaves open, answered by the order of "How to work": the code, his files, the plan's default, the
best public source. "assumed" marks an answer that came from neither the code nor him. 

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
| 4. What a take and a skip save | A take saves its order (side, entry, stop, target), its moment and its grade (A, B or C), in round.placed, then its fill and close. A skip is a day ended with no position: it cannot end without a one line why, and keeps pass and why. No event of its own | test_chapter1_checks.WhatATakeAndASkipSave | Chapter 4's record adds the why as the first chat message, the drawings and the engine's entry state at commit, the limit's end time and the cursor minute, and a skip of one window rather than of a whole day. The plan's grades are A+ and A: Chapter 4 decides how the A, B, C of before map onto them |
| 5. The same R on every page | Yes for the simulator: a stopped trade reads -1R on the day, the simulation and the first page | test_chapter1_checks.TheSameREverywhere | The system pages (Reviews, Statistics, Accounts) are checked when Chapter 10 puts the simulator's trades on them |

## Conflicts between the code and the plan

Each place where the code, or an earlier decision, and PLAN.md disagree. What we decided about his account and Kraken
always stands. For the rest, PLAN.md wins.

| # | The code or earlier decision | PLAN.md | Decision | Reason |
|---|---|---|---|---|
| 1 | Windows come from random blind days (simulator_rounds deal) | Windows come from the scout of a confirmed idea | The serving, the blind view, commit, reveal and the talk are kept. Their source becomes the idea's windows. Random dealing stays for his data of before, never extended | Read this first: keep every part that still fits, change where windows come from |
| 2 | Claude opens each trade's story by itself (the talk starts with Claude) | Claude only on demand, for named jobs. The cycle works with AI off | Claude speaks only when he asks. The opening question becomes a button | Chapter 5 and step 14 |
| 3 | Claude reads a picture of the chart (chart-view picture, the Reviews talk) | Claude never judges a chart from a picture | The picture is no longer sent. Claude gets the engine's data at the cursor | Read this first, "You never judge a chart from a picture" |
| 4 | Setups are grouped from the lines read out of the talk | Groups come from the claims of his trades, named by him | The lines machinery is reused to hold claims. Grouping follows Chapter 5 and 6 | Reuse before you build |
| 5 | The exam's 12 months are worked out from each setup's lock date | The history is split once when a simulation is made: Study, Check, Exam, Forward | The split is written at creation. The exam ledger keeps working on the Exam part | Chapter 2. The ledger's rule (months spent once) still holds |
| 6 | A setup is learning, on watch or earned (phase 11) | The stages of the road and its six gates, then graduated and approved | The road's names win. The states map onto them: learning is before Gate 3, on watch Gate 4 to 5, earned is graduated | One name for one thing |
| 7 | His bars are written a setup at a time on its page | Every gate is a number written in a pre-run file before its test | His bars become the pre-run file of each gate | Rules of the work: a gate is written before its test |
| 8 | The bodyguard: earned setups only, one trade at a time (phase 11) | His account rules (Chapter 9): 1 percent risk, one trade open, 5 a day, 3 on the same side, the day stops at -1R, risk halves once down 3 percent, refused breaches recorded | Kept, and extended with the limits of Chapter 11 as his settings | His account rules always stand |
| 9 | The Reviews page holds only his own trades (2026-10-05) | Each live loss fills the Reviews page | Live losses join the Reviews page, marked as the system's | Chapter 10. A newer instruction of his |
| 10 | A style sets only the timeframe a day opens on | A style sets the timeframes he decides on and the longest a trade may stay open | Extended, the old field kept | Chapter 2 |
| 11 | No choice of markets: every market is dealt | A simulation has his markets | Each simulation picks from his 73. His list itself never changes | Chapter 2. His market list stands |
| 12 | The plan names docs/trading-rules.md | The file does not exist | His rules are read from CLAUDE.md, settings.json and memory (answers.md) | The file is missing |
| 13 | The exam's 12 months are counted back from the same day of the month (simulator_rounds.sealed_from: 2025-11-25 to 2026-11-24) | Exam is "the last 12 full months before the build day", Forward "every day after the build day" | Exam is 2025-11-01 to 2026-10-31. The days from 2026-11-01 to the build day belong to no part: never served blind, never tested. sealed_from follows the split in Chapter 2 | PLAN.md wins on the split. A gap between the tested past and the live future keeps a trade that spans the border out of both, as the purge and embargo of a walk forward test do (Lopez de Prado, Advances in Financial Machine Learning, chapter 7) |
| 14 | trader_book.py turns the account's day at midnight Berlin for every limit | Kraken's daily loss from the balance at 00:30 UTC (Chapter 9) | His decision, 2026-11-25: Kraken's 3 percent on the 00:30 UTC day, his own limits on the Berlin day. The bodyguard is built to it | His word (DECISIONS.md) |

## Conflicts between Update 1 and what was decided before it

Update 1, step 6: what the session already decided about the idea search stays, and the update fills what is missing.
Each difference, with the side kept.

| Where | Update 1 says | Decided before | Kept |
|---|---|---|---|
| Confirming with examples | Round 1: 3 clear cases. Round 2: 3 near misses and 2 edge cases. Confirmed at 8 of 8 | One set of clear, near and edge cases from Study, judged together, confirmed at 8 of 8 (Chapter 3, c3-002) | Before. The update adds a first round of 3 clear cases as a fast check of the reading, built with U1-1 |
| A blind window and the facts | "In a blind window, Paths are computed without that window's own day" | Study's dates are split by a fixed hash: the facts read one half, windows are served only from the other (the review of Chapter 4, H1) | Before: it holds the update's rule and more, no served day is ever in any fact |
| Windows from one calendar day | At most 2 from one calendar day | A day served once is seen: at most 1 | Before: stricter, leaks nothing (logged after the review of Chapter 4, L6) |
| The facts' comparison | Three comparisons on every figure: a normal moment, the same move without the idea, a level moved at random | One comparison: a random minute of the same session window (Chapter 3) | The update: the two missing comparisons are added with U1-1. The random minute stays as the first |
| The grade | (Chapter 4: A+ or A) | A, B or C | Pending: with Chapter 5's commit form, as logged after the review of Chapter 4 (L4) |
