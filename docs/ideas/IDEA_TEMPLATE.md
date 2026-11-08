# Idea template: how every idea of the trader is studied

Copy this file to `IDEA_<nn>_PROMPT.md` at the root, fill in section 1 with the trader's words, and run it with:

    /loop Read IDEA_<nn>_PROMPT.md and run it from where docs/ideas/idea-<nn>/progress.md says, until the idea is done.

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
`cockpit/research/ideas/lib/`, the idea's own in `cockpit/research/ideas/idea-<nn>/`. `cockpit/research/ideas/idea-01/` is the worked example (the event table and its checks in `event/`, `cases.js`, `paths.js`, `play3.py`, `strict.py`, `scoreboard.js`, `post3.py`).

1. **The event table.** One line per coin and day: set aside and why, candidate, or event with its moment and side. The checks:
   the trader's two example days (unit tests on fixtures and on the real history), the cut test on 1,000 events, a second
   reading of 1,000 days from the words alone in Python on the raw candles. The counts first. The learning years and a sealed
   last year.
2. **A case file for every event.** At the moment, everything the chart shows (the bias top down, every Nexus level kind near
   with its distance and state, FVGs, S/R channels, supply and demand zones, liquidity, RSI, volume, the move into the moment).
   After it, what happened (the side that paid, the pullback and the level it stopped at, the move's end and the level it
   stopped at). Its hindsight trade, a description only.
3. **The funnel.** Groups of alike cases from broad to narrow, each kept only with enough cases on enough days and paths that
   agree in every year. Each branch's trade built only from what its cases share: the side, the entry where its pullbacks end,
   the stop beyond the level that held 8 of 10 pullbacks, the target at the level 6 of 10 moves reached, 1.2R to 3R, the entry
   inside the window.
4. **The branch trades on the Cockpit's strict player** (both records), against a random entry after the moment raced from
   its own price, by year and coin group, on the trader's account. The losers say why each removed branch failed.
5. **The sealed year**, read once on the branch trades that hold, unchanged.
6. **The trader's page:** the trades that hold to the Backtest page in one import (an import replaces its source), the funnel
   in `docs/ideas/idea-<nn>/funnel.md`, the verdict in `docs/ideas/README.md`, the idea in `docs/ideas/families.md`.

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
