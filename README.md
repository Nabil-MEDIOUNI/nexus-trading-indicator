# Nexus Trading Indicator

Nexus is an open-source TradingView Pine indicator for visual market-structure, EMA, session, and higher-timeframe level context. This repository also holds a local companion scanner and trade journal (see [Companion scanner](#companion-scanner)).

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

1. Open `src/nexus-indicator.pine` in the TradingView Pine Editor.
2. Add the script to a chart.
3. Review the structure and session settings for the instrument and timezone.
4. Use the Market Direction Table and chart drawings as context for your own trading checklist.

Before using session markers, confirm that the configured session timezone and windows match the killzones you trade.

## Validating Pine edits

From this project directory:

```bash
bash scripts/validate-pine.sh
```

## Companion scanner

The `scanner/` folder is a local web app, separate from the indicator. It scans 15 Kraken coins for London, NY AM and NY PM killzone setups (a sweep then a CHoCH, or a broken level retest), shows only the setups you could take right now with a valid R:R, alerts once per setup, and keeps an automatic trade journal. Every detection is saved to the journal, and price settles each stop or take profit from the candles without anyone opening a chart. It has a backtest tab, a TradingView bridge to draw and open positions, and a review tool that checks your process (rules followed, behaviour after a loss) before it looks at detection. It runs on your own computer, places no orders and needs no exchange keys. Backtests show no proven edge after fees, so treat it as a filter and a journal.

```bash
npm install                      # once, for the tests
python scanner/server.py 8000    # then open http://localhost:8000 (or: npm run dev)
```

For alerts while the browser is closed, run `npm run watch` in a second terminal (Windows toasts, auto-journal and settling). Hot reload is on while you develop: save any file in `scanner/` and the open page updates by itself (a stylesheet change swaps in place, a script or HTML change reloads the page and keeps your tab, filters and open trade). Set `NEXUS_DEV_RELOAD=0` to turn it off.

| Command | What it does |
|---|---|
| `npm run test:scanner` | Unit tests: engine, journal, outcome, parity with the Nexus table, no-repainting |
| `npm run test:server` | Python server tests |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run lint` | Ruff on the Python files |
| `node scanner/tools/backtest2.js --days 700` | Backtest on Binance candles, fees included |
| `node scanner/tools/review.js` | Journal review report |

Docs:

- [docs/trading-rules.md](docs/trading-rules.md): the trading rules and the killzone checklist.
- [docs/scanner.md](docs/scanner.md): what the scanner detects, how the engine, app and journal work, the self-improving loop, the edge research and the detection changelog.
- [docs/research/](docs/research/): the generated killzone study and the analysis of what blocks an edge.
- [docs/diagrams/](docs/diagrams/): Mermaid sources (`.mmd`) and rendered PNGs.

## Repo structure

```text
src/                     nexus-indicator.pine, the whole indicator (Pine v6)
scripts/                 validate-pine.sh
scanner/
  engine.js killzones.js setups.js live.js zones.js   the detection engine
  outcome.js journal-core.js                          how a trade ends, the journal lifecycle
  index.html style.css *-ui.js chart.js app.js ...    the web app (plain scripts, no build)
  server.py tv-bridge.js                              server, journal API, TradingView bridge
  tools/                 backtest, journal review, controls, parity fixtures
  research/              edge research and studies
  test/                  unit tests and saved candles
  trade-journal/         your trades (not in git)
docs/                    trading-rules.md, scanner.md, research/, diagrams/
e2e/                     browser tests
```

For development use `npm run dev` (hot reload). `npm start` builds and serves the minified production bundle.

## Disclaimer

This software is for educational and research purposes. Trading involves substantial risk of loss. Past performance does not guarantee future results. The author is not responsible for financial losses.

## License

[MIT](LICENSE) - Copyright (c) 2026 Nabil Mediouni
