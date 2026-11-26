# Reading an event the trader's way

The trader reads a window as one story across every timeframe, never one candle. This file says how an event and the
context before it are read, so that code and the eye read it the same way. Experts see configurations, not pieces, and
the configuration has an order (de Groot, Chase and Simon on chunking).

## Contents

- The order
- The context before the trigger, as facts known at the trigger
- How it is done
- The market's decision at the event: read it, never mine it

## The order

Every reading walks from far to near and stops at the moment. Nothing after the moment is seen until "what happened",
which is written separately and clearly marked.

1. **The week before the day.** Weekly and daily swing and internal structure, the daily EMA side, the previous week's
   high and low and whether they were taken, the daily range against its 20 day median. The last five days in one
   phrase: trend, range, or a reversal in progress.
2. **The day before.** Its direction, its high and low (alive or taken), where it closed in its range, the 4H swings and
   the last 4H break, the 4H gaps still open, the 4H liquidity still live, the live 4H fib.
3. **The window before.** The session before the window: direction, range against the 20 day median, where it closed,
   the 1H structure and the last 1H break, the 1H gaps and liquidity, the live 1H fib.
4. **The window until the moment.** Where it opened against the previous range, the path to the moment (straight, a
   retrace first, a fake move the other way), the minutes in, how many other markets did the same by then, BTC's
   structure.
5. **The event itself.** The depth and the duration of the push, the first 5m close against the level, the 15m and 5m
   structure.
6. **The trigger.** The candle that made it, its close, the line it broke, the minutes since the event, the 15m beside
   it, the EMAs at the close, the gap the entry sits in or near, where it sits on each higher timeframe fib.
7. **The map.** Every level the chart draws within 4R of the entry, each with its kind, its distance in R and whether
   it is alive. The stop candidate and the next level beyond it. The target candidates in order of distance.
8. **What happened.** The path after, in R: the worst against, the best for, the first level reached, the time to each
   target candidate, whether each named level was reached by the window's close or the day's end, and where the move
   ended.
9. **The story in words.** Five to eight sentences, one ordered story from the week to the fill. No judgement inside
   it. The judgement is a separate line: the trade as the trader would take it, or no trade and why.

## The context before the trigger, as facts known at the trigger

An event alone is usually a coin flip between reversal and continuation. A trade is taken only when the story around
it is right. Every fact is measured relative to the trade's side (with, against, or none) on candles closed before the
moment.

| Layer | What it reads | How to measure it |
|---|---|---|
| The tide (weekly, daily) | trending or ranging. A sweep in a range tends to reverse, in a trend to continue | daily and 4H swing and internal structure, the week's story, the daily range against its median |
| The wave (4H, 1H) | the higher timeframe holds a veto, not one vote among many (Elder's triple screen). Every higher timeframe reversal starts as a lower timeframe break | the last 4H and 1H break and its side, the live fib's half |
| The draw on liquidity | where price is likely going next: the untaken previous 4H, day and session highs and lows, equal highs and lows, open gaps | the nearest live level on each side in R, which side is closer, whether the target is that draw |
| The window | where the session opened against the previous range, the path to the event, the time left | the open's place in the range, the path, minutes in, minutes left |
| The other markets | the whole market pushing one way or one coin alone, BTC's structure, two correlated coins diverging at the sweep | the markets on the same side by the event, BTC's swing, BTC against ETH at the sweep |
| The trigger itself | displacement: a strong move the other way and a break of structure, the gap it leaves | how far the trigger closes past its line, its body against its range, the gap it leaves, the minutes from the event |

These are definitions to test, never rules to trust. A fact read on every year at once is a lead, never a result.

## How it is done

- **Code measures, the eye looks.** Every number comes from candles closed before the moment, through the engine's
  ports (`cockpit/engine/entry-state.js`, `cockpit/engine/drawn.js`), never
  from an image. Language models count bars and read exact prices poorly from pictures and lean on the trend they see
  (`outside-research.md`, section 3).
- **The eye reads the chart, not a digest of it.** The reader looks at the Cockpit's replay chart on the idea's desk,
  with the levels, swings and gaps code has marked, in the order above. It never judges structure from a JSON summary.
- **Calibrate on a sample.** The code reads every event. The eye reads a seeded sample, writes its story, and is
  compared with the code's story field by field. A field the eye needed that the code lacked is added, and the sample
  is read again. The sample calibrates the code, it is not counted.
- **The trader's own trades are read first,** with the same order. The reading must give his entry on nearly all of
  them before any count, else the reading is wrong, not the trader.
- A reading that spans an exchange silence is unknown. A level touched before the window opened is dead for the window.
- When the trader names a candidate (a break of structure, a bias, a level, a gap, the fib), it is read as a named
  field from the first case file on, so it can be counted later without a new pass.

## The market's decision at the event: read it, never mine it

The trader wants to know what makes the market continue after touching the level, or sweep and reverse, or sweep both
sides. A study that generates hundreds of rule variants and keeps the best score is data mining. The study reads the
market's decision instead.

1. **Name every outcome the market can choose at the event**, each with a written rule from what happened after: it
   continues (accepts beyond the level: closes and holds there), it sweeps and reverses (back inside), it sweeps both
   ways, it stalls. Count each outcome's share by period. This is the map of what the market does, before any trade.
2. **Explain the choice with the trader's story.** Each candidate cause is written first with its reason in trading
   words, then measured as the share of each outcome when it is present and absent:
   - the draw on liquidity: which untaken levels pull the price, and how far each is,
   - where the price sits on the higher timeframe fib (premium or discount), and the higher timeframe's direction,
   - how price came to the level: displacement or a slow grind, a straight run or a fake move first,
   - the reaction at the level: acceptance (closes beyond that hold) or rejection (a wick, a close back inside). The
     reaction is known only after the touch, so the trade waits for it,
   - the other markets and BTC at the same time, the session's clock.
   Sources a trader would read: auction market theory (Dalton, "Mind over Markets": acceptance, rejection, failed
   auctions), Wyckoff (springs, upthrusts and their tests), Al Brooks (breakouts against failed breakouts), the ICT
   concepts the trader uses (draw on liquidity, the Judas swing, power of three).
3. **Build the trade from the read, not from a fixed recipe.** Each outcome the read can name has its own trade: the
   entry once the reaction confirms the read, the stop beyond the level that proves the read wrong, the target the level
   the read says price is drawn to. A read that cannot name the outcome is no trade.
4. **Few hypotheses, each with a reason, measured once.** Every condition carries its trading reason in `rules.md`
   before it is counted. The number of hypotheses stays small and is counted, so a result can be believed.
5. **Compare against the days the read said "no trade".** Every reading prints the outcome shares and the trades they
   lead to against the idea's goals, and against what the market did on the days it skipped.
