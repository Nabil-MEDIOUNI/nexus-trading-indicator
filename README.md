# Nexus Trading Indicator

The trader's trading platform for Kraken: the TradingView indicator and the Nexus Cockpit, the local trading desk. Every page
and tool: Live, the chart with the indicator ports, Reviews, Backtest, Forward, Accounts, Statistics, Improve, Help and
Settings, and the tools to study a trade idea from the trader's words to a backtested setup (`docs/ideas/`). It starts with
no research data, no setups and no trades. The only data it reads is the raw Kraken 1m history.

Everything is measured in R.

## What is in it

- `indicator/`: the TradingView indicator in Pine v6.
- `cockpit/engine/`: the market engine (structure, sessions, levels, features), shared by the page, the backtest and Live.
- `cockpit/server/`: the local Python server, the pages, the APIs and the detector's runner.
- `cockpit/web/`: the page.
- `cockpit/tools/`: the detector, the candle loader, the history keeper, the TradingView bridge and parity tools.
- `cockpit/research/`: the research code the app, the tools and the tests use, and `ideas/` (the shared library of every idea and idea 2, the worked example).
- `cockpit/setups/setups.json`: the setups the detector runs. It starts as `{"setups": []}`.
- `docs/`: the trading rules, the catalogue of entries, stops and targets, and `ideas/` (the template, the ideas, the families).

## Install

You need Node 22 or newer and Python 3.12 or newer. Then, in this folder:

```
npm ci
```

The browser tests use the Chrome on this computer (`PW_CHANNEL=chrome`).

## Run it

Start it on port 1111:

```
python cockpit/server/server.py 1111
```

`npm run dev` runs the same command. Then open http://localhost:1111.

Useful flags and settings:

- `--prod` serves the minified bundle from `cockpit/dist` (build it first with `npm run build`). `npm start` builds and serves it on 1111.
- `NEXUS_WARM=0` starts the server without its background work (no candle warmer, no history keeper, no detector). Use it for a
  look at the pages or for a probe server.
- `NEXUS_JOURNAL_DIR` moves the journal folder. It defaults to this repo's own `cockpit/data`, which starts empty.

Run one server at a time, and stop it when you are done.

## Where the data lives

- The raw Kraken 1m history: `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (the folder keeps its old name). This repo's
  server keeps it current through its history keeper, the research reads it, and the keeper's lock stops two servers from
  keeping it at once.
- Everything this repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/`: the market map, the detector's zone cache, the refresh
  records and every research table. The one constant is in `cockpit/server/data_home.py` and `cockpit/tools/data-home.js`.
- The journal, the candle cache of the chart and the screenshots are in `cockpit/data`, which is never in git.

## Tests

```
npm run test:unit
npm run test:server
npm run lint
npm run build
```

The browser tests run one file at a time, each starting its own servers on free ports:

```
PW_CHANNEL=chrome npx playwright test cockpit/e2e/page.spec.js
```

## License

See `LICENSE`.
