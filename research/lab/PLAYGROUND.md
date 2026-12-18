# The lab's playground

The trader's ask of 15 December 2026: a playground in the lab where he learns how to use his indicators, when an entry is
best, and where his stop and target belong, with the reason for each. True studies, not luck. On the markets with full
data, with all their history. One switch turns it on and off. Built by the session, then checked by fresh reviewers.

This file is the plan of the build. It is written before any code, and changed only with a line in its log at the end.

## What it is, in one line

At the touch, the chart shows where this market's past cases went, beside an ordinary minute, and the panel shows what
each of his entries, stops and targets did on those cases. Nothing on the screen ever comes from the day on the screen.

## What it never does

- It never names a best entry, a best filter or a best number. It never sorts by result. He picks, and it shows.
- It never reads a Check week, the blind year or the newest days. Cases come from the facts half of the Study days only.
- It never shows the day on the screen. Every market's case of that date is left out, because his coins move together.
- It never shows a group under 100 cases on 50 days. It says how many there are, and that the plan does not read it.
- It never changes a sheet, the ledger, his blind batches or his data in `cockpit/data`.
- It never shows anything after the replay's moment. The touch is read from the day's candles up to that moment, never
  from the map. The cone appears once the touch is known on the chart. "No line taken" shows only after 15:30 is played.
- It never reads a day after the day on the screen: cases, ordinary minutes and lines that mean nothing all come from
  earlier dates.
- It never runs a variant he has not named. LAB.md Step 5: each variant is named with its reason before its run, every
  run is a try, and his marks come from his first blind batch. So the results of an entry, a stop and a target show only
  for a mix he named with his reason, each one a line of tries, and only once batch 1 of that setup is traded.
- A split is a try (LAB.md Step 4). The splits already in the ledger (lines 1 to 13) are free to look at, one at a
  time: they were counted. Two of them together is a new split: he names it with its reason, and it is a try.

## The markets

BTC, ETH, SOL, DOT, XRP, LTC, DOGE and ADA. His word of 15 December: the three nearly full ones, and the five next. Read
together, or one at a time. The choice is one line in the ledger of tries, with his reason.

## The parts

### 1. The data: `research/lab/playground.js`

Read only. For each setup (Early, London, Late), every clean case of the 7 markets (the London card version 2, 18 December 2026) in the facts half, from
`runs/4-cases.jsonl` (its list, its facts at the touch). Then from the history, the case's own day only, Asia open to
23:59:

- **The start.** The 5m close where the touch is known (the alert). For Early Sweep, 08:00, as the plan reads it.
- **The path.** Each 5m candle from the start to 23:59: its high, low and close, in Asia ranges from the line, turned
  so that beyond the line is up.
