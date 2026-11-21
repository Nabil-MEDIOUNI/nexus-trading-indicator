# The Simulator, level 1: the build plan

Written 2026-11-21, after the foundation (`docs/simulator-plan.md`, steps 1 to 6) was built, tested and reviewed. The design is
`docs/simulator.md`: its build order says the game is built level by level, each one playable and stress tested before the
next. Level 1 is **the tools**: "The system learns each tool as a fact. He checks it sees each one right." Its exit test:
"Its reading of the tools matches his on unseen days."

Level 1 needs what every later level needs too: a day dealt to him blind, and a screen that plays it. So it is built in
five steps, each tested at its edges, reviewed by a fresh reader and committed before the next.

## Step 1. Readable days, and the dealer

- **Readable days.** A day of a market is readable when at least the game's `readable_pct` (80 by default) of its 5 minute
  candles exist (the design, "A readable day"). Counting them from the 7 GB history on every deal is too slow, so the server
  keeps a small index: for each market and Berlin date, the count of its 5 minute candles. It is built from the history's
  5 minute table (read only), kept in the data home (`server/data_home.py`), and brought up to date by the history keeper
  after each fill. A market or a date the index does not hold is not dealt.
- **Seen.** A date is seen, on every market at once, when it was dealt, when any part of it was on his screen on 1H or lower,
  when a position he held ran into it, or from the game's `watched_live_from` date on. The seen dates of a game are folded
  from its events, never kept elsewhere.
- **The dealer.** A blind day is a random date that is readable on one of the game's learning markets, before the sealed
  months, not seen, a weekday unless the game deals weekends. The draw is seeded by the game and the round's key, so a retry
  deals the same day and nothing is dealt twice. No day left: the game says so in words, never deals a seen day blind.
- **Seen across games.** The trader is one person: a date seen in any of his games is seen in all of them (decided
  2026-11-21, after a fresh review found the first version kept seen dates per game).
- **Known limit, the sealed months.** They are counted back from today, so the boundary moves one day forward each day, and
  a date sealed yesterday can be dealt today. Until a proof exists that is harmless (no sealed date was ever opened). Level 8
  (the proof) fixes the boundary per version, the day its sealed year is first opened, and the dealer reads it from there.
