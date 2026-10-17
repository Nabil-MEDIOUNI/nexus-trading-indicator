# New York PM, AM high reversal, AM high taken before, Daily and 4H against, CHoCH close entry, target 3R

**Candidate, did not hold on the check year.** Session edge program, D137, phases 1 to 5 (written 2026-10-17).

## Rules

1. **Killzone:** New York PM, read against New York AM's range (New York clock, the Cockpit's sessions).
2. **Before the open:** the high taken before the open (its level the new high).
3. **The sweep:** the first side New York PM reaches is the high (a touch counts).
4. **Direction:** sell, against the sweep.
5. **Filter:** Daily and 4H swing against the trade, known when the order is set.
6. **Confirmation:** the first closed 5m internal CHoCH or BOS the trade's way after the touch, inside the killzone.
7. **Entry:** at the close of the confirming 5m candle. No fill in the killzone's first 30 or last 10 minutes. The order is cancelled when the target is reached before the fill or the killzone ends.
8. **Stop:** just past the sweep's extreme (0.01 percent).
9. **Target:** 3R. No time exit, one trade per coin at a time.

## Numbers (R without fees)

| Window | Trades | Win | Average R | Longest losing run |
|---|---|---|---|---|
| Training year 1 (2022-10 to 2023-10) | 133 | 32% | 0.263 | 16 |
| Training year 2 | 220 | 21% | -0.145 | 23 |
| Training year 3 | 210 | 33% | 0.333 | 16 |
| **Check year (2025-10 to 2026-10)** | 156 | 24% | -0.026 | 18 |
| All four years | 719 | 27% | 0.096 | 23 |
| Coin group A (BTC ETH SOL XRP DOGE LTC ADA ALGO) | 464 | 27% | 0.095 | 20 |
| Coin group B | 255 | 27% | 0.098 | 15 |
| Weekdays | 496 | 24% | -0.024 | 40 |
| Weekends | 223 | 34% | 0.363 | 16 |

Phase 1: this scenario reversed 43.2% of 2602 training cases, a random range of the same distance 37.2%.
