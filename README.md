# Nexus Trading Indicator

Nexus is an open-source TradingView Pine indicator for visual market-structure, EMA, session, and higher-timeframe level context.

It is a charting aid, not an automated trading system. It does not decide the Daily bias, grade a setup, place orders, or manage an open position.

## Features

- **Market structure** - Internal and swing structure with HH, HL, LH, and LL labels.
- **Structure controls** - Wick or body pivot source, separate sensitivity for readings below 1H and readings at or above 1H, and an optional lower-timeframe overlay.
- **CHoCH / BOS** - Confirmed structure-break labels with configurable sensitivity and display limits.
- **EMA channel** - Fast and slow EMA lines with configurable lengths. Use them as execution confluence; the EMA state does not create the Daily bias.
- **Sessions** - Configurable Asia, London, New York AM, New York lunch, and New York PM session ranges, labels, midpoints, and high/low extensions.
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

The source intentionally does not include automatic FVG, order-block, candlestick-pattern, confluence-score, A+/A/B-grade, entry/exit, SL/TP, or alert modules.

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

## Disclaimer

This software is for educational and research purposes. Trading involves substantial risk of loss. Past performance does not guarantee future results. The author is not responsible for financial losses.

## License

[MIT](LICENSE) - Copyright (c) 2026 Nabil Mediouni
