# Review: the plan additions A1 to A15, as applied in 4070aaa9

Fresh reviewer, 2026-11-25. Read only. Worktree `simulator`, HEAD 4070aaa9.

## Blocking findings

None. Every check the note asks for holds on the evidence below. The findings after this are fixes worth making, not
reasons to undo the commit.

## Fixes worth making (not blocking)

F1. HANDOFF.md files his day decision under the wrong heading.
- Evidence: HANDOFF.md lines 17 and 18 put "His day for them (midnight Berlin) and Kraken's for the 3 percent (00:30 UTC)
  are his decision of 2026-11-25" inside "## Answers taken without his word". It is his word (FROM-ME.md step 4).
- Fix: move it to its own line under a heading such as "His decisions", so a reader does not take it for an assumption.

F2. No item tests his day decision.
- Evidence: FROM-ME.md step 4 says "build the bodyguard to it". PROGRESS.json has no item that checks the 3 percent
  rule on the 00:30 UTC day and his own limits on the Berlin day (searched for "00:30" and "midnight": only PLAN.md
  lines 1023, 1028 and 1437 mention it). trader_book.py today turns every limit at midnight Berlin (lines 10, 43 to 63).
  Chapter 15 part 2 lists 00:30 UTC as a moment every run passes, but no item asserts what must happen there.
- Fix: a note on c9-002 or a14-001, or the bodyguard's own test, with a planted day where a loss between 00:00 and 00:30
  Berlin falls on different days for the two rules. The note forbids rewording items, but a note field is allowed.

F3. A14's own text and his decision pull in opposite directions, and this is not logged.
- Evidence: A14 says the day "is his account rule: it is never changed by the build". FROM-ME.md step 4 then tells the
  build to move the firm's 3 percent to 00:30 UTC, which changes trader_book.py. The memory note on his account also
  says "day from midnight Berlin". DECISIONS.md says "nothing in them changes his account", which is true of the
  additions but not of the decision taken beside them.
- Fix: one line in the day decision of DECISIONS.md: his later word overrides A14's "never changed by the build" and the
  earlier midnight-only day, and trader_book.py changes for the 3 percent rule only.

F4. Two additions touch money, against "Everything is in R". Not logged.
- Evidence: A14 Reconciliation has him enter "the desk's real balance" and shows a gap. A13 "The size" shows a position
  size. PLAN.md "Read this first" says "Everything is in R. No money and no fees", and CLAUDE.md says the same. The
  additions win where they say more, so this is allowed, but the boundary should be written down.
- Fix: a DECISIONS.md entry: the balance and the size are shown as he gives them and as the desk needs them, every
  result stays in R, and no fee appears.

F5. The new build order names only part of "the rest of Chapter 15".
- Evidence: PROGRESS.md step 5 says "The rest of Chapter 15 (the full-cycle runs, page stress, faults, journeys)". Parts 3
  (the mock Kraken feed), 5 (the scripted traders) and 6 (one command) are not named. The additions say only "The rest
  of Chapter 15 grows beside each chapter", so nothing is dropped in meaning, but a reader of the list could miss them.
  A13's planted outage and Chapter 10 need the mock feed.
- Fix: name parts 3, 5 and 6 in the parenthesis, with the mock feed before Chapter 10.

F6. The old order's per chapter notes were dropped from PROGRESS.md.
- Evidence: the old list said Chapter 13's tokens file is read from the inventory's values, and Chapter 14's reviewers run
  at the end of each chapter and once over all. The new step 5 says only "Chapters 4 to 14". PLAN.md still holds both,
  so nothing is lost from the plan, only from the short order.

## The checks

### 1. The new items
- 23 "Done when" lines in A1 to A15, 23 items with ids a1-001 to a15-001. A script split each section at "Done when",
  joined each bullet's lines and compared it with the item text: all 23 match word for word. None missing, none extra.
- Each new item has chapter "A1" and so on, kind "done when", passes false, note empty.
- The 131 items before the commit are unchanged in the commit, every field compared with `4070aaa9^:PROGRESS.json`.
- docs/simulator/plan-additions.md is the same as the owner's source file, line for line (CRLF aside).

### 2. The build order
- Step 1, the rest of Chapter 1 first: kept. c1-001 and c1-002 pass, c1-003 waits for Chapter 2's reviewer by its own
  wording, so it cannot close sooner. The mock clock (3dedc1bd) was the item in progress and was finished before the
  additions, as step 0 asks.