- **Two baselines, the comparisons of Step 4.** An ordinary minute: the same market, a 5m close at the same place of
  the window, on up to 3 facts days in the 28 days before, never after (as many days as Step 4's 14 on each side), no Asia line taken yet. A line that means nothing: the case's
  own line moved by 25 to 75 percent of the range, crossed the same way. The same path for each.
- **What his tools did after the start**, to 15:30, each with its minute: the first 5m close back inside the line, the
  first 5m and 15m change of character back inside, the first 5m break beyond (a change of character or a break of
  structure), the first 15m gap each way (its edges), the other Asia line taken. Each is read when it is known: a break
  at the close of the candle that closes through a pivot already confirmed (`market.js`, one candle each side), a gap at
  its third candle's close (`fvg.js` knownAt), a liquidity level once drawn (touch-facts.js). Tools that fired before the
  start are not counted: for Early Sweep, nothing before 08:00.
- **The trades.** For each story, entry, stop and target of the menu below, the trade played by the platform's strict
  player (`engine/position-play.js` `playStrict`, the twin of `play_strict`) on the case's 1m candles: its R, how it
  ended, when it filled, how long it lasted, and how far it went against and for, in R. As in Step 5 a trade runs to its
  stop or its target, for up to 24 hours after 15:30. A trade still open then is open, counted apart. A trade that would
  run into a day of another part (a Check week) is dropped and counted as dropped. Those later minutes are read only to end
  a trade: nothing of them is shown.

Written to `lab/playground/<setup>.json` in the data home, with its stamp: the commit, the last day of the data, the seed.

### 2. The menu: his tools, in chart words

Fixed here, before the first run. A choice he adds later is a new line here and a new build.

| | Back inside (reversal) | Beyond (continuation) |
|---|---|---|
| Entries | At the alert. A 5m close back inside. A 5m change of character. A 15m change of character. A 15m gap, a limit at its near edge | At the alert. A retest of the line, a limit at the line. A 5m break of structure. A 15m gap, a limit at its near edge |
| Stops | Beyond the sweep's wick. Beyond the entry's 5m candle, or the gap's far edge | Beyond the entry's 5m candle, or the gap's far edge. The Asia mid |
| Targets | The Asia mid. The other Asia line. 1R. 2R | 1R. 2R. The nearest higher timeframe level beyond, known at the touch. The previous day's line beyond, when not yet taken |

- An entry is decided at a 5m close and in 3 minutes later: the alert leaves 40 seconds after the close, plus his 2
  minutes. A market entry fills at the open of that minute. A limit rests from then. A limit already beyond its price
  then fills at the open of its first minute, as the strict player fills a gap.
- The sweep's wick: the furthest point beyond the line from the touch to the decision's close. Stops sit one tick
  beyond their line.
- No floor on the stop: that would be a number of the session's. Every result shows the middle R and the middle half
  beside the average, and the share of the total that the best single trade makes.
- Entries end at 15:30, the plan's default. A limit not filled by then is cancelled. A gap closed through its far edge
  cancels its limit.
- A stop more than 3 percent from the entry is no trade. A target reached before the fill cancels the order.

### 3. The switch, the cone and the panel: `cockpit/web/lab-playground.js`

- **The switch.** One button on every lab chart, "Playground", off by default, remembered in the browser. Off, the chart
  and the lab's panel are exactly as before.
- **The cone.** At the start, drawn on the chart: the middle path, the middle half and 8 cases in 10, in a soft grey. The
  baseline beside it as a dotted outline in a second quiet tone. From the alert, the baseline is the ordinary minute. From
  the line, it is the line that means nothing. Marks at 15:30 and 23:59. Scaled to the day's own Asia range. The cone
  stops where fewer than 30 paths are left.
- **The scope.** This market, or the 7 markets. Always only days before this one. A market of the lab that is not one of
  the 7 reads the 7. The cone prints its cases and their days, and at each point how many paths are left: it stops under 30.
  The 7 markets move together, so every range of luck is drawn by whole days (`luck`, 90 in 100, tail 0.05).
- **Cases like this.** He picks one split of the ledger and one of its groups, as his chart shows it: the bias, a
  timeframe's swing, the line against a timeframe's EMAs, the board of levels, a level taken with the touch, the previous
  day's line. Nothing is picked by itself. Two splits together only once named as a try. The count, the days, and what came first by
  15:30 and by 23:59, beside the whole and the baseline, each with its range of luck from whole days, and the four recent
  years apart.
- **When his tools fire.** For each tool of part 1: how often it fired by 15:30, and its middle minute after the start.
  The replay's moment is marked on the same scale.
- **How far price went each way** (Step 4's last question, open now): from the start, how far beyond the line price
  went in the cases that then came back, and how far inside in the cases that went on, in Asia ranges.
- **Entry, stop and target** (Step 5, locked until batch 1 of the setup is traded). He names one of each from the menu,
  with his reason, and saves it as a try. Only then: the fills, the share of winners, the middle and average R with its
  range of luck, the trades left open and dropped, how far winners and losers went against before they ended, and the
  time to fill and in the trade. Never a table of every mix. A group under 100 fills on 50 days is not shown.
- **The count of tries.** The ledger's lines for the setup and the tries named here, against the 20 of the stop rules.
  The tries named here are kept in the lab's folder, and the session copies each into the ledger.

### 4. The anonymous deck: `pg-deck-<setup>`

- Days dealt from the facts half of the 8 markets, one case a date, by a secret drawn once and kept in the lab's folder.
  The market and the date are never shown: the address holds only its number, the candles come scaled so the day's first
  price is 100, the volume is hidden, and the chart's times show the weekday and the clock only.
- The server's route sends the candles of the case's day and the weeks before it, never past its 23:59.
- What it cannot hide, said plainly: the size of a price step against the price, and the season (the session hours move
  in the weeks when the US and Europe change clocks apart). The whole day is in the browser from the start, as on a batch
  day. The session could read the secret file. It never opens it.
- He plays the day. At the touch he says what his tools show, then his trade in chart words from the menu, or no trade,
  with his why. Saved before he plays on.
- Then the reveal: what the lab read at the touch beside what he said, his trade's result from the strict player, and the
  cone. The cone never shows on a deck day before his answer is saved.
- His record: how often his reading matched the lab's, for each tool, and his trades by his choices, with their counts.

## Edge cases

- No line taken by 15:30: no cone, and the panel says so once 15:30 is played.
- One 5m candle took both lines: no side, no cone, as the map says.
- The replay goes back before the touch: the cone goes.
- A timeframe change: the cone stays at its times.
- A day of a market outside the 7: the 7 are read, and the panel says why.
- A day with no case before it in the scope, or too few: the counts, and no numbers.
- A blind batch day: the playground opens only once every day of the batch is answered, so his blind record stays his.
- An Early Sweep day: everything starts at 08:00.
- The clocks of the weeks when the US and Europe change on different dates: the engine's own clock.
- A tiny Asia range: the cone is small. Nothing is scaled up.
- A stop 3 percent away or more: no trade. A trade open at 23:59: open, counted apart.

## Done when

1. The builder answers a hand-made day: its tools' minutes and its trades' R, written by hand first.
2. Two ways agree: the builder's race from the line on 1m candles equals `4-cases.jsonl` for every case of the 8 markets.
3. The leak tests pass: no case of the day on the screen's date, no case after it by default, nothing drawn before the
   touch, no candle of the deck past its 23:59, no market or date in the deck's address, page or answers.
4. The switch off leaves the chart as before: the lab's browser files pass unchanged.
5. Screenshots at 1440, 1024 and 390 are read and judged.
6. Unit, server, lab, lint and every browser file of the lab pass.
7. Two fresh reviewers, one on the code and one on the use, find nothing blocking.

## Log

- 2026-12-15. Written, before any code.
- 2026-12-15. A fresh review found 7 blocking problems. Changed: baselines from earlier days only, always only days before,
  splits counted as the ledger counts them, the trade results only for a named mix after batch 1, a batch locked until
  every day is answered, the deck's limits said, the trades held 24 hours as Step 5 holds them.
- 2026-12-15. His word: the cone follows the replay at the drawings' speed, and the touch is one confluence among others.
  Added: a third reading from now (LEDGER.md line 16), one split or one of his tools at a time, never both. The cone is
  worked out and drawn at every step, the panel's words at most every 300 ms (every second while playing). The deck's clock
  moved into 2008 (a past date reads as history, a date after today waited on live candles), its prices to three decimals.
- 2026-12-15. A second fresh review, on the use. Changed: the deck's answer is taken near the touch only and once, a named
  trade reads on every case of the 7 markets only, the leak warning only on the line and the alert, the tool cleared after
  15:30, the cone fainter where fewer than 100 paths are left, plainer words. Kept: the deck's history leaves out its own
  date only, so its counts never hint at the era, and it shows only after the answer.
- 2026-12-15. A code review and an adversarial test. Changed: no trade of the day before (it is held into the morning on
  screen), a deck day's own date and every unanswered deck day left out, the deck shuffled with a new key a request, half a
  year of deck candles at most and none in a market's first 30 days, a late or second deck answer refused, a made up try
  refused, the cone a candle to the left, nothing worked out while the switch is off.
- 2026-12-15. His word: the cone must be filtered by what his Nexus table reads, not by the clock alone. Added: each case
  carries its table (daily, 4H, 1H, 15m, 5m: internal, swing, EMA) at every 5m step, on closed candles and turned to the
  touch. The panel shows today's table at the step on screen, read the same way. A click on a cell keeps only the cases
  that read the same at the same step. A cell his chart reads otherwise, its candle still forming, is dotted. One condition
  is a look. Two or more read together (cells, a split, a tool) are one try, named with his reason before any cone or
  table shows, its name the conditions picked and never their values. Also added: from the step on screen, how far the
  cases like this went further beyond and back toward Asia, to 15:30 and to 23:59. The page's table against the builder's:
  73,440 cells of 28 cases, no difference. An address edited to another market or day reads nothing.

- 2026-12-16. Two fresh reviews of the table conditions. The code review: the page and the builder agree on 285,580 more
  cells, no lookahead. Changed: the server names only real conditions (one split with its group, one tool with its
  state, cells with their reading), his reason and the server's answer kept over every repaint, the try named is the one
  on screen, a failed candle request asked again, a cases file built before the table says so. The use review: the
  dashed edges follow the chart's own table as it arrives, the legend says why there is no cone, a mix too small to read
  cannot be named (it would spend a try for nothing), each condition's count alone shown before naming, "Table only"
  next to "Table and price" so a cell is not always cut by price too, the keyboard stays on the cell clicked, the line
  taken and its moment drawn, ticks for how far the cases went from here each way, on a phone the chart first and the
  panel under it (it covered Play). Kept: the panel reads the last closed 5m candle, so while playing it is one candle
  behind the replay's clock.

- 2026-12-16. Made simpler to read, at the trader's word ("too many lines and gray areas", "the tables are not human
  readable"). The chart is Simple by default: one grey band of 8 in 10, the typical day, and the typical day with no
  filter dashed. Detailed, under More, brings back the middle half, the quarters and the ticks. The panel opens on a
  summary: how many earlier days looked like today, how many are the coin's own, and how far they went each way as
  prices of today's chart (half reached, 9 in 10 stayed within). Each table cell shows how many days stay if it is
  clicked, faint under 100 on 50 dates. The other choices and numbers fold under "More choices and numbers", written as
  sentences. The lab's side panel takes the width he drags it to (280 to 720 px, kept as `nexusLabSide`). Undo: revert
  the commit.

### Limits

- The ordinary route answers for any of the 7 markets and any date before the day asked. It holds every earlier case, so
  a day of a check week or the blind year could be read by asking for the day after it. The page never does: it asks only
  with the day on its own chart.
- A market's first 30 days on Kraken are never dealt on the deck.
- A deck day takes its answer within 30 minutes of the touch, and only once.
- A cell's reading is the closed candle's. His chart's table counts the candle still forming, so the two can differ until
  it closes. The dot says where.
- 2026-12-18. The London card version 2: the playground reads 7 markets, BTC, ETH, SOL, XRP, LTC, DOGE and ADA. DOT is
  left out, for its gaps (73 in 100 minutes or fewer in the last Study year, the sheets 2.2). Its cases are built again
  on the seven, the files of before moved aside. The practice deck stays as it was dealt, from the 8.
