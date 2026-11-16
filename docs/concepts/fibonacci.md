# The Fibonacci of a clean higher timeframe CHoCH

State: **learning**. The rule of the 1 is open (see the open questions). Nothing here is coded as a rule until the
trader confirms it. A first study on 2026-11-16 used a rule for the 1 the trader then corrected, so its numbers were
dropped. Only what holds whatever the 1 is kept below.

## In the trader's words

- "The fib I used for clean CHoCH of higher time frame, used for internal structure, not swing leg necessarily, it can be
  both at the same time, but what's important used for clean CHoCH of higher time frame."
- "Goes from 1 to 0, trade the retracement back to 0.5, and trade the 0.5 down to -0.236, and the same for the opposite
  direction."
- "Should be working with 1H up to weekly, entry on lower timeframes confirmation, a mix of bias and EMAs and market
  structure and liquidity, and FVG at the same spot as 0.5."
- The fib is the map, not the trade: "you were not supposed to trade with this, you're supposed to learn how to use and
  when and why."

## The tool

The Cockpit's fib (`cockpit/web/draw-tools.js`), five levels: **1, 0.5, 0, -0.236, -0.618**. A level c sits at
`0 + c x (1 - 0)`.

## The rules, as far as written

| # | Rule | Chart reading | Held by | State |
|---|---|---|---|---|
| 1 | Drawn on the leg of a clean internal CHoCH of the 1H, 4H, daily or weekly (the swing leg too when it is clean) | the internal CHoCH of `engine/market.js`, sensitivity 1 | both drawings | written |
| 2 | **The 1** is where the move that broke structure began | open, see question 1 | BTC daily, SUI 1H | **open** |
| 3 | **The 0** is the move's extreme, following the leg until price comes back | the extreme from the 1 on | both drawings | written |
| 4 | Valid until price breaks the 1. Redrawn only when a new leg breaks structure on that timeframe | outside sources agree (Babypips "when Fibonacci fails", Backtrex ICT Fibonacci guides) | not yet an example | written, to confirm |
| 5 | The fib is the map. The entry comes from the lower timeframe (the sweep, the change of character, the come back into the gap) | | the trader's words | written |
| 6 | The two trades: the retracement 0 back to 0.5, the continuation from the 0.5 to -0.236 and -0.618 | | the SUI correction | written |
| 7 | An FVG at the same spot as the 0.5 strengthens it | the FVG of `engine/fvg.js` holding the 0.5 | not yet an example | written, to confirm |

## The examples (the trader's own drawings)

| Example | The fib | The trade | What it shows |
|---|---|---|---|
| BTC daily, CHoCH down closing 2026-10-08 (drawn by the trader on the Cockpit) | 1 at the 2026-10-05 high 86973.6, 0 at the 2026-10-08 low 80328.6 | none drawn | the 1 is the last high before the fall, near the previous week's high (87229 on 2026-10-02 is not the 1) |
| SUI 1H, CHoCH up closing 2024-10-10 22:00 UTC (corrected by the trader on the Reviews page) | 1 at the 2024-10-10 18:00 UTC low 1.7447, 0 at the 23:25 UTC high 1.8483 | entry 1.7963 at the 0.5, stop 1.7424 under the 1, target 1.8718 at -0.236. Filled 05:46 UTC, lowest price after 1.789, target 08:17 UTC: +1.40R | the 1 is the low that swept the earlier lows and launched the move, not the higher low at 20:00 (1.791) inside it |

The SUI example has the trader's correction and no words yet. Its Reviews page id is `mine|1794833409819|187165`
(learned 2026-11-16). Claude drew 51 other examples on 2026-11-16 and removed them itself in the fresh start: the trader
did not delete them.

## Open questions for the trader

1. **Where exactly is the 1?** One reading fits both drawings (the dry run of 2026-11-16): the 1 is the day's low (SUI,
   1.7447 the low of 2024-10-10) or the week's high (BTC, 86973.6 the high of that week) the breaking move started from.
   Is it that? On SUI it is the sweep low that launched the move (18:00), not a later higher low (20:00).
   On BTC it is the 2026-10-05 high, not the higher 2026-10-02 high (the previous week's high). What makes 2026-10-05 the
   start of the fall and 2024-10-10 18:00 the start of the rise? (Tested and wrong for one of the two: the last pivot
   before the break, the extreme since the pivot the CHoCH broke, the extreme since the last lower timeframe break.)
2. When the 0.5 is reached, what tells him the map still holds (a lower timeframe CHoCH, an FVG at the 0.5, the bias)?
3. Is the -0.236 the target every time, or the -0.618 when the higher timeframe points there?

## What is known about the levels

From the first study, true whatever the rule of the 1: price comes back to the 0.5 of most 1H and 4H legs, so reaching
it is normal and what price does there is the question. Daily and weekly legs need days to reach -0.236, so for day
trades they are the story and the draw. Read every win rate with its chance: a nearer entry wins more by geometry.
