# Nexus Trading Indicator

Nexus is an open-source TradingView Pine indicator for visual market-structure, EMA, session, and higher-timeframe level context. This repository also holds the **Nexus Cockpit**, a local companion app that finds killzone setups, follows every trade to its stop or take profit, and journals it for review (see [Nexus Cockpit](#nexus-cockpit)).

The indicator is a charting aid, not an automated trading system. It does not decide the Daily bias, grade a setup, place orders, or manage an open position.

## Features

- **Market structure** - Internal and swing structure with HH, HL, LH, and LL labels.
- **Structure controls** - Wick or body pivot source, separate sensitivity for readings below 1H and readings at or above 1H, and an optional lower-timeframe overlay.
- **CHoCH / BOS** - Confirmed structure-break labels with configurable sensitivity and display limits.
- **EMA channel** - Fast and slow EMA lines with configurable lengths. Use them as execution confluence; the EMA state does not create the Daily bias.
- **Sessions** - Configurable Asia, London, New York AM, New York lunch, and New York PM session ranges, labels, midpoints, and high/low extensions. Session box history has its own limit, separate from the session pivot line limit.
- **Previous-period levels** - Previous Daily, 4H, and Weekly highs and lows.
- **Equal highs / lows** - Configurable equal-level detection with an ATR-based sensitivity threshold.
- **Market Direction Table** - Weekly, Daily, 4H, 1H, 15m, 5m, and 1m rows showing internal structure, swing structure, EMA state, and active session context.

## What remains manual

The indicator displays observations. The trader decides:

- Daily bias and the current market phase.
- Whether a level is an important POI or liquidity draw.
- Whether a sweep is meaningful or a trap.
- Whether an order block, FVG, equilibrium area, or flip zone is valid.
- Whether lower-timeframe confirmation is clear enough to enter.
- Structural invalidation, one SL, one TP, and minimum R:R.
- Position size, daily loss limits, break-even decisions, and all trade management.

The indicator source intentionally does not include automatic FVG, order-block, candlestick-pattern, confluence-score, A+/A/B-grade, entry/exit, SL/TP, or alert modules.

## Quick start

1. Open `indicator/nexus.pine` in the TradingView Pine Editor.
2. Add the script to a chart.
3. Review the structure and session settings for the instrument and timezone.
4. Use the Market Direction Table and chart drawings as context for your own trading checklist.

Before using session markers, confirm that the configured session timezone and windows match the killzones you trade.

## Validating Pine edits

From this project directory:

```bash
bash indicator/validate.sh
```

## Nexus Cockpit

The `cockpit/` folder is a local web app, separate from the indicator. It scans 15 Kraken coins in the three killzones (London, NY AM, NY PM) and shows setups from two kinds of rules, everything in R:

- **The killzone system** (NY AM and NY PM pullback continuation, 2.5R, tested on four years of Binance candles).
- **Three provisional candidates**, one per killzone (London 4H CHoCH with an ICT Silver Bullet timing window, NY AM after a London continuation, NY PM EMA pullback). Research found a small edge (a few hundredths of an R to about 0.1R a trade, win rate around a third) that held in most untouched periods but cleared no strict bar, so they are marked provisional and the forward record decides (`docs/cockpit.md`, sections 10, 11 and 14).

It marks a setup while its trigger candle is still forming, alerts the second that candle closes and confirms it, and shows setups in three lists:

- **Enter now**: what is still valid, ranked by the track record of similar trades, with its evidence and a time left that is the killzone clock. Forming setups are marked rows with a countdown. A setup that price ran away from, or whose killzone ended, leaves the list by itself.
- **Open**: trades that are running. A trade closes the second price touches its stop or take profit, with no time limit, and a coin holds one trade at a time (no new setup on a coin while one is in Enter now or running).
- **History**: how each trade ended, its result in R, and what price did after the exit (was the stop too tight, the target too close?).

Every trade is journaled automatically with the market at its entry (structure on every timeframe, killzone ranges, levels, where the stop and target sit), so the review and the self-improving loop can learn where stops and targets belong. A trade you spotted yourself only needs its prices and time: the Cockpit works out the rest. It has a backtest tab, a TradingView bridge to draw and open positions, and a review that checks your process (rules followed, behaviour after a loss) before it looks at detection. It runs on your own computer, places no orders and needs no exchange keys. The killzone system held on four years of history on two separate groups of coins; the journal from now on is its real test, so treat it as a filter, a tracker and a journal.

**The AI review (advisory, off by default).** `npm run dev:ai` turns it on (plain `npm run dev` and `npm start` have it off, so does every test) and the locally installed Claude Code gives a second opinion on each fresh setup and reviews every losing trade: was the setup valid at the entry (judged only on what was known then), what kind of loss it was, and which alternative Nexus itself had at that same moment. It can suggest a correction in Nexus's own terms; **Keep correction** only queues it for the nightly test on the history, and nothing becomes live until you mark it Valid on the Progress page. Claude cannot change a rule, a stop, a target, the risk or an order, and never hides a setup or a trade. Manual trades are reviewed too, apart from the detector, win or loss: the review names the Nexus check that kept the Cockpit from showing the trade.

**What if.** Every closed trade shows the other stops, targets and setups Nexus had at its entry, how each would have ended, drawn dashed on the chart, and a Backtest this change button that tests the change on every setup over the last year, the year before and the last 90 days. Research only, no AI needed. `node cockpit/tools/reset-ai-review.js --confirm` deletes only the AI records (never the journal). Details: `docs/cockpit.md`, "The AI review".

```bash
npm install          # once
npm run dev          # then open http://localhost:8000
npm run watch        # optional, in a second terminal: alerts, journaling, settling and the candidate recorder while the browser is closed
```

Hot reload is on while you develop: save any file in `cockpit/web` or `cockpit/engine` and the open page updates by itself. Set `NEXUS_DEV_RELOAD=0` to turn it off. `npm start` builds and serves the minified production bundle.

| Command | What it does |
|---|---|
| `npm run test:unit` | Unit tests: engine, trade state, journal rules, ranking, entry context, parity with the Nexus table, no-repainting |
| `npm run test:server` | Python server tests |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run lint` | Ruff on the Python files |
| `npm run validate:pine` | Checks the Pine indicator |
| `npm run shadow` | The candidate recorder alone (`npm run watch` starts it as a child) |
| `node cockpit/tools/backtest.js --days 365` | Backtest on the last year of Binance candles, in R (`--write-ranking` refreshes the trust model; `--styles killzone-system,b14-london-h4-choch-silver-bullet` adds a provisional candidate by its spec id) |
| `node cockpit/tools/nightly.js` | The self-improving study run, by hand (the 23:45 scheduled task was removed 2026-09-27, `docs/cockpit.md` section 13): journal check, lessons, patterns, evolution, ideas, short findings on the Progress page |
| `npm run evolve` | Breeds strategies from the setups and the Nexus features on the last year, proposes only |
| `node cockpit/tools/review.js` | Journal review report |

Docs:

- [docs/trading-rules.md](docs/trading-rules.md): the trading rules and the killzone checklist.
- [docs/cockpit.md](docs/cockpit.md): what the Cockpit detects, how the engine, app and journal work, the self-improving loop, the edge research and the detection changelog.
- [docs/diagrams/](docs/diagrams/): Mermaid sources (`.mmd`) and rendered PNGs.

## Repo structure

```text
indicator/
  nexus.pine             the whole indicator (Pine v6)
  validate.sh            the Pine check
cockpit/
  engine/                pure logic: market structure, killzones, detector, trade state, after exit,
                         entry context, ranking, journal rules (shared by the page, the watcher and the backtest)
  web/                   the page: index.html, style.css and plain scripts, no build step
  server/                server.py (page, journal API, Kraken proxy, TradingView), candle store
  tools/                 backtest, evolve, review, watcher, TradingView bridge, build, checks
  research/              the self-improving studies, run by hand: improvement, patterns, ranking check
  tests/                 unit and server tests, saved candles
  e2e/                   browser tests
  data/                  your journal, screenshots and candles (not in git)
docs/                    trading-rules.md, cockpit.md, diagrams/
```

## Disclaimer

This software is for educational and research purposes. Trading involves substantial risk of loss. Past performance does not guarantee future results. The author is not responsible for financial losses.

## License

[MIT](LICENSE) - Copyright (c) 2026 Nabil Mediouni
