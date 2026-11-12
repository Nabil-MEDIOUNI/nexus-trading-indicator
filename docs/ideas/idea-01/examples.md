# Idea 1: the trader's example trades

The 27 positions the trader drew and locked on the Reviews page on 2026-11-07, on the London events of 17 October to
7 November 2026 (the full trades with their prices are in `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/examples.json`).
They were drawn at the 5m change of character, the outcome not known (the trader, 2026-11-08): they check the event and the trade's anatomy, they are never evidence. The
reading of section 3 of `docs/ideas/idea-01/prompt.md` is applied to them in step 0, and what it says goes below the table.

| Coin | Entry (Berlin) | Side | Planned R | Result |
|---|---|---|---|---|
| XRP | Sat 17 Oct 2026 08:40 | short | 2.03 | +2.03R, target after 328 min |
| SOL | Sat 17 Oct 2026 10:25 | short | 1.15 | +1.15R, target after 97 min |
| ETH | Sat 17 Oct 2026 10:45 | short | 1.43 | -1.00R, stop after 66 min |
| BTC | Sat 17 Oct 2026 10:45 | short | 1.50 | +1.50R, target after 171 min |
| LINK | Sun 18 Oct 2026 11:00 | long | 1.50 | +1.50R, target after 4 min |
| ETH | Mon 19 Oct 2026 09:55 | short | 1.12 | -1.00R, stop after 101 min |
| LINK | Mon 19 Oct 2026 09:55 | short | 1.25 | +1.25R, target after 101 min |
| XRP | Mon 19 Oct 2026 10:00 | short | 1.50 | +1.50R, target after 131 min |
| BTC | Mon 26 Oct 2026 10:05 | short | 1.50 | -1.00R, stop after 12 min |
| DOGE | Tue 27 Oct 2026 08:10 | long | 1.50 | +1.50R, target after 14 min |
| LINK | Tue 27 Oct 2026 09:35 | short | 1.11 | +1.11R, target after 57 min |
| LINK | Wed 28 Oct 2026 10:10 | short | 1.25 | +1.25R, target after 174 min |
| ALGO | Thu 29 Oct 2026 09:20 | long | 1.50 | +1.50R, target after 16 min |
| JTO | Thu 29 Oct 2026 09:25 | long | 1.50 | +1.50R, target after 30 min |
| ETH | Fri 30 Oct 2026 07:50 | short | 1.08 | +1.08R, target after 53 min |
| JTO | Fri 30 Oct 2026 08:00 | short | 1.50 | +1.50R, target after 35 min |
| ETH | Sun 01 Nov 2026 10:20 | short | 1.24 | +1.24R, target after 7 min |
| BTC | Mon 02 Nov 2026 09:00 | long | 1.50 | +1.50R, target after 40 min |
| ALGO | Thu 05 Nov 2026 08:55 | long | 1.50 | +1.50R, target after 32 min |
| ATOM | Thu 05 Nov 2026 09:00 | short | 1.04 | +1.04R, target after 398 min |
| SOL | Thu 05 Nov 2026 09:45 | short | 1.34 | +1.34R, target after 205 min |
| XRP | Thu 05 Nov 2026 09:50 | short | 1.74 | +1.74R, target after 17 min |
| ATOM | Fri 06 Nov 2026 08:20 | long | 1.13 | +1.13R, target after 442 min |
| JTO | Fri 06 Nov 2026 09:00 | long | 1.32 | not triggered |
| XRP | Sat 07 Nov 2026 10:00 | short | 1.50 | +1.50R, target after 40 min |
| ETH | Sat 07 Nov 2026 10:10 | short | 1.32 | +1.32R, target after 75 min |
| BTC | Sat 07 Nov 2026 10:20 | short | 1.50 | +1.50R, target after 68 min |

## What the reading says (step 0)

