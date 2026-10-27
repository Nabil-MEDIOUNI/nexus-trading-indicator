# The knowledge page (stage 0, item s0.1, 2026-10-26)

What runs, the eight families, the data and where, the engine modules, the table of section 2 of `00_program.md`. Every
later stage quotes this page. Paths are relative to `cockpit/`.

## What runs

- The detector (the scout): `tools/detect-live.js`, run by `server/live_detect.py` every five minutes, 40 seconds after the
  5m close, on the 15 coins, from the Kraken history (read only). It runs the 98 setups of `04_setups/setups.json` through
  `engine/autopsy-rules.js`. A finding is forming, entry, active or closed. It starts paused, Start in the top bar starts
  it. Never started by the research.
- The forward test: every detector trade, one per take and one per coin at a time, settled by the server on the 1m
  candles (a wick counts, no time exit), from 2026-10-25 on the fixed engine. The eight families' only honest exam.
- The book (the bodyguard): `server/trader_book.py`. 1 percent a trade, one trade at a time, the day stopped after 1R lost
  from midnight Berlin, pass at +10 percent, static floor 6 percent under the start. Reads the scout, never writes it.
- The server: `server/server.py` on port 8000, the trader's, owns the history keeper (`server/kraken_history.py`) and the
  detector. Never touched by the research. `tools/refresh-backtest.py` runs only on the trader's word.
- The pages (`web/main.js`): Live, Chart, Accounts, Forward, Reviews, Statistics, Backtest, Improve, Help, Settings.
  `/backtest/setups` shows the families' numbers, the Research page the reports.

## The eight families (98 setups, `04_setups/`)

Each family is one window, one reference level and one kind of trade (kind 1 reversal, kind 2 break). Trades recounted on
the fixed engine, 2022-10-25 to 2026-10-24 (`docs/system.md`). Together 11,306 trades at 58.7 percent. 48 of 98 setups at
60 or more. By 12 months, oldest first: 61.4, 60.1, 62.5, 52.7.

| Family | What it does | Setups | Trades | Won | R a trade |
|---|---|---|---|---|---|
| 1 After London: London high or low reversal | London's level taken after London, trade back | 31 | 4,428 | 58.7% | +0.47 |
| 2 After NY PM: NY PM high or low reversal | New York PM's level taken after PM, trade back | 21 | 2,747 | 56.0% | +0.40 |
| 3 NY midday: NY AM high or low reversal | New York AM's level taken at midday, trade back | 16 | 1,653 | 60.6% | +0.52 |
| 4 London: Asia high or low break | Asia's level taken in London, trade with it | 9 | 785 | 60.3% | +0.51 |
| 5 London: Asia high or low reversal | Asia's level taken in London, trade back | 6 | 675 | 62.2% | +0.56 |
| 6 Asia: yesterday's NY PM high or low break | yesterday's PM level taken in Asia, trade with it | 5 | 536 | 58.0% | +0.45 |
| 7 Asia: yesterday high or low reversal | yesterday's high or low taken in Asia, trade back | 7 | 296 | 60.8% | +0.52 |
| 8 NY PM: NY AM high or low reversal | New York AM's level taken in New York PM, trade back | 3 | 188 | 63.8% | +0.60 |

A setup in `setups.json` (written 2026-10-25): `key` (F1 ...), `family`, `n`, `win`, `avgR`, `base` (L), `years`, `groups`
and `rule` with `conds` (each `feature`, `op`, `value`, 1 to 3 of them), `conf` (1 or 2), `kind` (1 reversal 84, 2 break 14),
`stopKind` (sweep 69, swing 19, zone 10), `target` (1.5 on all 98), `entry` (close 87, mid 1, none 10), `pair` (the engine's
window pair index) and `words`. 21 setups use order blocks (learning only). None held 60 percent on the six used up months.

## The data (under `%LOCALAPPDATA%/nexus-cockpit/`, read only here)