- Steps 2 to 5 match the Order's steps 2 to 5, in order: Chapter 15's first parts with a known-answer world for each A1
  shape, then A2, A5, A8, A11, then Chapter 2, then Chapter 3 with A1, A3, A4, then A9 and A10, then Chapters 4 to 14
  with A6 in 7 and 8, A7, A13, A14 in 9 to 11, A12 and A15 in 12.
- The mock chat: the Order says "parts 1 and 2 only (the mock markets, clock and chat)". In PLAN.md the chat is part 4,
  so the line contradicts itself. The agent followed the parenthesis, which names the chat in his words, and A11 needs
  the mock chat before step 3. That is a faithful reading, logged in DECISIONS.md with how to undo it. Parts 3, 5 and 6
  move later, which "parts 1 and 2 only" asks for and which the additions may do over PLAN.md's "parts 1 to 6".
- Every chapter is kept: 0 and 1 done, 15 split across steps 2 and 5, 2 and 3 named, 4 to 14 in step 5.

### 3. The owner's day decision
- DECISIONS.md "2026-11-25. His account's day (his decision)" repeats his words of FROM-ME.md step 4 nearly word for word,
  in the third person, marked "his", undo "only by his word".
- conflicts.md row 14 records it. HANDOFF.md records it, under the wrong heading (F1).

### 4. Precedence
- DECISIONS.md "The plan additions are part of the plan (his decision)" says PLAN.md stays unchanged and the additions win
  where they say more. inventory.md lists plan-additions.md as part of the plan with the same rule.
- PLAN.md: `git log -- PLAN.md` shows only c5439807, and `git diff c5439807 HEAD -- PLAN.md` is empty.

### 5. Conflicts with the "Never" list and CLAUDE.md
- The Kraken code: A7 says it does not change. Kept. A7 must not turn into a new Hyperliquid feed: the prop desk's fill is
  what he records.
- The history: A5's index is built read only and never writes the history, which matches CLAUDE.md. The index file
  should live under the data home (`data_home.py`), not in cockpit/data or the repo. Not yet written down.
- His market list: A6 says it is never changed. Kept.
- His data: A12 and A15 add and never drop, and A15 leaves the history to its own backup, so the "never copy my history
  database" rule holds.
- His account: the day decision (F3) and the money boundary (F4) are the two tensions, both allowed by his word, neither
  logged in full.

### 6. Gaps: rules inside the sections that no item tests
Most important first.
1. A9 and A3: every day shown while searching or finding an idea is marked seen, and the Search page shows how much of
   Study is seen and each idea's unseen windows left. This guards blind serving. a9-002 tests only the chart of Check,
   Exam and Forward.
2. A9: every fact sheet split he opens counts in the try ledger. No item.
3. A1: a window that crosses from Study into the gap, Check or Exam is never served. A window longer than a session
   counts as one window. No item.
4. A1: the 1R minimum is a recorded skip with its reason, never a hidden filter. No item.
5. The day decision of FROM-ME.md step 4 (F2).
6. A6: every gate report shows each year on its own and names the missing dead coins, and each market starts at its
   first full day. a6-001 and a6-002 test only the neighbours and kappa. Also: the neighbour check costs no extra visit
   and no extra try.
7. A13: lag on every alert, the daily uptime line, "alerts reach this laptop only", the size after rounding, and his
   no-trade days marked not takeable but still played in the record. Also "missed while down" counts in the setup's
   record and never in his own. The two items test only the outage list and the late alert.
8. A14: each phase's dated rule set, and the bodyguard refusing a phase whose rules are not filled in. The reconciliation
   gap over a set size shown on the Live page.
9. A5: examples within 5 seconds, the count stoppable and kept by its fingerprint, the cheapest part first, the index
   never writing the history.
10. A11: a translation that fails the reader's checks is refused before the search, with the reason.
11. A8: a change anywhere makes a new version and every later step starts again from it.
12. A12: the library across simulations with export and import, the warning before a blind pool runs out, a long job
    never running twice at once.
13. A2: a part with no fact becomes a proposal, never forced into the nearest fact. A10: a shape is never a condition.
    A4: each example drawn with the failed part and by how much. A15: the copy checked by opening, the newest few kept.

These cannot become new items under the owner's note (only "Done when" lines are items). They are at risk unless each
section's builder reads the section's text, not only its items. A line in PROGRESS.md "Must know" saying that each A
section's text is its spec, beside its items, would keep them in view.

## Verdict

Applied faithfully: yes. The 23 items are exact, no existing item changed, the order follows the additions, PLAN.md is
unchanged, and both his decisions are recorded as his. Fix F1 to F3 before the bodyguard work starts, and keep the gap
list above in view when each A section is built.
