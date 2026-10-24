# Changelog

Kept at the trader's request from the edge program (D142) on. The decision log in `docs/cockpit.md` section 0.3 holds the reasons;
this file lists what changed, newest first. Plain English, Berlin time.

## Unreleased, branch `best-trade`

### D182, accuracy of entries, setting up and the page's speed (2026-10-24 night)

- A 5m candle counts as closed only when its last minute is stored. A run read XRP before its 20:09 minute was in and entered at the 20:08 close (1.2737 instead of 1.27573). The server now waits for every coin's minutes before a run, and the detector never reads past them.
- Setting up shows from a window's first candle (D180). A structure break setup has no setting up stage by its rule. Replayed over the last 24 hours on today's engine (289 runs, 15 coins): every one of the 19 trades on a take showed its setting up row before it entered, 10 minutes at least, 40 in the middle; no shown position moved; each of the 892 setting up rows that ended said why.
- The chart's set up band says when the level was taken and how long before the entry (it said "Set up 19h 30m", which read like a setup forming for 19 hours).
- Lines start at the first 1m minute that reached their price, on every timeframe.
- A setting up alert leaves the bell when its row no longer sets up, so no alert opens a page that shows nothing. A setting up row that ended stays 30 minutes on Live, in its own section with its reason.
- Price alerts work with no page open: the server checks them every 10 seconds on the newest minutes and sends a Windows notification.
- Catching up is said once, in the top bar's status chip. Live keeps its rows and refreshes them while it runs.
- Opening a trade from Live, an alert or a link shows it at once from its own record. The detector's runs give way to the page.
- Live, its window cards, its footer and Forward count the same trades: the ones the system takes, one per take and one per coin at a time, each on the day and in the window it entered. A reading the system does not take is named on its take's page, not counted on Live. Yesterday's last window up to 02:00 is today's first card. The footer says Forward test today; the top bar's Today is your account.
- Help is a page: How it works in its three parts, then every setup family by rank, each with its picture, its steps in words, its variants and its years, at its own address. The page stands still, its contents and its part scroll on their own.
- The chart's time axis runs on past the last candle, with its marks and the crosshair's date and time, as TradingView's does.
- Every clickable thing shows the hand, the coin chips in Settings included. The name box of a review fits its words after a reload.

### D181, a setting up row's position follows its trigger (2026-10-24 evening)

