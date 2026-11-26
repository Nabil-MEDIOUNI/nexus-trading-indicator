# The data every idea reads

## What exists

- **The Kraken 1m history** of the 73 markets: `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite`, with its 5m to 1d
  aggregates beside it, read only. Only the history keeper inside the server writes it.
- **The account rules** in `cockpit/data/settings.json`, never deleted.
- Nothing else is kept between ideas. An idea builds what it needs from the history with the engine, into its own data
  folder.

## The rule

- A fact is computed by the engine's own code, with its known time, never by a copy inside one idea's folder.
- A fact every idea could use is built once, apart, and proven before anything reads it: a new version goes to a new
  file beside the old one, checked against the engine on a sample (the same values, the same known times, the cut test),
  then the readers move.
- Each built fact carries the version of the engine code that built it. When the engine changes, it is rebuilt.
- What happened after a candle (how far each way within 36 hours, when the nearest levels were touched) is built the
  same way, so every idea's first read uses it.
- `cockpit/research/ideas/lib/state.js` answers the chart state from memory for a run that asks it for every event.

## Current to the last full day

- Before a study's first round, and again before any decision on a set, bring every market it reads up to the last full
  day through the history keeper. The 73 markets of `cockpit/engine/markets.js`, no other exchange.
- Every report states the last day its candles reach, per market group. A group that ends earlier (a market delisted,
  a gap) is named as a gap.
- The most recent stretch is the closest to the market the trader will trade. A book that holds over the years and fails
  in the last months is reported as that.
- A new spot market comes in with `python cockpit/tools/kraken_history.py import <COIN>` then `fill`, only when the
  trader adds it to the list.
