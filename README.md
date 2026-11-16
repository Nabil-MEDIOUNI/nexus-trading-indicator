# Nexus Trading Indicator

The trader's trading platform for Kraken: the TradingView indicator and the Nexus Cockpit, the local trading desk. Every page
and tool: Live, the chart with the indicator ports, Reviews, Backtest, Forward, Accounts, Statistics, Improve, Help and
Settings, and the tools to learn the trader's concepts from his reviewed trades (`docs/concepts/`) and to study an idea
built from them (`docs/ideas/`). It starts with no research data, no setups and no trades. The only data it reads is the raw
Kraken 1m history, and the account rules in `cockpit/data/settings.json`.

Everything is measured in R.

## What is in it

- `indicator/`: the TradingView indicator in Pine v6.
- `cockpit/engine/`: the market engine (structure, sessions, levels, features), shared by the page, the backtest and Live.
- `cockpit/server/`: the local Python server, the pages, the APIs and the detector's runner.
- `cockpit/web/`: the page.
- `cockpit/tools/`: the detector, the candle loader, the history keeper, the TradingView bridge and parity tools.
- `cockpit/research/`: the research code the app, the tools and the tests use, and `ideas/lib/` (the shared library of every idea).
- `cockpit/setups/setups.json`: the setups the detector runs. It starts as `{"setups": []}`.
- `docs/`: the trading rules, `concepts/` (the trader's concepts, one file each), `ideas/` (one folder per idea) and `styles/` (the design of the trading styles).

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

## Run it in the background

The server needs no browser and no open terminal. It keeps the history, runs the detector and sends the alerts by itself.

```
npm run background:on       start it now and at every logon (no window, no admin rights needed)
npm run background:status   whether it runs, and the log's last lines
npm run background:log      follow the log as it grows
npm run background:off      stop it and no longer start it at logon
```

It is a Task Scheduler task of your own user. It runs `pythonw server.py 1111 --background`, checks every 5 minutes and
starts the server again if it stopped. While the server runs, Windows does not go to sleep by itself
(`NEXUS_KEEP_AWAKE=0` turns that off). Closing the lid still sleeps the laptop, and the detector catches up when it wakes.

## The icon beside the clock

While the server runs, an **N** icon sits next to the Windows clock. Its colour is the detector's state: green when it runs,
grey when you paused it, amber when it is late or catching up, red when the server does not answer (a message says so when it
stops). Hover it for the last check's time. Double click opens the Cockpit. Right click for Pause or Resume, Open the log, and
Start, Restart or Stop for the background server (a server in a terminal is stopped in its terminal). `NEXUS_TRAY=0` turns it
off. If Windows puts it under the arrow next to the clock, switch it on in Settings, Personalisation, Taskbar, Other system
tray icons.

## Alerts

With no page open, every alert is a Windows notification. Click it, or its Open button, to open the Cockpit. Each alert is
also a `note` line in the server's log. To get them on your phone too, install the free ntfy app, subscribe to a long random
topic name, and start the server with `NEXUS_NTFY_TOPIC=<that name>`.

## The server's log

The terminal shows one line per event: the Berlin time, the level, the job that speaks and the message.

```
21:35:02  info   history   Kraken answers again: the history keeper is back to once a minute
21:40:00  note   alerts    BTC long forming: London, Asia high taken
21:41:13  error  map       market map update failed: exit 1
```

`note` is what you act on, `info` is news, `warn` is a problem that fixes itself or needs a look, `error` is a failure. A
message that repeats is said once, then once more with its count. The detector speaks after its first run and then every 15
minutes, and the server says once an hour how far the history reaches. Everything, routine ticks included, also goes to
`%LOCALAPPDATA%/nexus-trading-indicator/logs/server.log` as one JSON object a line, one file a day, 14 days kept.
`NO_COLOR=1` turns the colours off.

## Where the data lives

- The raw Kraken 1m history: `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (the folder keeps its old name). This repo's
  server keeps it current through its history keeper, the research reads it, and the keeper's lock stops two servers from
  keeping it at once.
- Everything this repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/`: the logs, the detector's zone cache, the refresh
  records and every research table. The one constant is in `cockpit/server/data_home.py` and `cockpit/tools/data-home.js`.
- The account rules (`settings.json`), the trader's reviewed trades, the journal, the candle cache of the chart and the screenshots
  are in `cockpit/data`, which is never in git.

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
