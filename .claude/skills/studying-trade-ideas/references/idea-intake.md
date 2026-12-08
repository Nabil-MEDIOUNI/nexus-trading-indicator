# A new idea: from the trader's words to the /loop line

The trader tells the whole story in one prompt. The study creates everything itself and ends the intake with the one
line the trader pastes. The trader writes no file and marks no trade. Do the steps in order and tick them.

## Contents

- The checklist
- 0. Where the idea lives, and its desk
- 1. Its name
- 2. The concepts, the trader's words and the first rules
- 3. The universe: every possible trade
- 4. The first read: what the market did there
- 5. Its class, its reason, its style
- 6. Fill the idea's files
- 7. Hand over: the numbers and the /loop line
- On the platform: the Backtest page and the main folder

## The checklist

- [ ] The idea's worktree and desk run (section 0)
- [ ] Its name (section 1)
- [ ] Every concept it uses is confirmed, else the open questions went to the trader (section 2)
- [ ] `prompt.md` and the intake section of `rules.md` committed, the sealed year written (section 2)
- [ ] The universe counted, by market and year (section 3)
- [ ] The first read and the teacher trades, before the sealed year (section 4)
- [ ] The class, the reason, the order (section 5)
- [ ] The five files filled and committed (section 6)
- [ ] The advisor asked once, if the session has one (`SKILL.md`)
- [ ] The reply with the `/loop` line (section 7)

## 0. Where the idea lives, and its desk

The trader runs the session in the workspace: the folder that holds the project repo `nexus-trading-indicator/`, this
skill (`.agents/skills/`) and the idea worktrees beside the project. Nothing of the skill is copied into an idea folder.

- **A prepared folder.** When a `play-` folder beside the project has no idea of its own in `docs/ideas/` yet, use it,
  with the branch and desk port it already has.
- **Otherwise make one.** From the workspace: `git -C nexus-trading-indicator worktree add ../play-<name> -b <name>`,
  then `npm ci` inside it. Never build an idea in the main folder.
- **Every command of the idea runs inside its folder:** its scripts, its commits, its desk.
- **Its desk** is a server of its own on the first free port from 1112 up (1111 is the trader's), with its own data, no
  history keeper and no detector. The study starts it itself: `npm run desk:on` in the idea's folder (checked with
  `npm run desk:status`), or, where those scripts are missing, `python cockpit/research/ideas/lib/idea_desk.py on <idea>
  <port>`. It stays running for the replay chart. Any other probe is stopped by its pid when done.

## 1. Its name

A real name in the trader's language, two to four words: its window and its event. `<idea>` is that name as
`play-<window>-<event>`, the same everywhere: the folder, the branch, `docs/ideas/<idea>/`,
`cockpit/research/ideas/<idea>/`, `%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`, the filter on the Backtest page. A
number never stands for an idea.

## 2. The concepts, the trader's words and the first rules

1. **Read the concept library first:** `docs/concepts/README.md` and every concept the idea's words name. The idea uses
   only concepts in state confirmed or later. A concept it needs that is still learning goes back to the trader as its
   open questions (`learning-from-reviews.md`) before the idea is counted.
2. Create `docs/ideas/<idea>/` with the five files of `assets/idea-files/`.
3. Copy the trader's prompt into `prompt.md`, section 1, word for word, and fill section 2 (folder, branch, port).
4. In `rules.md`, the intake section, before any count: each condition of the words on its own line, the slot (below),
   the steps of the count in the trader's order, how "continued" and "reversed" are decided and over what time, and the
   sealed year: "the last 12 months, from <date> to <date>, are the exam, read once at the end".
5. Commit. Then the scripts, then the runs.

Ask the trader only when a condition cannot be counted at all (a window with no hours, a level the Cockpit has no
definition for). Ask once, in chart words, and keep working on the rest meanwhile. Everything else the study decides
itself, with the reason in `rules.md`.

## 3. The universe: every possible trade

The research starts here, before any rule is tuned. A worked shape: an idea says a session takes the previous
session's level, a level never touched before. The markets times the days give every slot. Take out the days the level
was touched before the session. Take out the days the session never touched it. What is left is every possible trade.

- **The markets:** the 73 of `cockpit/engine/markets.js`, only those. Each has its own first day (`since`): a young
  market has fewer years. Count and report by market and year so a young market is visible.
- **The candles:** the trader's Kraken 1m history, read only, current to the last full day (`market-data.md`). A gap is
  named in the report.
- **A slot:** one market, one day, and one side when the words allow both sides. Written in `rules.md` before the count.
- **The steps:** each condition in the trader's words removes slots, in the trader's order, counted by year and market.
  The shared code is `cockpit/research/ideas/lib/` and `cockpit/engine/`.
