# How a trader reads the market

The principles every idea is studied with. They do not change from idea to idea: an idea is one way to apply them.
Never write an idea's details here. The order of a reading is in `reading-events.md`.

## Contents

1. The picture first, top down
2. Each timeframe has one job
3. Structure: continuation, reversal and retracement of what
4. Liquidity and levels
5. Premium, discount, gaps and the fib
6. The tools in their roles, and the engine that draws them
7. The trade tells a story: entry, stop, target
8. A real trade, not a fake
9. The losers say the rules are wrong
10. Questions to ask of every rule

## 1. The picture first, top down

- A trader never reads one candle. The picture is drawn on the higher timeframes first (the week, the day), then the 4H
  and the 1H, and only then the 15m and the 5m for the entry. Read the whole range of each timeframe: the weeks on the
  daily, the days on the 4H.
- The higher timeframe has more control. Its bias decides the direction, the lower timeframe only times the entry. A
  lower timeframe signal against the higher timeframe is a warning or a retracement, not a trend.
- The window (the killzone and the time before and after it) says when the market acts. The picture says why.

## 2. Each timeframe has one job

- **The higher timeframe says who is in control and where price is going:** its trend, its liquidity, its gaps, its
  fib. It gives the story and the far targets.
- **The middle timeframe says where to trade:** the place price must reach first (a higher timeframe FVG, a level, a
  liquidity level, the 0.5 of the higher timeframe leg), in the discount half for a long and the premium half for a
  short. No place reached, no trade.
- **The lower timeframe says when:** inside that place only, a sweep and then a shift of its structure. Away from a
  place the lower timeframe is noise.
- **A sweep is not a reversal by itself.** If the session expands hard and holds its structure, look for the
  continuation. If it sweeps a key level, lands in a higher timeframe place and fails to follow through, be open to the
  reversal. Price half way to a higher timeframe target does not turn back for a session low.
- **So every event is read by where it lands:** which higher timeframe place holds the sweep's extreme, and whether the
  higher timeframe trend backs the trade. These become categories, each judged alone.

## 3. Structure: continuation, reversal and retracement of what

- Swing structure (the larger legs) and internal structure (the legs inside it). A break of structure continues a leg,
  a change of character turns it. A swing change of character weighs more than an internal one.
- A change of character on a higher timeframe often starts a retracement before a new leg: the retracement is a trade
  of its own.
- Every read names its leg. "A continuation" or "a reversal" means nothing until it says of what: the session's move,
  the day's leg, the 4H leg. The same candle can continue the 15m leg and retrace the daily one.

## 4. Liquidity and levels

- Stops rest above highs and below lows: the previous day's, the previous 4H's, the sessions', equal highs and equal
  lows. Untaken levels are the draw on liquidity, where price is pulled.
- A level is used the moment a 1m wick reaches it and is dead for good, on every timeframe. A zone is used on its first
  touch. A level touched before a window opened is dead for that window. Used levels are never targets. Only
  `cockpit/engine/level-ledger.js` decides.
- A sweep takes the stops of one side. What price does after it (continues, reverses, retraces) is the market's
  decision, and reading that decision is the study (`reading-events.md`).

## 5. Premium, discount, gaps and the fib

- **The fib is the map, not the entry.** It is drawn on the leg of a clean higher timeframe CHoCH, most of all the
  internal structure's, the swing's when it is clean too (both can hold at once). At any lower timeframe moment, read
  the live fib of each higher timeframe: the latest leg that broke structure, valid until its 1 breaks, redrawn only when
  a new leg breaks structure. The lower timeframe gives the entry.
- **The halves:** a trader buys in the discount half and sells in the premium half, with the bias. The 0.5 is where a
  retracement aims: trade the retracement to it, or the continuation after it.
- **Where the 1 and the 0 sit** is learned from the trader's reviewed trades (`docs/concepts/`), never guessed. The
  levels he uses on it (the entry, the targets beyond the 0) come from the same place.
- **Fair value gaps** are where a move left in a hurry. Price often comes back to them, and the come back is the entry.
  A gap is read with the leg it belongs to, never alone.

## 6. The tools in their roles, and the engine that draws them

| Step | Timeframes | What it answers | The engine |
|---|---|---|---|
| The bias | weekly, daily, 4H (veto), 1H | the swing and internal structure, the last break, the EMA side as confirmation | `cockpit/engine/market.js` |
| The draw on liquidity | daily, 4H, 1H | the untaken levels each side: the day, the previous day, the previous 4H, the sessions, the liquidity indicator | `killzone-setups.js`, `liquidity-swings.js`, `level-ledger.js` |
| The place | 4H, 1H, 15m | the gaps and the fib's halves and 0.5 | `fvg.js`, `concepts.js` |
| The window | the clock | before, in or after London, NY AM, NY PM | `killzone-setups.js` |
| The event and the reaction | 15m, 5m, 1m | how price came (displacement or grind), the sweep, acceptance or rejection | `market.js`, the 1m history, `entry-state.js` |
| The entry | 5m or 15m | the internal CHoCH, the come back into the gap, the stop beyond the level that proves the read wrong, the target at the next real level | `position-play.js`, `drawn.js`, `cockpit/server/lab_result.py` `play_strict` |

Two readings of the same thing are one confluence, not two. RSI, order blocks, supply and demand zones and S/R
channels are never used. Volume is read only where the trader's reviewed trades use it.

## 7. The trade tells a story: entry, stop, target

- **The entry** is at a reason: a level, a gap, a confirmed reaction, inside the idea's window.
- **The stop** is where the read is no longer valid: beyond the level that, if broken, proves the story wrong. If the
  read is right, price should almost never go there. A stop at a random distance or at the nearest wick is not a stop.
- **The target** is a real level the story points to (the draw on liquidity, the 0.5, the other side of the range), at
  1R or more. The trade runs to its stop or its target.
- Entry, stop and target tell one story together, written in chart words.

## 8. A real trade, not a fake

- A real trader watches a trade form, then enters, then waits for it to close. The trade shows forming minutes before
  the order: no trade forms and enters in the same minute.
- Every trade is played on real candles by the platform's strict rules. No trade exists only because a number looked
  good.
- Every reliable trade is taken when the setup is there. Many trades are welcome only when they are reliable.

## 9. The losers say the rules are wrong

- The market is unpredictable sometimes, not most of the time. A rule followed exactly that loses most of the time is
  not unlucky: something in it is wrong. Never accept a low win rate as the market's nature before the losers are
  explained.
- Read the losers as stories, in groups and one by one, against the picture: was the bias with the trade, was the entry
  in discount or premium, was the stop where the story breaks, did the target sit past a level that turned the price,
  was it a continuation, a reversal or a retracement, and of what. Each answer is a lesson, tested by the protocol
  (`teacher-trades-and-checklist.md`, the loss classes).

## 10. Questions to ask of every rule

- What does the higher timeframe say, and does the trade go with it?
- Of what leg is this a continuation, a reversal or a retracement?
- Where is the liquidity, which is untaken, which pulls the price?
- Is the entry in discount or premium of the leg that matters?
- Where is the story wrong (the stop), and where does it end (the target)?
- Would a trader see this trade form and take it?
