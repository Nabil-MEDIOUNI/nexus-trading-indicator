# Idea template: how every idea of the trader is studied

Copy this file to `docs/ideas/<idea>/prompt.md` (`idea-<nn>` for a confirmed idea, `play-<name>` for an experiment, with
"Status: experiment" under its title), fill in section 1 with the trader's words, and run it with:

    /loop Read docs/ideas/<idea>/prompt.md and run it from where docs/ideas/<idea>/progress.md says, until the idea is done.

Everything of the idea lives in that folder: this prompt, rules.md, map.md, ledger.md, progress.md, the rounds and the
report. Nothing at the root, nothing outside the repo.

Every run works under the skill `studying-trade-ideas` (`.agents/skills/studying-trade-ideas/`): load it first in every
session. It holds the research protocol, the reading, the rule for conclusions, the honesty rules and the clean
implementation rules, with their sources. The method was learned on two earlier studies and idea 1. Idea 1's code in
`cockpit/research/ideas/idea-01/` is the base the next idea copies or imports. `CLAUDE.md` and the lessons of `docs/ideas/README.md` hold.

## 1. The idea, in the trader's words

- **The session and its window**: which killzone (Asia, London, New York AM, New York PM), and whether the trade is taken
  before it, inside it or after it. **Every entry fills inside the window the idea names.** The exit may come later.
- **The condition** (what must be true before the window opens), every level the trader names, on every level.
- **The event** (what happens inside the window that makes the moment).
- **The trader's example days**: one that must be an event, one that must be set aside. Checks, never evidence.
- **The targets the trader accepts**: the trader trades 1.5R up to 3R, never under 1.2R. A target is placed on a chart concept
  and takes the R that placement gives, never a pixel exact R.

## 2. The steps, in order

Each step writes its rules into `docs/ideas/idea-<nn>/rules.md` before it runs (a dated section, the clock read, the trader's
words quoted when they decide it), counts its tries, and commits with every suite green. The shared code is
`cockpit/research/ideas/lib/`, the idea's own in `cockpit/research/ideas/idea-<nn>/`. `cockpit/research/ideas/idea-01/` is the
worked example: the event table and its checks (`event/`, `cases.js`, `paths.js`, `continuation.js`), the racer (`search.js`),
the strict player (`play3.py`, `strict.py`), the readings (`fibread.js`, `seqfacts.js`, `htffib.js`), the hand built
categories (`cont13.js`, `book15.js`), the book on the Backtest page (`book_post.py`). Idea 1's report of what worked:
`docs/ideas/idea-01/report-phase8.md`.

1. **The event table.** One line per coin and day: set aside and why, candidate, or event with its moment and side. The checks:
   the trader's example days (unit tests on fixtures and on the real history), the cut test on 1,000 events, a second reading
   of 1,000 days from the words alone in Python on the raw candles. The counts first.
2. **The path to the event, before anything else.** Split the events by how price came to the moment. On idea 1 London's path
   to the touch (straight, a move the other way first, a pullback first) separated noise from edge for every trade type:
   straight days, three quarters of the events, held nothing.
3. **Understanding before any setup.** A case file for every event, then behaviour tables: each fact at the moment (the bias
   top down, every Nexus level, the trader's fib on the 1H and 4H internal leg, the 5m and 15m swing, RSI, volume, gaps, order
   blocks, the sweep's own sequence, the coins together) against what the day did after, by year. A fact that reads the day in
   every year is understanding, not yet a trade: on idea 1 the day could be read while the move was too small to pay.
4. **A few stories built by hand.** From the understanding, a handful of fixed stories, each with its entry, stop and target,
   tested once on the racer. Each is judged in every period apart (the years that never shaped it, the years it came from, the
   last year): it holds only when above 0R in each. Never choose among millions of combinations: on idea 1 nine such rounds
   found only luck against the same facts shuffled across days. Any search must beat its shuffles.
5. **The strict player confirms, the book is kept.** A story that holds is played on the Cockpit's strict player. The stories
   that hold make the book, one trade per coin and day. The best book is the baseline: a change is adopted only when the book
   with it beats the baseline on accounts and R a trade, never backwards.
6. **The honest checks.** The trader's own risk floor (from the locked trades, on idea 1 a risk of 0.1 percent of the price) as
   the slop rule, never a stop a few ticks from the entry. Every fact tested for what it may know: a fact that reads the rest
   of the day is a lookahead and voids its round.
7. **The trader's page, at the end of every round.** The Backtest page shows exactly the current book of every idea
   (`cockpit/research/ideas/lib/post_books.py` gathers each idea's `book_post.py`, one import of the source "autopsy"). The
   trader's locked trades are read against the book every round. The trader's own style, when it does not hold, is shown
   apart under its own name and never called invalid.
8. **The report.** `docs/ideas/idea-<nn>/report.md` (the book, the categories, what was found, what is open), the verdict in
   `docs/ideas/README.md`, the categories in `docs/ideas/families.md`.

## 3. The family

Every idea that ends with a setup joins a family in `docs/ideas/families.md`: the session and window (before, inside, after),
the condition, the event, the side (continuation, reversal), the entry, stop and target concepts. Ideas of the same session
and side are read together once there are two: do they trade on the same days, do they add up on the account.

## 4. The verdict gate

A setup goes to the detector only through this gate, checked in this order. The first check that fails is the verdict, said
with its numbers. A missing piece blocks, it never takes a default. (Taken from the fail closed gates of
tradermonty/claude-trading-skills, 2026-11-06.)

1. **The rules came first.** `rules.md` holds the event, the trade and the grid of step 2 below, dated before the run.
   Missing: blocked.
2. **Enough trades.** At least 100 on the learning years and enough days for the whole day p value. Fewer: not judged yet.
3. **A plateau, not a peak.** The neighbours of the chosen trade, written in `rules.md` before the run: the window's edges 15
   and 30 minutes either way, the stop at 50 to 150 percent of its distance, the targets from 1.5R to 3R. The setup holds only
   when most of that region is above 0R too. One good cell in a grid of bad ones is a peak, and a peak is luck.
4. **Every year.** Above 0R in most learning years, and no one or two years carry the total. The years since 2013 are there:
   read them.
5. **Better than random.** Ahead of the random entry after the same event, raced from its own price.
6. **Not too good.** A win rate over 90 percent, or no losing year at all, stops the gate for a lookahead and data check
   before anything else is read.
7. **The sealed year**, read once at the end on the rules as written.
8. **Shadow, then the forward record.** The gate above earns a place in the detector in shadow only. The setup goes live
   when its forward trades pass the bar of `docs/the-bar.md`: the Wilson 95 percent lower bound of its win rate above 40
   percent at 1.5R, total R above zero, no single coin or week carrying the total.

## 5. What is proven

Every idea keeps `docs/ideas/idea-<nn>/VALIDATION.md`: what was proven, on which years and coins, against which baseline, and
what was not proven. It is short and it is honest. The forward test adds to it: every alert the detector raised is scored as
a winner, a loser, or a miss (an alert not taken that would have reached its target), by setup.
