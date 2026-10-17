# My trading profile

Written 2026-10-17 from the trader's five reviewed trades in the Review (all graded A+, all London, all won 1.5R) and the
setup scripts the trader wrote with Claude (D119, D134). Times are Berlin. This file guides the session edge program (D137).

| Trade | Side | Setup | Sweep | Confirmation | Entry | Stop | Target |
|---|---|---|---|---|---|---|---|
| SOL 4 Oct | Sell | London Asia Sweep, 5m CHoCH 0.5 | Asia high touched to the tick at 09:25, 5m closed back under | 5m internal CHoCH down on the next candle, 1m internal down | Just past the 0.5 of the leg, inside the 15m S/R zone | Just past the sweep's high | 1.5R |
| SOL 5 Oct | Sell | same, PD level stop | Asia high taken at 08:53, swept again 09:09, closed back under | 5m CHoCH two candles after the sweep, 1m turning down | Just past the 0.5 | Past the untaken previous day's high, the last 1H swing high | 1.5R, before the demand zone |
| JTO 10 Oct | Sell | same, PD level stop | Asia high wicked at 08:18, closed back below | 5m CHoCH two candles after the touch, 1m already down | Just past the 0.5 | Past the untaken PDH, the last 1H LH | 1.5R, inside the 15m FVG |
| BTC 6 Oct | Buy | London Asia Sweep, 5m CHoCH, PD level stop, 1.5R entry | Asia low touched at 08:06, the leg dipped into the 1H S/R zone and closed back | 5m CHoCH up eight candles after the touch | Where the stop and the target pay 1.5R | Past the untaken PDL | The first realistic level, the London high |
| BTC 30 Sep | Buy | same, late CHoCH | Asia low taken at 08:14, low made inside the 1H S/R zone | 5m CHoCH up at 09:15, past eight candles | Where 1.5R meets the line, filled 10:14 | Past the untaken PDL | The Asia high |

## The pattern in plain rules

1. **The level:** today's Asia high or low, untaken between Asia's end and London's open (per side, D136). Only the first side
   London reaches counts. If the other side is taken before the fill, the trade is off.
2. **The sweep:** London touches or trades through the level, and a 5m candle closes back inside. A touch to the tick counts.
3. **The confirmation:** a closed 5m internal change of character against the sweep. Two of the five came on the next candle or
   two candles later (the 0.5 entry, within six candles). Late ones (eight candles or more) need the sweep to reach into a 1H S/R
   zone and close back out, with the Daily and 1H swing the trade's way.
4. **The bias:** the Daily, 4H and 1H swing are mostly the trade's way, but not always. SOL 5 Oct sold with the Daily, 4H and Weekly
   up: the trader trades the sweep, and the higher timeframes decide the stop, not the direction. The 1m internal turning with the
   5m change of character is part of the PD level stop variant.
5. **The entry:** a limit just past the 0.5 of the leg from the sweep's extreme to the change of character (a few pips, 0.01
   percent), or, when the stop sits at the previous day's level, where the stop and the first realistic target pay 1.5R.
6. **The stop:** just past the sweep's extreme, or past the untaken previous day's high or low when it is the last 1H swing point
   on that side and within 1.5 percent.
7. **The target:** 1.5R, before the next demand or supply zone. No moving, no time exit.
8. **Timing:** every step inside London. No fill in the first 30 minutes (the fake move) or in the last 10.
9. **What the trader notes but does not require:** the entry inside a 15m S/R zone or FVG, the target before a zone, the weekend
   still an assumption.

## What the research takes from this

- The reversal after the first sweep of the reference range is the trader's core scenario. Phase 1 measures how often it happens
  in each killzone and each before state, against random levels.
- The confirmation timing (next candle, within six, late) and the 1m turn are phase 2 filters.
- The previous day's level behind the sweep is a phase 3 level.
- The 0.5 entry is E2, and the fixed 1.5R target is one of the six targets, so the trader's own way is always one of the rows
  compared.
- The finder must catch all five. `cockpit/tests/killzone-setups.test.js` proves it for the London finder. Phase 5 reports which
  of the five each new setup catches.

## The trades taken from the Found list (read 2026-10-17, stage 2 of the edge program)

Beside the five reviewed trades the list holds fifteen the trader took from the Found list and has not reviewed yet (each
waits for Go): fourteen London Asia Sweep, 5m CHoCH 0.5 positions found by the London finder of D134 to D136 (SOL twice as a buy
and twice as a sell, DOT a buy and a sell, XRP, BNB twice, DOGE, LINK, ETH twice, ADA, JTO), and one SOL sell taken on
2026-10-17 at 16:55 Berlin that reached its target (+1.5R). They are the trader's choices among the system's findings, not
yet the trader's words: what they share is the London reversal at the Asia high or low with the 0.5 entry. Once reviewed, their
reasoning joins the rules above. The finder catches all of them by construction (they came from it); the five reviewed trades
are caught by `tests/killzone-setups.test.js`.

## What the edge program takes from this

- The trader's own setup is a **London reversal** at Asia's level with a quick 5m change of character and the 0.5 entry. No
  setup of the second round that held was a London reversal (the London ones that held are breaks of the Asia low). Track A and
  track B must test the London reversal with the trader's own conditions (the quick CHoCH, the 1m turn, the previous day's level
  behind the stop, the 1H S/R zone the late variant asks) before anything else.
- The stops the trader uses are on levels (the previous day's high or low when it is the last 1H swing point, the sweep's
  extreme otherwise); the targets are 1.5R before the next zone. Both are in the definitions.