Run 2026-11-07 with `node cockpit/research/ideas/idea-01/examples.js` (rules.md 2026-11-07 17:50 and 17:53). The engine's
first 5m change of character against the sweep, closed after the touch and inside London, against the trader's entry: on
that candle's close or within the next 2 candles, the price within 0.15R of the line the change of character broke
(try 1 read it against the candle's close: 15 of 27). The stop against the sweep extreme between the touch and the entry,
beyond it by at most 0.6R.

**Entry and inside London: 25 of 27 (pass is 25). Stop beyond the extreme: 25 of 27.**

| Coin | Day | Event | First 5m CHoCH closed | Entry | Candles after | Entry off the line in R | Entry off the close in R | The close past its line in R | Stop beyond in R | Inside London | Pass |
|---|---|---|---|---|---|---|---|---|---|---|---|
| XRP | 2026-10-17 | Asia high at 08:14 | 08:35 | 08:40 | 1 | 0 | 0.16 | 0.16 | 0.1 | yes | yes |
| SOL | 2026-10-17 | Asia high at 09:31 | 10:25 | 10:25 | 0 | 0 | 0.07 | 0.07 | 0.04 | yes | yes |
| ETH | 2026-10-17 | Asia high at 08:14 | 10:40 | 10:45 | 1 | 0.01 | 0.08 | 0.09 | 0.04 | yes | yes |
| BTC | 2026-10-17 | Asia high at 09:30 | 10:45 | 10:45 | 0 | 0 | 0.16 | 0.17 | 0.04 | yes | yes |
| LINK | 2026-10-18 | Asia low at 10:37 | 11:00 | 11:00 | 0 | 0.01 | 0.21 | 0.2 | 0.04 | yes | yes |
| ETH | 2026-10-19 | Asia high at 09:34 | 09:55 | 09:55 | 0 | 0 | 0.09 | 0.09 | 0.02 | yes | yes |
| LINK | 2026-10-19 | Asia high at 09:34 | 09:55 | 09:55 | 0 | 0 | 0.13 | 0.14 | 0.05 | yes | yes |
| XRP | 2026-10-19 | Asia high at 09:16 | 09:55 | 10:00 | 1 | 0 | 0.11 | 0.11 | 0.01 | yes | yes |
| BTC | 2026-10-26 | Asia high at 09:41 | none inside London | 10:05 |  |  |  |  |  |  | no |
| DOGE | 2026-10-27 | Asia low at 07:50 | 08:10 | 08:10 | 0 | 0.03 | 0.06 | 0.03 | 0.08 | yes | yes |
| LINK | 2026-10-27 | Asia high at 08:50 | 09:30 | 09:35 | 1 | 0.07 | 0.15 | 0.22 | 0.02 | yes | yes |
| LINK | 2026-10-28 | Asia high at 09:27 | none inside London | 10:10 |  |  |  |  |  |  | no |
| ALGO | 2026-10-29 | Asia low at 08:17 | 09:15 | 09:20 | 1 | 0 | 0.72 | 0.73 | 0.06 | yes | yes |
| JTO | 2026-10-29 | Asia low at 07:48 | 09:15 | 09:25 | 2 | 0.02 | 0.38 | 0.4 | 0.07 | yes | yes |
| ETH | 2026-10-30 | Asia high at 07:30 | 07:50 | 07:50 | 0 | 0 | 0.05 | 0.05 | 0.03 | yes | yes |
| JTO | 2026-10-30 | Asia high at 07:30 | 08:00 | 08:00 | 0 | 0 | 0.12 | 0.12 | 0.03 | yes | yes |
| ETH | 2026-11-01 | Asia high at 09:33 | 10:20 | 10:20 | 0 | 0.01 | 0.13 | 0.14 | 0.02 | yes | yes |
| BTC | 2026-11-02 | Asia low at 08:18 | 08:55 | 09:00 | 1 | 0 | 0.1 | 0.1 | 0.01 | yes | yes |
| ALGO | 2026-11-05 | Asia low at 08:30 | 08:50 | 08:55 | 1 | 0.01 | 0.22 | 0.21 | 0.58 | yes | yes |
| ATOM | 2026-11-05 | Asia high at 08:05 | 09:00 | 09:00 | 0 | 0 | 0.05 | 0.05 | 0.02 | yes | yes |
| SOL | 2026-11-05 | Asia high at 09:35 | 09:45 | 09:45 | 0 | 0 | 0.12 | 0.12 | 0.03 | yes | yes |
| XRP | 2026-11-05 | Asia high at 09:09 | 09:50 | 09:50 | 0 | 0.01 | 0.41 | 0.4 | 0.02 | yes | yes |
| ATOM | 2026-11-06 | Asia low at 08:04 | 08:20 | 08:20 | 0 | 0 | 0.12 | 0.12 | 0.02 | yes | yes |
| JTO | 2026-11-06 | Asia low at 08:33 | 09:00 | 09:00 | 0 | 0 | 0.24 | 0.25 | 0.02 | yes | yes |
| XRP | 2026-11-07 | Asia high at 09:21 | 10:00 | 10:00 | 0 | 0.01 | 0.26 | 0.25 | 0.03 | yes | yes |
| ETH | 2026-11-07 | Asia high at 09:57 | 10:10 | 10:10 | 0 | 0 | 0.12 | 0.12 | 0.04 | yes | yes |
| BTC | 2026-11-07 | Asia high at 08:54 | 10:20 | 10:20 | 0 | 0 | 0.07 | 0.07 | 0.02 | yes | yes |

Observation, not a result: the examples cover three weeks only. The trader's entry price is the line the
change of character broke, not the breaking candle's close. Where the candle closed well past its line, a fill at the
line needs price to come back to it, which is a limit order and may never fill (JTO 6 November never filled). This is
the first question for the trader in progress.md.
