# The trader's trades as the teacher, the checklist as the rule

The method of every idea, in the trader's words: "come up with the rules to follow and then come up with the trades that
follow these rules, and then you backtest to find more trades that happen to follow these rules, and if they reach a
great percentage, then that's a great rule to follow."

## Contents

1. The teacher trades
2. Families, variants and categories
3. The checklist
4. The loop
5. The selection: a score or a meta label
6. The loss classes
7. The journal
8. The bar

## 1. The teacher trades

- **The trader's reviewed trades are the teachers.** The concepts they hold are in `docs/concepts/`
  (`learning-from-reviews.md`), and the checklist is written from the confirmed concepts' rules.
- **His new trades** on the Reviews page (source "mine") join as teachers the moment they appear. They show how he
  picks.
- **Claude draws teacher trades only** for a confirmed concept that needs more examples, from his words, on the idea's
  replay chart, read top down at the moment before any later candle is looked at, each with its checklist answers line by
  line. The trader corrects them. A trade drawn after the outcome is known is never a teacher.
- Teacher trades **teach** the checklist. They never **prove** it: a checklist is proven only on the days and markets no
  teacher trade was drawn on, on years it was not built on.

## 2. Families, variants and categories

- **A family** is the setups of one window and event. Its **variants** (categories) differ by the story (continuation,
  reversal, retracement and of what), the entry timeframe (5m, 15m), the stop, the target and the entry. Each variant is
  named in chart words with its trading reason before the run, from a fixed list, so every trade gets exactly one.
- **Study every path equally.** Never drop a path because another scored better alone: a dropped path can hold the
  trader's own winning trades.
- **One trade per event.** A touch tells one story. Which one is decided by what forms first and by the context, so the
  variants of one family talk to each other through a decider, never run as separate setups on the same move.

## 3. The checklist

One written checklist a family, each line a yes or no from the tools of `SKILL.md`, read on closed candles only:

1. **The story (weekly, daily, 4H):** the swing trend and where it is heading, the draw on liquidity, the live fib of
   the higher timeframe leg (premium or discount, the 0.5), whether this is a retracement of that leg or its
   continuation.
2. **The place (1H, 15m):** price at a level the story names (a session level, the day, previous day or previous 4H
   level, a liquidity indicator level, a higher timeframe FVG, the 0.5 of the higher timeframe leg).
3. **The window:** before, in or after London, NY AM or NY PM, as the idea names it.
4. **The sweep:** liquidity taken, and no close beyond the swept level before the turn (no reclaim, else a false sweep).
5. **The turn (15m, 5m):** the internal change of character the story's way, the EMAs as confirmation only.
6. **The entry:** the come back into the FVG the turn left or the 0.5 of the turning leg, a limit with a fill window.
7. **The stop:** beyond the swept extreme or the swing whose break proves the story wrong.
8. **The target:** the next untouched level the story points to, at 1R or more. Under 1R, no trade.

Each line has one frozen definition with numbers, taken from the confirmed concepts. Another version of a line is a new
try, counted.

## 4. The loop

1. **Recall:** the checklist must find the teacher trades (the same market, day and side, an entry within the setup's
   minutes). A teacher trade it misses names the line that is wrong.
2. **Precision:** on the same days and markets, every other trade the checklist fires is read. The ones that lost are
   the lookalikes: each gets its loss class (below) and the line that should have ruled it out.
3. **One change a round,** written before the run, counted as a try, scored on winners and losers together. A filter
   that removes losers usually removes winners too.
4. **Backtest** the checklist on every day and every market of the learning years, then on the years it never saw.

## 5. The selection: a score or a meta label

The checklist fires on every candidate (the primary signal, high recall). A second step decides which to take from
what was known at the order: the formal version of the trader's eye (Lopez de Prado's meta labeling).

- The inputs are written first, each known at the order minute, from the tools of `SKILL.md`.
- The selector is simple and readable: a score of the lines that separate winners from lookalikes, a short decision
  tree, or a logistic regression. What it learned is said in chart words.
- It learns walk forward and on some markets, and is judged on years and markets it never saw. Fitted on the years it is
  judged on, it overfits.
- The bodyguard takes the trade with the best score of the day first, and its rules (more after a win, none after the
  day's loss) do the rest. The selection is judged on the accounts and the days to pass, never on the win rate alone.

## 6. The loss classes

Every loser is put in one class by code, then read on the chart:

| Class | What code sees | What to fix |
|---|---|---|
| Bias | the higher timeframe leg broke against the trade within the hold | the story line |
| Entry | the limit filled and price ran through the gap without a reaction | the entry line |
| Stop | stopped, then the target traded within the setup's time without a new extreme | the stop line |
| Target | reached 1R, never the target, came back to the stop | the target line |
| Timing | the entry came at the edge of the window | the window |
| False sweep | price closed beyond the swept level and kept going | the sweep line |

Beside the classes, read how each loser moved: never in profit, in profit and gave it back (how far), stopped then the
target, gapped through the stop. And for the winners, how near the stop each came. "It's okay if we lose trades, but
it's not okay to keep repeating the same mistakes" (the trader).

## 7. The journal

- **Tag every trade,** winners and losers, none skipped: its category, the lines present, and for a loser its class.
- **Read by category, never only in total:** trades, win rate and R for each, by period. A total hides one variant at 60
  percent beside another at 30. A category under about 50 trades is noise.
- **Read losers as a group:** put them into groups by what they share before the order (the context, the path, the
  trigger, the levels, the timing, the other markets) and by how they lost. A group is a lesson when it holds far more of
  the losers than of the winners in every period. Its cause, in chart words, becomes one change for the loop.
- **A cause counts only when it repeats on markets it was not seen on.** A rule read off a small set of losers lifts
  those same trades and nothing else.
- **Keep the variants that win, drop the ones that lose.** Every dropped group is named with its reason, and the book
  still aims close to the universe. The win rate rises by removing named losing setups, never by a nearer target.
- **Journal the side that has the edge first.** When one side has a steady result and the other does not, read the
  steady side by category before spending rounds on the other.
- **Months swing by chance.** Before hunting what marks the good months, check that good months follow good months.
- **Process apart from outcome:** a trade that followed the rules and lost is a good trade. A rule whose trades lose a
  lot is a wrong rule.

## 8. The bar

The aim table of `SKILL.md`. In the loop it means:

- **The family test:** all variants of a family together against the random entry after the same event, whole days
  resampled, before any variant is chosen (`research-protocol.md`, section 6).
- **The book:** R a trade above 0 on the years the checklist was not built on, the lower bound of the whole day
  bootstrap above 0.
- **The accounts:** `trader_book.py` passing far more than failing, in 2 to 3 weeks, against accounts from random
  entries.
- **The pass math first:** +10R in 10 to 15 days. A family that cannot give the trades a day for it is joined with
  others.
- The win rate is read with its target, never a bar alone. Never under 1R.
