# The liquidity turn (the trader, 2026-10-31)

The concept the trader traded on five BTC 15m shorts from 19 to 30 October 2026, all won at 1.5R. The trader looked only at
the bias and the killzones: no RSI, no volume, no supply and demand zones, no S/R.

## The concept, in the trader's words

1. An earlier session's high (for a sell, a low for a buy) is taken: the Asia high for London, the London and the Asia high for
   New York AM. It can be taken before the window opens (19 and 30 Oct, the Asia high taken before London) or inside it (23,
   26 and 28 Oct).
2. The first 15m change of character against the take (a 5m one can do it too). It can come inside the window (19, 23 and
   30 Oct) or after the window closed (26 and 28 Oct, after London closed and before New York AM).
3. Wait for price to come back, enter. Stop beyond what was swept (the London high on 28 Oct). Target 1.5R.
4. The bias sets the side, and it can be mixed: it is not the Cockpit's "Daily, 4H and 1H swing, 3 of 3". On 19 and 23 Oct
   the Cockpit's swing bias read up while the trader sold.

The trader's own account of each trade:

| Trade | What happened |
|---|---|
| Mon 19 Oct | The Asia high was swept before London opened. The 15m CHoCH came inside the London killzone. Waited for price to come back, entered. |
| Fri 23 Oct | New York AM swept both the London and the Asia high, then a CHoCH. Waited for price to come back, entered. Stop above the swept levels, 1.5R. |
| Mon 26 Oct | The Asia high was swept inside the London killzone. No CHoCH inside London, it came after London closed. Entered, 1.5R. |
| Wed 28 Oct | London swept the Asia high inside the killzone. The 15m CHoCH only came after London closed. Stop at the London high, 1.5R. |
| Fri 30 Oct | The Asia high was swept before London. The 15m CHoCH came inside London. 1.5R. |

## The trader's answers (2026-10-31)

- The take may be any time after the level's session ended, however early, until the window closes.
- The take is the level's first touch only. Once taken, the level is spent.
- A second CHoCH after the first trade lost: tested both ways (one trade per take, or a second trade).
- How long the entry waits for the come back: tested both ways (until the next window, or until the 1.5R target price is
  reached first), with the setups that never came back counted beside the trades.

## The simulation of 2026-10-31

`sim-2026-10-31.js`, on the Cockpit's own engine (`engine/market.js`: the internal structure of sensitivity 1 for the CHoCH, the
swing structure of pivot 10 for the bias, the sessions on the New York clock). It read BTC from 19 to 30 October
(`sim-2026-10-31-btc.json`).

- It found all five trades by itself, with the same take, the same 15m CHoCH and the stop within 0.1 percent. The trader's
  entry is the retest of the level the CHoCH broke (82702 against 82789, 81508 against 81542, 80243 against 80256, 81333
  against 81330, 78334 against 78401).
- The same shape fired 12 more times in those 12 days (4 won, 8 lost). All 17: 9 won, 8 lost, +5.5R. The shape alone is not
  the edge: the trader's choice among them is.
- The Cockpit's swing bias did not separate them: with the trade 3 of 3, 5 signals, 2 won. 0 or 1 of 3, 10 signals, 6 won.
  The trader's bias is another reading, which the research must find (see FULL_RUN_PROMPT.md, section 5).

This is a simulation on 12 days that the trader picked, never evidence. The family is judged by the research's bar like every
other.
