# Nexus Trading Indicator

The trader's trading platform for Kraken: the TradingView indicator and the Nexus Cockpit, the local trading desk. Every page
and tool: Live, the chart with the indicator ports, Reviews, Backtest, Forward, Accounts, Statistics, Improve, Help and
Settings. It starts with no setups and no trades. The only data it reads is the raw
Kraken 1m history, and the firm's account numbers in `cockpit/data/settings.json`. It holds no trading rules: it measures
the chart, plays positions, and plays the account against the firm's three limits (the target, the static floor and the
daily loss limit).

Everything is measured in R. Every clock time is Berlin time.

## What is in it

- `indicator/`: the TradingView indicator in Pine v6.
- `cockpit/engine/`: the market engine (structure, sessions, levels, the indicator ports), shared by the page, the backtest and Live.
- `cockpit/server/`: the local Python server, the pages, the APIs and the detector's runner.
- `cockpit/web/`: the page.
- `cockpit/tools/`: the detector, the candle loader, the history keeper, the TradingView tools, the parity and stress tools.
- `cockpit/setups/setups.json`: the setups the detector runs, each read by the module it names. It starts as `{"setups": []}`.

## Install

You need Node 22.13 or newer and Python 3.12 or newer. Then, in this folder:

```
npm ci
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
npm run doctor
```

`requirements.txt` names `tzdata`: Windows has no time zone database of its own, and the server needs Berlin time.
`requirements-dev.txt` names the ruff that CI pins and pre-commit, which the commit hook runs. `npm run doctor` checks this
computer, one line a check, and says the one thing to do where something is missing. It changes nothing.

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
- `NEXUS_JOURNAL_DIR` moves the data folder. It defaults to this repo's own `cockpit/data`, which starts empty.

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
starts the server again if it stopped. The task runs at priority 4, normal (see What this laptop does). The server looks
`node` up once when it starts, and runs every tool by that full path. The start banner's Node line shows it. If node is
not found the desk says it is stopped, and names the fix. While the server runs, Windows does not go to sleep by itself
(`NEXUS_KEEP_AWAKE=0` turns that off). Closing the lid still sleeps the laptop, and the detector catches up when it wakes.

## The icon beside the clock

While the server runs, an icon sits next to the Windows clock. It shows the server's own status, the same words as the
page, and decides nothing itself. Each level has a colour and a shape:

| Level | Colour | Shape | Means |
|---|---|---|---|
| Current | green | a plain N | everything is as fresh as it can be |
| Working | amber | a clock | it will be current again by itself |
| Paused | grey | two bars | you paused it, or it was never started ("Not started yet") |
| Stopped | red | an exclamation mark | it needs you |

Hover it for the short headline, for example "Nexus Cockpit: Current. Last check 14:05". When the server does not answer
two checks in a row, the icon turns red and says since when, and a message says the server stopped. That is its only
message. It never flashes.

A left click opens its menu, a double click opens the Cockpit. The menu starts with three lines that only inform: the
history, the detector and the alerts. Then Open the Cockpit, What I missed (after a break), Pause or Resume, Send a test
alert, Open the log, and Start, Restart or Stop for the background server (a server in a terminal is stopped in its
terminal). If the icon dies, the server starts it again within a minute. Close this icon keeps it closed until the server
next starts. `NEXUS_TRAY=0` turns it off.

**Put it beside the clock, once.** Windows shows a new icon in the hidden corner, under the arrow next to the clock, and no
program can move itself out of it. Drag the icon from there onto the taskbar beside the clock. Or open Settings,
Personalisation, Taskbar, Other system tray icons, and switch on **Windows PowerShell**. PowerShell hosts the icon, so
Windows lists it under PowerShell's name. Read on this laptop: Windows records the icon for `powershell.exe`, whose file
description is "Windows PowerShell 5.1", with the tooltip "Nexus Cockpit: ...".

## Alerts

With no page open, every alert is a Windows notification. Click it, or its Open button, to open the Cockpit. Each alert is
also a `note` line in the server's log. To get them on your phone too, install the free ntfy app, subscribe to a long random
topic name, and start the server with `NEXUS_NTFY_TOPIC=<that name>`.

## What this laptop does

Read on 8 December on this laptop: Windows 11 Home 26H2. Its sleep is S3 standby, not modern standby. Closing the lid
sleeps it, plugged in and on battery. The Cockpit never changes a Windows setting. Each one below is yours to set.

