# Review of Chapter 3: the idea, the examples and the count

Reviewed on 2026-11-26, the commits 87830e1e..55df7f75 on branch `simulator`. Code read, and checked by running the unit
tests and small scripts against the test worlds (scripts kept in the reviewer's scratchpad, nothing in the repo changed
except this file). The 37 tests of idea-examples, idea-shapes, idea-live and condition-reader pass.

Three high findings, eight medium, three low.

## High

### H1. An idea of "any time of day" can never be confirmed

- Where: cockpit/tools/search.js:157 (`atEdge`) with cockpit/server/simulator_ideas.py:535 (`ALL_DAY`) and :640
  (`confirmed` needs 8 verdicts).
- What is wrong: an edge case is a window in the first or last 15 minutes of its session windows. An idea of "any time
  of day" is bound to all seven windows, and the seven cover every minute of the week, so `atEdge` is never true. Such an
  idea gets at most 3 clear cases and 3 near misses: 6 examples. `confirmed` needs 8, so it can never be confirmed, and
  the page sends him round "Show a fresh set" for ever, each round marking more Study days seen.
- Scenario: the shape 2 idea of A1 (a 1H leg down of 4 percent, any time of day). On both shapes worlds,
  `ideaExamples` gave clear 2, near 2, edge 0. A week of minutes has 0 minutes outside the seven windows.
- Why the tests pass: a1-002's server test (tests/test_simulator_ideas.py ShapeTwo, around line 640) writes the
  `idea.judged` event by hand with `confirmed: True`. The done when line "a shape 2 idea is taken from his sentence to a
  confirmed condition" does not hold.
- How sure: confirmed by running.

### H2. A confirmation is not tied to the condition, and the wording cannot change

- Where: cockpit/server/simulator_ideas.py:572 to 643 (`_verdicts`), :702 (`_count` checks only `judged.confirmed`),
  :534 to 569 (`_condition` keeps a reading that breaks fixtures), :136 to 146 (fixtures appended, never replaced).
- What is wrong, in four parts:
  1. There is no way to change the card's words once it is read. `_answers` refuses when the card asks nothing (409
     no-question), and a card with questions cannot be read into a condition. Yet the page tells him after a
     disagreement "Change your words on the card where you disagree, then see a fresh set". PLAN.md says "A no changes
     the wording". Here a no changes nothing: he asks fresh sets of the same condition until one set of 8 happens to
     agree, and it is confirmed. Every earlier disagreement is forgotten.
  2. He can send verdicts again on the same set with a new key, flipping his answers, and it is confirmed without a
     fresh set. Each send appends 8 more fixtures, so the same example can be kept both "in" and "out". From then on
     any reading of the condition breaks one of the two.
  3. `_verdicts` never checks that the examples were made from the condition that stands now, and `_count` never
     checks that the condition is the one confirmed, that it is not out of date, or that its `broken` list is empty.
     Reading the condition again (a new Claude answer for the same card) keeps the old confirmation.
  4. A reading that loses confirmed examples is saved as the condition with `broken` filled in, and nothing refuses it.
- Scenario, run: a scratch test on IdeaVerdicts judged the examples, then the condition was read again as NY instead of
  London (the same patch tests/test_simulator_ideas.py uses). The new condition broke a confirmed fixture, showed
  `out_of_date: False`, and `POST /ideas/i1/count` answered 202: the count ran on the reading that loses his confirmed
  example.
- Also: the server tests only ever reach `confirmed: True` by writing the event by hand. With real examples the test
  world gives 2 cases (clear 1, near 1), so `test_confirmed_only_at_eight_of_eight` only checks `False`.
- How sure: confirmed by running (part 3 and 4), read only (parts 1 and 2).

### H3. Live and the scout disagree on an idea that opens one window a leg, and Live does not run it

- Where: cockpit/tools/condition-live.js:60 to 68 (`windows` reads from `since` with no warm up), cockpit/tools/search.js
  ideaWindows (reads from `from` minus two days), cockpit/tools/condition-reader.js `form` with `once`.
- What is wrong: the scout warms the reader two days before its span, so a leg whose window opened before the span
  opens no window again. Live starts cold at `since`, finds the same leg still the last one, and opens a window for it
  at its first close. The idea inside a condition (shape 4) has the same weakness: its inner reading starts two days
  before the outer one, so a cold inner reading opens a window for a leg found long before, and "within 3 days" of it
  holds where the full reading says no.