- **Events and API.** `round.dealt` (the market, the date, the kind: blind, practice, repeat, exam) in the game's log. `POST
  /api/v1/games/<id>/rounds` with an Idempotency-Key deals one, only for a locked game. The answer never holds what the
  game hides (the coin, the date) while the round is blind.
- **Tests (server):** a day under the readable share is never dealt, a seen date never comes back blind on any market, the
  sealed months and the watched live dates are never dealt, the same key deals the same day, two keys never the same day, an
  empty pool says so, the index reads the real history in under a budget written before the run.

## Step 2. The blind chart

- The round's candles come from the server only up to the round's moment: a closed candle only when it closed at or before
  the moment, the candle the moment is inside built from the 1 minute candles before it. A request past the moment gets
  nothing past it, so the page can never show what comes next (the project's no lookahead rule, kept on the server, not
  trusted to the page).
- **The market is never named** in a round's answers: its candles come from the round's own address.
- **Prices as percent:** every price is scaled so the day's 07:00 open is 100. A scale, never a shift, so every feature that
  reads a ratio (the FVG's 0.1 percent gap, a stop in percent, the EMA's place) reads the same. The page shows the price
  less 100 as percent from the open.
- **The date stays true on the wire, and is never shown** (decided 2026-11-21). Moving the times to a made up date breaks
  what level 1 checks: the monthly and weekly levels follow the calendar, and the sessions follow the European and the US
  clock changes, which fall on other days in another year. The tools must read on the true times. What hides the date is
  the page: no axis, title, tip or label names a day, a month or a year. Only the trader opening the browser's own tools
  could find it, and he plays to learn, not to beat himself.
- The moment moves forward only: `round.moved` events, a step or a run to the next checkpoint, never past 23:59 Berlin.
- **Tests:** no candle after the moment on any timeframe, the forming candle equals the minutes before the moment, the
  coin's name is in no answer, the scale keeps every ratio, the moment never goes back, a reload resumes at the same moment.

## Step 3. The round's screen

- The chart of the Chart page in a blind frame: no coin, no date, the game's timeframes, indicators and drawing tools only.
  Play, pause, step a candle, run to the next checkpoint (the windows of the game, Berlin time), and "I know this day".
- Every action is an event, so a reload or a crash comes back exactly where he was, nothing doubled.
- **Tests:** the hardest real use of a day (play, step, switch timeframes, draw, reload at every stage, on a phone and on the
  desk), axe, the control audit, the spacing and see-through audits, speed budgets written before the run.

## Step 4. Level 1, the tools

- **The readings come from the entry read** (`engine/entry-state.js`, `NexusEntryState.stateAt`): every indicator on every
  timeframe at a moment, from the candles closed by it only, through the same ports the chart runs (parity tested against
  TradingView). The page runs it on the round's own candles at each checkpoint. Nothing new reads the market.
- **The first six units,** one tool each, as the entry read states them on each timeframe of the game:
  - market structure: the swing bias and its last two pivots (HH, HL, LH, LL)
  - CHoCH and BOS: the internal state and its last break, its direction
  - the EMA channel: price above, below or inside it
  - the fair value gaps: the one price is inside, the nearest above and below
  - Liquidity Swings: the nearest level still untaken above and below, the ones swept
  - volume: the last candle against the 20 before it
  The game's other indicators (sessions, previous period levels, equal levels, the direction table) have no reading in the
  entry read yet: each comes as its own unit once its reading exists, written the same way.
- **At each checkpoint** the reading of each unit is shown in plain words, and he marks it right, or wrong with a line of his
  own. Facts only: no trading rule, no setup.
- **Events:** `round.read` (the round, the moment, the unit, the timeframe, the reading as shown, right or wrong, his line).
  A reading is kept as it was shown, so a later change of the code never changes what he answered.
- **The exam:** a unit passes when, on days dealt blind, his marks say right on at least the game's `facts_pct` share
  (100 by default) of every mark of its last 5 dealt days, 20 marks at least (decided 2026-11-21: one checkpoint's timeframes
  must not make an exam, and a day counts as a whole, however many marks he made on it). A unit that missed can pass again once they agree, never failed for good by one old
  mark. One mark a unit, timeframe and moment, kept at the moment it was read at.
- **A unit that comes back (built in step 5):** a passed unit whose exam no longer holds (the marks of its last 5 days)
  comes back on his path, named with the timeframe it misses most. Level 2 opens when every unit of level 1 holds at once:
  once, from the events, and it never closes.
- **Tests:** the reading shown is the entry read's own value at the moment (never one candle later), a mark is kept with
  the reading as shown, a reload keeps the marks, the exam counts only blind days, level 2 opens once and only once.

## Step 5. Level 1 played and stress tested

He plays it. What is wrong is fixed, with a test each. Then a fresh review of the whole level, and level 2 is planned the
same way.

- **Built:** the path reads the real units (each with its marks, right ones and days, a unit that comes back named), the
  round keeps the timeframe he read on across a reload, a step never jumps past the next checkpoint, what is on his screen
  on 1H or lower is seen (round.viewed, the design's rule, never a fixed window that would burn 40 dates a day), and the
  deciding test `cockpit/e2e/simulator-level1.spec.js` plays the level from the first blind day to level 2 open.
- **Left out on purpose, each with its reason (2026-11-21, after the fresh review of the whole level):**
  - The price axis in percent from the open: the tools say percent already, the axis shows the scaled price (100 is the
    open). Wanted, needs the chart's price formatter for a blind chart, comes with the next pass on the round screen.
  - "I know this day": wanted by the design. It needs the measure of his edge (level 3) to mean something, so it comes
    with level 3. Until then a recognised day still counts for the tools, which are facts he can check either way.
  - The server checking that a mark is made at a checkpoint: the checkpoints come from the sessions' clock in the page
    (web/killzones.js). The server keeps one mark a unit, timeframe and moment, at its own moment, and the 5 day rule.
  - Level 2's own screen: it opens on the path, and Continue still deals a day with level 1's tools until level 2 is built,
    which the next plan (level 2) says first.

## Edge cases every step holds

A double click, a retry after a dropped answer, a reload at every screen, a server restarted in the middle, a game with
thousands of rounds, a market with gaps in its history, a day across a change of clock in Europe or the US, a phone screen,
a slow server, no readable day left.
