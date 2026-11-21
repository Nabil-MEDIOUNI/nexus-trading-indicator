# The Simulator, level 2: the build plan

Written 2026-11-21, after level 1 (`docs/simulator-level1-plan.md`) was built, played through by its deciding test,
reviewed and committed. The design is `docs/simulator.md`. Level 2 is **reading**: "At each checkpoint he gives a read. No
trades." Its exit test: "It predicts his read before he gives it, often enough." The judgement bar says what often enough
means: "the system matches his decisions about as often as he matches himself on repeated days."

So level 2 needs four things level 1 does not have: his read at each checkpoint, a prediction of it written before he gives
it, days that come back unannounced to measure how often he agrees with himself, and the measures that compare the two.

## What the research says

- **A model of a judge can match the judge.** Goldberg (1970, "Man vs. Model of Man") built a model of each judge's own
  use of the cues and found the model often did as well as the judge, because a model gives the same answer to the same
  case every time. Armstrong calls this judgmental bootstrapping. A 2016 meta-analysis (PLoS ONE, PMC4915695) found it works
  across fields and levels of expertise, with gains that are often small. This is the design's "the hunch becomes a
  script", and it sets the honest ceiling: the mirror cannot be judged against more agreement than he has with himself.
- **People disagree with themselves.** Kahneman, Sibony and Sunstein ("Noise", 2021) call it occasion noise: the same
  case judged twice by the same person, weeks apart, often gets another answer. The design's repeat round measures it.
  The gap between the two plays must be long enough that he does not remember the day.
- **Agreement beyond chance.** When he leans one way most days, guessing that side agrees often and knows nothing. Cohen's
  kappa counts agreement above what the two answers' own shares give by chance. The Landis and Koch bands (0.21 to 0.40
  fair, 0.41 to 0.60 moderate) are rules of thumb only, so the bar is set against a baseline, never against a band.
- **Calibration.** The Brier score (Murphy's split into reliability and resolution) scores a confidence against what
  happened. Level 2 records his "how sure" with every read, so the design's calibration measure has its data from the first
  read, and the mirror's own probabilities are scored the same way.
- **Anchoring.** The design: "a proposal shown first anchors him". The prediction is never shown before his read, and the
  wire never holds it before then.

## Step 1. The read at each checkpoint

- **What a read is.** At 07:00 and at each checkpoint's open: the side he leans to (up, down or neither), how sure he is (the
  game's `confidence_steps`, 3 by default: unsure, fair, sure), and his words. At 07:00 the words are the day's plan, the
  story from the weekly down and why he leans that way, and they are required. At a checkpoint the words say what he is
  waiting for, and they may be left empty. A read is frozen once given: the design keeps what he thought at the time apart
  from anything said later.
- **The checkpoints on the server.** The server works out a day's checkpoint moments itself (the game's
  `windows.checkpoints`, Berlin time, the session clock's offsets per date, as `web/killzones.js` does). A read at any other
  moment is refused. This is level 1's written-down N4, needed now. A test holds the server's moments equal to
  `killzones.js` on normal days and on the clock change days.
- **The step at level 2.** From level 2 on, the step that reaches a checkpoint stops there until he gives his read. The
  quiet minutes still run fast. A blind round dealt while the game is on level 1 keeps level 1's screen.
- **Built 2026-11-21, decided on the way (a fresh review):** the API and the log's fold share one check of a read, so the
  log never holds a read the API refuses. A day with no price at 07:00 cannot be shown, so it may end without reads, and
  only its end: the history decides, never the page. A tool's mark waits for the read at its checkpoint too. In the weeks
  the US and Europe are on different clocks, London opens at 07:00 Berlin, so its read is the day's plan and the day has
  five reads. A day is folded with the level the game had when it was dealt, so a game's older days keep their level.
- **Event and API.** `round.leaned` (round, moment, side, sure, words). `POST /api/v1/games/<id>/rounds/<rid>/leans` with an
  Idempotency-Key. Refusals: 409 below level 2, 409 when the moment moved or is not a checkpoint, 409 when this checkpoint
  already has his read, 422 when the side or the sure step is not one of the game's or the 07:00 words are empty.
- **Tests:** a read is kept as given and a reload shows it given, one read a checkpoint, the refusals above, the server's
  checkpoints equal the page's on four clock dates.

## Step 2. The mirror's prediction, written first

- **The facts at a checkpoint.** The server reads the facts at the moment itself, for the round's real market, with
  `tools/entry-state.js` on the history (read only): every frame keeps only candles closed by the moment, and the forming
  candle is read from the minutes before it. The facts the mirror uses are the level 1 readings, as words of a fixed set: on
  each timeframe the structure's side, the last break (CHoCH or BOS) and its side, price above or below each EMA, an open
  FVG above or below, the nearest swept liquidity side, volume above or below its average. No price and no date.
- **The mirror.** A nearest neighbours vote: the facts of this checkpoint against the facts of every earlier checkpoint he
  read, the closest 15 vote with his side there, plus one count of each side so a new game is never certain. Before he has
  10 reads, it predicts the shares of his sides so far. It is general code that knows no trading rule. What it knows comes
  from his reads only, and only from reads given before this checkpoint.
- **Written before he reads.** The move that reaches a checkpoint writes `round.predicted` (round, moment, the three
  probabilities, the side it picks, the past checkpoints it leaned on) before the answer reaches the page. The prediction
  never leaves the server until his read for that checkpoint is in. The read's answer then carries it, with the past
  checkpoints it leaned on, named by their round and time, never by their date while the game hides dates.
- **Missing facts.** A checkpoint with no candles (a gap in the history) still gets a prediction from the shares, marked
  so, and its read is kept out of the mirror's measures.
- **Tests:** the prediction event always comes before the read event of its checkpoint, the page receives no prediction
  before the read, the facts equal `entry-state.js` on a fixture moment, a read after the checkpoint never feeds a
  prediction made at it, the mirror on a made-up player who always follows one fact learns it, and on a player who answers
  at random stays near the baseline.

## Step 3. Repeats, unannounced

- **A repeat** is a day he already played blind, dealt again as the game's `repeat_pct` share of deals (10 percent by
  default). It is dealt only when its first play is at least 30 days old and at least 10 rounds were played since, so the
  day is not remembered. A repeat is never dealt in a game's first 20 blind days.
