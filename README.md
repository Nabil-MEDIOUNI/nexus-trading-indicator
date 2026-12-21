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
- `cockpit/lab/`: the lab's scripts that count an idea on the history, its watch on live candles and its playground.
- `cockpit/tests/` and `cockpit/e2e/`: the unit and server tests, and the browser tests.
- `docs/`: notes for people. `simulator.md` and `simulator-design.md` say how the Simulator works and why, `design.md` holds
  the look's standing decisions, `build/` the Simulator's build plan, tracker and decision log, `research/` the trader's ideas.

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

## A new computer

Two ways, both with nothing to fix by hand. Install first (above).

From nothing:

1. `npm run background:on`. The desk starts now and at every logon, its icon beside the clock.
2. Open http://localhost:1111. Until every market is loaded, checked and mapped, each page shows one screen: the five steps
   of the first load, the step under way with its count and the time left (until a clock time), and the steps to come. Help
   and Settings stay open. The top bar shows the step and its percent. On this laptop the whole load took about 15 hours.
3. The desk opens by itself when it is ready, then makes its first backup set.

From a backup set (the fast way, minutes instead of hours):

1. Copy a set folder (`nexus-backup-<date>-<time>`, the history, the market map, your data and your setups, about 17 GB)
   from the old computer or the outside drive that holds its copy.
2. `python cockpit/tools/kraken_history.py restore <the set folder>`. It checks both files before it moves anything.
3. `npm run background:on`, then open http://localhost:1111. The screen says "Catching up" while the keeper fills every
   market from the set's last minute to now, and the map goes on from where it ends. The desk opens when every market is
   current.

After the computer was off or asleep, the same happens by itself: the desk catches up, the screen says so with the count
and the time left, and the pages open when every market is current again. A backup set that came due while it was off is
made once the desk is ready again.

To know it works before you need it, rehearse it on this computer:

```
npm run rehearse -- --from newest
```

It clones the last commit into a folder of its own under the temporary folder, installs, runs the doctor, restores the newest
backup set, and starts a second desk on a free port with its own history, map and backups. Your desk on 1111 is never
touched. It passes when that desk is ready, its history is current to the last minutes, every page answers, and it has made
and read back its own first backup set. One line a step, with its time, ends in PASSED or FAILED. It needs about three times
the history's size free on the disk, and removes its folder when it passes (`--keep` keeps it). `npm run rehearse` alone
rehearses a clone from nothing: the whole first load, so give it `--hours 72`.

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
  top bar says the step, its percent and the time left. The status panel (click it) has one button that pauses the load, on
  a metered line for example, and the same button lets it go on. On this laptop the candles took about 11 hours and the map
  3.5 more. Restoring a backup set (below) is the fast way: minutes, then the keeper fills the gap to now.
- The desk makes a backup set by itself: the first once every market is ready, then one a week, and one that came due while
  the computer was off once the desk is ready again. A set is everything a new computer needs to start as this desk, of one
  moment, in a folder `nexus-backup-<UTC date>-<time>`:

  | In the set | What |
  |---|---|
  | `kraken-history.sqlite` | the 1m history and its higher candles |
  | `market-map.sqlite` | the market map |
  | `desk-data/` | your data: `cockpit/data` (settings, reviews, Backtest and Forward trades, accounts, drawings, alerts), less the chart's candle cache, which fills itself again |
  | `setups.json` | the setups the detector watches |
  | `backup.json` | when it was made, from which commit, how far each market reaches, and every file's size and SHA-256 |

  Not in it, on purpose: the phone's alert topic (`NEXUS_NTFY_TOPIC`, set it again on a new computer), and the logs.
- Where the sets live. One beside the history, in `%LOCALAPPDATA%\nexus-cockpit\backups`: back in minutes after a bad file,
  an update gone wrong or a mistake. And a copy in a folder you name in Settings, Your data, Backups (Google Drive for
  desktop, an outside drive or a shared folder): it survives a dead disk or a lost laptop. The keeper
  copies each new set there, checks every file against the record, keeps the newest there too, and waits for a drive that
  is not plugged in. Only the newest set is kept in each place, and only once the new one is whole. Nothing else in either
  folder is ever touched. A set is never made or copied without 5 GB to spare.
- The status panel's Backup row and the Backups card in Settings say when the last set was made, how far it reaches, its
  size and folder, where its copy is (or why it is not), and when the next is due.
- `python cockpit/tools/kraken_history.py backup [FOLDER]` makes a set by hand, in FOLDER if you name one.
- `python cockpit/tools/kraken_history.py verify SET` checks a set, every file against its SHA-256, and moves nothing.
- `python cockpit/tools/kraken_history.py restore SET` puts a set back, with the desk stopped. Every file is checked against
  the record first, and nothing moves if one differs. Then the history, the map, your data and your setups. What was there
  is moved aside with the Berlin date and time in its name, never over it and never deleted, and it asks first when it holds
  candles or data (`--yes` answers for a script). A backup file of before (one `.sqlite`) still puts back the history alone.
- Delete everything (Settings) takes your data out of every set too, here and in the copy, and the sets still check.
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
