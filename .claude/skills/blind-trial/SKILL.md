---
name: blind-trial
description: Puts one trading idea of the trader on trial, judged on days it never saw. Use it when he brings an idea in his own words ("I have an idea", "test this setup", "does this hold"), and whenever an idea must be checked over years of history and shown as Kraken prop accounts. One idea, frozen before any result, run once with Live's own code, against random entries, on Study weeks, then Check weeks, then the exam year, with the proof that his account rules held. Also use it when he asks what to look for, for the entries, the timeframes or a checklist of an idea or a video. It starts from a moment he marked in the day playground, put in pieces that the code must find on his own day. Every step is one command of cockpit/tools/trial.js, and he follows it on the Trials page.
---

# Blind Trial

An idea is put on trial once. Its rules and its bar are written and frozen before any result. The same code that runs
Live finds its trades. It is judged against random entries, on days nobody picked, and shown as Kraken accounts. Most
ideas fail the trial. That is the filter working.

The method comes from published practice (Davey, Pardo, Bailey and López de Prado, Harvey and Liu, White, Armstrong).
Each rule below names its source. The sources and their numbers are in `references/method.md`.

Every step is one command of `node cockpit/tools/trial.js`. It writes the step's file in the trial's folder, refuses to
run out of order, and prints what it found. Never work around a refusal: it is a wall of the method. `--json` prints the
step's answer as JSON. He follows the trial on the Trials page (`/trials/<id>`), and answers the examples there.

**A new session starts with `references/where-we-are.md`**: what he and Claude are doing now, how he wants it, what is open.

## Think before any test

No chart, script or count starts before its plan is written (the trader, 24 Dec 2026). Read `references/how-we-test.md`, answer its eight questions in
`references/plans/<concept>.md`, and only then deal. `lab/train.py deal` refuses without it.

## Before anything

1. Read `docs/lab-facts.md`, the facts of what was already tried. An idea already tried the same way is never tried
   again. Say which past result it is closest to.
2. His rules for the accounts come from his settings (`guard` in `cockpit/data/settings.json`: one trade at a time, a day
   stop at -1R, 5 trades a day, 3 a side, entries 08:00 to 22:00 Berlin). When his settings hold none, give them in the
   bar (`templates/bar.json`). The risk and Kraken's three limits come from his settings and never change. His card rules:
   one order a trade, the stop beyond the level, the target at least 1R at a level.
3. Only his 7 markets, the ones with no gaps: BTC, ETH, SOL, XRP, DOGE, ADA and LTC. The runner refuses any other.
4. The trial's folder is `%LOCALAPPDATA%/nexus-trading-indicator/trials/<id>/`. Nothing of a trial goes into git.

## First, the checklist he can follow

When he brings a video, an article or an idea, or asks what to look for, teach it before anything is tested. Follow
`references/checklist.md`: the idea in two sentences, the words, which timeframe answers which question, how to read swing
and internal, the steps for a buy, the entry, the stop, the target, when to skip. Written for a beginner, in plain English.

- For a video, get its words and pictures with `/watch:watch` first. Give the time of each rule. Say which rules are the
  teacher's and which are ours.
- Then he looks for it himself in the day playground, with the checklist beside the chart. When he says "this one", read the
  moment (`playground.py where`) and go through the checklist line by line on his day: yes, no, or "the code cannot see
  this". Never tell him a trade is good because the lines are ticked. Only the trial says that.
- The lines he agrees on become the pieces of step 3 below.

## Before the card: from his eye (the day playground)

**The training, its levels and state:** `references/training.md`. Every agent works from one brief, `references/reader-brief.md`, and the book of
mistakes, `references/mistakes.md`. Which Nexus features help, counted on years: `references/features.md`.

**The chart tells a story** (24 December): his chart opens a timeframe first, then its zones come, top down. One box a side near price, the bigger zone
behind it as an outline (the magnet). Never two tall boxes with a sliver between. A and B always both. Say one line with each step (`--say`). `script --show` does all of it without AI. It stops where a trade ended, won or lost. Only on his word: `script --show --on`.
How far a script can be trusted and where he steps in: `references/automation.md`.

**Before any script is written or changed:** `references/concepts.md` (every concept, its rule, its check), and after it `python cockpit/lab/shown.py` (his own trades, asked of the reader).

**Before an order:** `references/his-trades.md` first (his entry, stop and target, measured), then `references/confirmation.md` (the card) and `references/legs.md` (reversal, continuation, retracement, how to draw A and B).

