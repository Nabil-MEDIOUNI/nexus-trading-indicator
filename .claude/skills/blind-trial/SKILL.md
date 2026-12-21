---
name: blind-trial
description: Puts one trading idea of the trader on trial, judged on days it never saw. Use it when he brings an idea in his own words ("I have an idea", "test this setup", "does this hold"), and whenever an idea must be checked over years of history and shown as Kraken prop accounts. One idea, frozen before any result, run once with Live's own code, against random entries, on Study weeks, then Check weeks, then the exam year, with the proof that his account rules held. Every step is one command of cockpit/tools/trial.js, and he follows it on the Trials page.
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

## Before anything

1. Read `docs/lab-facts.md` (until it is there, `docs/research/`). An idea already tried the same way is never tried
   again. Say which past result it is closest to.
2. His rules for the accounts come from his settings (`guard` in `cockpit/data/settings.json`: one trade at a time, a day
   stop at -1R, 5 trades a day, 3 a side, entries 08:00 to 22:00 Berlin). When his settings hold none, give them in the
   bar (`templates/bar.json`). The risk and Kraken's three limits come from his settings and never change. His card rules:
   one order a trade, the stop beyond the level, the target at least 1R at a level.
3. Only his 7 markets, the ones with no gaps: BTC, ETH, SOL, XRP, DOGE, ADA and LTC. The runner refuses any other.
4. The trial's folder is `%LOCALAPPDATA%/nexus-trading-indicator/trials/<id>/`. Nothing of a trial goes into git.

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

- `node cockpit/tools/trial.js examples <id>` deals up to 8 windows of the Study weeks once: 3 clear ones, 3 near misses
  and 2 hard ones (a card of one check has no near miss).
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
