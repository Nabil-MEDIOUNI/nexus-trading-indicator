# Nexus Trading Indicator

Nexus is an open-source TradingView Pine indicator for visual market-structure, EMA, session, and higher-timeframe level context. This repository also holds the **Nexus Cockpit**, a local companion app that keeps the journal of your trades, follows each one to its stop or take profit and shows it on a chart with the Nexus indicator (see [Nexus Cockpit](#nexus-cockpit)).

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

The `cockpit/` folder is a local web app, separate from the indicator. Everything is in R.

It has two parts. **The scout** watches the validated setups on every coin every five minutes, forward tests every trade it finds and measures each setup against its four year backtest. **The bodyguard** reads what the scout found and tells you which trade is yours under your account's rules: one trade at a time, 1 percent a trade, a 1 percent day stop from midnight Berlin, never the floor. It only reads the scout, never changes it.

- **Live** (home): the day's killzones, your account, today against the day limit, your trade and the next, and every trade the detector has open, by setup family and rank.
- **Forward**: the detector's closed trades. **Backtest**: the system's four years of trades, the setups' pages and the research.
- **Reviews**: the trades you chose to review, with Claude. **Statistics**: the forward test beside the backtest.
- **Chart**: TradingView's layout with the Nexus indicator, the drawing tools, alerts, the live trades and the plan of the day.
- **Improve**: run the backtest, review a setup that fades, check the system. **Accounts**: every account and its trades.
- **Journal** (`/journal`): trades logged by hand.

How it all works is in the app under Help. The design and every decision are in [docs/cockpit.md](docs/cockpit.md), section 0.

It runs on your own computer, places no orders and needs no exchange keys.

```bash
npm install          # once
npm run dev          # then open http://localhost:8000
```

Hot reload is on while you develop: save any file in `cockpit/web` or `cockpit/engine` and the open page updates by itself. Set `NEXUS_DEV_RELOAD=0` to turn it off. `npm start` builds and serves the minified production bundle.

| Command | What it does |
|---|---|
| `npm run test:unit` | Unit tests: market structure, trade state, the journal, parity with the Nexus indicator on TradingView captures |
| `npm run test:server` | Python server tests |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run lint` | Ruff on the Python files |
| `npm run validate:pine` | Checks the Pine indicator |
| `node cockpit/tools/prop-math.js --target N --drawdown N` | The math of a prop evaluation: expectancy, break-even win rate, pass probability |

Docs:

- [docs/trading-rules.md](docs/trading-rules.md): the trading rules.
- [docs/cockpit.md](docs/cockpit.md): the foundation design, the decisions and the concept findings (section 0).
- [docs/diagrams/](docs/diagrams/): Mermaid sources (`.mmd`) and rendered PNGs.

## Repo structure

```text
indicator/
  nexus.pine             the indicator (Pine v6), the reference for every concept
  validate.sh            the Pine check
cockpit/
  engine/                pure logic: market structure, the Nexus drawings, trade state, the journal
  web/                   the page: index.html, style.css and plain scripts, no build step
  server/                server.py (page, journal API, Kraken proxy, TradingView), candle store
  tools/                 TradingView bridge and captures, candle checks, build, prop math
  research/findings/     the concept studies: scripts and raw results
  tests/                 unit and server tests, saved candles and TradingView captures
  e2e/                   browser tests
  data/                  your journal, screenshots and candles (not in git)
docs/                    trading-rules.md, cockpit.md, diagrams/
```

## Disclaimer

This software is for educational and research purposes. Trading involves substantial risk of loss. Past performance does not guarantee future results. The author is not responsible for financial losses.

## License

[MIT](LICENSE) - Copyright (c) 2026 Nabil Mediouni