**To point at something on his chart, use the flashlight: `references/flashlight.md`. One command, one short line (24 Dec 2026).**

**To train or test reading and drawing, concept by concept, read `references/backbone.md`. It comes before everything else (24 Dec 2026).**

**A critic looks back at the work from time to time (the trader, 235).** `python .claude/hooks/critic.py status` before each chart: due after 12 charts, 6
commits or 3 hours. Then start the agent `cockpit-critic` with the focus it prints, `done REPORT` when its report is there, and mend its points at once,
each with a test that fails without it. No concept and no mix is called passed before it agrees.

**To read a day with him, to draw, move or play on it, or to run the blind agent, read `references/reading-days.md` first.**
It holds the commands, how a day goes, the zone checklist, the lessons so far and what "blind" covers. Never open the
sealed record of the days or look a day up.

His word, 21 Dec 2026: he picks the setups, and the platform's code proves them. "I want to trust my platform code." The AI
only helps put his words into a card. It never judges a trade, never picks one, and never stands in for the code.

The talk is here, with Claude, never inside the platform. The playground is where both look: the chart alone on his
screen, every control in its replay bar, and whatever Claude shows drawn on that same chart. His word: "playground is the
bridge between me and use through the skill, we need visualization and that shall be with the platform, everything is
located in the chart".

- `python cockpit/tools/playground.py where` says the day, the moment and the timeframe on his screen and his
  drawings of the day (a position as entry, stop and target in R). Run it whenever he says "this one" or "here".
- `python cockpit/tools/playground.py draw FILE` puts Claude's reading on his day: levels (`horzray`), zones (`rect`),
  legs (`path`), a fib, a position (`long`, `short`: entry, stop, target), each with its time in Berlin and the moment it
  shows from (`at`). The page shows each drawing only once his replay reaches it, so nothing after the moment is shown.
  `clear` takes them away. Claude draws what the code measured (step 4 and 5), never a guess drawn as a fact.