| Set | Where | What | Dates | Size |
|---|---|---|---|---|
| Kraken 1m history | `kraken-history.sqlite`, `m1(pair,t,o,h,l,c,v,n)`, `agg(pair,tf,...)` for 5m to 1w | 15 coins, t in ms UTC | BTC from 2013-10-06, ETH 2015-08-07, LTC 2013-10-24, XRP 2017-05-18, ADA 2018-09-28, ATOM 2019-04-22, LINK 2019-09-25, DOGE 2019-12-19, ALGO 2020-01-22, DOT 2020-08-18, CRV 2020-09-17, SOL 2021-06-17, JTO 2023-12-20, JUP 2024-01-31, BNB 2025-04-22, all to 2026-10-26 | 3,174 MB |
| Master tables | `research/edge/v2/<coin>-<tf>.f32` and `.json` | 127 columns per candle (`engine/features.js` COLUMNS): price, structure, EMA, RSI, volume, ATR, six timeframes' states, the day, 4H, week and session levels' distances and taken flags, FVG, order block, S/R and Liquidity Swings distances, equal highs and lows, window | 2017-01-01 to 2026-10-25, built 2026-10-25 | 178 files, 6.4 GB (5m, 15m, 1h, 4h, 1d on 15 coins, 1w on 14) |
| Window rows | `research/session-edge2/v6/rows-<coin>.jsonl`, `v7-gap/rows-<coin>.jsonl` | one line per window and reference pair per day (`engine/session-edge2.js`): coin, day, pair, kz, start, end, refHigh, refLow, before, during, first, touchAt, backAt, sweepExt, the structure and EMA states, pdh, pdl, the takes flags, favR, advR. v7-gap adds the gap windows | v6 2017 on (BTC 189,378 lines), v7-gap 2022 on (BTC 6,788 lines) | v6 3.1 GB, v7-gap 254 MB, 15 files each |
| Deep research bases | `research/deep/baseR-<coin>`, `baseT-<coin>`, `mapS-<coin>` (`.f32` and `.json`) | R: the 1H CHoCH retracement entry, 201 columns, 7 limit variants (ADA 4,181 rows). T: every indicator level take, 264 columns, 21 kinds (ADA 111,708). mapS: the 39 session pairs' takes, 170 columns (ADA 12,394) | 2022-04-25 to 2026-04-25, built 2026-10-25 | 185 files, 2.7 GB |
| Base L of the families | `research/autopsy-s1/autopsyL-<coin>.f32` and `.json` (`-full`, `-exam` beside it) | the 5m replay of the families' trades, 19 columns (bestR, exitCandles, closeThrough, pastStopR ...), BTC 24,946 rows | built 2026-10-25 | 60 files, 397 MB (full 408, exam 57) |
| This research | `research/concepts/`, `concepts/jobs/` | large outputs, the detached jobs' .out, .err, .done | from 2026-10-26 | |

Learning 2022-04-25 to 2026-04-25, validation 2020-07-01 to 2022-04-24, final exam 2019-01-01 to 2020-06-30, used up
2026-04-25 to 2026-10-25, new weeks from 2026-10-26 (`00_program.md` 4.5). Older bases are archived, 38 GB in all.

## The engine (`cockpit/engine/`)

| Module | What it does |
|---|---|
| `market.js` | swing and internal structure, EMA, RSI, sessions, the New York offset and the US calendar |
| `level-ledger.js` | the one reader of a level's state: born, first 1m touch, alive at t, a zone's first touch |
| `killzone-setups.js` | the session boxes, the day levels, the trader's London setup |
| `session-edge.js`, `session-edge2.js` | a window against its reference session: the take, the turn, the features, the stops and targets, PAIRS |
| `features.js` | the master table, 127 columns, every value known at its candle's close |
| `autopsy-rules.js` | a setup's rule read the same in the research and live |
| `drawn.js` | what a timeframe's chart draws: the FVGs, Liquidity Swings and S/R channels shown, sweptAt |
| `fvg.js`, `sr-channels.js`, `liquidity-swings.js`, `concepts.js` | the FVG, the S/R channels, Liquidity Swings, equal highs and lows (`order-blocks.js` kept, unused) |
| `trade-state.js`, `journal.js`, `prop-math.js` | the trade's state, the journal, the account |

The chart's indicators (`web/indicators.js`): NEXUS (structure, CHoCH and BOS, EMA channel, sessions and levels, equal highs
and lows, the direction table, FVG, Liquidity Swings, S/R channels, RSI) and Volume, the trader's settings as defaults. The
research tools: `03_judge/grow.py` (not run here), `tools/families.py`, `05_improve/build_found.py` and `system_gate.py`,
`06_picks/accounts.py` (the account simulation), `08_deep/` (the map, the winners and losers, the search, the retracement,
the changes and the rounds).

## The table of section 2 of `00_program.md`, copied exactly

| Known | Number | Source |
|---|---|---|
| The eight families: six reversals and two breaks of a take inside a window | 58.7% at 1.5R on 11,306 trades over four searched years, 52.7% in the last 12 months, about 44% on the six months no search read | `docs/system.md`, `04_setups/` |
| The reversal of a take inside the window, every level kind and trigger | 41 to 43% at 1.5R raw on 1.17 million takes | `07_scenarios/deep.md` |
| The condition search on that reversal | 1,692 rules at 60% on learning weeks made 44% on unread weeks | `07_scenarios/deep.md` |
| The 1H CHoCH retracement as a limit entry, on every 1H CHoCH, with no higher timeframe point of interest before it and no 4H | 36.6% at 1.5R on 11,500 fills | `07_scenarios/deep.md` |
| Ten changes to the families from their losses | none held | `07_scenarios/deep.md` |
| The scenarios, the loss loop, the full search of 2026-10-25 | failed the exam | `07_scenarios/` |
| The pre-check of 2026-10-26: first touches of the killzone chain and the previous Daily level, first 5m close decides, learning years | 49,605 touches. The first close went beyond the level 70% of the time. At 1.5R continuation won 43.3% (27,559 trades), reversal 41.3% (11,200). Best raw: New York PM breaking London's level 48.2% (660), New York PM breaking Asia's 47.4% (515), London breaking yesterday's 45.7% (1,213) | this file |