- Scenario, run: on the shapes world (seed 5), for each of 15 shape 2 windows, Live started one hour after the window
  with `since` there. In 15 of 15 Live opened a window one hour later that the scout does not have.
- The tool and its test: `live-vs-backtest.js --ideas` would report these as `liveOnly`, but tests/idea-live.test.js
  only uses a two step idea with no `once`, so it passes. Its `early` check (`w.known > at`) can never be true, because
  the reader runs to `now` and a window's `known` is its own close: that assertion passes with any code. The replay at
  day ends keeps the first time a window is seen, so a window that appears only in a later replay, dated earlier, is
  not caught either.
- Also: `windows` is called only by live-vs-backtest.js. detect-live.js and live_detect.py never read an idea's
  windows, so "the live detector finds the scout's windows" is true of a function, not of the detector.
- c3-003 holds only for ideas without `once` or an idea inside them.
- How sure: confirmed by running (the disagreement), read only (the rest).

## Medium

### M1. The fact sheet of an idea bound to more than one window is wrong

- Where: cockpit/tools/search.js:243 (`kz = idea.bind.windows[0]`) and :218 (`measure`, the window's end).
- What is wrong: the session window is taken as the first bound window only. For an "any time of day" idea that is
  Asia. The baseline then picks its random minute in Asia only, and "the window's end" is the first minute outside
  Asia, which for a window opening in London is the first minute itself: no rows, no fact.
- Scenario, run: shape 2 on the shapes world, 15 windows (London, Out1, Out3, Asia). "After 1 hour" has 15 cases,
  "after the window's end" has 1 (the Asia one). The baseline beside them is an Asia minute.
- How sure: confirmed by running.

### M2. The facts read past the end of Study

- Where: cockpit/tools/search.js:218 to 230 (`measure` reads up to 9 hours after the window), :240 (`inPart` only on
  the open).
- What is wrong: Study and Check are whole UTC weeks dealt in turn, with no gap. A Study window late on a Sunday is
  measured over minutes of the next week, which can be a Check week, and the last Study week runs into the Exam. PLAN.md
  says "Facts never touch Check or Exam outcomes". The count also counts such windows as Study, though A1 says a window
  that crosses into another part belongs to none.
- Scenario: an Out3 window on Sunday 22:00 UTC of a Study week: its "3 hours" and its window's end are Monday prices
  of a Check week. Same for the baseline minute.
- How sure: read only.

### M3. The platform's answer is visible before he judges

- Where: cockpit/server/simulator_ideas.py:980 (`cases = clear + near + edge`) and :319 to 328 (`view` sends `kind`
  and `failed` of every example).
- What is wrong: the examples always come in the same order: the clear ones first, then the near misses, then the edge
  cases. After one round he knows that examples 1 to 3 are "yes" and 4 to 6 "no". The GET answer also carries each
  example's `kind` and the failed part before he answers (the page hides it, the browser test for a3-001 reads it from
  the API to agree). The comment in simulator-view.js says "what the system says of each stays hidden until he
  answered, so his yes or no is his own".
- How sure: read only.

### M4. c3-004: not every figure of the count shows its days

- Where: cockpit/tools/condition-cli.js ideaCount (`by_year`, `by_market`, `by_weekday`, `a_day`), cockpit/web/simulator-view.js
  `countOf`.
- What is wrong: the rows by year, by market and by weekday, the windows a week and "on a day with one" show a number
  of windows only, no days. The done when line says "the sample size and the number of days on every figure".
- How sure: read only.

### M5. c3-001 is never tested in one path

- Where: cockpit/e2e/simulator-life.spec.js.
- What is wrong: the sentence test stops at the condition with 3 examples ("8 of 8 needs 8"). The count test starts
  from an idea written with `confirmed: true` (`writeIdea`). The drawing test reaches 8 of 8 but never counts. No test
  goes from a sentence to a confirmed condition and a count, and with H1 and H2 the joins between the pieces are
  exactly where it breaks.
- How sure: read only.

### M6. The page loses his work and his focus on a refusal

