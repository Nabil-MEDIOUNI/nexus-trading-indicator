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