**The task's priority.** Without one, Windows starts a task at priority 7, below normal, with low priority for the disk
and for memory, and every program the task starts inherits it: the history keeper, the first load and the map builds. The
task now runs at priority 4, normal. The detector's run keeps its own lower class, so the page and the server still answer first.
Measured with one market's import (a made up year of BTC minutes, 423,411 rows) from a local fake Kraken, three runs each:

| The laptop | Priority 7 | Priority 4 |
|---|---|---|
| idle | 6.1 s | 5.6 s |
| half the cores busy | 5.5 s | 5.0 s |
| every core busy | not done after 4 minutes | not run |

The laptop was also running the first load while it was measured. Run `npm run background:on` again to give an existing
task the new priority.

**After a restart for an update.** Windows can sign you in again by itself and lock the screen, so the desk starts with
nobody there. The switch is in Settings, Accounts, Sign-in options: "Use my sign-in info to automatically finish setting
up after an update". Advice: on. If it is off, the desk waits for your sign-in after each update.

**Active hours.** Windows restarts for an update outside them when it can. They are in Settings, Windows Update, Advanced
options, Active hours. They span 18 hours at most. Advice: set them by hand to your trading hours.

**Lock, never sign out.** Signing out ends the desk. Lock the laptop instead (Windows key and L). After a shutdown or a
restart, the desk is back at the next sign-in.

**Keep awake.** While the server runs, Windows does not go to sleep by itself, because the desk keeps the candles current
and that work never ends. On battery with the lid open this drains the battery. `NEXUS_KEEP_AWAKE=0` turns it off. You can
see the desk's request with `powercfg /requests` while it runs.

**The desk never fights the lid.** Closing the lid or pressing the power button still sleeps the laptop. A closed laptop
detects nothing and sends nothing, and when it wakes the desk catches up by itself. The lid's setting is in Control Panel,
Hardware and Sound, Power Options, "Choose what closing the lid does". Change it only for plugged in, and only if the lid
test says the desk stops with the lid closed. Never for battery: a closed laptop in a bag must sleep.

**The lid test.** Four answers, measured in block L with you:

1. Plugged in, the lid closed for 10 minutes: measured in block L with Nabil.
2. On battery, the lid closed for 10 minutes: measured in block L with Nabil.
3. Plugged in, the lid open, nobody touches it for 30 minutes: measured in block L with Nabil.
4. The lid closed for one hour: measured in block L with Nabil.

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
  server keeps it current through its history keeper, and the keeper's lock stops two servers from
  keeping it at once.
- On a new computer the history comes by itself. The desk starts the first load (`cockpit/tools/first_load.py`) when it
  finds no history, and starts it again after any break until it is done. `npm run first-load` says how far it is, and
  starts it when it does not run. It loads every market from Kraken's archive files, then its trades up to now (a futures
  market from Kraken's futures candles), 8 markets side by side. Then it checks every market against Kraken's own hourly,
  4-hour and daily candles and builds again from Kraken's trades a candle that differs, and builds the market map. The
  status line says the step, the markets done of 73 and the time left. The status panel (click the status line) has one
  button that pauses the load, on a metered line for example, and the same button lets it go on. On this laptop the candles took about 11 hours and
  the map 3.5 more. Restoring a backup (below) is the fast way: minutes, then the keeper fills the gap to now.
- `python cockpit/tools/kraken_history.py backup [FOLDER]` makes a checked copy of it while the server runs (default: a
  `backups` folder beside the history, the 2 newest kept). An outside drive keeps it safe from a lost laptop.
- `python cockpit/tools/kraken_history.py restore FILE` puts a backup back, with the desk stopped. It checks the backup with
  SQLite's integrity check and that it holds candles. It moves the old files aside with the Berlin date and time in their
  name, never over them and never deleted, and asks first when they hold candles (`--yes` answers for a script). Start the
  desk again and its keeper fills the gap from the backup's last minute to now by itself.
- Everything this repo builds goes to `%LOCALAPPDATA%/nexus-trading-indicator/`: the logs and the market map. The one constant is in `cockpit/server/data_home.py` and `cockpit/tools/data-home.js`.
- The firm's account numbers (`cockpit/data/settings.json`), the trader's reviewed trades and the candle cache of the chart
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
