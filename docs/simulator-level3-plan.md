# The Simulator, level 3: the build plan

Written 2026-11-21, after level 2 (`docs/simulator-level2-plan.md`) was built, proven by its deciding test, reviewed as a
whole and committed. The design is `docs/simulator.md`. Level 3 is **deciding**: "Blind days: take, skip, locked
positions." Its exit test: "Enough days played, his results counted in R." It is the first level where his decisions have
results, so it is built on the platform's one position player and its one account, never on new ones.

## What already exists, and is used as it is

- **The player of a position:** `server/position_result.py` `play_strict`, the one the backtest, the forward test and
  Live play by (the project's rule: one code for all three). A stop and a target touched in the same minute count as the
  stop. A fill beyond the stop or the target is no trade, with its why.
- **The account:** `server/trader_book.py` `book`, the firm's three limits and nothing else: +10 percent passes, the floor
  6 percent under the start never moves, a day that loses 3 percent of the balance it started with ends the account. A
  new account starts at that minute. The day is the Berlin calendar day.
- **The game's account settings:** `account` in the game's config (size, pass, floor, day loss, risk a trade), and
  `orders`: the entry at the placement, one position at a time.

## What Kraken says about the day and an open position (checked 2026-11-21)

Kraken's help pages say the maximum daily loss is measured on equity, the balance with the open positions' result, in real
time, and that a breach closes every position. They differ on the base of the day (the prior day's balance, or the higher
of its balance and equity) and on the breach wording ([MDL explained](https://support.kraken.com/articles/maximum-daily-loss-mdl-explained),
[the FAQ](https://support.kraken.com/articles/kraken-prop-faq)). Since 2026-10-24 the trader plays his own account by
these limits with the day from midnight Berlin, and the platform's book plays exactly that.

With one position at a time and a hard stop, equity and balance give the same breaches: an open position cannot lose more
than its stop, and the stop is realized the minute it is touched (a gap through it fills worse, realized too). The one
difference is an open profit carried across midnight, which Kraken's higher base would count. Level 3 uses the book as it
is and writes that difference down. Level 8 (the proof) plays Kraken's own rules to the letter.

## Step 1. The decision at a stop: take or skip

- **Reads go on.** His read at 07:00 and at each checkpoint stays (level 2's), so the mirror keeps learning.
- **A position** is placed at any moment of a level 3 day, at the price of that moment: the close of the last minute that
  ended by it, from the history (never a price the page sends). He gives the side, the stop and the target as prices on
  the chart's own scale (percent of the day's open when the game hides prices). The server turns them into the market's
  prices with the day's base. Event `round.placed`. It is locked once placed: no move of the stop or the target, a loss
  stands.
- **The checks are facts only,** never a limit of his own: the stop on the losing side and the target on the winning side
  of the entry, neither at the entry, the risk at least one tick. One position at a time: a new one only after the open
  one has closed. None after the day's 3 percent loss ended the account that day, said in words.
- **A skip** at a checkpoint (`round.skipped`): what was missing, in his words. It counts as a decision.
- **API:** `POST .../rounds/<rid>/positions` and `POST .../rounds/<rid>/skips`, each with an Idempotency-Key. The fold
  takes exactly what the API takes (one check for both, as level 2's reads).

- **Built 2026-11-21, decided on the way (a fresh review):** the risk and the target are at least a tick from the entry,
  the tick read from the same minutes as the entry (a stop given at 100 on the chart's scale came back off by a hair for
  one base in ten). Prices are above zero. A skip and a position are never given at the same moment: one decision a
  moment. A retry with the same key and another stop or target is another request.
- **For step 2:** until it is built, a position stays open on a day that has ended and blocks every later day. Step 2
  closes a position in the move that reaches 23:59, and one already open on a day that is over. No level 3 game made
  before step 2 is kept.
- **For step 3:** the day's 3 percent loss ending the account and refusing new positions that day needs the accounts.

## Step 2. Playing a position with no lookahead

- The server plays it with `play_strict` on the 1 minute candles from its entry. Its result enters the log
  (`round.closed`: the exit, the R, how it ended) only when the day's moment has passed the exit minute: a move that
  passes it writes it, never earlier. The page never receives a result or an exit before the day reaches it.
- **A position open at 23:59** plays on, fast, to its stop or its target, in the move that ends the day. The next
  calendar day becomes seen. No new position in those extra hours.
- **A gap** in the minutes while a position is open: played on the minutes that exist and marked "played over a gap",
  kept out of the edge measures.
- **Tests:** the result is never in any answer before the moment passes the exit, the stop wins a minute that touches
  both, a position across midnight, a gap, a fill beyond the stop is no trade with its why, the result equals
  `play_strict` on the same minutes.

## Step 3. The Simulator's own accounts

- His closed positions are played by `trader_book.book` in the order he played them: each level 3 day is one day of the
  account, in the order the days were dealt, its positions by their placement. The game's account settings decide the
  size, the limits and the risk a trade.
- **What it shows:** each account, passed or failed, its trades and days, the pace (days played to a pass or a fail).
- **Tests:** a day that loses 3 percent ends the account and stops new positions that day, the floor never moves, a pass
  starts a new account, the book equals `trader_book.book` on the same trades.

- **Built 2026-11-21, decided on the way (a fresh review):** the accounts run on a game clock: his level 3 blind days laid
  end to end on Berlin dates from 2001-01-01 in the order he played them, lined up on their 07:00 starts (the clocks change
  before 07:00, so a day keeps its length), a day starting the day after the last exit before it. The book is asked at the
  last exit (it settles a trade only when asked past it). The accounts show the days that have ended only, so an open day
  shows nothing, blind or a repeat alike. The day's loss decides the stop for the day, whether the account ended by it or
  by its floor on that day. A repeat is stopped like any day, decided on a copy of the book that is never kept. The one
  exception to "one check for the API and the fold": the fold does not play the book again for the day loss of each
  placement. The API is the only writer of a placement.

## Step 4. The measures and the exit

- **Written before any position exists:** level 4 opens when 40 level 3 blind days are played to their end (a day with
  no position counts: skipping is a decision) with at least the game's `setup_min_trades` (30) positions closed. It opens
  once and never closes. There is no bar on the results: the exit is that they are counted. The results measure that
  graduates him is the design's own, later.
- **His results, counted in R:** the total, the average a trade (expectancy), the win rate beside it, the R of each
  trade, the accounts passed and failed, the pace. A random entry in the same days beside them (the design's guard rail:
  a random entry stands beside every number), its trades played by the same player.
- **Consistency of decisions:** days still come back unannounced, as in level 2. On a repeat, his take or skip at each
  checkpoint against the first play.
- **Tests:** the measures equal a hand count, the exit opens exactly at the move that ends the day that completes it.

- **Built 2026-11-22, decided on the way (a fresh review):** level 3's days are the days dealt on level 3 (a day of
  level 4 is the next level's). A trade played over a gap counts neither in the results nor for the exit, as in the
  accounts. Consistency compares, at each stop where both plays could act (no position still open in either), whether he
  took a position from it to the next stop: not taking is one decision, a skip or no word alike. The random entry is
  played as his trades are, up to 8 weeks and never into the sealed months. Known and left as it is: a day with no price
  at 07:00 counts as a day (it is rare: the dealer picks readable days), and a stop more than 100 percent away cannot be
  mirrored for the other side (its random entry ends with no R).

## Step 5. The screen

- **Placing:** a long or a short position drawn on the chart at the moment (the chart's position tool), its stop and its
  target dragged, then Place. A form with the same three values for the keyboard and the phone. The risk in R and the
  target in R shown before Place, never a money amount.
- **After:** the open position on the chart with its R so far, measured on candles closed by the moment. Its result once
  the day passes its exit.
- **The path:** level 3's unit with its days and positions against the bar, and the accounts on the side card.

Built, decided on the way:

- **The chart's position tool is three price lines,** not a long or short box: Now (grey), Stop (red), Target (green), the
  same draft as the form. A side first, then a click sets the stop and the next the target, and a line near the pointer is
  dragged. A click counts on its release when the pointer moved 4 px or less, so a drag still pans. Only the mouse or a pen,
  only inside the price pane (never the price axis, never a lower pane such as the RSI): a finger scrolls the page and its
  values go in the form.
- **The panel belongs to one moment.** From a move until that moment's price is in, it is busy and inert: no price, plan,
  R so far or line of the moment before, no Place and no Skip. Found by the browser test: 07:30's price was still up with
  Place live while 07:45 was asked, and a stop drawn against it landed above the 07:45 entry. `data-moment` says whose it is.
- **Prices keep their digits:** 2 decimals on the percent scale, about 5 figures of a real price, so a coin under one cent
  keeps its stop.
- **A day stopped by its loss, or a checkpoint skipped,** shows its reason in place of a form that could only be refused.
  With no price, Place waits and the price can be asked again.
- **The accounts on the side card are the Results measure** (passed and failed accounts) for now, not a list of accounts.
- **The browser test plays one real ALGO day:** `e2e/level3-game.py` writes the played days of levels 1 and 2 to the
  test's log, `e2e/seed-candles.py` copies the day's candles from the Kraken history, opened read only, into the test
  server's own store. It places at 07:45: at 07:00 the day's scale makes every price 100, so a wrong price could not be told.

## Step 6. Level 3 played and stress tested

- **The deciding test** `cockpit/e2e/simulator-level3.spec.js`: a level 3 day through the page (a position placed, the day
  run past its exit, a reload while it is open), then a made-up player through the API until level 4 opens. It must fail
  when a result reaches the page before the day passes its exit, and when a position can be moved after it is placed.
- **A fresh review of the level,** every browser file one at a time, then the commit.

Built, decided on the way:

- **The deciding test plays a real ALGO day at a phone's width** (390 px, the form): his plan, a skip and its note, a read,
  a Place refused because the day moved on in another tab (its words, the focus kept), the position placed, a second
  placement refused and no other verb reaching a position, a reload with its three lines, its result from the log. Then a
  made-up player through the API until level 4 opens (67 days, 44 placed, 23 skipped, 30 trades with a result).
- **The exit minute is checked exactly.** The day is moved to the minute the test plays as the exit (from the day's own
  minutes) and one minute on: no result at the first, the result with that minute as its close at the second. A run with
  only the server's guard removed passed before this, since an exit inside the still forming minute is one minute in hours.
- **No result before its exit is guarded twice:** in `_settle` and in the fold. With only the first removed, the early write
  is dropped and its key is spent, so the result is lost: the test fails on that too.
- **The random entry depends on the round's id,** which is its event number. A run that writes more events before a day
  draws other random entries for the days after. A dealt round keeps its id and its draw.

## Written down, not built in level 3

- Claude's questions at the placement and the lesson talk after the result (the design's talk) come with their own step.
- Every trade graded twice (process and result) needs his confirmed concepts: level 4.
- Waiting orders are not part of the game (the design): a position enters at the price of the moment it is placed.
- **Left from the review of the whole level (2026-11-22), for level 4's plan:**
  - The accounts take every day from level 3 on, so level 3's Results measure still moves once level 4 opens. Decided: it
    is to stay level 3's own. Level 4's plan splits the accounts by level when it adds its own.
  - The random entry is played over gaps in the prices and counted, where his own trade over a gap is left out. It also
    reads up to 8 weeks past its day without marking those days seen. Both to match his own trades.
  - A "no trade" is dated by its placement, not by the minute its fill was read from.
  - The API takes a position or a skip at a checkpoint before his read there. The page keeps the order.
  - A day stopped by its loss shows its note only until a reload (the page does not read the accounts' day stop).
  - The pace (days to a pass or a fail) and each account's days are in the accounts answer only as counts.
