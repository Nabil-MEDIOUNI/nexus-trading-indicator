# Level to level, the trade universe and an honest pace

How every idea's trades are built, counted and judged. Read before any round on entries, stops or targets, before
counting trades, and before any verdict. Each idea writes its own words into its own `rules.md`.

## Contents

1. The trade is built level to level
2. The universe and the measurable goals it gives
3. The pace is what the idea really gives
4. The mistakes this file guards against

## 1. The trade is built level to level

- **The entry** comes from a real level: price reacts there, it is not a point in the middle of nowhere.
- **The stop** sits beyond a valid level, so only a move that breaks that level takes the trade out.
- **The target** is the next real level the trade's way, at 1R or more: the level decides the number. A fixed multiple
  is a baseline to beat, never the answer.
- **No level, no trade.** A setup with no real level for the stop, or none in front at 1R or more, is not taken. That is
  a filter, and it is counted as one.

### What "real" and "valid" mean is measured, never assumed

Each measure is known before the order (a level touched in the same minute is not known):

| Measure | What it reads |
|---|---|
| Kind and timeframe | the level kinds of `SKILL.md` (swings, the day, previous day, previous 4H and session levels, the liquidity indicator's levels, gaps, the fib's levels), on the timeframes the trader reads |
| Confluence | how many kinds and timeframes sit at one price, within a small band |
| Held before | how many times price came to it and turned without a close through |
| Untouched liquidity | a high or low no wick has reached since it formed |
| Age | how long since it formed |

**Check the definition against the trader's own trades first.** A definition is the study's guess at his words until it
finds his entries, stops and targets. Measure what share of his levels it finds. If it misses most of them, it is not his
rule, and a result built on it is reported as a test of the guess.

**Learn how each level kind behaves before using it.** For every kind and timeframe, on every event over the years: how
often price reaching it turns, and how far, against a random price at the same distance. A kind that does not turn the
price more than chance is not a real target or stop level, whatever it is called.

## 2. The universe and the measurable goals it gives

Before any rule is tuned, the study counts how many trades the idea can possibly take, and narrows that number step by
step with the idea's own words.

### How to narrow it down

1. **Start from every slot.** The days in each period times the markets (or the sessions, the windows, whatever unit
   the idea trades in). This is the ceiling.
2. **Turn each condition in the trader's words into one counted step,** in his order, and count how many slots each one
   removes. Every step has a reason from the words, never from the results.
3. **Write each step with its count, by period and market,** in `rules.md` before any trade is played. A step that
   removes most slots is the idea's real shape: say it plainly.
4. **Check each step on a few days by hand** against the chart (a slot kept, a slot removed), so the count is the words
   and not a bug.
5. **Keep the funnel in every round's report.** A round that changes a rule shows which step moved and by how much.

| Step | Count | Reason |
|---|---|---|
| Slots | periods' days times markets | the ceiling |
| Each condition of the idea, in order | what is left after it | the trader's words |
| Events | what is left after the event's own conditions | the moments the idea can trade at all |
| Setups formed | events where the trigger formed | the idea's trigger |
| Setups with real levels | section 1's filter | level to level |
| Trades taken | after the bodyguard and the day stop | the account |
| Won and lost, by period | | the win rate |

### The goals the funnel gives

Before any tuning, the study writes the idea's realistic goals and measures every round against them:

- **Possible trades a year:** the events a year, and the trades taken a year. A goal above the events is impossible, say
  so.
- **The win rate and R a trade** the trades must hold for the account to pass, from the pass and fail lines.
- **R a day** = trades a day times R a trade. **Days to pass** about the pass line in R divided by R a day, beside the
  measured median from any start day and the fail share.
- **How long a trade stays open:** the median and the longest, against 36 hours, and the closes within 5 and 15 minutes.
- **The share of the universe turned into taken trades,** with the reason for every group skipped.
- **The minutes from forming to the entry,** measured for every trade.

### See the room, and keep going while the gap is large

- **The ceiling:** what a perfect read of the market's decision would give on the funnel's events (every event traded
  the way the market went, at the idea's stop and target). It is never reached, it shows the room.
- **The gap:** the book's numbers against the ceiling and the goals. A large gap with untried reads is a reason to go on.
- Say each round where the book stands between the random baseline and the ceiling.

### Rules of the funnel

- Trades a year come from the funnel, never from forcing trades. A looser step widens it only if the trades it adds hold
  their R in every period and on the markets left out.
- A step that is the study's reading of the words, not the words themselves, is said as such and checked against the
  trader's own trades.
- Read the idea's map before calling a step new.

## 3. The pace is what the idea really gives

- **Measured.** Each idea has the pace its real, tested trades give. Few trades a week is a fact about an idea, not a
  flaw to fix. A wider target, a looser rule, extra trades or longer holds added only to pass faster are forced trades.
- **Faster comes from more families.** Passing faster comes from several real families on one account, each adding its
  own reliable trades (`the-stop-judge.md`, the families together), never from stretching one.
- **A real target only.** A target moved further to gain R, or one that keeps a trade open longer than the idea's trades
  close, is not the trader's trade.
- **More accounts passed and fewer failed** stays the aim. A change that passes faster but fails more is reported as a
  trade off, never adopted on its own.

## 4. The mistakes this file guards against

- Fixing one R multiple because it won one table.
- Treating every level alike, or a level definition never checked against the trader's own trades.
- Judging a book by R a trade alone, without its funnel and its honest pace.
- Tuning rules before the funnel says how many trades the idea can take at all.
- Blaming the market for a failed lever before the research itself was checked for bugs and wrong definitions.
