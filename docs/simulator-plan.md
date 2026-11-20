# The Simulator: the build plan of the foundation

The steps that build the foundation of `docs/simulator.md` (The build order, step 1), written on 2026-11-20. The design
decides what is built. This plan decides in which order, how each step is tested, and when it counts as done. When a step
teaches something that changes the design, the design changes first.

## What the foundation gives the trader

He opens the Cockpit and lands on the Simulator. He creates a game, sets every part of it, reads the summary and locks it.
The home shows his game and its path: level 1 open, the levels after it visible and locked, each with what unlocks it. The
top bar says which game he is in. He reloads any screen and lands on the same one. Beside the Simulator only the Chart,
Settings and Help are visible. Nothing else in the platform broke.

Not in the foundation: playing a day, the talk with Claude, the lessons and exams of level 1, the account played by
Kraken's rules. They come with level 1 and the levels after it.

## How every step is done

- In the `simulator` folder, on its branch. Tests first: each behaviour has a test that fails before it is built.
- Done means: its own tests pass, unit, server, lint and every browser file pass, a fresh reviewer who never saw the work
  finds nothing blocking, and the step is committed on the `simulator` branch.
- Merged into the main folder and pushed only when the trader says so.
- The trader's server on 1111 and his data are never used by a test. Each test has its own server and data folder.

## The steps

### Step 1. The home and the path, to look at

A clickable page at `/simulator` with made up games: the game picker, the path with its nine levels and the career (finished gold, the
current one highlighted, the locked ones greyed with what unlocks them), the practice corner, his five measures and the
system's stage at the side, the empty state when no game exists yet. Nothing is stored and nothing behind it is built.

- Checked: it renders at phone, tablet and desk width with no sideways scroll and no layout shift, every control is reached
  by keyboard, the empty state follows `emptyState`, it reuses the shared controls.
- Done when the trader has looked at it and said it is right. His changes are made here, while they cost minutes.

### Step 2. The event log

`cockpit/server/simulator_events.py`. One append only file of events a game, in the trader's data folder
(`cockpit/data/simulator/<game id>/events.jsonl`, never in git). An event holds its id, its type, its schema version, the
Berlin time, the idempotency key of the request that wrote it, and its data. An event is never changed or removed. What a
screen shows is read from the events (the game's current state is built by reading them in order).

- Tests: an event once written reads back the same, a write with a key already used returns the first result and writes
  nothing, a last line cut short by a crash is left out and reported while every whole line still reads, an event of an
  older schema version still reads, two writes at once both land whole, a game of thousands of events reads fast.

### Step 3. The games' API

`/api/v1/games` (the list, a new game), `/api/v1/games/{id}` (one game), its configuration while it is a draft, the lock
that starts it, archiving (never deleting). Every write carries an `Idempotency-Key`. The server checks every value of the
configuration against the parts of the design (the eleven locked parts) and answers with what is wrong in plain words.

- Tests: a locked configuration cannot be changed by any route (each one tried), a draft can, a value outside its allowed
  set is refused with its reason, a double click on Create makes one game, an archived game is still read and never dealt.

### Step 4. Setting up a game

The screen that sets each part before Start: the goal, the markets (the learning set, the test set, each market's record
of history), the days, the windows, the chart's timeframes, indicators and drawing tools, blindness, the account, orders,
Claude, mastery, graduation. It starts from the first game's settings of the design. A summary shows everything before
the lock, and says that a locked game cannot be changed.

- Tests: every part saved and read back, the lock asks once and then holds, a reload in the middle keeps what was set, the
  summary equals what the server stored.

### Step 5. The home with real games

Step 1's page reads the server: Continue, New game, archive a game and start over, the path of the game with its levels
and their states from the events, the top bar's switcher of the game and its level. The levels and what unlocks each come
from one definition the server reads.

- Tests: a new game shows level 1 open and the rest locked with their reasons, switching games changes the path and the
  top bar, an archived game leaves the picker but its events stay, every address reloads to the same screen.

### Step 6. The frame

The Simulator becomes the home (`/`). The rail shows the Simulator, the Chart, Settings and Help. Live, Backtest, Forward,
Accounts, Statistics, Improve and Reviews leave the rail: their code stays, and they come back under a graduated system's
address (`/systems/<id>/live` and the others). Their old addresses lead to the Simulator. "Pause the system" shows only on
a system's pages. The footer says how current the history is. Settings gains the games, Help gains how the Simulator works.
`CLAUDE.md` and the browser tests follow the new frame (the system pages are tested under a test system's address).

- Tests: the rail holds four entries, an old address lands on the Simulator, a system's page works under its address for a
  graduated test system, the top bar's pause shows there only, the footer's time follows the history.

## Edge cases the steps must hold

A game created twice by a double click, a configuration changed after the lock by the page, by the API or by editing a
request, a crash in the middle of a write, a reload on every screen, a game made by an older version of the platform, no
game at all, many games, an archived game, a phone screen, a slow server.

## Open points, settled when their step comes

- Kraken Prop's own rules (when its day starts, an open position at the 3 percent daily loss, copying trades between
  accounts) are checked on Kraken's pages before level 3, where the account is played.
- A game's id: short and random, its name chosen by the trader.
