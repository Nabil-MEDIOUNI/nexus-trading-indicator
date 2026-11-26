# Review of Chapter 5: the chat that knows the chart, the why, the drawings and the claims

Reviewed on 2026-11-26, the commits 0ec2faa5..6ba251c4 on branch `simulator` (the context test, the claims reader, the
claim check, the why and outcome routes, the why on the page, the Claude switch and the claim picker, the engine's
lookups and the talk loop. The chart fix dc6e7cdc was left out). Code read against PLAN.md Chapter 5 and the top of
DECISIONS.md, and checked by running the server tests (test_simulator_claims, test_simulator_asks, test_simulator_talk,
test_simulator_leak, test_simulator_batch: 43 tests, all pass), the claims reader on 35 loose sentences of my own,
`levels_at` on made up minutes, and one scratch test that asks a lookup in a trade's talk through the real route (all
kept in the reviewer's scratchpad, nothing in the repo changed except this file). The browser tests were read, not run.

Three high findings, eight medium, six low.

## High

### H1. A lookup in a trade's talk reads past the trade's entry, so Claude learns how the trade ended

- Where: cockpit/server/simulator_courses.py:2418 (`_with_lookups` calls `simulator_asks.run(c, rid, ...)`),
  cockpit/server/simulator_asks.py:71 (`at = r["moment"]`, the day's cursor), against cockpit/server/simulator_talk.py:168
  (a trade's prompt stops at `upto=order`, the trade's order moment).
- What is wrong: the prompt of a trade's talk shows the candles only up to the moment he placed it, and TEACH tells
  Claude "you are never told how it went". The lookups answer at the day's cursor instead. Once he has stepped on, the
  cursor is past the entry, often past the exit, and `range`, `levels`, `crossed`, `sessions`, `state` and `measure` all
  answer with the minutes after the entry. The LOOKUPS text even tells Claude "Each answer stops at the moment below",
  which is false here. Claude can then judge the trade by its result, which the talk is built never to do. The same
  happens in the day's talk when he steps forward while a reply is on its way: the loop fetches the course again and
  answers at the new cursor.
- Scenario, run: a long placed at 07:00, the day walked three hours on, the trade closed at its target at 2R. In the
  trade's talk Claude asks `ASK range {}`. The answer is `{"low": 99.99, "low_at": "07:00", "high": 103.01, "high_at":
  "09:59"}`: the high after the target, two hours past the entry.
- Why the tests pass: the context test (test_simulator_leak) checks `simulator_talk.prompt` only, never a lookup, and
  places its trade at the cursor, so the order moment and the cursor are the same. test_a_lookup_never_reads_past_the_cursor
  asks the lookups on the day, not in a trade's talk.
- How sure: confirmed by running.

### H2. Two claims of the same type in one sentence become one, and the plan's own example loses its second half

- Where: cockpit/server/simulator_claims.py:216 (`_of_sentence` merges every claim of a type into the first one).
- What is wrong: each sentence keeps one claim a type, and a later clause only fills the first claim's empty fields.
  The plan's example "1H swing is bearish, 1H internal is bullish" gives one bias, the 1H swing. The internal bullish is
  gone, never checked, never shown. Worse, the merge mixes parameters from two clauses: "Daily is bearish, 1H swing is
  bullish." becomes one claim `{tf: 1d, kind: swing, dir: down}`, the Daily with the swing taken from the 1H clause.
  A top down sentence the way he talks ("Daily bearish, 4H bearish, 1H bullish.") gives only the Daily. "Price took the
  Asia high and the London high." gives one sweep and one level.
- Scenario, run: the four sentences above through `parse`. A disagreement on the lost half is never shown, so the
  day ends with nothing to settle though the engine differs from what he said.
- Why the tests pass: the fixture's `want` lists types per sentence (`["bias"]`), not claims, so one bias where two were
  said still matches. No fixture sentence holds two biases with different timeframes or kinds.
- How sure: confirmed by running.

### H3. Nothing tells Claude it may not give an opinion on direction, quality or outcome before commit

- Where: cockpit/server/simulator_talk.py:13 (TEACH) and :84 (LOOKUPS), the day's talk (`prompt(c, r, None)`).
- What is wrong: the plan's rule for a blind day before commit: restate his claims, ask at most two questions about a
  missing field, draw what he asks, and never give an opinion on direction, quality or outcome, never suggest a level, an
  entry, a stop or a target. The day's talk is open before any trade ("Tell Claude what you see on the day.") and its
  prompt says none of this. TEACH forbids putting a reason in his mouth and judging by result, not saying where price
  goes or whether a setup is good. The new LOOKUPS hand Claude the swing, internal and EMA state on every timeframe and
  his named levels with prices, and ask it to answer "him" with them. If he asks "is this a good long here?" or "where
  would you put the stop?", nothing in the prompt says no, and the lookups give it the numbers to answer.
- Scenario: a blind day, nothing placed, he writes "Looks bullish to me, agree?". The prompt says "Reply to his last
  words now".
- Why the tests pass: no test reads the prompt for this rule. The plan's reviewer check (20 blind chat logs) has no
  test of its own.
- How sure: read only.

## Medium

### M1. Loose sentences he would really write are misread or lost

- Where: cockpit/server/simulator_claims.py:106 (`sentences`), :19 (`_TF`), :72 (`_SKIP`), :87 (`_SWEEP`), :94 (`_dir`).
- What is wrong, each run through `parse`:
  - A sentence that starts with a small letter is not cut: "asia low got swept. 5m choch up. target 2r" gives two
    sentences, and in the second the 5m CHoCH is lost while the target takes the timeframe 5m. "the pdh is close. stop
    above it" loses the level.
  - No word of negation is read: "1H is not bullish." is a bias up. "4H swing is no longer bearish." is a bias down.
  - The first direction word wins: "Short because the 1H swing is bullish" is a 1H swing bias down, a false
    disagreement he must then settle.
  - Spelled out timeframes are missed: "the 15 minute FVG" has no timeframe (the check then reads the 15m by default,
    by luck), "The 5 minute CHoCH was up." is no claim at all.
  - False claims: "Price passed through the London high." and "The news was bullish." are skips. "I took profit at the
    Asia high." is a sweep of the Asia high. "Stop 0.5% above entry." is a stop with a fib ratio of 0.5.
  - Missed: "Asia session high was taken.", "Asian range low swept.", "RR is 1:3.", "Entry on the 50% retrace." (a tool
    with no ratio).
- Why the tests pass: the fixture of 40 whys was written beside the reader (DECISIONS.md says so), in capitals with a
  digit timeframe. The 90 percent counts a sentence as mapped when it gives any claim, so a false skip counts as a hit.
- How sure: confirmed by running.

### M2. The previous week's high and low come from 8 days of minutes, so they are wrong from Tuesday to Sunday

- Where: cockpit/server/simulator_courses.py:2849 and cockpit/server/simulator_asks.py:73 (`B.minutes(coin, at - 8 * B.DAY,
  at)`), cockpit/server/simulator_claims.py:282 (`levels_at`, the previous week).
- What is wrong: the previous Berlin week can start up to 13 days before the cursor. With 8 days of minutes, from
  Tuesday on part of that week is missing, and on Sunday most of it. The level is the high of what is left, and the
  claim, the check and the `levels` lookup all give it as the previous week high.
- Scenario, run: the week's high 110 on Monday 1 January, the cursor Wednesday 10 January 12:00. With all minutes
  `levels_at` gives 110. With the 8 days the routes pass it gives 100.5.
- Why the tests pass: TheLevels checks the previous day only. The 30 questions never ask a weekly level.
- How sure: confirmed by running.

### M3. "crossed" can name a minute before the level existed

- Where: cockpit/server/simulator_asks.py:127 (`hit = next(x for x in day if ...)`, from the day's first minute).
- What is wrong: the lookup looks for the first minute of the day beyond the level, from the day's start, not from the
  minute the level was made. A London high made at 09:30 is "crossed" at 03:00 when an Asia minute traded above it. An
  Asia high is "crossed" between 00:00 and 02:00, before the Asia session opened. Claude then tells him a level was
  taken hours before it was there.
- Why the tests pass: the 30 questions ask only for the Asia low, and on the planted days no minute before the Asia
  session goes under it.
- How sure: read only. The code has no time check at all.

### M4. The check of a trigger ignores when the break happened and which structure broke

- Where: cockpit/server/simulator_claims.py:325.
- What is wrong: the plan checks "the map event and the minute it became known". The check compares only the kind and
  direction of the internal structure's last break. A 5m CHoCH down from six hours ago agrees with "5m CHoCH down" said
  now. A swing CHoCH is never read, so "1H swing CHoCH up" is checked against the internal break. `lastBreak.at` is in
  the state and is not used, and the engine's words never say when.
- How sure: read only.

### M5. A level claim always agrees

- Where: cockpit/server/simulator_claims.py:341 (`agree = True`).
- What is wrong: "Asia low is close." with the Asia low 5 percent away comes back "The chart agrees: Asia low 5.00%
  below". The plan checks a level's distance in percent and in Asia ranges and whether it was touched. No distance in
  Asia ranges is given and nothing can ever disagree, so a misread of a level is never settled.
- Scenario, run: `check` on "Asia low is close." with the low at 95 and the price at 100.
- How sure: confirmed by running.

### M6. A Go that fails still writes his why, and a second Go writes it again

- Where: cockpit/web/simulator-day.js:436 (the why is sent first, with a new key, then the position).
- What is wrong: when the position is refused (a plan on the wrong side, a price moved, a trade not submitted), the why
  is already saved with its claims. He fixes the draft and presses Go again: a second why, the same claims again, and
  each disagreement twice to settle before the day can end. A why can also stand on a day with no trade at all.
- How sure: read only.

### M7. With Claude off a window cannot be had, and the batch test would pass without the switch

- Where: cockpit/server/simulator_ideas.py:289 and :1080 (the idea card is written only by Claude),
  cockpit/tests/test_simulator_batch.py:68, cockpit/e2e/simulator-day.spec.js (the Claude off test).
- What is wrong: the done when line asks for a window and a batch with AI off. A window comes from an idea, and an idea
  card, typed or from a drawing, needs Claude. With Claude off there is no new idea, so no window. The browser test plays
  a blind day, not a window. The batch test switches Claude off, but the batch never asked Claude before either, so it
  proves nothing about the switch.
- How sure: read only.

### M8. The 30 questions are five questions on six days, and leave most lookups untested

- Where: cockpit/tests/test_simulator_asks.py:38.
- What is wrong: the answers do come from the planted history's key, not from the code, which is right. But the same
  five are asked six times: the Asia low and high, whether the Asia low was swept, when it was crossed, the day's range.
  `state`, `measure`, the previous day, the previous week, London and New York are never asked against a known answer.
  That is how M2 and M3 got through. The test calls `run` directly, so it checks the lookups, not that a talk answers
  from them (one test in test_simulator_talk does that for one lookup).
- How sure: read only.

## Low

### L1. The glossary keeps his whole sentence as the term, once per claim

- Where: cockpit/server/simulator_courses.py:641.
- What is wrong: "We mean different things" stores `{"term": <the whole sentence>, "means": ...}`. The term should be
  the word or field he means, and two claims of one sentence settled this way give the same sentence twice. The glossary
  lives on the simulation, where the plan puts it in the family's glossary.md. The bug kept for "The engine is wrong"
  holds the claim and its words, no snapshot of the state, no minute and no market.
- How sure: read only.

### L2. Claude off is learned from a fetch after the day opens

- Where: cockpit/web/simulator-day.js:633.
- What is wrong: `aiOn` starts true and is set when /api/settings answers, so with Claude off the why box shows first,
  then the picker replaces it. When the fetch fails it stays on, and he gets a talk that answers "claude-off".
- How sure: read only.

### L3. Other Claude jobs report Claude off as a server failure

- Where: cockpit/server/simulator_ideas.py:293 and :1084.
- What is wrong: claude-off is turned into a 502 "claude-unavailable". The words say Claude is off, the code says the
  server failed. The talk maps it to its own 409.
- How sure: read only.

### L4. "I know this day" ends a day with a disagreement still open

- Where: cockpit/server/simulator_courses.py:714 (`round.known` has no claims check).
- What is wrong: with a why saved and no trade (see M6), the day can be set aside with a claim never settled.
- How sure: read only.

### L5. Go waits on the entry state tool before the trade is placed

- Where: cockpit/server/simulator_courses.py:2850 (`ENTRY_STATE` in `_why`, a node process, timeout 120 s).
- What is wrong: with history, every Go with a why first runs tools/entry-state.js, which takes seconds. The trade is
  placed only after it. No test runs the real tool, so its time is not measured.
- How sure: read only.

### L6. A stop's side is never checked

- Where: cockpit/server/simulator_claims.py:364.
- What is wrong: "Stop above the previous day high" on a long, with the stop under it, is checked only for being beyond
  the level on the long's side and agrees. The side he said is read and kept, never compared.
- How sure: read only.

## Open, not bugs

- The Reviews talk panel brought over as the base, its stress table, its layout and its text table in DESIGN.md.
- The context pack: his drawings with their anchors, the family's glossary and the rules in force. The glossary and the
  claims are not in the prompt yet.
- Lookups the plan lists and that are not built: events of the market map between two minutes, levels with their birth
  and first touch, a decision, a trade, a batch report section, a reference entry, windows found by claim.
- At most two questions about a missing field, and drawing on request.
- The anchors of a Fibonacci, a path or a position mapped to engine events.
- The skip reason's depth in Asia ranges: a pass goes to /end and is never read as claims.
- "The engine is wrong" checked against the TradingView indicator through the bridge.
- The three reference files under docs/reference and the style name suggested after commit.
- His own 40 whys as the real measure of the reader (logged for HANDOFF.md).