- A setup setting up draws its expected position at the close it waits for. When a newer swing point moves that close (BNB: from 717.21 to 719.09, as TradingView's candles have it), the position moves with it and the row says from where and when. It stayed at the first swing point before, away from its own trigger line.
- The server never saves over a file it could not read (the forward record, the settings, the notes, the alerts, the setups' scripts): it says the file is busy and tries again. Every file is on the disk before it replaces the old one.
- Errors come in plain words with a code: a store that is busy is a 503, a script that crashed or ran too long says so, its traceback stays in the server's log. Screenshots are kept only as PNG or JPEG. Delete everything says which files another program held.
- Settings never shows or saves defaults when your settings could not be read. The Improve page shows the server's own reason. A drawing that was not saved says so. Alerts that could not be read keep the last list.
- The server and the test runs are clean: no warning, no traceback, no unclosed file or connection.
- The line of the close a setting up trade waits for starts on the candle that made its swing point. It started at the take, in the air (BNB, 24 Oct: at 17:00 instead of 19:10), because the server dropped that candle's time. Takes effect after a restart of the server.
- A trade's position, entry, stop, target and exit mark sit at their exact minute inside their candle on every timeframe, the same as the drawing tools. A forming trade's position is drawn at its own timeframe's next close, whatever timeframe you view.
- Opening a trade that is folded under another reading of the same take selects that row in the list and scrolls to it.

### D180, the walk of D179 (2026-10-24 afternoon)

- Setting up shows from a window's first closed candle. It showed only from minute 30 of each window (a rule for a whole window read on a window still running), so a setup taken before the window, or one that turned early, seemed to appear from nowhere.
- Your trade closes the moment a wick touches its stop or target: the server reads its coin's newest minutes every 10 seconds, the one still forming included, and Live, the chart and the alert follow within seconds. A close showed 1 to 3 minutes late before.
- A limit order's trade counts from its fill, not its order.
- Alerts say what to do or what happened: the entry, stop and target when it enters, the level, the minute and your account when it closes. Each kind has its icon and colour and its own sound, and your trade's entry or close is its own desktop notification.
- Live keeps its columns and adds Closes today beside Open R: of the backtest's trades of the setup and its stop size that ran this long, the share that closed before midnight. A setup not entered yet shows it as if it entered now, in grey. Your trade and Next show each setup's rank and keep their header at the top.
- The Chart's Live trades draw the picked trade's whole position, framed from its entry. Leaving the panel gives you your chart back as it was.
- Plan of the day in three short parts: the day's windows, your day, the setups now.
- How it works keeps one height on every tab, and its three diagrams are redrawn: every arrow ends at its box, no label on a line.
- Forward and Backtest open in 0.4 seconds (2.2 before): the list loads without the backtest's facts, a trade's whole record comes when it opens, and large answers are compressed.
- On a phone the bottom bar's words never run into each other.
- No other site can show the Cockpit in a frame. `npm audit` is clean and runs in CI.
- Removed what nothing used: the old Journal home script (it asked the server every 30 seconds for nothing), an engine file and 378 style rules.

### D179, the scout and the bodyguard (2026-10-24)

- The system is two parts. The scout finds every setup, forward tests every one and measures each setup. The bodyguard (your book) protects your account and only reads what the scout found. A test proves your book never changes a scout file.
- The best trade study, its rules written before it ran: choosing the best trade by value, or waiting for a better one still setting up, does not beat taking the first trade that enters. Neither brake near the floor wins, and neither does easing off near the goal or risking less after a losing day. Live keeps first come. Every number is in `research/autopsy/00_rules.md`.
- Your account works like the account you trade: the day starts at midnight Berlin time (it was 00:30 UTC), the day's loss is counted against the balance the day started with, and a trade may at worst touch the floor, never cross it. When the account passes +10% or touches the floor, a new one starts at that minute.
- The Accounts page (in the rail): the account running now with its path from the floor to the target, and every account, each opening to the trades it took.
- Live's head is a dashboard: your account with its path, today against your day limit, and the forward test. The footer carries the system's state: the day's forward trades, the last check, the prices, the log, when the day resets, the next check.
- The top bar shows your account and today's result on every page but Live, and a Pause button beside Live: paused, the detector looks for nothing new until you resume.
- Settings has Start fresh: the forward test, every review, the bin and your accounts go for good, a new account starts. The setups, families and backtest stay, and a copy is kept in backups first.
- Alerts speak only for your own trades: one to take, entered, closed, and the day stopped. Every other detection is silent.
- Today's log: any day with the arrows, filters for your trades, setting up, entered, closed, no trade and the checks, with their counts, a coin filter and a search. Your own trades are marked, and each setup links to its trade.
- The rail in three groups: Live, Chart, Accounts; Forward, Reviews, Statistics; Backtest, Improve. On a phone every area stays in the bottom bar.
- A live trade opens on the live price and follows it. The position's green or red block moves with the price. A replay played to the present follows the live price again by itself. The replay plays 10 candles a second by default.
- A trade's page shows its timeline (level taken, entered, closed, with the time between), and its chart draws how long it set up.
- The chart never stays empty: a price scale dragged on other prices comes back on the candles by itself, as Reset chart did.
- Statistics marks a family whose last 30 forward trades sit clearly under its backtest (Fading). Improve from the losses only reviews such a setup; one bad week is not a reason.
- Live's Since column says the date of a trade from an earlier day (22 Oct 08:30, today's the time alone) and, under it, how long the trade has run; its tooltip gives both in full.
- Live's footer: every icon sits on the middle of its words on the screen itself (the icons sat up to a pixel low because the font draws its letters high in the line), checked on the drawn pixels at 125 percent.
- Settings lines up: in every card the description and the controls start on one left line, and in the account's fields the inputs of a row sit level whatever their labels' length.
- No fee is modeled anywhere any more: the Journal's results are in R, as everywhere else.
- A request that fails says so where its data would be and keeps what was shown. The CI also builds the production bundle.

## Unreleased, branch `system-v2` (made from `edge-program`, which stays as it was)

### D178, one trade at a time (2026-10-22 evening)

- Your book holds one trade at a time, as you trade with the full account. The next trade is yours only once it closes. Settings has Trades open at once.
- Live opens with your account in five tiles, then Your trade and Next as small rows in the table's look, with the price, the open R and the progress bar. The trade you are in is no longer repeated in the table below.
- A grey band separates your book (the tiles, Your trade, Next) from all the detections below.
- Every section of the table folds by clicking anywhere on its row. Setting up (the new name for Forming) starts folded.
- The list beside a trade opens scrolled to that trade.
- Every entered trade says how long it took to set up, from the level taken to the entry, in the list and on its page.

### D177, your trades and the system's (2026-10-22 afternoon)

- Live has a strip under the killzones: your account on its path from the floor to the target, today's result, the risk in use and the room left.
- Your trades: a small table in the same look, one instruction a row (Wait: enter at a close, Place a limit order, Enter now, In your trade). It follows your budget: 0.5 percent a trade, at most 2 percent a day with the open trades counted at their stops, the risk halved under the brake.
- All detections stays below as before, Forming folded shut, each row marked Take, Wait or Skip with its reason.
- Alerts speak only for your trades, once when one is to take and once when it enters. Everything else is silent.
- A correction: under your limits the system wins 59 percent, not 63.6, and 1 percent a trade fails one evaluation in five on days when open trades lose together; 0.5 percent a trade with a 2 percent day passed every weekly start of the four years.

### D176, the forward test counts what the system trades (2026-10-22 day)

- One trade per take and one per coin at a time in the forward test, Statistics and the family records, as the backtest counts. A second setup's reading of the same take stays on its page, which says why it is not counted.
- Blocked is your risk rules at the moment a trade entered: a skipped trade no longer counts as open, the reason names the trades that were open, and the tooltip says what to do.
- Live marks every open trade: no badge when the system counts it, Blocked, or Not counted when the coin already had a trade.
- C2 and C4 are back with their forward winners. The system keeps every setup that has a forward winner or a trade open: 347 setups, 14,721 trades, 60.6 percent, every year 60.4 or more.
- The ticket's numbers sit cleanly in their box. Statistics has its tiles on one line, the curve full width and the tables in columns without holes. Improve shows one box once a run is used.

### D175, the system of 367 setups (2026-10-22, 04:00)

- A fourth search: each window against the same session yesterday, and the windows between the killzones against yesterday. Its rules were written before it ran.
- The gate keeps every running setup that has a forward winner, as long as it still meets the criteria on its own. Your forward winners never leave with an improvement.
- The system that runs now: 367 setups in 87 families, 15,118 backtest trades in four years as one trade per take and one per coin at a time, 60.6 percent won, every year 60.4 to 60.7, both coin groups over 60.4. The detector replayed over 7 days takes exactly the trades the backtest holds (233 of 233).
- Your choice to make: under the 1R day stop the 251 setups of D174 pass the evaluation slightly more often (98.6 against 97.3 percent of start days). They are backed up and can come back in one step.

### D174, the system of 251 setups (2026-10-21 night)

- Live for a reader in a hurry: the list in two sections, In trade then Forming. A live trade's page is one line (what to wait for), its numbers, why in one sentence and the backtest record. No setup codes, no lists of conditions.
- The chart draws a forming setup's position with the Long or Short tool, one candle after the present, and moves it on at every new candle, so no candle stands inside it before the entry. Every forming setup has a position: one whose stop is over 3 percent away is drawn and says it is no trade.
- A shown position that a later run no longer gives ends the setup with its reason, instead of vanishing from the chart.
- Two new searches on the honest base: the early take and the limit entry, then yesterday's sessions and yesterday's range as levels, with Asia traded too. Each search's rules were written before it ran, each with a shuffled control and the random baseline.
- The system that runs now: 251 setups in 60 families, 13,070 backtest trades in four years as one trade per take and one per coin at a time (5,175 before), 60.7 percent won, every year 60.5 to 61.1, both coin groups over 60, every setup at least 10 points over random entries. The detector replayed over 7 days takes exactly the trades the backtest holds (172 of 172).
- The gate now picks each take by the same rank Live uses, with half a point of margin over 60, so the system as traded is the system that was judged. Each family shows its own trades in the system.
- The Backtest list holds the system's trades, all four years.
- Asia is on Live's cards, in the top bar and in Help. The new conditions read as sentences on a trade's page.

## Before that, branch `edge-program`

### D173, the next version begins (2026-10-21 evening)

- A setup that joins during the day only takes trades from that moment: no trade from earlier in the day shows up as if it had been live (ATOM L201 did). Retiring a family now also stops the live detector, not only the import.
- A trade once shown keeps its entry, stop and target. A trade shown later than two runs after its entry says so on its page and in Today's log.
- Check the system takes about 2 minutes: yesterday and today as Live showed them beside the same days replayed. The hour long replay runs only as a deep check.
- Notifications without a page open: the server sends a Windows notification when setups start forming (forming only, as you chose). While a page is open the page rings.
- Every family and every setup has a number: #5 on Live's groups and in the lists, "Family #13 of 19, setup L217 #17 of 51" on a trade's page.
- The risk gate as a label: Blocked on Live with its reason (the day's 1R lost, three trades open on one side, five trades in a day; the caps in Settings). The forward test keeps every trade.
- A forward loss's page shows what stood apart from its setup's winners and what each change tried would cost the winners.
- The research knows two new things, not yet in any setup: the limit entry at the middle of the turn (a position fixed at the turn's close, waiting for a wick) and the early take (the level taken before the window, the turn inside it). The second search runs on them.
- The list rows show the rank chip above the setup's name, the name on its own line.

### D172, the live detector sees what the backtest sees (2026-10-21)

- Fixed: the live detector knew only order blocks, FVGs and equal highs and lows from its recent candles. One that stood for longer was unknown to it, so it missed trades the backtest holds (2 of 81 in 14 days). It now carries every zone standing from the whole history, and it takes exactly the trades of the backtest.
- Forward can show the trades of setups that left the detector (they are kept, marked Setup left). Before, they vanished from the page with no way to see them.
- A forming setup shows only the candle close its variants wait for (no 5m price when they confirm on the 15m), each variant with its conditions, and says that the close lets the conditions be read. When it ends without a trade, it names the condition that did not hold and what it was.

### D170 and D171, an honest backtest and the system that meets your rules (2026-10-21)

- Fixed a look into the future: the stop of a sweep reversal was measured up to the first close back inside the level, which could be after the entry. Live, a trade could leave the list after its entry; in the research, two conditions knew later prices. Both now read the sweep's extreme up to the order.
- On the honest data the 91 setups won 54.6 percent, under your 60 in every year. The detector now runs the 51 that meet your criteria: 61.7 percent, every year 61 to 62, about 3.5 trades a day, each beating random entries by 15 points or more. The forward trades of the setups that left are archived, never deleted.
- Fixed: the L setups' backtest trades stopped on 17 October, so 7 forward trades were missing from the Backtest list. They are all there now, each with the same result as its forward trade.
- The Improve page fits one screen: the three steps side by side, each result in its own tab.
- How it works, What to do: a picture of who does what and eight short steps, each with a real picture of the page and the button to press ringed.

### D169, your rules, every trade caught, improving from the losses (2026-10-20 night)

- The backtest judges by your criteria: 60 percent in every year. The 62 percent was a margin added on top, never one of your rules.
- After the laptop was closed for a day or a week, the system looks back over the whole time again and again until every coin's candles are complete, so no trade of those days is missed. The top bar says Catching up and how far the candles are.
- A job that runs in the server (the backtest, the check, improving from the losses) shows in the top bar with a spinner and its step, on every page, through a refresh. A click opens the Improve page.
- Statistics' System view counts each day once: the backtest until the forward test began, then the forward test.
- Improve from the losses: for each setup with forward losses, what stood apart at each loss's entry, and the proposals (a condition more, other exits, the same take traded the other way as a new setup), each judged on the four years by your criteria and by the forward rule. Use it only where both hold.
- Fixed: from 22:46 every check of the detector failed on a setup that ended without a trade; the research's market tables had not moved since 17 October, so the backtest read stale facts for the days since (Run the backtest now builds them again, about 80 minutes).

### D168, you improve the system by buttons (2026-10-20 night)

- Nothing improves by itself any more: no nightly backtest, no nightly check. What still runs by itself is the market: the detector's check every five minutes and a trade ending at its stop or target.
- A new Improve page: Run the backtest (about 50 minutes, no Claude) sets its result beside the setups that run now, and Use it is offered only when it meets the bar and no forward winner would be lost. Check the system (about 50 minutes, no Claude) replays the detector, checks every entry and exit against the candles, and checks that the Backtest list holds every forward trade of its days with the same result. Every run is kept in a history.
- Testing a change to a setup now replays its forward trades too: Use it only when every forward winner stays a winner and every forward loser is gone or turned into a winner.
- How it works has a second tab, What to do: the path of buttons in order, what you see and how long to wait.
- Live's footer opens Today's log: every check, every setup that started forming and how it ended, every entry and exit, at its minute.
- Every button that asks Claude says Claude on its face.
- Fixed: the backtest judged the system on an incomplete trade list (the 91 setups are 61.1 percent on all their trades, not 62.1); Statistics counted forward trades of setups that no longer run (78 instead of 19); the System view now sets the backtest beside the forward test; the list rows and the day rows no longer cut names.

### D167, nothing confusing, nothing unproven (2026-10-20 evening)

- A forming setup draws no position any more: before its turn closes the stop is not known. It shows the level it took and, as dashed lines, the close that would be its entry.
- A family's chip says its record, for example "66% of 363", instead of a rank number.
- Every night after the backtest refresh the system checks itself: it replays its detector over the last day and checks every forward entry and exit against the candles. If anything is off, the chip at the top right turns red and says what.
- The nightly refresh can no longer leave the detector with no setups: a gate that kept nothing, or a system under the bar, is not applied.
- A setup change that fails its test says why in words, and a new version whose trades could not reach the Backtest list says so.
- New tests cover the system gate, its apply, versions, the detector's status, the trade check and the review history.
- A browser test run that was stopped no longer leaves its test servers running: the next run stops them first.

### D165 and D166, you choose what is reviewed, forming means what it shows (2026-10-20)

- Claude no longer reviews by itself and no loss goes to Reviews by itself: Add to review is your button. Reviews was emptied at your word.
- The London Asia Sweep is no longer detected (32 percent over four years). The system gate was run again with every trade read right: 91 setups in 23 families, 7,032 backtest trades, 62 percent in every year.
- A forming setup says what it waits for, in prices: which 5m or 15m candle must close above or below what. Its page shows the four steps and its chart moves the planned position with each check.
- A forming setup now waits for its own turn. Before, when one turn of a take closed, every setup of that take vanished, even the ones still waiting. One that ends without a trade says why on its page, and in the bell when it had alerted.
- Every backtest entry is the candle's own close (608 showed a rounding of the research data).
- From a trade's page a setup's change can be tested on the four years and, if it passes and does better, become a new version with its own forward test.
- Statistics says the period it covers. No list opens a trade by itself, and no chart shows until you pick one. How it works is one cycle diagram.
- The open system fixes: 11 kept, one for each real kind of miss, the rest withdrawn with their reason.
- The chip at the top right always says whether the system works: Live in green, Catching up in blue, and in red Detection error, Detection late or Server not reachable. Its tip says when the last check was.
- Every page's loading view has the page's own layout, so nothing jumps when the data comes.
- A forming setup's progress has three steps: near the level, level taken, in trade.
- A forming setup's planned position starts at the price its entry candle must close past, so it is never drawn squashed from wherever price stands.

### D164, thousands of trades at the bar, the fresh loop (2026-10-20)

- The system gate keeps the most setups the whole system carries: 86 setups in 24 families, 6,246 backtest trades, the system at 62.1 percent in every year (one trade per take, one per coin). The bar is 62, two points over the criterion, because the choice is made on the data it is judged on.
- A forward trade of a setup the detector no longer runs is archived: out of Forward, Live, the records and Statistics, kept in the file, its review kept in Reviews.
- The backtest refreshes itself once a day at 04:40 Berlin: the research data rebuilt for the four years ending today, every setup of the first search judged again, the gate, the detector and the Backtest list switched. The rules never change in the refresh, only the window rolls. A refresh can also be started from `POST /api/backtest/refresh`.

### D162 and D163, the review as the trader does it, one setup per family (2026-10-19 night)

- Claude's reviewer now reviews a forward loss the way the trader does, through the page's own flow: the position locked, Go, the talk with the app's Claude turn by turn (the trader's side written from the trade's facts), wrap up, the story, the verdict with its lesson, the grade and why, the script lines, submit. One review per position, copied to the variants that raised the same trade. The old one-shot reviews were deleted and are being done again.
- A review of a system trade is named after its setup's family. One lesson drawing per trade. The verdict offers twelve labels, the rest through the field. One chip per list row.
- Fixed: a findings read that hit the file as it was replaced was cached as empty, so every list could stand empty for minutes.
- One setup per family in the detector: the 199 setups together, one trade per take, won 56.8 percent; one setup per family (24 setups) wins 64.7 percent with every year above 62, about 637 trades a year. The other variants are kept, not detected.
- The trader's own London setups as rules, over four years, both sides: 32 percent. Not detected.
- Before the take: a setup whose level price stands within a quarter percent of shows as Near the level, in the Forming section, without an alert.
- Speed: Statistics opens in 0.27 s (was 4.5 s), a replay step in 91 ms, pages in 240 to 490 ms.
- The skill `review-forward-losses` for later sessions.
- Claude's reviews of the 30 forward losses are in, each with the talk, the story, the verdict and a lesson checked on the candles; a second reading of 22 of them against the candles found the facts right in 19 and the grade's standard uneven, so the verdict prompt now states one standard: Skip only when a step of the setup itself did not happen.

### D161, no time exit, every exit on its minute, the replay everywhere (2026-10-19)

- No time exit anywhere: a trade ends only when a minute's wick reaches its stop or its target. The research engines and the forward settling follow the trading rule; the 36 hours had ended 7 percent of the backtest's trades, most of them counted won. The base is being rebuilt under the rule and every setup judged again.
- Every forward exit sits on its 1m minute (the detector stamped the 5m candle's open). All 108 closed forward trades agree with the 1m candles on won or lost.
- A forward trade's page says how long it was seen forming before its order, or that its setup gives no forming warning.
- Live: one row per take, with no marker on it; the trade's page names the other setups on the same take.
- The replay: Real time in every trade's chart (the present, then following it), an old trade's chart loads to the present, the moments in order and wrapped, a plan never scored as a win or a loss, one size on the replay bar. Fixed: a setup that ended without a trade crashed its page.

### D160, the self improving loop (2026-10-19)

- Claude reviews every forward loss by itself and submits it, marked as Claude's: the cause in one word, the evidence, the position it should have been (checked on the same minutes, drawn on the chart) and how sure. A second reader checks the reviews against the candles.
- The setup's review tool: a setup's own record given back from the base data, then only the changes its lessons point to, each judged as the program judged it.

### D159, fast again, the Chart's address, a calmer catching up (2026-10-19)

- Speed: the candle history's coverage is kept in memory (it was read and merged from 130,000 rows on every request): coin switch 0.12 to 0.25 s, a trade opened 0.4 to 0.9 s.
- Catching up waits only for the candles (seconds), then shows the rows while missed trades are looked for, and says since when.
- The Chart's address carries the coin, the timeframe and the replay moment; the right-click menu copies a replay link.
- The alert plus is dark, follows the pointer, and holds the crosshair where the pointer is. Live's section rows are not clickable.

### D158, nothing stale and nothing missed after the computer sleeps (2026-10-19)

- The server ends every open forward trade itself from the 1m candles, whatever the detector last said; a run on stale candles never reopens one.
- After a wake the detector waits for the candles, runs at once and reads back to its last run (14 days at most).
- Live shows Catching up instead of old rows until the server has checked everything since the wake.
- Fixed: every detection failed from 2026-10-18 22:06 (a review name too long for a forward loss).
- Remove from review keeps the trade in Forward or Backtest; Reviews shows where each trade comes from; the lists show each setup's rank.

### D157, the review loop and the calm desk (2026-10-18, not committed)

- Alerts: one toast, one sound and one desktop notification a check, then 30 seconds of quiet; a mute on the bell.
- Add to review on every system trade, the trade stays in its list; forward losses go to Reviews by themselves; a taken trade still gets its result.
- Retire a setup family on its page: no new trades, no alerts, its record kept.
- The replay plays past the last closed candle to the present and back; a stop inside a forming candle shows.
- A forming trade shows its planned position and the level taken; a setup that ended without a trade leaves Live.
- Live: soft green and red rows, hyphens in empty cells, stacking family and day rows that fold, a footer of live facts.
- The rail's foot holds Help and Settings; the price chip says Live prices; tooltips keep to one line; no scrollbar gutter.
- No Mine anywhere; Statistics System first and compact; the setup picture's steps and conditions in plain sentences.
- Settings in cards that save by themselves.
- Every closed system trade checked on the 1m candles; a system trade's review ends with Keep, Improve or Retire.
- Live's cards show the windows between the killzones, each with its open and closed trades; the footer counts down to the next check.
- Speed: the server answers on the IPv6 loopback (200 ms less a request on localhost), Statistics 2.6 s to 0.23 s.
- The server tests clean their temp folders (3 GB of them deleted).

### 2026-10-18 evening, dates and pages (D156), not committed yet

- Every list of trades filters by date: today, yesterday, the last 7 days, this or last month, this or last year, any month or year with trades, or a range of days. One day is a range from that day to that day.
- Lists show 100 trades a page, with Previous and Next.
- A sticky row no longer lets the rows behind it show through, on any page.
- The logo takes you home.
- The top of every trade list is simpler: the search, the dates and one Filters button that opens over the list.
- Each day row says how many trades won and lost and the day's R.
- Only a newly forming trade alerts you. Entries, wins and losses close quietly.
- Info icons explain the ranking, the progress bar and the statistics, and their tips stay while you read them.

### 2026-10-18 evening, the desk's fourth pass (D155), not committed yet

- Live shows only trades from setups with a record. A forming trade now carries its setup's name, so you see its rank, its backtest and its forward test.
- A trade goes from Forming to In trade. Waiting for entry only shows while a trade actually waits.
- A trade still open opens on the chart at the present. A closed one opens at its entry.
- How this setup works is drawn for the trade's own side, in two plain sentences and fewer colours.
- Notifications can be filtered, marked read, removed and cleared, and each one opens its trade.
- The plus at the price scale keeps the crosshair still and only asks for a name.
- The Chart's Live trades lists every coin. A click opens the chart on that coin with the position drawn.
- Statistics reads the forward test, the backtest or the system as a whole, with profit factor, the longest losing run and a record by year.
- Pages show a skeleton until their data is in. On Live the header and each setup's row stay in view while you scroll.

### 2026-10-18 evening, the desk's third pass (D154), not committed yet

- Live is the home page. The killzone cards sit on top, then every trade the system found that is still open, whatever day it began. The trades are grouped by setup, the setups with the best record come first, and each row shows the live price, the open R, how far it is from stop to target and its step: Forming, Order placed or In trade.
- Forward, Backtest and Reviews all use the review page you know: the list beside the chart, fast switching, each trade at its own address. Forward holds the closed trades of the live system, Backtest the trades of the research program.
- A trade of the system goes straight to Review with Claude. Its page draws how the setup works, as a small line chart with the sessions, the level, the entry, the stop and the target, and lists its conditions.
- Statistics reads the forward test, and sets each setup's live record beside its backtest.
- The Chart has no Take button and no date picker. Replay and Alert carry their icons. Alerts is a list with a plus, and a plus at the price scale sets an alert where the crosshair is.
- Settings is one short page. Every coin shows checked when all are watched.
- The top bar stays put while you scroll. How it works shows the loop in five steps.

### 2026-10-18 afternoon, the desk (D148 to D152), not committed yet

- One rail of three areas on the left: Journal (home, your forward test), Chart (where you trade), Backtest (the system's record), with Settings behind the gear. The tabs and the row of views are gone. Every place has its address and the old ones forward. (D148)
- The Journal is the home page: Today with the killzones, the R used today, the next killzone and your notes of the day, then Now with every setup the detector sees forming, at its entry or running, each with Chart, Take and Skip. Take makes the trade, links it to its review and opens its page. Then Open and Closed on the same page, and Statistics. (D148)
- Every taken trade has one page at its own address: the chart replayed from the entry, what happened, the talk with Claude, your verdict and the script. A found trade has the same page under Backtest. Nothing is drawn on TradingView from the Journal any more. (D148)
- The Chart is built like TradingView: the top bar with the symbol, the timeframes, Indicators, Replay, Alert, a screenshot, fullscreen and Take; the drawing tools on the left; a right rail that opens the watchlist, the alerts, Now, the plan of the day or your notes; a bottom bar with the ranges, Go to date and the clock. (D149)
- The bell is one list of every signal: price alerts, setups forming, entries and closed trades, each with a link to its place, the new ones counted. (D150)
- The Backtest draws the edge: the road of the program on its home with the 26 families, and on each family's page the chain of the trade as a picture and its four years against random. (D151)
- Statistics shows the System Quality Number with its band in words. (D152)

### 2026-10-18, the autopsy program (D145 to D147)

- Five tabs instead of nine pages: Trade (the Chart, the Plan), Setups (the setups, Found, Live now), Journal (your trades, their reviews, the statistics), Research, and Settings behind the gear. Each tab's views sit in a row under the bar, the Journal's own tabs reused. The old addresses forward (`/plan`, `/chart`, `/playbook`, `/review`, `/analytics`). How it works tells the five tabs. (D146, plan 11.6)
- The research found no condition that lifts the 13 old setups to 60 percent: the winners and the losers look the same at the entry on every read. The new search works on every 5m structure event and every level take of the last 4 years, mixes the conditions of the whole system, both sides, every window, and judges each rule on its own trades one at a time per coin, each year at 60 percent, both coin groups, against random, and against the same search on shuffled outcomes. Result: 384 setup variants in 26 families, 26,385 trades over the 4 years, each variant at 60 percent or more on its own trades, all together 58 percent and +0.41R a trade; on shuffled outcomes the same search finds about one rule in five of that count, so the list is mostly signal and the live rows are the judge from here. One leak was found and closed on the way (a feature read after the entry), and its first result thrown away. (D145, D147, plan 11.1 to 11.4, `cockpit/research/autopsy/`, the report in `docs/cockpit.md` 0.13)
- Found holds the newest 9,000 of those trades under the source autopsy, named by family and conditions; the second round's nine and the Judas swings left Found and the detector (half won, their record stays on the Setups page). The Setups page shows one section per family with its variants, each year and the random baseline, and "Every trade of this setup in Found" filters the whole family. (D145, plan 11.4)
- The detector raises every setup on every coin, whether or not the coin has a trade open: a row on a busy coin says "Another trade of this coin is open" with the other setup's win rate and backtest beside its own. Your call, the system hides nothing. The 392 variants run live from one file of definitions, read by the same module as the research, in 12 seconds for the 15 coins. (D147, plan 11.5)
- Found takes setups in the Asia window too, and a setup's name can carry its conditions. (D145)
- Fees are not mentioned anywhere any more, not in the research, the judge, the app or a report. (D145)

### 2026-10-18

- Settings has a Trading page: sounds on or off, the account's size, target, floor and day stop, risk per trade, the coins watched and the setups active. The live setup alerts and the Plan follow them. (D143, plan 10.10d)
- One trade, two records linked: a review's "Log in the Journal" makes the journal trade from its position and the two point at each other. Add trade takes the setup, how you felt and what went wrong. The Review shows Similar trades under the position: your other trades of the setup and what the setup did in Found. (D143, plan 10.10d)
- Analytics: each setup beside its backtest, by killzone, by coin, by timeframe, by weekday, after a loss, what each mistake cost. How it works describes the Cockpit as it is now. (D143, plan 10.10d)
- Research, Playbook and Plan are pages now, no longer Coming soon. Research shows the research folder's record (the edge program's summary, the judge, the definitions, each track, the second and first rounds, the concept findings, the trading rules, this changelog) and takes a new research question. Playbook has one page per validated setup with its rules and numbers and a link to every one of its trades in Found. Plan shows the day's killzones in Berlin time, the R used today against the 1R day stop, the open trades, the setups forming or running now, every coin's bias on the Daily, 4H and 1H with the previous day's and 4H's levels, and the Step by step rules. (D143, plan 10.10a to 10.10c)
- Live detection: the validated setups run on the live candles every five minutes; Found has a Live view with Forming, Entry and Running rows, and the page says a new forming or entry out loud with a toast and a sound. (D143, plan 10.9)
- Price alerts on the chart and on every page (the bell in the top bar): set at the price under a right click or by a typed price, named, listed, edited, deleted, drawn as a price line, fired by the live price with a toast, a notification and a sound. Add to Review from a right click on a drawn position. (D143, plan 10.8)

### 2026-10-17

- Part 1 checkpoint (D144): the seven tracks run on the 15 coins (122 results), the judge accepted the Judas swing in New York AM over London's high and under London's low (4 results), 778 trades posted to Found, `research/edge/summary.md`.

- The edge program started (D142, section 0.12): the plan's phase 10, this file, `cockpit/research/edge/`.
- Stage 0: the master dataset (`engine/features.js`, 127 features per candle on 5m to Weekly, `research/edge/00_master_dataset/build.js`, the data dictionary, the cut test); two bugs of the new code fixed before any data was read (`research/edge/bugs_fixed.md`). Stage 1: `01_definitions.md`. Stage 2: `my_trading_profile.md`. Stage 3 scaffolding: the shared library (trades by the trading rules, fees as a sensitivity, the random baseline, walk forward), the runner, 51 hypotheses in seven tracks, the judge's rules J1 to J5, the setup builder.
- Before the branch, on `foundation` (D137 to D141): the session edge program's two rounds, the audit of every Found trade and
  three bugs fixed (the features at the trade's own confirmation, a session box split by a gap, the previous session's
  behaviour missing from the rebuilt position), nine setups in Found at half won and +0.23R a trade.