- **He copies, Claude reads.** He marks the candles he means with "Select candles" (the chart's right click menu) and
  copies their link or their picture (Alt+S, of a selection or of the whole chart), then pastes it here. A link names the
  chart, the moment and the drawing. Of a picture, `where` prints the file's path and, for each selection, its label,
  timeframe, first and last candle, count, highest wick, lowest wick, open and close. Read the numbers from `where`,
  never from the picture. Name things to him by his label.
- His marks tell the story in order: numbers (1, 2, 3) for a sequence, text and notes for his words, a price range or a
  date range for a measure. Read them in their order before asking anything.
- No drawing wears a mark of who made it (24 Dec 2026). He keeps one as his own or clears them all from the menu. `draw` takes every tool and a
  selection by its first and last candle, so an answer can be "these candles" on his chart.

1. **He watches days.** The Trials page opens the day playground (`/play`): a random Study day of his 7 markets, the replay
   at 01:00 Berlin of that day. The market and the date are hidden from him and from Claude, always. He plays back and forward as far as he wants, past the day. When he sees a pattern he knows, he stops there and tells Claude here ("this one").
   His drawings and every day he watched are in `cockpit/data/playground/`.
2. **Read the moment back to him.** `playground.py where`, then say in trading words what is on the chart at that
   moment, and draw it on his day. Ask him only what the chart cannot say.
   A trade he drew is a trade he took, with confidence. Never ask whether he placed it blind, whether he saw what came
   next, or anything like it, and never second guess his stop or target before he has told how he found the trade.
   He tells it his way first: listen, then confirm each piece against the candles and the engine's facts.
3. **Describe it in pieces.** One question at a time, in this order: the context (higher timeframe, session, bias), the
   trigger, the confirmation, the entry, the stop, the target, and what would make him skip it. Write each piece in his
   words. Draw each piece on his day as it is agreed, so he sees that Claude reads it as he does.
4. **Match each piece to a fact the engine measures** (`echo '{"do":"catalogue"}' | node cockpit/tools/condition-cli.js`):
   a sweep, a change of character, an FVG, a session's high or low, an EMA. A piece with no fact is marked "eye only".
   Say so plainly: the code cannot see it yet. Building that fact into the engine is platform work, tested against his
   moments, before the trial goes on. Never replace an eye only piece by a guess.
5. **The code on his own day.** Write the card (step 1 below, not yet run) and run it on his day alone, as Live
   would: `{"do":"calls","setups":[setup],"days":[{"coin","from","to"}]}` into `condition-cli.js`, the day from its
   Berlin 00:00 to 24:00. A blind day is opened for this step only, after the card is written and he said the day is done. It must place his trade: the entry in the same leg, the stop beyond the same level. Draw where
   it fired as a position on his day. A miss changes the card's words, free until the bar is frozen. After 3 misses,
   stop and say which piece the code does not see.

Only then does the trial start. Its examples (step 3) are new days he never watched.

## What a word on the chart means here

Checked on 22 December 2026 by a fresh agent that rebuilt every drawing from the raw minutes and held it against the
published definitions (LuxAlgo's Smart Money Concepts and Fair Value Gap pages, links in `references/method.md`). Read
his day with these in mind, and say them to him when a piece of his pattern rests on one:

- **CHoCH and BOS** follow the book: a BOS breaks the last swing with the trend, a CHoCH breaks it against the trend, and
  a break needs a candle's close beyond the swing. A wick through it is no break.
- **A swing** is confirmed only after the candles behind it closed, so it appears late and never moves. About one swing in
  five is not the extreme of 10 candles on both sides, and about three in ten read "High" or "Low" where the book says HH
  or LL. Compare prices yourself before calling a higher high.
- **A fair value gap** is drawn by the book's rule, but the chart is stricter about keeping it: a gap goes at the first
  price back inside it, where LuxAlgo waits for a close through its far edge. Only the nearest gap above and below price
  shows, and small or weak ones are left out. A gap he sees and the chart does not draw may be a real one by the book.
- **Equal highs and lows** stay drawn after price traded through them. They mark where two swings matched, not that
  liquidity still rests there. Check the candles after them.
- **A liquidity level** of the chart's own timeframe ends at a close beyond it, a higher timeframe's at the first price
  beyond it.
- **Previous day, 4H and week** are the high and low of the last finished period, on every timeframe and at every
  moment of a replay.

A reading is a fact only when the candles say it. Before a piece goes on the card, recompute it from the raw candles of
his day (`playground.py candles`), and say plainly when the chart and the candles differ. `node cockpit/tools/chart-check/check.js`
holds the whole chart against the raw minutes on random days (on a probe desk, never on 1111).

## The trial, in eight steps

A step that fails ends the trial and says why. `node cockpit/tools/trial.js status <id>` says where it stands.

### 1. The card, in his words (theory first: López de Prado, QuantConnect)

- Write his idea as he said it, word for word, and one sentence on why it should work: who is on the other side.
- Turn it into a setup as data, in the format of `cockpit/tools/condition-reader.js`: side, the windows, the steps
  (checks over the facts of `rule-kit.js`), the entry, the stop and the target. Copy `templates/card.json`.
- `node cockpit/tools/trial.js new <id> <card.json>`. It checks the setup (`R.problems`), refuses a market outside his
  7, and flags in plain words a target under 1R or a stop that is not beyond its level. It prints the card read back
  (`R.say`): read that back to him in plain trading words, never as code. He says yes or changes it. This is the last
  change that costs nothing.

### 2. The bar, written before any result (Davey, Bailey and López de Prado)

`node cockpit/tools/trial.js bar <id> [bar.json]` freezes the bar with its SHA-256 and the time. It is refused once any
step after it has run, and every later step is refused if the card or the bar changed since. The defaults:

- **Enough:** 100 trades or more on 50 or more different days of the Study weeks.
- **Better than chance (Davey's monkey test, White):** the idea beats random entries of the same market, window, side,
  stop and target distance in at least 95 of 100 sets. Its R a trade less the random R is above 0, with t of 2.5 or more
  counted by whole days.
- **Not one lucky stretch (TradeStation, Pardo):** no single month makes more than half of the profit. Positive in most
  years.
- **Holds on unseen days (Pardo):** on the Check weeks, R a trade above 0 with its 90 in 100 range clear of 0, and at
  least half of the Study result.
- **Passes accounts:** under his rules and Kraken's, more accounts pass than fail.
- **Tries:** at most 2 counted changes. Each one is a new version, written before it runs.

### 3. Does the code see what he sees? (Armstrong's judgmental bootstrapping)

- `node cockpit/tools/trial.js examples <id>` deals up to 18 windows of the Study weeks once: 10 clear ones (his "10 more
  trades like it"), 5 near misses and 3 hard ones (a card of one check has no near miss). Never on a day he watched in
  the playground.
- He answers each on the Trials page: the Cockpit chart opens at the example, cut at its moment, so what came next is
  hidden, with Yes and No and his why. Or `node cockpit/tools/trial.js answer <id> <n> yes|no [why]` with his words.
- At every yes the card is confirmed. A no fixes the card's words, never a number: the count is refused, and the change
  is a new version (`version`, below).

### 4. The count (Study weeks only)

- `node cockpit/tools/trial.js count <id>` counts the windows of the Study weeks on his markets (`search.js count`), and
  writes the paths the page shows at each example: what past Study cases did from the same moment beside random moments,
  only of dates before the example's.
- Too few to reach the bar ends the trial as "too rare", with the count. It is no fail of the idea. A market whose history
  starts late says so: its missing years are never counted as no trades.

### 5. The Study backtest, against random entries

- `node cockpit/tools/trial.js study <id>`: the scout (`scout-run.js`) on the Study weeks with its random baseline. It
  finds every trade with the reader Live uses and plays each to its end with the strict player. A run stopped half way
  picks up where it was. Two runs of one trial at once: the second is refused.
- It prints trades, days, win rate, R a trade, random R a trade, their difference with its t, the months, the years, and
  what is counted apart: thin windows (missing minutes or an exchange silence), trades still open at the end (valued at
  their last close), the purged ones, and trades whose target was under 1R.
- It prints the deflated Sharpe and the count of tries beside them (Bailey and López de Prado, Harvey and Liu). They say
  how much luck could explain. They do not decide.
- A miss ends the trial here. A pass goes on, with nothing changed.

### 6. The Check weeks, once (Pardo, the reusable holdout)

- `node cockpit/tools/trial.js check <id>`: the same card, the same code, on the Check weeks. Run once, never tuned
  after. A trade that would run into another part is purged (López de Prado). No trade there says so plainly.

### 7. The accounts (Davey's Monte Carlo)

- `node cockpit/tools/trial.js accounts <id>` plays the Check trades through `trader_book.py` `book()` with his rules
  (`live_guard.py`) and Kraken's three limits, in their order and in 1,000 shuffled orders. It prints the accounts passed
  and failed, the payouts, the days to pass from the 10th to the 90th percentile, and the worst drawdown.
- It prints the proof of his rules: the day stops hit, the trades refused outside his hours, while another was open, past
  5 a day and past 3 a side, and 5 trades drawn by a seed (never by result).

### 8. The exam year, once a card, on his word

- After a pass on the accounts, ask him once: "The idea passed. Open the exam year?" Only on his yes:
  `node cockpit/tools/trial.js exam <id> --his-word`. The exam year is opened once for each card, and its result is final.
- A fail ends that version. Its record stays. A new version is a new trial with a new card, never a tweak:
  `node cockpit/tools/trial.js version <id> <new-id> <card.json> "<why>"`. At most 2. A third is refused.

## The page he gets

The Trials page (`/trials/<id>`) shows, read from the trial's folder:

- The idea as he said it, and the card read back.
- The bar, with its hash and the time it was written.
- The eight steps as one row: not run, passed or failed, with their numbers beside the random entries.
- The examples, each opened on the chart cut at its moment, with Yes and No.
- The trades in date order, never by result. The Check trades only once the Check step ran.
- The accounts: passed, failed, the days to pass.
- **The proof his rules held:** 5 trades drawn on the Cockpit chart (the entry, the stop, the target), and the counts.
- Every try counted, with its number.

Then say what it means: keep, the next version and why, or closed.

## From setups to a system

A setup that passed its accounts joins the system. `node cockpit/tools/trial.js system <id> <id> ...` plays them together
on their Check trades as one book under his rules and Kraken's three, on as many accounts at once as his settings say,
and prints the accounts and payouts.

## What a trial never does

- Never searches variants and keeps the best. One idea, at most 2 counted changes.
- Never reads the Check weeks or the exam year before the step that opens them.
- Never changes the bar after a result.
- Never puts a setup into `cockpit/setups/setups.json` or starts Live without his word. Live starts paused.
- Never mentions fees. Everything is in R.
- Never states a number it did not run.

## After a pass

The setup goes to the Simulator's path as a system candidate. The forming alert warns him about 5 minutes ahead. He takes
or skips each one in one click, with his reason, and his record grows beside the backtest's.