- **What is left is the universe:** the idea's possible trades, in total, a year and a market. It is the trade target.
  The book aims close to it, and every group it skips is named with its reason.
- Write the count with its command in `rules.md` and in the aim table of `progress.md`. The method is
  `levels-universe-and-pace.md` section 2. Counting the universe reads no outcome, so it covers the sealed year too.

A count that takes long runs detached (`speed.md`). The intake still ends with the handoff, and the first round reads
the count.

## 4. The first read: what the market did there

On every event of the universe **before the sealed year**, and before any setup is built (`reading-events.md`):

- **What happened after**, by the rule written in step 2: continued beyond the level, reversed, retraced, swept both
  sides, stalled. The share of each, by year and by market.
- **The whole story, not one candle:** top down from the weekly and daily to the 15m and 5m, with the tools of
  `SKILL.md` only.
- **The teacher trades first** (`teacher-trades-and-checklist.md`): the trader's trades held by the confirmed concepts,
  read top down on the replay chart at their moment. From them the first written checklist, one frozen definition a
  line. Then the checklist runs on the same days: it must find them, and every lookalike it also fires on is listed with
  its loss class before any backtest.
- **What would have broken a trade:** the stop hit before the target traded (the stop), a late or early entry (the
  entry), a target the move never reached or passed far beyond (the target).

This read becomes the map's first rows: the categories worth building, each with its reason in chart words.

## 5. Its class, its reason, its style

- **The reason:** one or two sentences on who is on the other side and why they lose there. "Stops rest beyond an
  untouched session high, their fills push the price, then the buyers are gone" is a reason. A shape is not a reason.
- **The class and its killer**, read first in the losers:

| Class | It bets on | Its classic killer |
|---|---|---|
| Momentum | a strong move goes on | the move was exhausted and reverses after the entry |
| Trend | a trend carries on | the trend ended, the market chops, the entries come late |
| Mean reversion (a sweep and reverse, a fade) | price returns toward its range | a strong trend day that never comes back |
| Pattern | a repeating shape | the shape changed over time |

- **The style:** a day trade, held to the trader's criteria (`trading-styles.md` for how its orders fill).
- **The order as the platform places it:** the order type and when it exists, the stop, the target, the fill model
  (`research-protocol.md`). A trade ends at its stop or its target, never by time.

## 6. Fill the idea's files

| File | Holds |
|---|---|
| `prompt.md` | the trader's words (section 1), the status, what each wake reads |
| `rules.md` | the dated rules, the universe count with its command, the register of tries, every rule before its run |
| `map.md` | every lever and category, open or closed, with the reason |
| `ledger.md` | one entry a round: the bet, done, measured, learned, decision |
| `progress.md` | the aim table with this idea's numbers, the exact next step, what runs, what to do with each outcome |

Commit them with the code that made the count. Every commit header is 100 characters at most, the hooks always run.

## 7. Hand over: the numbers and the /loop line

The reply to the trader, short and in plain words (`conclusions-and-reports.md`):

- the idea's name, folder and desk port,
- the universe: the possible trades in total, a year and a market,
- the first read: what the market did at the event, in shares, with the categories it suggests,
- the line to paste:

```
/loop Read docs/ideas/<idea>/prompt.md and run it from where docs/ideas/<idea>/progress.md says, until the idea is done.
```

From there every round runs by the checklist of `SKILL.md`, until the stop judge allows the end.

## On the platform: the Backtest page and the main folder

- **The event is built on the Cockpit's own engine,** never on pictures or a separate copy. A tool the engine lacks is
  matched with TradingView first (`new-indicators-and-strategies.md`).
- **The Backtest page shows the current book after every round:** every idea's book goes in one import
  (`cockpit/research/ideas/lib/post_books.py --post`), filtered by its idea. Each trade names the chart indicators its
  rules use (`uses`, for example `["sessions", "breaks"]`), so the Backtest chart shows what the rules saw. A family that
  does not hold is shown under its name, marked "does not hold".
- **Inside its folder the idea is built as if it ran:** its book on its own Backtest page, its part in Help ("how it
  works"), its setup for the detector once the book is final.
- **Nothing of it comes into the main folder** until the trader confirms he wants the idea. It never edits another
  idea's code, data or docs. What it learns that every idea needs (a concept in the engine, a filter on the page) is
  offered to the trader as its own change, tested on its own.
- **Clean up at the end:** probe servers, data copies, screenshots out of the workspace, the handoff written
  (`clean-implementation.md`).
