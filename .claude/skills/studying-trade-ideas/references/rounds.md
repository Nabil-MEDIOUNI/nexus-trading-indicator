# Rounds: progress, not circles

How a round is run, chosen and judged, so every round moves the book toward the aim, finds its own bugs before the
trader does, and pivots before it circles. Read before choosing every round, and whenever two rounds in a row gave
nothing.

## Contents

1. How one round is run
2. Progress has three forms
3. Before a round: the memory, the reason, the pre-mortem
4. After a round: suspect the result
5. Find your own bugs before the trader does
6. The kinds of rounds that move toward an edge
7. The questions that end every round
8. When stuck: change the problem, never repeat it
9. Decide, do not ask
10. Sources

## 1. How one round is run

1. Read the ledger (`ledger.md`) and the map (`map.md`, every possibility and its state).
2. Read the clock (Berlin), write the round's rules in `rules.md` as a dated section **before** the run: what started
   it, what is tested, the exact numbers, what counts as holding, what gets adopted. Commit.
3. Build the code with a test that fails without it (a fact's timing, a stop, a target, a moment). Parse before saving.
4. Name the cheapest read that can answer the round (`speed.md`). Long jobs go through the pool, detached, with their
   log in a file. The run starts only after `git log` shows the rule's commit.
5. Read the result against the bar written before. Record the ledger entry, the register row in `rules.md`, the map's
   row states, the progress line. Commit.
6. Post the current book of every idea to the Backtest page (`cockpit/research/ideas/lib/post_books.py --post`), and
   read the trader's reviewed trades against the book: what it takes, misses and why.
7. Tell the trader in plain words what was found, with the numbers (`conclusions-and-reports.md`), then go on.

## 2. Progress has three forms

A round makes progress when it does one of these, and only these:

- **It moves the book** toward the aim, judged by the written bar. A change joins the book only when it moves it toward
  the criteria. The best book never goes backwards.
- **It fixes a bug or a wrong definition** that was making earlier numbers false. The next round stands on truth.
- **It closes a question** with a written lesson that changes what the next round tries.

A round that does none of these is a circle. Two circles in a row: change the problem (section 8), never the
parameters.

## 3. Before a round: the memory, the reason, the pre-mortem

- **Read the memory first** (Reflexion: a short note of what failed and why, read before the next attempt). A lever
  already closed is never offered as new.
- **Name the trading reason** of the round in chart words (`trading-principles.md`). A rule with no reason is data
  mining and is not run.
- **The pre-mortem.** Assume the result will turn out false, and write the three most likely reasons before the run: a
  fact measured after the order, a price the market had already left, a definition that is not the trader's, an account
  rule inside the scout, a check read on markets the rule was built on, too few trades to see the effect. Put a check
  for each into the script. It prints the check's result first and stops if it fails.

## 4. After a round: suspect the result

- A model checking its own reasoning repeats it. Every check rests on something outside the reasoning: a rerun, the
  stored results reproduced, a random baseline, the markets left out, the shuffled count, a fresh reviewer.
- **The better the result, the harder the audit.** A surprisingly good number is a bug until the code that made it was
  read line by line (`honesty-and-debugging.md`).
- **Consider the opposite.** Argue the other case and look for its evidence: fewer trades, one period, a few markets, a
  selection made earlier, the bodyguard instead of the setup.
- **Compare like with like.** Compare inside the same timing, the same markets, the same periods.
- **Slow down when rounds are fast.** Verdicts minutes after their rules mean the checks did not run. One verdict per
  round, with its interval, and a fresh reviewer when a reading first looks like it holds.

## 5. Find your own bugs before the trader does

Read your explanation as the trader would:

- Does every number come from the platform's own code (the strict player, `trader_book.py`)?
- Is every fact known at the order? Find the line that computes it and its last candle.
- Is the entry a price the market offered at that minute, or a level it had already left?
- Is the definition the trader's? Check it against his own trades first.
- Does the code do what the written rule says, word for word?
- Is a step chained to run whatever the verdict before it? Run each step only after its verdict is read.
- Would the trader, reading this paragraph, ask "why"? Answer it before he does.

## 6. The kinds of rounds that move toward an edge

Usually in this order:

1. **Discover every event:** what each one did after (reversal, continuation, chop, in shares), where the losers come
   from. Understanding before setups.
2. **The teacher trades and the checklist:** recall on the trader's trades, then the lookalikes
   (`teacher-trades-and-checklist.md`).
3. **Variants, not one setup:** a few stories on one event, each with its reason, read by category.
4. **Grow what holds:** take the variant that holds and try it on every entry the trader uses and every real level as
   the target. A variant grows when every entry is above 0R in every period, confirmed on the strict player.
5. **Split the event by its path:** straight, a fake move first, a pullback first. A path where everything sits at 0R
   is noise.
6. **Each concept in its role on a variant that holds:** one question a trader would ask ("is the sweep into a daily
   gap?", "is the week's draw on the other side?"), against the twin, in every period apart. What lifts it joins the
   story. What does not is closed with its numbers.
7. **Check each skip on its own:** a skip that removes winners costs trades and accounts. Drop it and compare.

**Learn from the best before building.** Before the first round, and whenever a round opens a new subject (a stop, a
filter, a window, the account rules), research what the best sources know: published studies with numbers first, then
respected practitioners of that exact setup, then honest backtests of it, the failed ones too. One research agent, a
short report. Each usable rule becomes a map row with its source, stated so it can be coded, and tested, never trusted.

## 7. The questions that end every round

Before the next round is chosen, answer these in the ledger, one line each:

1. What is the book's weakest number now (a period, a category, the worst day, the forming share), and what causes it?
2. Which open row of the map goes at that cause most directly? If none does, the map is missing a row: add it.
3. Is the next round a path the ledger already closed, under another name? Then it is not run. Ask the same question
   from another side (another role for the concept, another timeframe, another moment), never the same test with new
   numbers.

The book is judged in three words the trader uses. **Profitability:** the R a year the account can really take.
**Consistency:** every period and every category above 0R, the share of accounts passed from any start day, the worst
day. **Scalability:** it holds on the markets left out and when a fifth of the trades are missed. A change is progress
only when one of the three rises and none falls.

## 8. When stuck: change the problem, never repeat it

When the ledger shows the same kind of try failing again (Polya, How to Solve It):

- **Solve a related problem first.** Instead of "a better filter", ask what the market does at this event, then build
  the trade from that.
- **Work backwards from the goal.** Which losers would have to go, and what do they share?
- **Take a special case.** Read ten losers and ten winners as stories on the chart before counting anything.
- **Generalise.** Does the effect hold on the markets left out? If only on the building markets, it is selection.
- **Change the lens.** The trade's construction (entry, stop, target) instead of its filters, the timeframe of the
  read, the leg it continues or reverses, the losers' way of losing.
- **Question the benchmark.** A benchmark chosen on the same data is a rigged race.
- **Question the rule itself.** A rule followed exactly that loses most of the time is wrong in its story, its stop or
  its target. Read why before adding anything to it.
- **Read every feature at once, not one a round.** When single facts keep failing, read every tool of `SKILL.md` on
  every timeframe in one round, discovery on one span, confirmation on the others, the tries counted and the shuffled
  count printed. If nothing holds, the chart state at the order carries no lasting edge for this trade: change the
  trade's construction.
- **A condition can flip with the regime.** A fact that wins in a range can lose in a trend. Read each lead by period.
  Using it needs a regime read known at the order, written before its run.

## 9. Decide, do not ask

Research questions are decided by the study, with the reason written: the benchmark, the next lever, how to read a
result, a fix within the trader's rules. Only a change to his own rules goes to him, and the rounds keep running while
the answer comes (`trader-facts.md`). His corrections, in his words, each become a round.

## 10. Sources

- Reflexion, Shinn et al. 2023: <https://arxiv.org/abs/2303.11366>
- Large language models cannot self-correct reasoning yet, Huang et al. 2023: <https://arxiv.org/abs/2310.01798>
- The pre-mortem, Klein 2007: <https://hbr.org/2007/09/performing-a-project-premortem>
- Consider the opposite, Lord, Lepper and Preston 1984, Journal of Personality and Social Psychology 47(6)
- Polya, How to Solve It: <https://en.wikipedia.org/wiki/How_to_Solve_It>
- Anthropic, Effective harnesses for long-running agents: <https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents>
- Anthropic, Building effective agents: <https://www.anthropic.com/engineering/building-effective-agents>
