# New York AM, London high reversal, London high taken before, 0.5 entry, target previous day

**Accepted**: held on the check year. Session edge program, D137, phases 1 to 5 (written 2026-10-17).

## Rules

1. **Killzone:** New York AM, read against London's range (New York clock, the Cockpit's sessions).
2. **Before the open:** the high taken before the open (its level the new high).
3. **The sweep:** the first side New York AM reaches is the high (a touch counts).
4. **Direction:** sell, against the sweep.
5. **Confirmation:** the first closed 5m internal CHoCH or BOS the trade's way after the touch, inside the killzone.
6. **Entry:** a limit just past the 0.5 of the leg. No fill in the killzone's first 30 or last 10 minutes. The order is cancelled when the target is reached before the fill or the killzone ends.
7. **Stop:** just past the sweep's extreme (0.01 percent).
8. **Target:** the previous day's high or low, just before it, at least 1.5R. No time exit, one trade per coin at a time.

## Numbers (R without fees)

| Window | Trades | Win | Average R | Longest losing run |
|---|---|---|---|---|
| Training year 1 (2022-10 to 2023-10) | 105 | 13% | 0.687 | 24 |
| Training year 2 | 140 | 6% | 0.045 | 28 |
| Training year 3 | 162 | 11% | 0.050 | 19 |
| **Check year (2025-10 to 2026-10)** | 156 | 11% | 0.163 | 34 |
| All four years | 563 | 10% | 0.199 | 34 |
| Coin group A (BTC ETH SOL XRP DOGE LTC ADA ALGO) | 337 | 10% | 0.121 | 28 |
| Coin group B | 226 | 11% | 0.315 | 24 |
| Weekdays | 434 | 11% | 0.326 | 36 |
| Weekends | 129 | 7% | -0.229 | 52 |

Phase 1: this scenario reversed 42.5% of 2225 training cases, a random range of the same distance 35.9%.
