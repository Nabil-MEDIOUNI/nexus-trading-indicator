# Bugs found and fixed during the edge program (D142)

Kept at the trader's request. Each entry: what was wrong, how it was found, the test that failed before the fix, where the fix is.
The decision log in `docs/cockpit.md` 0.3 holds the reasons; the ones before the program (D140) are listed there.

## 2026-10-17, stage 0 (the master dataset)

- **The candle time lost up to a minute.** The table stored the time as a 32 bit float; a millisecond time has more digits than
  32 bits hold. Found by the cut test (`tests/features.test.js`), which could not find the row it had just written. Fixed:
  the time is stored as whole minutes since 2017-01-01 (exact in 32 bits) and converted back on read (`engine/features.js`,
  `build.js read`).
- **S/R channels and Liquidity Swings read stale.** A cache per block of 10 or 14 candles reused the channels of the block's
  first candle, so a row could read channels up to nine candles old. Found by the cut test (the cut row differed from the full
  row). Fixed: computed at each candle exactly, the last answers kept for the lower timeframes reading the same candle.

## Before the program, found by the audit of the Found trades (D140, 2026-10-17)

- The features of the first confirmation given to the trade on the other timeframe (`engine/session-edge2.js`).
- A session box split by a gap of hours on a thin coin (`engine/killzone-setups.js`).
- The previous session's behaviour missing from the position rebuilt for Found (`engine/session-edge2.js`).