- **Unannounced.** Everything the page receives about a repeat is what it receives about a blind round: the kind on the
  wire is "blind". Its scale and its moments are the same as the first play.
- **What it measures.** At each checkpoint his side against his side on the first play: his own agreement, and its kappa.
  The mirror predicts a repeat like any round, but repeats are kept out of the mirror's measures, so it is never scored on a
  day it has learned the answer to.
- **Seen.** A repeat changes nothing about which dates are seen. It is never dealt blind again after the repeat.
- **Built 2026-11-21, decided on the way (a fresh review):** a repeat is dealt only in a game that hides the market, the
  date and the prices, or two rounds of one date would announce it. The 30 days count from his last read of the day, not
  from its deal. Every deal draws a new day first, a repeat too, so a repeat answers with the same errors and about the
  same time. His tool marks on a repeat are kept with the day and never count in the exam: its date is seen. The
  contract is that the page shows nothing that tells a repeat. The true times stay on the wire (decided in level 1 for
  the calendar and the clock changes), so the API can tell it by comparing times across rounds: the deciding test checks
  the page and the round's fields, not raw times.
- **Tests:** the wire of a repeat equals a blind round's, the timing rules hold, the repeat share over 1,000 deals is within
  the share's chance range, a repeat is never repeated.

## Step 4. The measures and the exit

- **Level 2 has one unit, reading.** The path shows it like level 1's units: his reads and blind days, then the mirror's
  agreement, his own agreement on repeats, and how sure against how often the read held.
- **Held** means: did the market move his side's way from the checkpoint to the next one (to 23:59 for the last). It is a
  fact of the chart, measured in percent of the day's open, and a move under 0.1 percent counts as neither. It scores his
  "how sure" (calibration) and is never a grade of the read itself.
- **The exit.** Level 3 opens when all of these hold, written before any read exists:
  - at least 100 blind checkpoints read, from at least 20 blind days, each with its prediction
  - at least 8 repeated days, at least 40 repeated checkpoints
  - the mirror's agreement on his last 100 blind checkpoints is at least his own agreement on repeats minus 5 points
  - the mirror beats the baseline (always his most common side over the same checkpoints) by at least 5 points
  It opens once, from the events, and never closes, as level 1. When it does not hold, the path says which part misses.
- **Built 2026-11-21, decided on the way:** the measures are counted in the log's fold as each read comes in, so level 3
  opens at the read that completes the exit. The comparisons use exact fractions: 5 points is 5 points, never a rounding.
  A read is scored for "held" only once the day has passed its next stop: a later price is never shown before the day
  reaches it. Prices read for "held" are kept once read (a past price does not change). Repeats count only for his own
  agreement, never for the mirror's. Cohen's kappa is shown beside each agreement, never used as a bar.
- **Tests:** the measures from a made-up log equal a hand count, the exit opens exactly when the last part holds, a mirror
  that only guesses his most common side never passes.

## Step 5. Level 2 played and stress tested

- **The deciding test** `cockpit/e2e/simulator-level2.spec.js`: a game on level 2 plays a blind day through the page, a
  read at 07:00 and at each checkpoint, a reload midway that keeps the reads and the prediction hidden, the prediction shown
  after each read. Then days through the API from a made-up player whose side follows one fact with a set amount of noise,
  repeats included, until level 3 opens. It must fail when a prediction reaches the page before the read, and when a repeat
  can be told from a blind round on the wire.
- **Speed:** a prediction under 1,500 ms on a game of 300 reads (the facts tool and the vote together), written before the
  measurement, as level 1's fold budget was.
- **A fresh review of the level,** then every browser file one at a time, then the commit.

## The review of the whole level (2026-11-21)

- **Built:** a repeat's mirror votes like any day's. Its first play's reads are left out (they are the answer, at no
  distance), its own reads of the day vote, so its count and the reads it names move as a blind day's. A new day is not
  dealt while a level 2 day is open: a day counts once it ends, so a day left open would leave a read out of the score.
  The deciding test plays the days to their end and checks both.
- **Decided:** a day that came back shows as one on the path once it has ended (the counts of days that came back move).
  That tells nothing about a day still to play.
- **Known, for the levels after:** at the default share of 10 percent, 8 days that come back take about 80 deals after
  the first 20, over a month of real time at least: the path says a day comes back 30 days after it was played. A trader
  whose reads come from what the mirror does not read (his levels, his fib, the weekly story) sees which part misses, not
  why: the design asks the game to say why (the concept, the market, the window), which needs the talk with Claude and the
  concepts of level 4. Level 3 opens a level whose screen is the next build: its days play as level 2's until then.

## Written down, not built in level 2

- Claude's questions at 07:00 and at the checkpoints (the design's talk) come with the talk's own step, after level 3's
  decisions, so they are built once for both.
- His drawn levels and fib at 07:00 are kept with the chart's drawings, not yet read by the mirror.
- The proposal rounds, where the system's read is shown first, teach the system and are kept out of every measure.
