# Nexus Trading Indicator

**Stop guessing entries. Start trading with confluence.**

Nexus is an open-source Smart Money Concepts (SMC) Pine Script indicator that scores every setup across multiple factors before you risk a dollar. From higher-timeframe bias to entry-trigger detection — every rule is on the chart, transparent, and tunable.

One indicator. One score. No second-guessing.

## Why Nexus Exists

Every bar, across every timeframe, Nexus checks a fixed set of conditions and gives you a score. If the score hits your threshold, the setup is valid. If it doesn't, you wait. No emotions. No FOMO.

And because it's open source, every rule is in the Pine file — auditable and improvable.

## The 5-Gate Execution Model

Every trade must pass through all 5 gates:

```
1. BIAS    ->  Is the higher timeframe structure aligned?
2. SWEEP   ->  Was liquidity taken recently?
3. CONFIRM ->  Did structure break? Is there an FVG?
4. ENTER   ->  Has price pulled back to a key level?
5. MANAGE  ->  SL at the swept level. TP at 3R.
```

### Confluence Scoring

The scorer checks 7 factors with **bar-based expiry** — a sweep from 50 bars ago doesn't inflate your score. Only fresh conditions count.

| Factor | What it checks | Adapts to TF? |
|--------|---------------|---------------|
| **Daily + EMA** | Daily structure sets direction only when Daily EMA agrees | Yes |
| **4H Context** | 4H aligns or retraces into a Daily-aligned FVG/EQ zone | Yes |
| **Sweep** | Setup timeframe liquidity sweep confirms within N bars | Yes — configurable expiry |
| **Setup BOS** | Setup timeframe breaks structure in the bias direction | Yes |
| **FVG** | Active unbroken Fair Value Gap exists | Yes |
| **Trigger BOS** | Trigger timeframe breaks structure in the bias direction | Yes |
| **No Opposing FVG** | No opposing FVG sits within roughly 1 ATR ahead | Yes |

**Minimum score to trade: 5/7** (configurable). Session is shown as table context only, not scored.

---

## Features

Toggleable modules in one overlay:

- **Market Structure** — HH/HL/LH/LL with live zigzag tracking
- **Sessions** — NY, London, Asia with high/low levels
- **SMC** — Strong/Weak levels, EQH/EQL, MTF levels, Premium/Discount zones
- **ChoCH/BOS** — Structure break detection with configurable pivot length
- **Fair Value Gaps** — FVG/IFVG detection with break tracking
- **Liquidity Swings** — Pivot highs/lows with volume tracking
- **Candlestick Patterns** — 8 reversal patterns (hammer, engulfing, marubozu, etc.)
- **MTF Bias Table** — 7-timeframe CHoCH + EMA alignment at a glance
- **Confluence Scorer** — 7-factor table with live long/short scores
- **Entry/Exit Detection** — Pullback to FVG/equilibrium with SL/TP calculation
- **Alerts** — FVG, score, sweep, and ChoCH/BOS alertconditions

## Quick Start

Copy `src/nexus-indicator.pine` into the TradingView Pine Editor, click **Add to chart**, then switch between 5m, 1H, and Daily to see the confluence table update.

## Validating Pine Edits

Before pasting changes back to TradingView:

```bash
bash scripts/validate-pine.sh
```

The same check runs as a `pre-commit` hook on any `*.pine` change.

## Disclaimer

This software is for educational and research purposes. Trading involves substantial risk of loss. Past performance does not guarantee future results. The author is not responsible for any financial losses incurred using this software.

## License

[MIT](LICENSE) — Copyright (c) 2026 Nabil Mediouni
