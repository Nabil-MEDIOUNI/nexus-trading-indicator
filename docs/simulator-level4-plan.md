# The Simulator, level 4: the build plan

Written 2026-11-22, after level 3 (`docs/simulator-level3-plan.md`) was built, proven by its deciding test, reviewed as a
whole and committed. The design is `docs/simulator.md`. Level 4 is **concepts**: "Lessons become confirmed concepts." Its
exit test: "Each concept held across its days." It is the first level where his own words become something the game
holds, so it is built on four rules of the design that come first:

- **Concepts start from nothing.** The game knows facts only. A word he uses is a saying until the game shows it again
  across days. Nothing in the repo names a concept: his concepts are his data, in his game's log, never in git.
- **Claude never suggests a reason before he has written his.** Claude may rephrase his words. A rephrasing becomes a label
  only when he confirms it, and his own words stay beside it.
- **The decision record is frozen.** The talk after the result is stored apart, so it can never rewrite what he thought.
- **A lesson is written once.** A better understanding is a new version with its reason. The old one stays, marked
  replaced.

## What already exists, and is used as it is

- **Level 3's day:** his reads at the checkpoints, his positions and skips, the result after the exit, the accounts on the
  firm's three limits, the random entry, repeats dealt unannounced.
- **One call of Claude:** `server/claude_runner.py`, stopped when he stops it, Opus 5.5 at high effort, a stand-in in the
  tests (`NEXUS_CLAUDE_CMD`). The Reviews page's talk (`reviews_ask.py`) is the pattern for a conversation kept in a file.
- **The tools as facts:** level 1's six units read by the entry read at any moment, on the round's own candles.
- **Consistency:** level 2's kappa on repeated days, the bar a judgement is held to.

## Step 0. Level 3's loose ends (the review of the whole level, 2026-11-22)

- The accounts split by level: level 3's measures count level 3's days only, and stay as they were once level 4 opens.
  Level 4's days get their own accounts beside them.
- The random entry is counted as his trades are: a result played over a gap is left out, and the days it reads past its
  own are marked seen.
- A "no trade" is dated by the minute its fill was read from.
- The API refuses a position or a skip at a checkpoint before his read there (`read-first`), as the page does.
- A day stopped by its loss shows its note after a reload too: the round's view says the day is stopped.

## Step 1. His why, frozen with the decision

- **At a placement and at a skip** (a level 4 day): the tools he used (ticked from level 1's six units), his why in his own
  words (required), and how sure he is (1 to 3). Kept in the event, `round.placed` and `round.skipped` gain `why`, a new
  version of each. Level 3's events keep their shape and read as before.
- **Checked as facts only:** a known unit, words of 1 to 2000 characters, a sureness of 1 to 3. Never a judgement of his
  reason.

## Step 2. The questions before the reveal

- **Two or three questions** after each decision, picked from the design's list (Klein's Critical Decision Method): for a
  position, why this side, what he noticed first, which timeframe gave the context and which the entry, what confirmed it,
  why the stop there, why that target, what would have made him skip. For a skip: what was missing, what would have made it
  a trade. Picked by the game and the round (the same every time), so they never need Claude and never suggest a reason.
  Built: his why already says why this side, and a skip's own words say what was missing, so those two are not asked again.
  A position gets two of the rest and always "What would have made you skip this?", a skip two of: what would have made it
  a trade, which timeframe told you to wait, what you would watch for at the next checkpoint.
- **His answers come before the result.** A position's result is held back from every answer until his answers to its
  questions are in, even when its exit has passed. Event `round.answered`, frozen.

## Step 3. The lesson talk

- **After the result,** a talk with Claude about that decision, stored as the lesson, apart from the decision record.
  Event `lesson.said` (his words or Claude's reply, with the version it belongs to).
- **What Claude is given:** the day's facts up to its end (the tools' reads at the checkpoints, the levels the day touched,
  the result and its minute), his frozen why and answers. The day is over and seen, so nothing he has not been shown is
  given. Never a fee, never money: R only.
- **What Claude does:** discusses every part as reasoning (the entry, the stop as the point where the story is wrong, the
  target as what drew price). When it thinks he read something wrong, it says so with the chart's facts. It may rephrase
  his words as a possible saying, marked as a proposal.
- **When Claude cannot run** (not installed, stopped, an error), the talk says so in one line, and the lesson can be his own
  words alone. Nothing waits on Claude: the level can be played without it.
- **A lesson is never changed.** A new version is new events naming the one they replace.

## Step 4. Concepts from nothing

- **Seen:** the sayings he repeats, found by counting, not by AI: runs of two to four words in his whys, answers, skips and
  lessons, common words left out, that appear on three or more different days. Each with its days and his sentences.
- **Named:** he names one, writes what it is in his words, and picks three or more moments of his days as its examples.
  A rephrasing by Claude becomes its label only when he confirms it. Event `concept.named`. Renaming or rewording is a new
  version, the old kept.
- **Learning:** at each checkpoint of a level 4 day he marks, for each of his named concepts, whether it is there now
  (yes or no). Event `concept.marked`, before his read, frozen. On a repeated day his marks are compared with the first
  time, concept by concept.
- **Confirmed:** his word (he confirms it), 20 or more days where he marked it there, and his marks on repeated days
  holding: his agreement with himself on that concept at least the level 2 bar (Cohen's kappa 0.40 or more, on 8 or more
  repeated checkpoints). Until then it is Learning, and the game says what is missing.
- **Retired:** he retires one. Final, kept, never twisted.

## Step 5. Every trade graded twice

- **Process:** at the placement he ticks which of his confirmed concepts he followed. Followed means he ticked at least one
  confirmed concept and marked it there at that checkpoint. Not followed otherwise.
- **Result:** a positive R is good, a negative R is bad. No trade and open after the weeks played are not graded.
- **The four boxes,** shown after the reveal: Earned, Bad luck (a good trade), Lucky (a warning), Deserved. Before any
  concept is confirmed, a trade is graded on the result only, and the game says so.

## Step 6. The exit

- **Each named concept is Confirmed or Retired,** with at least one Confirmed, and 40 or more level 4 days played. A concept
  still Learning says what it misses (days, his word, the repeats).
- Checked at the move to 23:59 and at a late result, as level 3's exit.

## Step 7. The screen

- **The decision form** gains the tools (a `.review-seg` group a unit), his why and his sureness, in the form and when
  placing on the chart alike.
- **The questions** come up after the decision in the position panel. The result waits under them.
- **The lesson talk** under a closed position, the Reviews page's talk in look and behaviour (stoppable, kept on a reload).
- **The concepts page** of a game (`/simulator/<game>/concepts`): Seen, Named, Learning, Confirmed and Retired, each
  concept with its words, its examples, its days and what it misses. The marks at a checkpoint sit beside his read.
- **The path:** level 4's unit with its concepts against the bar. The four grading boxes on the side card.

## Step 8. Level 4 played and stress tested

- **The deciding test** `cockpit/e2e/simulator-level4.spec.js`: a level 4 day through the page (his why, the questions with
  the result held back, the talk with Claude's stand-in, a concept named from a saying, marks at the checkpoints, a reload
  at each state), then a made-up player through the API until level 5 opens. It must fail when a result reaches him before
  his answers, when a frozen why or a lesson changes, and when a concept is confirmed without his word or its days.
- **A fresh review of the level,** every browser file one at a time, then the commit.

## Written down, not built in level 4

- Families and setups from confirmed concepts: level 5.
- The system reading a concept by itself (Coded): level 6, the co-pilot.
- Practice and proposal rounds (the design's five kinds) come with the levels that use them.
