---
name: studying-trade-ideas
description: Learns the trader's concepts from his reviewed trades on the Nexus Cockpit, turns a trade idea told in his own words into a researched idea, and studies it in looped rounds until it finds families of setups that pass accounts or proves there are none. Use it when the trader says he reviewed trades or asks to read the Reviews page, when he describes a new idea ("I have an idea", "what if we trade", "study this setup"), on every /loop of an idea, and whenever the work is a backtest, an event count, a rules file, a baseline, a book, an account result, a verdict or a conclusion drawn from candles or trades, even when he only says "keep going", "find the edge", "what does the data say" or "why did it lose". It reads the market like a trader (top down, structure, liquidity, the Nexus features, FVGs and the higher timeframe fib), never by data mining.
---

# Studying the trader's ideas

The trader teaches his methods through his own trades and tells his ideas in his own words. The study turns them into
families of setups that pass accounts, or into the honest answer that they do not. The danger is a study that fools
itself: a backtest searched long enough reaches any number. So the method is strict where a study can fool itself and
free where a trader's judgement is needed.

This skill holds the method and the aim, never the results of one idea. An idea's rules, numbers and lessons live in its
own folder, `docs/ideas/<idea>/`. A concept's rules and examples live in `docs/concepts/`.

## Three ways in

| The trader | Do |
|---|---|
| Reviewed trades on the Reviews page (port 1111), or asks to read them | `references/learning-from-reviews.md`: read each trade, his why (the trade's conversation, his first message) and the chart at the moment, into `docs/concepts/` (states learning, confirmed, coded, studied, the template `assets/concept-file.md`). Nothing is coded before he confirms a concept. |
| Describes a new idea in his words | `references/idea-intake.md`: built only from confirmed concepts. Name it, create its folder, desk and files, count every possible trade, read what the market did there, give the `/loop` line. He writes nothing. |
| Runs the `/loop` line, or says "keep going" | One round by the checklist below, from where the idea's `progress.md` says. |

## The aim

Families of setups by window, each with variants. **The scout** finds every trade. **The bodyguard**
(`cockpit/server/trader_book.py`) gives the best trade of the day first. The bar:

| Criterion | The bar |
|---|---|
| **Accounts** | Pass far more than fail, in 2 to 3 weeks, against accounts from random entries in the same windows. Rules: 1 percent risk a trade, the day stops at -1 percent of its starting balance (a win never ends it), -6 percent fails, +10 percent passes |
| **R a trade** | Above 0 on the years the rules were not built on, the whole day bootstrap's lower bound above 0. The family tested as one hypothesis |
| **The random twin** | A random entry after the same event, printed beside every number. A label, never a gate |
| **The exam** | The last 12 months, sealed at intake and read once at the end |
| **Win rate** | Follows the target and is read with it, never a fixed bar. Raised by learning from the losers |
| **R of a trade** | The levels decide it: the stop beyond a valid level, the target a real level the story points to. Never under 1R, never one fixed R. Stop or target only |
| **Trades** | Every reliable trade of the family's universe, never forced |
| **Forming** | The trade shows forming (the level, the plan, the alert) minutes before the entry |
| **Hold** | Hours, 36 hours at most |
| **Markets** | The 73 markets of `cockpit/engine/markets.js` only |

Do the pass math first: +10R in 10 to 15 trading days. Everything is in R. Fees are never mentioned, modeled or
suggested. Never stop because one number was not hit: find what makes the book pass accounts with real trades.

## The tools

Only these, in research, rules and readings (`references/trading-principles.md` gives each its timeframe and role):

- **The Nexus features:** swing and internal structure, CHoCH and BOS, the swings of the 1H, 4H, daily and weekly. The
  EMAs, as confirmation only. The killzones and the windows before, in and after London, NY AM and NY PM. The levels: the
  day, the previous day, the previous 4H, the sessions.
- **The liquidity indicator:** the higher timeframe liquidity, where price should not come back (the stop) or is drawn
  to (the target).
- **Fair value gaps:** the come back entry and the place price returns to.
- **The higher timeframe fib:** the map, not the entry. Valid until its 1 breaks, redrawn when a new leg breaks
  structure. Where the 1 sits is learned from the trader's trades (`docs/concepts/`), never guessed.

**Never used:** RSI, order blocks, supply and demand zones, S/R channels. **Volume** is on the chart again, read only where
the trader's reviewed trades use it, learned like any concept.

## Every round, this checklist

Copy it into the round's notes and tick it. A failed check is fixed and run again before anything is recorded.

- [ ] **Read:** `references/research-traps.md` once a session, `references/trader-facts.md`, then the idea's
      `progress.md`, `map.md`, the last `ledger.md` entries and the latest `rules.md` section. A lever the map closed is
      never offered as new.
- [ ] **Choose** the round from `progress.md`, with its trading reason in chart words. No reason, no round.
- [ ] **Pre-mortem:** the three likeliest ways this round could fool itself, each with a check in the script
      (`references/rounds.md`).
- [ ] **Current data:** every market reaches the last full day before the round, or the report names the gap.
- [ ] **Rule first:** write it in `rules.md` with the clock read, commit it, then the script, then the run.
- [ ] **Run honestly:** every fact known at the order, the platform's own player, the accounts through
      `trader_book.py`, the sealed year untouched (`references/research-protocol.md`).
- [ ] **Journal:** every trade by category, every loser in its loss class, read against the teacher trades
      (`references/teacher-trades-and-checklist.md`).
- [ ] **Suspect the result:** the better it is, the harder the audit. Consider the opposite, compare like with like.
- [ ] **Record:** the ledger entry, the map row, the register in `rules.md`, `progress.md` with the next step and what to
      do with each outcome. Post the book to the Backtest page. Commit.
- [ ] **Keep the loop running:** schedule the next wake before the turn ends.

## The scout and the bodyguard: never mix them

- **The scout** detects and measures. It keeps every detection of every category on every coin. Win rate, R a trade, the
  funnel, the losers' study and the Backtest page read the scout's detections, whole. No account rule ever filters what
  the scout records.
- **The bodyguard** is the account. It reads the scout's detections and picks what the trader really takes under the
  account's rules. The accounts (passed, failed, days to pass, worst day) are played only through
  `cockpit/server/trader_book.py`, the code Live uses.
- Information flows one way. A report says for each number which side it comes from.

## Keeping the study running without the trader

The trader is often away. A turn that ends with nothing running and no wake scheduled stops the study.

- **Give the loop line at intake**, ready to paste (Claude cannot start it itself):
  `/loop Read docs/ideas/<idea>/prompt.md and run it from where docs/ideas/<idea>/progress.md says, until the idea is done.`
- **In a loop**, schedule the next wake before the turn ends: a short one while a check can move, a long fallback while a
  detached run works (its finish wakes the study). Stop only when the stop judge allows the end
  (`references/the-stop-judge.md`) or every open check waits on the trader.
- **The handoff carries the loop.** `progress.md` always names the exact next step, what runs, where its log is, and what
  to do with each outcome. A wake that reads it needs nothing else.
- The loop that carries a study to its end is the global skill `until-done`: load it beside this one. Its deciding test
  is the book against the aim above, its ledger the idea's `ledger.md`, its handoff `progress.md`.

## The advisor and the usage limit

When the session has an advisor (`/advisor`), each call reads the whole conversation at the stronger model's rates and
counts toward the trader's plan limit. So it is called only where a wrong turn costs many rounds:

- **At intake**, once, after the universe count and the first read, before the first rules are committed: is this the
  right event, the right categories, the right first round?
- **When stuck:** two rounds in a row with no progress, before choosing the pivot.
- **When a result looks too good** (a big jump, a win rate far above the rest), before it joins the book.
- **Before the end:** before writing that the book meets the criteria, or that the idea does not hold.

Never for a routine round, reading files, writing scripts, waiting on a run or a wake that finds nothing new. At most one
call a round. Its advice is written in the ledger with the decision it changed.

Keep the loop light too:

- A wake that finds its run still going says so in one line and schedules the next wake: no reading, no agents.
- While a detached run works, the fallback wake is long (20 to 30 minutes). Its finish wakes the study anyway.
- Fresh reviewer agents only where this file or the stop judge asks for them, never one a round.
- Read the files a step needs, by the table below, not every reference every wake.

## Where everything is

At the start of every session: the project's `CLAUDE.md`, `docs/trading-rules.md`, `docs/concepts/README.md`, then the
idea's `progress.md` and the latest section of its `rules.md`. Then the reference the step needs:

| When | Read |
|---|---|
| Every round, and before writing any question to the trader | `references/trader-facts.md` |
| The trader reviewed trades | `references/learning-from-reviews.md`, the template `assets/concept-file.md` |
| A new idea arrives | `references/idea-intake.md`, the templates in `assets/idea-files/` |
| Before the first round, and when stuck | `references/research-traps.md` |
| Reading a chart, building a rule, judging a loser | `references/trading-principles.md` |
| Reading an event and its context, top down | `references/reading-events.md` |
| The teacher trades, the checklist, the categories, the loss classes | `references/teacher-trades-and-checklist.md` |
| Entries, stops and targets, the universe count, the pace | `references/levels-universe-and-pace.md` |
| Before any count, run or rule | `references/research-protocol.md` |
| Running and choosing a round, getting unstuck | `references/rounds.md` |
| The levers and the catalogue of possibilities | `references/edge-search.md` |
| A surprise, a failure, a result that looks too good | `references/honesty-and-debugging.md` |
| Writing a finding, a verdict, a report or a reply with results | `references/conclusions-and-reports.md` |
| Before a study may stop | `references/the-stop-judge.md` |
| Files, data, scripts, finishing a step | `references/clean-implementation.md`, `references/speed.md` |
| The data every idea reads | `references/market-data.md` |
| Modelling orders and fills | `references/trading-styles.md` |
| An indicator the Cockpit lacks, an idea from a video or a course | `references/new-indicators-and-strategies.md` |
| The outside sources behind the method | `references/outside-research.md` |

## One word for each thing

- **A concept**: one method of the trader, in `docs/concepts/<concept>.md`, with its state.
- **The universe**: every possible trade of an idea, counted on the 73 markets and the days with the idea's conditions.
- **An event**: the moment the idea's words name. **The read**: what the market decided there and why.
- **A family**: the setups of one window and event. **A variant** or **category**: one named setup of a family.
- **The book**: the trades the study stands behind. **The scout**: every detection, measured whole. **The bodyguard**:
  the account, `trader_book.py`.
- **A try**: one rule run once, counted. **A round**: one rule, one run, one record. **R**: the trade's risk.
