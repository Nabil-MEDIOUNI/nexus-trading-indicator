# Changelog

Kept at the trader's request from the edge program (D142) on. The decision log in `docs/cockpit.md` section 0.3 holds the reasons;
this file lists what changed, newest first. Plain English, Berlin time.

## Unreleased, branch `edge-program`

### 2026-10-18

- Live detection: the validated setups run on the live candles every five minutes; Found has a Live view with Forming, Entry and Running rows, and the page says a new forming or entry out loud with a toast and a sound. (D143, plan 10.9)
- Price alerts on the chart and on every page (the bell in the top bar): set at the price under a right click or by a typed price, named, listed, edited, deleted, drawn as a price line, fired by the live price with a toast, a notification and a sound. Add to Review from a right click on a drawn position. (D143, plan 10.8)

### 2026-10-17

- Part 1 checkpoint (D144): the seven tracks run on the 15 coins (122 results), the judge accepted the Judas swing in New York AM over London's high and under London's low (4 results), 778 trades posted to Found, `research/edge/summary.md`.

- The edge program started (D142, section 0.12): the plan's phase 10, this file, `cockpit/research/edge/`.
- Stage 0: the master dataset (`engine/features.js`, 127 features per candle on 5m to Weekly, `research/edge/00_master_dataset/build.js`, the data dictionary, the cut test); two bugs of the new code fixed before any data was read (`research/edge/bugs_fixed.md`). Stage 1: `01_definitions.md`. Stage 2: `my_trading_profile.md`. Stage 3 scaffolding: the shared library (trades by the trading rules, fees as a sensitivity, the random baseline, walk forward), the runner, 51 hypotheses in seven tracks, the judge's rules J1 to J5, the setup builder.
- Before the branch, on `foundation` (D137 to D141): the session edge program's two rounds, the audit of every Found trade and
  three bugs fixed (the features at the trade's own confirmation, a session box split by a gap, the previous session's
  behaviour missing from the rebuilt position), nine setups in Found at half won and +0.23R a trade.
