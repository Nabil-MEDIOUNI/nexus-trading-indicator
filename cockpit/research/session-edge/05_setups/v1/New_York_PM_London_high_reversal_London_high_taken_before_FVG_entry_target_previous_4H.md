# New York PM, London high reversal, London high taken before, FVG entry, target previous 4H

**Candidate, did not hold on the check year.** Session edge program, D137, phases 1 to 5 (written 2026-10-17).

## Rules

1. **Killzone:** New York PM, read against London's range (New York clock, the Cockpit's sessions).
2. **Before the open:** the high taken before the open (its level the new high).
3. **The sweep:** the first side New York PM reaches is the high (a touch counts).
4. **Direction:** sell, against the sweep.
5. **Confirmation:** the first closed 5m internal CHoCH or BOS the trade's way after the touch, inside the killzone.
6. **Entry:** a limit at the near edge of the move's first FVG. No fill in the killzone's first 30 or last 10 minutes. The order is cancelled when the target is reached before the fill or the killzone ends.
7. **Stop:** just past the sweep's extreme (0.01 percent).
8. **Target:** the previous 4H high or low, just before it, at least 1.5R. No time exit, one trade per coin at a time.

## Numbers (R without fees)

| Window | Trades | Win | Average R | Longest losing run |
|---|---|---|---|---|
| Training year 1 (2022-10 to 2023-10) | 45 | 22% | 0.088 | 7 |
| Training year 2 | 86 | 21% | 0.193 | 9 |
| Training year 3 | 92 | 30% | 0.663 | 15 |
| **Check year (2025-10 to 2026-10)** | 70 | 21% | -0.052 | 13 |
| All four years | 293 | 24% | 0.266 | 15 |
| Coin group A (BTC ETH SOL XRP DOGE LTC ADA ALGO) | 179 | 25% | 0.337 | 14 |
| Coin group B | 114 | 24% | 0.153 | 14 |
| Weekdays | 210 | 24% | 0.339 | 17 |
| Weekends | 83 | 24% | 0.080 | 10 |

Phase 1: this scenario reversed 47.0% of 1318 training cases, a random range of the same distance 41.0%.