- Where: cockpit/web/simulator-view.js `sendVerdicts`, `askExamples`, `askCount`, `readCondition`, `sendIdea`, and
  `ideasPart` (replaces the whole card's HTML).
- What is wrong: every action re-renders the Ideas card. When the server refuses the verdicts (422, or a Problem from
  the reader), his 8 yes or no picks and 8 typed reasons are gone. The refusal's text is put in `#simIdeaErr`, the line
  under the new idea form at the bottom of the card, far from the button he pressed. After every action, success or
  not, focus falls to the page body: a keyboard user starts again from the top. The missed case and the drawing forms
  keep their errors in their own form but lose focus the same way.
- How sure: read only.

### M7. The drawing route passes what lies after his moment

- Where: cockpit/server/simulator_ideas.py:855 to 859 and cockpit/tools/condition-cli.js `chartAt`.
- What is wrong: a drawing is kept when any of its points lies in the three days before the moment, and all of its
  points go to Claude, also points after the moment (a box or a line drawn on to where price went). The drawings come
  from the Chart page store, which is not limited to Study, so those points can sit on a Check day. `chartAt` gives the
  facts at the 5m close after the moment, up to 4 minutes later than the moment he picked. Only the moment's own date
  is marked seen, not the other days of the drawing.
- How sure: read only.

### M8. A failed count says nothing, and the count was written again

- Where: cockpit/server/simulator_ideas.py:666 to 686 (`_count_job`).
- What is wrong: when the reader fails inside the thread (a time out, a broken setup, no history), the job ends with
  no event and no message: the page stops showing "Counting" and shows the "Count its windows" button again as if it
  never ran. In the scratch run above the thread died with "unable to open database file" and nothing was recorded.
  The job also writes `idea.counted` into a simulation archived while it counted, which the existing
  simulator_conditions._count guards against (see c1-003 below).
- How sure: confirmed by running (silent failure), read only (archive).

## Low

### L1. An idea inside a `keep`, a level or `once` is read as nothing

- Where: cockpit/tools/condition-reader.js `walk` in `run` (only `x.ref.idea` is collected) and `refProblems` (accepts
  an idea ref anywhere a ref goes).
- What is wrong: an idea named in a step's `keep` or in `once` is accepted by `problems` but never read, so its value
  is always null, silently.
- How sure: read only.

### L2. A fresh set never changes its seed

- Where: cockpit/server/simulator_ideas.py:976 (`examples_runs` is read but nothing writes it).
- What is wrong: the seed is always 1, so every fresh set walks the months in the same order. It still differs,
  because seen dates are left out, but each round burns up to 8 more Study dates on every market. With the 8 second
  budget on five years of real history, it is not shown that 8 examples are found at all (not checked, the history was
  not opened).
- How sure: read only.

### L3. The missed case can answer with no failed part

- Where: cockpit/tools/search.js `whyNot`.
- What is wrong: when every check holds at the moment but `once` kept the window shut (the same leg as before), the
  answer is "it waited on part 1, what failed:" with an empty list. A window that opens later the same day is also
  answered as missed, because only windows up to the moment are looked at.
- How sure: read only.

## Checked and found sound

- The windows mode reads only up to each close: the handle's cap and cursor hold, and the cut tests in
  idea-examples.test.js and idea-shapes.test.js mean what they say for the end of a span.
- The inner idea runs on a forked handle and `ideaAt` returns only windows at or before the close being read.
- Leg and gap `size` are worked out from values known at the close (rule-kit legOf and frameOf).
- The examples and the missed case come from Study only (part filter and `part_of` check), and every example date, the
  missed date and the drawing date are marked seen in every simulation through `seen`.
- whyNot and chartAt never read past their own close (cap and minutes cut).
- The count shows Check and the Exam as counts only, the facts are Study only by their open.
- The test world change keeps every London take in the key, unplanted takes with their prices as they were.
- Data safety: nothing here deletes or rewrites his simulations, drawings or settings. The card goes to
  ideas/<id>/card.md in his data through a temp file and a replace, the drawings and settings are only read.
- No en dash, em dash or semicolon in the new shown text, and the page's text goes through `esc` with `plainText`.

## c1-003: was anything that existed written again?

Partly. The reader is extended properly (windowsOnly, `once`, `fork`) and the writer of lines (`ask`, `proposal`) is
reused. But `ideaExamples` copies the month list, the seeded generator and the shuffle of the existing `examples` in
search.js instead of extending it, `ideaCount` is a third count beside search.js `count` and condition-cli `count`
(without its kept answers), and `_count_job` copies the job table and thread of simulator_conditions._count, losing its
archive guard on the way.
