# Nexus

A trading desk for the Kraken prop evaluation, built around the Nexus indicator. One rule above all: everything the desk
shows, measures or suggests stands on levels and indicators the engine reads the way the trader reads the chart, and every
claim about a setup is backtested on four years, judged against chance, and proven on months it never saw.

Two parts:

- **The indicator** (`indicator/nexus.pine`): a TradingView overlay with market structure (internal and swing, CHoCH and BOS),
  an EMA channel, the sessions on the New York clock, the previous day, 4H and week levels, equal highs and lows and a market
  direction table over seven timeframes. It draws observations; the trader decides.
- **The Cockpit** (`cockpit/`): a local web app on the same math. A TradingView like chart of 15 Kraken coins with every
  Nexus layer, the trader's journal and reviews, the scout (a detector that runs the system's setups on every closed 5m candle)
  and the bodyguard (the account rules: 1 percent a trade, one trade at a time, the day stops after 1R lost, pass at +10
  percent, the floor at 6 percent). Everything is in R.

## Run it

```
npm install
npm run history      # the 1m candles of every coin since each market started, from Kraken (once, then kept current)
npm run dev          # http://localhost:8000
```

The system starts paused. The Start control in the top bar starts the detector; it then checks every closed 5m candle of every
coin, shows what is setting up on Live, enters on the setups' rules and settles every trade on the 1m candles.

Tests: `npm run test:unit`, `npm run test:server`, `npm run test:e2e` (one file at a time: `npx playwright test
cockpit/e2e/desk.spec.js`; on a computer where Playwright cannot download its browser, `PW_CHANNEL=chrome` runs them on the
installed Chrome), `npm run lint`, `npm run build`.

## The system

`docs/system.md` says how it works and what runs: the level rules, the families, their numbers and the bar they must pass.
`docs/trading-rules.md` is the trading system the tools serve. `cockpit/research/autopsy/00_rules.md` holds the rules of the
research, written before every run. `cockpit/research/autopsy/07_scenarios/deep.md` is the deep research of 2026-10-25, seven
stages on a hold out cut before the search, and why the eight families stand as they do. The Research page in the app shows
the same files.

## Layout

| Path | What |
|---|---|
| `indicator/` | The Pine indicator and its validator (`npm run validate:pine`) |
| `cockpit/engine/` | The pure math: structure, EMA, RSI, FVG, order blocks, S/R channels, Liquidity Swings, sessions, the level ledger, the window rows and their features |
| `cockpit/web/` | The page, no build step |
| `cockpit/server/` | The server, the history keeper, the detector's runner, the journal, the book |
| `cockpit/tools/` | The command line: the history, the detector, the checks (`self-check.py`, `day-check.js`, `live-vs-backtest.js`, `stress-forming.js`), the backtest refresh, the families |
| `cockpit/research/` | The research: the rules, the builders of the data and the search, the families, the level audit |
| `cockpit/tests/`, `cockpit/e2e/` | Unit, server and browser tests |
| `cockpit/data/` | The trader's own data, not in git |

The history and the research data live outside the repo in `%LOCALAPPDATA%/nexus-cockpit/`.
