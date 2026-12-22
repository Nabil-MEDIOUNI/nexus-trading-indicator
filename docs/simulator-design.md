# The Simulator: design

Agreed with the trader on 2026-11-23. It replaces the four levels of `docs/simulator.md`. Nothing here is built yet: the
build order is at the end. The wireframes are at https://claude.ai/artifact/4dxuxYoWNYsPBL5b1yA3FS.

## What it is

The trader trades one blind past day at a time and says why. The system learns how he trades from his words and his
drawings, checks itself against his own days, tests that on years of history, and becomes a system that alerts him to the
trades he would take. He takes the trades by hand. Orders through Kraken's API are a later aim.

It exists because the earlier research did not hold. It let AI search history for trades that looked like his, and "looked
like" was never pinned down. Here Claude proposes and he confirms: the lines, which trades are alike, a family, a
condition for a line. Nothing Claude judged enters a number. Once a setup has conditions, "alike", "fits none" and every
count are read from the conditions by fixed code, never from Claude.

## The understanding

1. He does one thing: trade the next blind day, the way he trades. He reads it with the replay, plans each trade,
   talks it through with Claude, and submits. A day can hold several trades, or none.
2. A reason is something he said or drew. An indicator that is only on the chart is never a reason.
3. "How you trade" is a few plain lines, each with what it rests on. He confirms or corrects each. Each confirmed line
   becomes one exact condition.
4. Before any backtest the conditions must find the trades he took and stay out of the days he passed, on his own days.
5. The scout finds every trade he would take. The bodyguard plays the account with the best of them. They are checked
   apart, then together.
6. Nothing is set by guess. No bar, no count of days. The numbers are shown and he decides.

**Assumptions.** One trader, one laptop. Everything in R, Berlin time. The only limits are Kraken's three. A day is blind:
the market and the date stay hidden until he submits. The newest 12 months are never dealt as days. Several simulations
can live side by side. Any saved day can be edited, its first version is kept, and the checks run again.

**Out of scope.** Teaching what a tool is. AI picking trades by itself. Anything that changes a setup without his word.
Orders sent to an exchange. His server on 1111.

## The words

One name for one thing, on every page, in every prompt and in the code. These are the labels he reads.

**The first page and a simulation**

| Label | What it is |
|---|---|
| Simulator | The home of the Cockpit: his simulations, one row each |
| Simulation | One way he trades, learned on past days, until it becomes a system. He names it |
| Style | His choice of scalping, day trading or swing trading. It sets the chart a day opens on and nothing else |
| Windows | The seven stretches of the day the engine names. All are on at the start. One switched off binds the system too |
| On the chart | The layers a day shows. RSI, S/R channels and Volume start off |
| Markets | The markets he really trades, from his list in Settings. His days are dealt from these only |
| Name, Windows, Style, Markets, Summary | The five steps of a new simulation |
| Step N of N: Name, Step N of N: Windows, Step N of N: Style, Step N of N: Markets, Step N of N: Summary | The heading of the step on screen |
| Next, Back, Change, All N, None | Moving through the steps, and picking every market or none |
| Create | Makes the simulation and opens its page. Day 1 is dealt from there, by Trade day N |
| Settings, Change settings, Save | A simulation's windows, style and markets on its page, changed until day 1 is dealt, then frozen |
| Ideas, Window, What you look for, Write the card | A simulation's ideas: a session window and his words, written back by Claude as a card (PLAN.md Chapter 3) |
| Context, Point of interest, Invalidation, Why it should work, What you expect, You drop it if, Opens, Expires, How often | The parts of an idea card. How often: one a leg or one a gap (one a day goes unsaid) |
| When, Berlin time | The moment of a case it missed or of his drawing, in Berlin time |
| A case it missed, Market, Ask why | A moment of Study he says should be one: the part that failed, what it found, by how much, the change that lets it in |
| From a drawing, In your words, Read my drawing, Open your drawing on the chart, This one is mine | An idea from his drawing on a chart of Study, read with the engine's facts at that moment, no sentence typed |
| From marked moments, Market N, Read these moments, What they share, Build the idea | An idea from up to three moments of Study he marks, each a market and a Berlin time: the engine lists the facts they share, he ticks what matters and names it. No AI |
| More than one reading fits your drawing. Which is yours? | The card asks him to pick a reading of his drawing: the product asking him is the product working |
| Your words, changed, Write the card again | After a disagreement: his changed words write a new card, and a fresh set follows |
| Any time of day | An idea's window when it is of the higher timeframes, bound to no session |
| Read the condition, Read it again, What the system reads, From an earlier card, Not yet | An idea card's parts read into one condition: each said back as the system checks it, or what it cannot check yet |
| Show its examples, Show a fresh set, Is each one what you mean?, Example N, Open on the chart, Yes, that is it, No, Why, Send | An idea's examples from Study, each judged yes or no with why |
| Count its windows, Its windows, Study, Check, Exam, By year, By market, By weekday, On a day with one | A confirmed idea's windows counted by part of the history: Study in full, Check and the Exam their counts only |
| What price usually does, After 30 minutes, After 1 hour, After 3 hours, After the window's end, Its windows, A random minute | The fact sheet: price measured forward from a window's open, beside a random minute of the same window |
| You and the system agree on N of N | The agreement after he judged a set: confirmed at 8 of 8 |
| Your words leave a choice open, Your words leave choices open, Answer | The card's questions: a choice his words leave open is asked, never picked |
| Add markets, Add, Added later | After day 1 a market can still be added. Its days are marked Added later once they are done |
| Trade day N | The one action of a simulation: open its next blind day |
| No day to deal yet | While the history is not on this computer, loads, or its days are counted the first time: one card says where it stands, with no Trade day N |
| Continue day N | A day left open. No other day opens beside it |
| The system is | Where a simulation stands, in words |
| From an earlier build | A simulation an earlier build made. Its days are kept as they were and no new day is dealt in it. He can rename, retire or delete it |
| Open | Opens a simulation's page, where no next day can be dealt |
| More | A simulation's menu: rename, copy, pause or resume, retire or bring back, delete |
| Rename, Copy, Pause, Resume, Retire, Bring back, Delete | What the menu does. A copy starts with its windows, style and markets and none of its days. A paused one deals no new day. A delete asks first and keeps every day on disk |
| Copy the simulation | The dialog of a copy's name |
| Paused | Where a paused simulation stands |
| Rename the simulation | The dialog of a new name. A name is his, one a simulation |
| Delete this simulation? | The question before a delete. Settings brings it back |
| Retired | The simulations he retired, listed apart under the others. Each can be brought back |
| Show the Simulator and Search | In Settings: the switch that brings the Simulator and Search back to the rail, or hides them |
| Deleted simulations, Restore | In Settings: the simulations he deleted, each brought back with Restore |
| How you trade, written, Checked against your days, Backtest, System | The four steps on a simulation's page: what the system has done, does now and does next |
| Your setups | The table of a simulation's setups, one row a setup, each opening its own page |
| Your trades | How many of his trades a setup holds |
| Found by the system | Of his trades on sealed days, how many the setup's latest locked version found |
| Would have appeared | How often a year a market the setup appeared on history, with no results |
| Backtest, a trade | The backtest's average R a trade |
| Sealed 12 months | The exam: not taken yet, passed or not passed, with its version |
| State | Proposed, Learning, or Version N locked |
| Its page | The column of each setup's link to its own page |
| Proposed, N trades alike | A setup the system proposes from his trades, before he names it |
| Start marking, Mark the next one, See your marks | The way from a setup's page to its sample of Mine or not mine |
| Why the system took it | On Mine or not mine: the setup's lines that made the trade |
| If not, what did you see that it did not? | The field a Not mine asks for |
| Your marks | The totals of mine against not mine, once every trade is marked |
| Trade N | A trade of the sample: the way to the one before or after |
| State, Learning, On watch, Earned | A setup's state on his word: nobody trades it, the scout finds it but the account leaves it, the account may take it |
| Put it on watch, It earned its place, Back to learning | His word on a setup's state. On watch once its backtest ran, earned once it passed its exam |
| The account | The bodyguard's page: the earned setups played one trade at a time against Kraken's three limits |
| Accounts | One account started on every day of the backtest, on the years it was chosen from |
| Started, Passed, Ended at the floor, Ended on a day's loss, Trades to pass, Days to pass | The account's figures. Trades and days to pass are the middle value |
| Is choosing worth it? | The same accounts, choosing against taking whatever comes next |
| The account takes, Only earned setups, Whatever the scout finds next when free, Trades taken | Its table's words |
| What it left out, Why, Trades | Every trade the scout found and the account did not take, with its reason |
| What they did, a trade | The average R of the trades left out for one reason |
| The setup is not earned, A trade was still open, Another earned setup ranked higher | The reasons a trade was left out |
| Was it luck? | The same trades in shuffled orders, and the choice set on older years tested on later ones |
| Make it a system, Make it a system?, Not yet | His word that turns a simulation's earned setups into a system. Live starts paused |

**A day**

| Label | What it is |
|---|---|
| Day N | One blind past day, 00:00 to 23:59 Berlin. The market and the date stay hidden until the day is done |
| Hidden market | The market's name, kept from him on a blind day |
| The replay | The Chart page's replay: back is free, forward shows the next candles |
| Plan | A position drawn where he would take it: the order's moment, the entry, the stop, the target |
| Order | The moment he places the plan. It is the day's moment, the latest candle he has seen |
| Entry | The price the plan waits for, on the pullback side. It fills when the price trades through it |
| Go | Commits the plan as it stands. He may still change or cancel it until it fills. From the fill the stop and the target never move |
| Your grade | A, B or C, given before the result |
| The story | What he saw before the entry, then the entry itself, in his words |
| Your why, Your why at N:N | What he sees when he places a plan, in his words. Each sentence is checked against the chart and kept with the decision, at its moment |
| The talk | Claude's questions about what he said, drew and looked at |
| Submit the trade | Ends one trade. It is saved with its outcome and can only be changed as a new version |
| Another trade this day | A new plan and a new talk on the same day, once the trade before is finished |
| End the day | Closes the day. With no plan made, it asks why: that is a pass |
| No trade today | A day with nothing worth planning, and his reason. Counted as a day he passed |
| Never reached the entry | A plan the price did not come to before the day's end |
| Cancelled before the fill | A plan he withdrew, and what broke it |
| Void | A plan whose target the price reached before its entry. It never filled and is never a trade |
| Seen in hindsight, not counted | A trade he noticed after he had seen what came next. The one name for it |
| I know this day | He recognises the day. It is set aside and another is dealt |
| The system's call | What the system decided for this day, sealed before he saw the chart |
| Kept from this day | What was learned from the day, in a few lines he can fix |
| Edit the day | Opens a saved day. The first version is kept |

**A simulation's page**

| Label | What it is |
|---|---|
| How you trade | His way, in plain lines, each with what it rests on |
| Line | One sentence of how he trades, confirmed by him |
| Correct it | Changes a line. The old one stays as an earlier version |
| Never one of your reasons | What is on his chart and he never said or drew |
| Your setups | The setups of the simulation, each named by him |
| Setup | One way of trading, in six parts: context, point of interest, entry, stop, target, invalidation |
| Family | Setups that share one idea and differ in one part |
| Varies | What differs between the trades of a setup, listed, not made a rule |
| Trades that fit no setup | Trades that point to no setup yet. Never dropped |
| Point it to a setup, A new setup, Not my way | The three things he can do with such a trade |
| What the system cannot check yet | A line the engine has no fact for. Counted as a gap |
| Would have appeared | How often a setup shows in the history, with no results |
| Lock | Fixes a setup's version. Only a locked setup is tested. The one thing "lock" is said of |
| Version | One locked state of a setup. An earlier state of a day, a line or a plan is called "an earlier one" |
| Exploring | A try on an unlocked copy. It is counted and moves nothing |
| Your bar | What a number must show, written by him before he sees it |
| Checked against your days | The system's calls beside his own trades and passes |
| Sealed | Said of a call: made before he saw the day. The only fair test |
| Run again | The conditions of now on days the system already learned from. Marked as such |
| Learning, On watch, Earned | The three states of a setup |

**The numbers**

| Label | What it is |
|---|---|
| Backtest | A locked setup on every past day before the exam's 12 months |
| Against chance | The setup beside random entries of the same side, windows and years |
| Against small changes | Each number of a condition moved one step up and down |
| Tries | Every version and variant ever run under a family |
| The exam | The newest 12 months, kept back and taken once a version. The length is a setting, 12 by default |
| Mine or not mine | A random backtest trade, shown to its entry, that he marks |
| The account | The bodyguard: one trade at a time, from earned setups, against Kraken's three limits |
| Accounts passed | The share that reached +10 percent before the floor or a day's loss ended them |
| What it left out | The trades the scout found and the account did not take, with why |
| Make it a system | His word that turns a simulation into a system |
| Live | The system on new days, as alerts he trades by hand. Paused until he starts it |
| Forming, Filled, Called off | The three alerts: the setup is there, the price traded through, the setup broke first |
| Not my trade | His mark on a live trade he would not take. It becomes a day to talk through |

**On the controls**

The short words on buttons, fields and table heads. Each is one thing, and the test of the labels holds the pages to them.

| Label | What it is |
|---|---|
| New simulation | The button and the form that make a simulation |
| No simulation yet | The first page before he has made one |
| Name | A simulation's name, his own |
| Create and trade day 1 | Makes the simulation and opens its first day |
| Cancel | Leaves a form without making anything |
| Days, Trades, Passes, Result | The first page's columns: the days he ended, the trades and the passes on them, their sum in R |
| Its next day | The first page's last column: Trade day N or Continue day N |
| Your days | A simulation's days, the newest first |
| Day, What | The columns of that table: the day's number, and what he did on it |
| This day's trades | The plans and trades of the day on screen, in order |
| Buy, Sell | The side of a plan |
| Stop, Target, Reward | A plan's stop, its target, and the target's distance in R |
| Draw a long, Draw a short | Picks the chart's position tool |
| Change the plan | New numbers for a plan that still waits. The earlier one is kept |
| Cancel the plan | Withdraws a plan that still waits, with what broke it |
| What broke it? | The field for that reason |
| Why not? | The field for a pass's reason |
| Submit the pass | Ends a day with no plan made, with its reason |
| Back to the chart | Closes a small form of the panel |
| Back to the latest candle | Leaves the look back for the day's moment |
| Reload the day | Reads the day again after another tab moved it on |
| Write to Claude | His field in a talk |
| Let Claude start | Asks Claude to open a talk |
| Send | Sends his words in a talk |
| Stop | On a talk: stops Claude's answer. Beside a price it is the plan's stop |
| Said later | What he said of a trade in a later trade's talk |
| Add one | Opens the field of a trade seen in hindsight |
| Keep it | Keeps that note, or a line Claude proposed |
| Drop it | Drops a line Claude proposed. It is kept, marked dropped |
| Fix this | Changes what was kept from one day. The earlier one stays |
| Read the trade | Asks Claude to read a submitted trade's story into its six parts |
| Context, Point of interest, Entry, Stop, Target, Invalidation | The six parts of a trade kept from a day, and of a setup |
| Save | Keeps what he fixed or corrected. The earlier one stays |
| Read my days | Asks Claude to read his trades and passes into lines, setups and families |
| Name it | Names a setup or a family Claude proposed: from then it is his |
| Not a setup, Not a family | His word that a proposal is not one way of trading, or not one idea |
| Rename | A new name for a setup. The earlier one is kept |
| Merge into | Moves every trade of a setup into another of his setups |
| Its lines settle | His word that a setup's later trades add nothing new to its lines |
| Earlier ones | The earlier words of a line, parts of a trade or names of a setup, each with its date |
| Proposed, Kept, Settled | Where a line or a setup stands: Claude proposed it, he kept it, its lines settled |
| Its trades | A named setup's trades, each with its day |
| Waiting for a new setup | The trades he marked as a new setup, until a setup of them is named |
| Rests on N trades, N passes | A line's evidence |
| Turn it into a condition | Asks Claude for a kept line's condition over the engine's facts, said back by the system |
| Not what I mean | Opens the field to say what is wrong with a condition. Claude proposes again, the earlier one is kept |
| What is wrong with it? | That field |
| Its check | A named setup's conditions, your bar, its count and its locks |
| Its open value | The value a setup gives its family's open one |
| Fewest a year, Most a year | Your bar's two numbers: how often a year a market the setup should appear |
| Count it | Runs the count with no outcomes |
| Version N | One locked state of a setup, by its number |
| Of your trades it finds, Of your passes it leaves alone | The bar for the agreement: two shares in percent, written before its first number |
| The gap allowed | How far apart in minutes his order and the system's may be and still be the same trade |
| The system is right | His word on a finished day that the system's call was right: the day stops counting toward that setup |
| Average R at least, Win rate at least | His bar for the backtest, written before it runs |
| Run the backtest, Stop the backtest, Pick it up | Starts the scout on history, stops it half way, goes on from where it stopped |
| Year, Market, Window, Win rate, Average R, A year, Losses in a row | The heads of the backtest's tables |
| Too few | A cell of fewer than 20 trades: no number is shown |
| Out of date | A backtest of a version older than the setup's latest |
| Newest trades | The backtest's latest trades, at most 50: the numbers count every one |
| Take the exam | Runs the exam's months once, against his bar |
| Mine, Not mine | His mark on a trade of the backtest's sample, for good |
| Open its chart | A sample trade's chart, stopped at its order moment |
| What did you see that it did not? | The field of a "not mine" |
| Trade N | A trade of the sample, by its place in it |
| Move each number a step | Runs the backtest of each variant: every number of the conditions one step up and one step down |
| What moved, From, To | The heads of the variants' table |
| Save the day | Saves an edited day |
| The day is done | A day he ended |
| A, B, C | The three grades |
| The day | The day's panel beside the chart, its name for a screen reader |
| Forward | A system's page of its trades played to their end, by the rail's name |
| Archive | Puts a simulation away: it leaves the first page and is kept as it was |
| Trading | A system's own part of Settings: its alerts, Pause, the account, the coins it watches, its retired setups |
| Everywhere | The parts of Settings and Help that every page shares, under a system's own |
| This system | A system's name while it is still being read |
| The Simulator, The Chart | Help's two parts that every page has |

**What a page says when there is nothing to show**

| Label | What it is |
|---|---|
| No simulation yet | The first page before he has made one |
| No day ended yet | A simulation with no day he ended |
| Simulation not found, Day not found | An address of a simulation or a day that is not there, in the breadcrumb too |
| Page not found | An address of nothing. It stays as typed, answered 404, with the way home |
| Archived | A simulation put away, opened by its address |
| The server does not answer, The day could not be read | The server did not answer |

**What a row or a line says**

| Label | What it is |
|---|---|
| Learning how you trade | A simulation that is not a system yet, with no day open |
| A system | A simulation he made a system |
| Day N is open, its position placed | A day left open, with a plan or a trade on it or not |
| Nothing placed yet, N plans so far | A day still being traded |
| No trade | A day ended with no plan made |
| N plans, no trade | A day ended with plans that never filled |
| Open, pass | A day's result: still open, or passed |
| N trades | What he did on a day he ended with more than one trade. With one, its side: Buy or Sell |
| Plans, Trades, Result | The names over a saved day's three figures |
| The day's end | The replay menu's last stop: 23:59 |
| Read only, Hidden market | Above a day's name: a day that cannot change, a day still blind |
| Day done, Set aside | Where a day stands once he ended it or set it aside |
| never reached the entry, void, cancelled before the fill, still open, no trade | A plan's outcome on its row |


The scout and the bodyguard are names for the two parts in the design and the code. On the pages he reads "the system"
for the part that finds his trades and "the account" for the part that plays them. A simulation he has made a system is
called "a system" only on the first page's column.

Words kept apart on purpose: "passed" is said of a day he did not trade, "passed the exam" and "accounts passed" always
carry their noun. "Not my way" is his word on his own trade, "Not my trade" on a live alert, "Not mine" on a backtest
sample. "Correct it" changes a line, "Fix this" changes what was kept from one day. A test fails when a page shows a
label that is not in this list.

## The three pages

| Page | What it holds |
|---|---|
| First page | A table, one row a simulation: name, style, days, trades, passes, result, where the system stands, one action |
| A day | The Reviews page without its trade list and without Real time: the position, the talk, the chart |
| A simulation | Four steps, How you trade, his days, then the check, the backtest and Live as each comes to exist |

A new simulation asks for a name, a style, the windows (all on) and the chart layers (RSI, S/R channels and Volume off,
the rest on).

## A day

A day looks and behaves like the Reviews page, on a blind day. It reuses the Reviews page's web parts and wording (the
position with its order moment and its entry, Go, the story, lock and submit). It does not reuse its store or its prompts:
a Reviews trade carries the real coin and real times, its prompts name them to Claude, and its player fills on a touch.
The blind day keeps the Simulator's own event store (`simulator_courses.py`), its shifted times and scaled prices, its own
talk (`simulator_talk.py`), and the strict player (`position_result.play_strict`), which fills on trade through.

New in the store, none of it exists today: a plan with an entry price apart from the price now, the versions of a plan,
a cancel with its reason, the grade, the hindsight note, and an id a position (today a position's only id is its moment).

**The day's hours.** A day runs 00:00 to 23:59 Berlin: he trades every session (his word, 2026-11-23). Today the code deals
07:00 to 23:59 (`simulator_rounds.day_bounds`), so this changes. On the two days a year the clock changes, a day has 23 or
25 hours. A simulation made before this keeps its 07:00 start, so its saved prices and moments do not shift. The hours, the days of
the week and the windows are settings of the simulation, and they bind the system too: no forming outside them and a plan expires at the day's end, in the sealed
call, the backtest and Live alike. Otherwise the scout would take trades at hours he never sees.

**The days of the week.** Today a simulation deals weekdays only. Whether weekends are dealt is his to say. Until then
weekdays only, for him and for the system alike. The two days a year the clock changes are Sundays: if weekends are ever
dealt, those two are never dealt, because the jump on the chart would give the date away.

**The windows** are the seven the engine names (`rule-kit.js` `kzOf`): Asia, London, the stretch after London, NY AM, the
stretch after NY AM, NY PM, and the stretch after NY PM, which runs over midnight. A window switched off binds the system
like the hours do.

1. A blind day opens. The market reads "Hidden market" and the date reads as a weekday.
2. If the scout already has conditions, it seals its own call for this day before he sees the chart: where it formed, where
   it entered, where it cancelled, or nothing. He never sees it until the day is done.
3. He reads the day with the replay, across the timeframes, and draws.
4. He draws a position where he would take it: the order's moment, the entry, the stop, the target. He presses Go. The
   position is committed, and the system reads the trade up to the position's start.
5. He tells the story and talks it through with Claude: what came before the entry, then the entry itself.
6. He locks it and submits the trade. Then "Another trade this day" or "End the day".
7. The day's end shows each trade's result, the market and the date, the scout's sealed call beside his, and what was kept
   from the day in a few lines he can fix.

**A trade's life.**

| Stage | What he does | What is saved |
|---|---|---|
| Reading | Looks across the timeframes, draws | His drawings with their moments, the timeframes he opened and in what order |
| Planned | Draws the position at his point of interest | The plan and its order moment. This is the forming |
| Filled | The price trades through his entry | The fill. From here the stop and the target never move. No partial close |
| Closed | Runs to its stop or its target, for as long as it takes | The result in R |

**Four outcomes of a planned trade:** filled and closed, never reached the entry, cancelled before the fill (with what broke
it), and a day with no plan at all, which is a pass with its reason.

**The entry is inside the day.** A plan that is not filled by the day's end ends with the day: there was no trade in his
style that day. A trade that is filled runs past the day until it closes.

**Several trades a day.** Each has its own story, talk and submit. A new trade is planned at the day's moment, which is the
latest candle he has seen and never goes back (the replay's back button looks back, it does not move the day). So a new
trade comes after the one before has closed or been cancelled, the way he trades an account. While a plan waits he can
cancel it, with what broke it, and plan again. "Never reached the entry" is an outcome of the day's end only. A trade he
notices afterwards is kept as "seen in hindsight, not counted" and does not teach the system.

**One trade at a time, each finished before the next.** A trade is finished when it has its outcome (closed, never reached
the entry, or cancelled) and he has submitted it. Until then "Another trade this day" is not offered. A talk Claude could
not answer does not hold him: his words are saved and the trade can be submitted.

**Each trade has its own talk, and the talks of a day know each other.** A new trade opens a new talk. Claude is given the
day's earlier trades with it: their plans, their stories, what was kept from each, and their outcomes, which he has seen
by then. So it does not ask again for the read of the higher timeframes he already gave. It asks what changed since the
trade before, and how this one relates to it: the same idea again, its reverse, or something else. What he says about an
earlier trade inside a later talk is added to that trade as review, never as a reason, and does not change its locked
version: those words come after its entry. A reason that rests on an earlier trade's result ("I sold because the buy
lost") is listed under what the system cannot check, because it would make the system's trades depend on each other.
The candles Claude is given for a trade end at that trade's order moment. Today's prompt gives it the candles to the
day's moment and the position's result, so this is a change to `simulator_talk.py`.

A trade that runs past the day ends the day: he replays it to its close, then the day is done. The days it ran through
are never dealt for that market, because he has seen them.

**A plan is a limit order, or an entry at the price now.** Its entry is on the pullback side of the day's moment: under the
price for a buy, above it for a sell. That is the order he described, waiting for the price to come to his point of
interest, and it is the one `play_strict` fills only on a trade through. An entry beyond the price in the trade's own
direction (a stop entry, which fills on a touch at a worse price) is refused until he says he trades that way.

**The fill is conservative.** An entry fills when the price trades through the level, not when it only touches it. The
target is held to the same rule. The entry and the stop touched in one minute count as the stop, as the strict player does
today. The page counts the plans the price only touched and did not fill.

**What makes a reason.** The position is committed before its result plays. A reason has to be visible at or before the
entry: the system reads the trade only to there, and a condition is checked at that moment, so words about what came after
cannot become one. They are kept as his review of the trade.

**The talk has two halves.** Before the entry: what he saw on the higher timeframes first, what had to happen before this
was a candidate, why this level, what would have cancelled it. The entry itself: why this price, where the stop goes, what
draws the target. Claude follows the Critical Decision Method already in `simulator_talk.py` and never brings up a tool he
did not mention. What he opened and in what order is never a reason, but Claude may ask about it. On a pass it asks about
the nearest miss of the day.

**His grade, before the result.** One tap when he commits a position: A, B or C. Later the page shows whether his A trades
did better than his B trades. It measures his hunch directly, and nothing is assumed about it.

**"I know this day."** If he recognises the day, it is set aside and another is dealt. Days are dealt at random across the
years and the markets, and the page shows how his days are spread.

## How you trade

A short list of lines in his own words. Each line shows its evidence: how many trades and passes it rests on, how often he
drew it, the day it last changed. Below it, what is on his chart but was never one of his reasons.

A setup is a group of lines in six parts: the context (the market around it), the point of interest (where he wants the
price), the entry, the stop, the target, and the invalidation (what cancels the plan before the fill). A simulation can hold several setups. Each trade points to one. A trade that fits none
is flagged, and when the same kind repeats the system asks whether it is a new setup. A variant, such as the same setup for shorts or in another window, is a setup of its own inside a family (see How a
setup and a family are made). It is never split off because its results differ: that would be choosing by outcome.

## From a line to a condition

Each confirmed line becomes one condition over the facts the engine already computes at a 5m close (`tools/rule-kit.js`:
the session, the structure of each timeframe, the last break, the swings, the gaps, the session highs and lows taken, the
equal highs and lows, the EMA state, the price).

**A condition is data, not code.** There are two kinds. A check names a fact, a comparison and at most one number, and
answers yes or no. A level names a fact's price and at most one offset, and gives a price: the entry, the stop and the
target are levels. An example of checks: the session is
London, the Asia low was taken in the last 6 hours, a 15m candle closed back above it, a 15m gap under the price is not
touched yet. A fixed reader in the repo evaluates it. Claude proposes the condition for a line once, the page says it back
in plain words, and he keeps it or corrects it.

This is a change from the built work, where Claude wrote each setup as a JavaScript module. Four reviews on 2026-11-23
broke every fence around that code. Data needs no fence. It also makes every number of a setup visible, so the check that
moves each number a little can be run at all.

**A line the facts cannot express is said, never approximated.** It is shown as "the system cannot check this yet", it
stays in his words, and it is counted as a gap in the agreement. If it matters, the engine gets a new fact, with its own
no lookahead test, as a platform feature.

**Order is part of a setup.** A condition can say that one thing happened and then another, not only that several things
are true at once. He reads a chart as an ordered story from the higher timeframes down, and the higher ones hold a veto.

**The reader has memory.** One picture of a 5m close cannot say that one thing came after another: it holds only the last
break, four swings, six gaps and the levels taken in the last six hours. So the reader walks a setup's steps in order,
each step a check with a limit of closes it may wait, and carries where it stands from close to close, a market and a
setup. Its state is rebuilt from the candles alone, so the sealed call, the backtest and Live give one answer. The test:
a run cut at any moment equals the whole run up to that moment.

**The facts are listed, and the list is tested.** `cockpit/tools/fact-catalogue.js` names every fact the kit gives, what a
condition can do with it (a word or a direction to check, a price a level can sit on, a moment to order by), the facts
that are missing, and what cannot be a fact yet. `tests/fact-catalogue.test.js` holds it to the kit both ways.

Given, for each of 5m, 15m, 1h, 4h and 1d: the swing structure's direction and when it last changed, the direction of
the last break, the EMA state and the prices of the two EMAs, the last break itself, the last four swings, the last leg
with its two ends and its half, the open gaps and whether the price traded into each, the last equal highs or lows, the
last closed candle (on 4H the previous 4H candle), the Liquidity Swings levels shown and not closed through. On 5m and
15m only: the session highs and lows taken in the last six hours with the session each was of, the ones not taken yet,
and each session's own range. And the window and the price of the close, today's and the previous Berlin day's high and
low, and the weekly structure.

The facts phase 0 found missing were added in phase 6, each held by the tests that read every fact at a close once with
the whole history and once with the history cut there (`tests/known-history.test.js`, `tests/rule-kit-facts.test.js`).

Not a fact yet: news, how a candle looks, a level that is "well tested", the result of an earlier trade of the day.

**The first inventory had no trades to read.** His Reviews store was empty on 2026-11-23, cleared for a fresh start. The
first inventory was made from what he had said before about how he trades, and it is made again from his real lines once
he has traded days. It showed that the engine can say most about structure, sessions and breaks, and least about levels: the level facts
above are the first platform work of the conditions' phase. What it says about how he trades is kept out of the repo.

**The system has his stages.** It says "forming" when the context and the point of interest are there, which is the alert
he acts on in Live. It says "entry" when the price trades through. It cancels on the invalidation.

**No lookahead by construction.** A condition is evaluated at a 5m close with only what was known at that close. The
engine's facts already hold to that (`tests/engine-edge-cases.test.js`).

## How a setup and a family are made

Nothing here is automatic. Claude proposes, he decides, and each step leaves a record.

**From a trade to its parts.** After he submits a trade, its story is read into the six parts (context, point of interest,
entry, stop, target, invalidation). He sees them on the saved day as "Kept from this day" and fixes what is wrong.

**A setup.**

1. When 3 of his trades share a context, a point of interest and a stop logic, they are shown side by side.
2. He says they are one way of trading and names it, or says they are not.
3. The setup starts with the lines all three share. What differs between them is listed as "varies", not guessed into a
   rule.
4. Every later trade points to one setup, by his word. A trade can be moved, and the counts follow.

**A family.**

1. When a second setup shares the context and the kind of point of interest and differs in one part (the side, the window,
   the timeframe), a family is proposed.
2. A family's line is written once, with one open value: the side, the window or the timeframe. Each setup under it fills
   that value. A short is the long mirrored, and a 15m setup names another timeframe in every condition, so no two
   setups share a condition word for word. They share the line.
3. A corrected family line changes the conditions of every setup under it, so each gets a new version. Moving lines into
   a family that changes no condition changes no version.
4. A family is also the unit of honesty: the tries of every setup that was ever under it are summed, and that sum never
   falls. A setup alone is a family of one.

**Worth creating.** A setup stays a proposal until three things hold: it has his name, its lines are settled, and the count
with no outcomes meets his bar. The count runs on a locked version of the proposal and is a try like any other. Before
that the proposal is listed, its trades are kept, and no result is computed.

## Locking a learning

A learning is locked the way a study is registered before its data is seen: what is claimed and how it will be judged are
written down, with their time, before the number exists. A lock never stops him from changing his mind. It makes the
change visible and gives it a cost.

| What is locked | When | What a change costs |
|---|---|---|
| A day | He submits it | A new version of the day. The first is kept |
| A line | He confirms it | A new version of the line, with its date and the day that caused it |
| A setup's version | Its lines are settled, its conditions kept, and he says lock | Version N plus 1. Its sealed agreement starts again from zero |
| His bar for a number | Before that number is first shown | The old bar and its date stay on the page beside the new one |
| The scout | Before its backtest | A new version, counted as a try. The exam's 12 months cannot be taken again |
| A system | He makes it one | A new release. Its forward record starts again |

**A lock is a fingerprint.** The fingerprint is a hash of everything that decides which trades a setup finds: its whole
conditions (the family's lines filled in and its own, in a fixed order), the simulation's hours, days of the week, windows
and markets, and the versions of the reader, of the engine's facts and of the player. A locked setup is stored as that
fingerprint, the moment, and what it had been checked on by then. Every number on a page names its fingerprint, so a
number can never be read as belonging to a later version.

**A version is a new fingerprint, nothing else.** A trade moved to another setup recounts the evidence and changes no
version. Locking the same fingerprint again is nothing new. There is no unlock: to change a locked setup he works on a
copy, and locking the copy is the next version if its fingerprint differs.

**A try is one fingerprint that produced a number:** a count, a backtest or an exploring run. The same fingerprint twice
is one try. Tries belong to the setup and follow it when it moves.

**What only a lock can do.** Only a locked setup has its calls sealed. Only a locked scout is backtested. Only numbers
from a lock move a setup to on watch or earned.

**Exploring is allowed and marked.** He can try a change on an unlocked copy and see what the conditions would find on
his own days. That run is marked "exploring", counts as a try, and moves nothing.

## The backtest, step by step

One protocol, the same for every setup, written before any result. It follows the order research desks use: the claim
first, the tries counted, the data not picked, the test once.

1. **Before it runs.** The scout is locked. His bars for what it must show are written. The history's stamp is recorded
   (which markets, up to which day), so a later run on newer data is a different run.
2. **What it runs on.** Every market of the simulation, every day before the exam's 12 months, inside the day's hours.
   One reader, the strict player, a fill only on trade through. Everything in R.
3. **What it reports, a setup:** trades, win rate, average R with its range, trades a year, the longest run of losses,
   and each of these by year, by market and by window. His own days are reported apart. A cell with too few trades shows
   "too few", never a number.
4. **Against chance.** For each backtest trade, one random 5m close of the same market, year, window and side, entered at
   the price then, with that trade's own stop and target distance in percent of its entry, played by the same strict
   player. That makes one set, with as many trades as the backtest, each of a setup's sides matched one for one. A
   thousand sets, their seed taken from the fingerprint and the history's stamp. The page shows the share of sets whose
   average R is at or above the setup's. In a rising market random buys also win, which is why the side and the year are
   held.
5. **Against small changes.** Each number of a condition moved one step up and down. An edge that lives on one exact value
   is luck.
6. **The tries.** Counted as the design defines a try, a setup and summed a family, and shown.
7. **The exam.** The exam's 12 months, once, against the bar he wrote. Written in the exam ledger with its two dates.
8. **Only then the accounts.**

**It has to be fast.** The reader builds a market's facts once and walks them. Markets run side by side in a pool with a memory floor. No such pool exists in the repo today: it is built in the
scout's phase as `cockpit/tools/pool.js`, with its own test and a named floor. The baseline is the heavy part, a thousand
plays a trade, so it plays on the engine's own strict player (`engine/position-play.js`) and has its own time budget. The history's stamp holds each market's minute count and the sealed year's first date, so a gap the keeper fills later
makes a new stamp. A finished run is kept under its fingerprint and the history's stamp, so
nothing is computed twice, and the count with no outcomes is the same run stopped before the results. A run can be
stopped and picked up where it was.

## The measures

Three numbers, each with one job. Each is shown with its count and its range, never alone.

### 1. Agreement: the gap between his hunch and the system

On every new blind day the scout's call is sealed before he trades, so the day is a fair test: the system cannot have
learned from it. Then the day joins what the system learns from.

- **Trades he took:** how many the system also found.
- **Days he passed:** how many the system also left alone.
- **The forming:** did it see the setup when he did, and cancel when he did. A system that only matches the fill is late.
- **The unit** is the day for passes and the plan for trades. A plan of his and a call of the system are matched one to
  one, by side and nearest order moment.
- **The same trade** means the same side and order moments no further apart than the gap allowed. The gap allowed starts
  at a stated value and the spread of his real gaps is shown beside it, so he can set it.
- A call the system made while his position was open is counted apart. The day must reach its end before it counts.
- **Two numbers, never mixed.** Sealed: only calls made before he saw the day, each stored with the version of the
  conditions that made it. Rerun: the conditions of now on days the system already learned from, marked as such. Only the
  sealed number moves a setup forward.
- Shown over his latest days, with the range the count allows. 18 of 20 can truly be anywhere from about 70 to 97 percent (the 95 percent range).
  More days narrow it.
- A raw share of agreement flatters when passes are rare, so the two rows are always shown apart, and one figure that
  takes chance agreement out is shown beside them.

He is right by default. On a day where they differ he can also say the system is right and that trade was not his way,
and the day stops counting toward that setup.

### 2. Mine or not mine: the other half of the hunch

His own days can only show what the system misses. They cannot show the trades it takes on other days that he never
would. So from the backtest he is shown a random sample of its trades, without their results, and marks each "mine" or
"not mine". Each "not mine" becomes a talk about what he saw that it did not. The chart is cut at the order moment. The result of a
marked trade is never shown, only the totals of "mine" against "not mine": once he knows which kind wins, his next marks
would follow the outcomes. Each change that follows is a new version.

### 3. Edge and accounts

The scout's edge: every trade it finds on history, count, win rate, average R, by setup and by year.

The bodyguard's accounts: the share that pass and the trades and days to pass.

No bar is set. For orientation only, this is what the Kraken evaluation asks (+10 R before -6 R at 1 percent risk,
simulated, without the daily limit):

| Win rate | Reward | Average a trade | Accounts passed | Trades to pass |
|---|---|---|---|---|
| 40% | 1.5 R | 0.00 R | 38% | 40 |
| 50% | 1.5 R | +0.25 R | 87% | 29 |
| 55% | 1.5 R | +0.38 R | 95% | 22 |
| 50% | 2.0 R | +0.50 R | 94% | 17 |

A way of trading with no edge still passes 38 percent of accounts. One passed account proves little.

## The scout and the bodyguard

| | The scout | The bodyguard |
|---|---|---|
| Its job | Find every trade he would take | Play the account with the best of them |
| Learns from | His days | Nothing. It only reads the scout's trades |
| Checked by | Agreement, mine or not mine, edge, the honesty checks | Accounts passed, days to pass |
| Knows of the account | Nothing | Kraken's three limits, his risk a trade, one trade at a time |

The bodyguard never changes what the scout found or how it is measured.

**This changes two rules of `CLAUDE.md`, on the trader's word, before the bodyguard is built.** Today they say the account
plays every entered trade and leaves none out, and that the repo knows no limit of the trader's own. `trader_book.py`
stays as it is: it plays the list it is given against the firm's three limits. The choosing is a layer above it that
hands it a shorter list. "One trade at a time", "the stop never moves", "no partial close", "the entry is inside the day"
and the states of his setups are his settings and his data, in `cockpit/data`, never fixed in the code.

**One trade at a time.** The bodyguard takes a new trade only when the one before has closed. A free slot is not a reason
to take a trade.

**Best means earned.** A setup is in one of three states:

| State | What it means | Who trades it |
|---|---|---|
| Learning | The scout does not match him on it yet | Nobody |
| On watch | The scout finds it reliably, it has not passed its exam | The scout finds and measures it, the bodyguard leaves it |
| Earned | Its edge held on history and it passed the exam's 12 months | The bodyguard may take it |

**Every bar is his, written before the number is shown.** No bar lives in the repo. Before a number that moves a setup is
shown for the first time, he writes its bar into the simulation, with its time: what agreement is enough, what count is
plausible, what the exam must show, when a setup has fallen away. A starting value is proposed with its reason. Each has a
named measure: the record of a setup is its average R on the history before the exam, "moved a little" is one step of a
stated size up and down. Without this a state called earned could not be tested, and a bar chosen after the number was
seen would mean nothing.

A setup earns its place by numbers and gets it on his word. It can lose it: when an earned setup falls away forward the
page says so, and he sends it back on watch or back to the Simulator. Two earned trades at one moment: the setup with the
stronger record. Every trade the bodyguard skips is logged with its reason (a trade was open, the setup is on watch, the
other setup ranked higher), so the cost of waiting is seen.

## Validation, in order

1. **The scout on his days.** Agreement, as above.
2. **The scout on history.** Every past day before the exam's 12 months. His own days are inside it and reported apart.
3. **Three honesty checks on the scout.**
   - The exam's 12 months, with the conditions locked first.
   - Each number of a condition moved a little. An edge that lives on one exact value is luck.
   - The count of tries, shown, because the best of many tries always looks better than it is.
4. **The scout is locked.**
5. **The bodyguard on history.** A new account started on every day, played forward on what really happened, overlaps
   included, with the daily limit.
6. **Three checks on the bodyguard.**
   - Against no choice: the same accounts taking whichever scout trade comes next when free. If choosing does not beat
     that, the choosing is worth nothing.
   - The same trades in thousands of shuffled orders, for luck in the order.
   - Any choice it makes is set on older years and tested on later ones.
7. **Together, forward.** The locked pair on new days, as alerts, beside what the backtest said to expect.

**One exam ledger for the trader, across simulations.** An exam is keyed by the conditions, not by a name: a copy, a
rename, a merge or a second simulation inherits the spent exams and the version count of what it came from. The exam's
two dates are written when the scout is locked, so they do not move with today. Days he watched live are left out of any
exam.

**The accounts on history are not the evidence.** The setups were chosen from those same years, so that number is shown
as "on the years it was chosen from". The evidence is the walk forward and the forward accounts.

**An edit never changes a locked version.** An edit of a saved day, or a corrected line, can only start a new version,
which is counted and has no exam left.

**The exam's 12 months is an exam taken once a version.** A setup that fails and is changed cannot take the same months
again as an exam: that would be tuning toward them. Its next honest exam is forward days. The page says which exam a
setup's numbers come from.

**What a failure means:**

| What is seen | What it means |
|---|---|
| Agreement is low | The scout has not learned him yet. More days |
| Agreement is high, the edge is flat | He chooses by something he has not said. Mine or not mine finds it |
| The edge is good, accounts fail | The bodyguard: the wrong setups earned, or too slow. The scout is fine |
| Good on history, forward falls away | Fitted to the past. Back to the Simulator |

## The four steps on a simulation's page

The page shows four steps. Behind them is a ladder, each rung with a rule he can see. The numbers are starting values that
his data corrects, never bars.

| Rung | What happens | It moves on when |
|---|---|---|
| 1. Days | He trades. After each day the page shows what was kept | From day 1 |
| 2. A setup forms | When 3 of his plans share a context, a point of interest and a stop logic, the system shows them side by side. He names the setup, or says they are not the same | 3 alike, and his word |
| 3. A family forms | When a second setup shares the idea and differs in one part (the other side, another window, another timeframe), the system proposes a family. A family is the idea, its setups are its variants | 2 setups of one idea, and his word |
| 4. Its lines settle | His new days of this setup add nothing new, confirmed by 2 or 3 more | Saturation, a setup |
| 5. Is it worth creating | One count with no outcomes, as a rate a year and a market: how often the setup would have appeared. Each run is counted as a version | His bar for a plausible rate. No R is shown |
| 6. Sealed calls | The system's call is sealed on each new day and compared with his | Agreement holds on new days, shown with its range |
| 7. Backtest | The scout on history, the honesty checks, the exam | Rung 6 holds |
| 8. Accounts | The bodyguard, earned setups only | The scout is locked |

The four steps on the page: How you trade, written (rungs 1 to 5). Checked against your days (rung 6). Backtest (rung 7).
System (rung 8 and Live).

One setup needs about 20 of his plans before its numbers mean much. A setup that shows on half of his days takes about 40
days, and one that shows on a day in ten takes about 200. Days cannot be steered toward a setup without bias. The page says where each setup stands, and never pretends it is sooner.

A setup that never reaches 3 keeps its trades listed as "fit no setup". Two setups that turn out the same are merged and
counted again. A setup that settles and then changes drops back to rung 5, its old numbers marked as from before.

## Edge cases

| Case | What happens |
|---|---|
| A day left open | It waits. The first page offers to continue it. No second day opens |
| The price gaps through his entry | Filled at the first price the market really traded |
| The target is reached before the entry | The plan is void |
| He changes the plan before the fill | Allowed. Each version is kept with its moment, the last one counts |
| He plans, cancels, plans again | Allowed until the first fill. Each plan is kept, each with its own id |
| The system cancels at a 5m close and the fill is on a 1m candle inside it | The earlier minute wins |
| The fill comes in the day's last minute | It counts. The trade runs on into the next days |
| A trade runs for days | He replays it to its close, the day is done, and the days it ran through are never dealt for that market |
| He notices a trade he already replayed past | Kept as seen in hindsight, not counted. It does not teach the system |
| The system forms and he sees nothing | A mismatch on the forming, with its own short talk |
| He plans and the system never forms | The same, from the other side |
| He recognises the day | "I know this day": set aside, another is dealt |
| He avoids days with major news | The engine has no fact for it yet. Listed under what the system cannot check |
| The position placed, the browser closed | The position is saved the moment it is placed. The day resumes |
| Claude is down or slow | His words are saved. The day can be submitted without a reply. The talk resumes later |
| A saved day edited | The first version is kept, the edit is marked, the lines and the agreement run again |
| The day's data has a gap | A day with a gap in its minutes is never dealt |
| A position still open at the day's end | It plays on into the next days to its result, as the strict player does |
| The weeks the US and Europe change clocks apart | The sessions follow the clock the indicator anchors them to |
| He passes every day | The system says it has no trade to learn from, and asks what he waits for |
| A setup with few trades | "Too few trades to say", never a number |
| His way changes over time | Agreement is over his latest days. A line that stops holding is flagged for him to retire |
| A trade outside his own lines | He marks it not his way, or it is flagged as a possible new setup |
| Two setups fit one trade | He says which. If it keeps happening, the two are asked to be told apart |
| A line the facts cannot express | Shown as not checkable yet, counted as a gap |
| The scout's sealed call and an edit | The seal is kept as it was. An edit of his side never rewrites the system's call |
| Every past day has been dealt | The page says so. The newest 12 months are still kept back |
| Two tabs on one day | One write wins, the other is told to reload |
| The same day dealt twice | Never. A day is dealt once a simulation |
| A day when the clock changes | A Sunday. Never dealt. The sessions follow the clock the indicator anchors them to |
| A setup forms at 23:50 and still stands at 00:05 | The reader's memory carries over midnight. A plan ends with the day. A setup still standing at the next day's first close forms there as a new plan |
| "The previous day's levels" | The Berlin day, 00:00 to 23:59. The engine's 1d candle is a UTC day, so this is a new fact |
| A simulation made before the day started at 00:00 | It keeps 07:00, with its saved prices and moments as they were |
| A reason that rests on an earlier trade's result | Listed under what the system cannot check |
| He wants a second trade while the first is still open | Not offered. The first is finished first, taken or not |
| The talk of the first trade got no answer | His words are saved, the trade is submitted, the next can open |
| A later talk says something about an earlier trade | It is kept with the earlier trade too |
| The prop desk's price differs from Kraken's | Live alerts are from Kraken's history. The page says a fill at the firm can differ |
| A locked setup is changed | On a copy. Locking the copy is the next version. Its sealed agreement starts again, the old numbers stay under the old fingerprint |
| He locks the same setup again unchanged | Nothing new: the same fingerprint is one version and one try |
| Two setups merged after one was locked | The merged setup inherits the versions, the tries and the spent exams of both |
| A family line corrected | Every setup under it gets a new version |
| A trade moved to another setup | The evidence of both is counted again. No version changes |
| A setup moved to another family | Its tries follow it. Each family's sum never falls |
| A family with one earned setup and one still learning | Each has its own state. The family's tries count both |
| The history grows while a backtest runs | The run keeps the stamp it started with. Newer data is a new run |
| A backtest is stopped half way | It picks up where it was, and says so until it is whole |
| The random baseline is run twice | The same answer: its seed is fixed and stored with the run |

## Stress tests

Each has a test that fails without the behaviour.

- 500 days in one simulation: the first page, the simulation page and a day open within the speed budgets.
- 50,000 backtest trades: the page lists the newest, the numbers count all.
- An account started on every day of ten years: finishes inside a time budget, the same result twice.
- Claude slow, failing, stopped mid answer: no day lost, no reply kept half.
- A reload during a talk, during a submit, during a backtest.
- Two tabs submitting the same day.
- A retry of every write gives the same result once.
- A day edited after the check and after the backtest: both are marked stale and run again.
- The sealed call is written before the day's chart is served, proven by the order of the events.
- A condition asked about a time after its close is refused.
- A backtest of every market over ten years finishes inside a time budget and under the memory floor, the same result twice.
- The same locked setup is never computed twice: the second ask is answered from what was kept.
- 40 versions of one setup: the page still shows which number belongs to which, and the count of tries.
- The deciding test: one simulation from its first day to a system, in the browser, on a made up history where the right
  answer is known.

## Decision log

| # | Decided | Rejected | Why |
|---|---|---|---|
| 1 | Several trades a day, each its own story, talk and submit | One trade a day | How he really trades a day |
| 2 | A reason is what he said or drew | Reading reasons off the indicators | Indicators are always there, so they tell nothing apart |
| 3 | The day is the Reviews page without its list and without Real time | A day page of the Simulator's own | Reviews already tracks and talks the way he trusts |
| 4 | Every day ends with a trade or a pass with its reason | Skipping days freely | Passes tell his trades apart from look alikes |
| 5 | He teaches first, then the system shows what it learned | The system leading | It must learn from him, not steer him |
| 6 | He is right by default, can say the system is right, repeats are flagged | The system must match every trade | A system that copies every trade learns his mistakes |
| 7 | No bar is set yet | A fixed target now | Bars come from numbers that do not exist yet |
| 8 | He takes trades by hand, Live is alerts | Orders through the API now | His choice, a later aim |
| 9 | Scout and bodyguard checked apart, then together | One number for everything | A failure then says where to look |
| 10 | The bodyguard holds one trade at a time | One trade a day, or every trade | How he really trades an account |
| 11 | Best means a setup that earned its place | The next trade when free, or a score a trade | Few choices, little to overfit, the choice desks make |
| 12 | A condition is data over the engine's facts | Code written by Claude | Four reviews broke every fence, data needs none, numbers become visible |
| 13 | The position is committed before its result, a reason must be visible at or before the entry | Reasons locked before the result, or reasons at any time | He replays a trade fully then talks. The condition's moment is the guard |
| 14 | The sealed 12 months once a version, every version counted | Reusing the exam | A reused exam becomes training data |
| 15 | Agreement shown as two rows with a range | One percent | A raw share flatters when passes are rare |
| 16 | Things open on evidence, not on a count of days | Day counts | His rule of 2026-11-22 |
| 17 | The entry is inside the day, a filled trade runs past it | The plan stays alive for days | No fill that day means no trade in his style that day |
| 18 | A new trade starts at the latest candle seen. Later noticed ones are hindsight | Counting hindsight trades | He saw what came after them |
| 19 | The day is the Reviews flow, nothing rebuilt | A day page of the Simulator's own | Order moment, entry, Go, story, lock, history already exist |
| 20 | A setup has six parts and can hold an order of events. The system has his stages: forming, entry, cancel | A flat list of things true at once | He reads a chart as an ordered story, and acts on the forming |
| 21 | A fill needs the price to trade through | Fill on touch | Touch fills overstate results |
| 22 | A grade before the result, "I know this day", days dealt at random | None of them | Each closes a known way a trader fools himself in replay |
| 23 | A count with no outcomes before any backtest | Backtest straight away | Shows whether a setup is too rare or too loose without tuning to results |
| 24 | The day reuses the Reviews page's web parts on the Simulator's own store, talk and the strict player | Reusing the Reviews store and prompts | They carry the real coin and dates and fill on a touch |
| 25 | A new trade comes after the one before closed. A trade past the day ends the day | Hiding results until the day's end | It is how he trades an account, and it keeps "replay it fully" |
| 26 | Checks and levels, read by a reader with memory | One yes or no a fact | A setup needs prices and an order of events |
| 27 | The facts are checked against his existing trades before anything is built | The inventory in a later phase | The riskiest question first |
| 28 | Agreement counts plans and days, sealed apart from rerun | One mixed number | Only a call made before he saw the day is a fair test |
| 29 | Every bar is his, written before its number is shown | Bars in the repo, or none at all | A state needs a rule to be tested, a bar set after the number means nothing |
| 30 | One exam ledger across simulations, keyed by the conditions | An exam a simulation | A copy or a rename would retake it |
| 31 | The choosing sits above `trader_book.py`, two rules of `CLAUDE.md` change on his word | Changing the account play | The firm's limits stay one dumb player |
| 32 | The day's hours bind the system too | Hours only on his days | One code for his days, the backtest and Live |
| 33 | Claude proposes, he confirms, nothing Claude judged enters a number | "AI once a line" | It was not true of lines, groups and families |
| 34 | A lock is a fingerprint with its moment, and only locked things are tested | Numbers on whatever the lines are now | A number must belong to one version, as a registered study does |
| 35 | A family holds its shared lines once, and is the unit the tries are counted in | Every setup alone | Variants of one idea are tries of one idea |
| 36 | A setup starts from what its 3 trades share, the rest is listed as "varies" | Claude writing a full rule from 3 trades | Nothing is guessed into a rule |
| 37 | One backtest protocol, with a random baseline of the same side, windows and years | A backtest alone | A setup has to beat chance, not only be positive |
| 38 | A run is kept under its fingerprint and the history's stamp | Running again each time | Fast, and a run on newer data can never be read as the old one |
| 39 | A day is 00:00 to 23:59 Berlin | 07:00 to 23:59, as the code deals today | He trades every session |
| 40 | Each trade of a day has its own talk, and the talks know the day's earlier trades | One talk a day, or talks that know nothing of each other | A later trade is read in the light of the earlier one, without asking twice |
| 41 | A trade is finished, with its outcome and submitted, before the next opens | Several plans open at once | How he trades: one at a time |
| 42 | One list of labels, one name for one thing | Names chosen page by page | The repo's rule, and a label must mean what it says |
| 43 | A plan is a limit on the pullback side, or an entry at the price now | Any order | It is the order he described, and the one the strict player fills on a trade through |
| 44 | The days of the week and the windows bind the system, as the hours do | Hours alone | The scout must not trade a Saturday or a window he never sees |
| 45 | A version is a new fingerprint, a try is a fingerprint that produced a number | Counting every lock and every run | The same thing twice is not a second try, and a number must have one owner |
| 46 | A family's line has one open value that each setup fills | Setups sharing conditions word for word | A short and a 15m variant share the idea, not the condition |
| 47 | The baseline matches each trade by market, year, window and side, with its own stop and target | "Random entries" | It has to be exact to be run twice and give one answer |
| 48 | Words about an earlier trade are review. A reason resting on an earlier result cannot be checked | Later talk feeding earlier reasons | They come after that trade's entry |
| 49 | The pool with a memory floor is built, it does not exist | Naming `lib/pool.js` | The file was never there |
| 50 | The first inventory is made from his standing statements, and again from his real lines | Reading his reviewed trades | There were none: the store was empty |
| 51 | The facts are a tested list in the repo, the inventory of his lines stays out of it | The inventory as a table in the design | The repo holds platform facts, never how he trades |
| 52 | A simulation whose log holds events this code no longer knows is "from before": read only, its file untouched, never archived. A system of that build too | Letting it play on, or deleting it | Its days were dealt and judged by other rules than today's, and no data of his is deleted |
| 53 | Weekdays only (a setting) and no entry beyond the price (refused, with no setting yet), until he says otherwise | Stopping to ask | He said to pick the best and not stop for questions (2026-11-23) |
| 54 | A plan's entry that is a hair from the market's price step is put on it on the server, and an entry he set between two steps stays where he set it. A plan is void from the minute the price trades through its target while it waits. A touch counts for the plan as it stood at the day's end, not for an earlier one. A day moves by whole minutes. A plan is played as a limit that ends with the day's last minute and is void when the price reached its target first. The day's start hour is a setting of the simulation | Keeping the entry as the page sent it | The page shows prices on a scale where the day's first price reads 100, so an entry comes back off by a hair, and a price the market only touched would fill. Found by the phase 2 test of a touch |
| 55 | The talk of a trade is given the chart to the trade's order moment and never its own result. A position is found by its id, since a plan cancelled and one placed after it can share a moment. "Finished before the next" is held within a day, and a log written before trades were submitted still reads. A day set aside with "I know this day" stays seen and is counted nowhere. The spread counts only the days he ended and gives years, weekdays, a count of markets and the days passed, never a market's name. A later talk is given only what he said about earlier trades before the later trade was placed. Nothing is drawn on a day he ended or set aside, and nothing is said on one set aside. A trade's talk can still be finished after the day is ended, as the design says of a talk Claude could not answer | The result in the talk as before. Positions found by their moment | A reason is what he saw at or before the entry (decision 13). The fill of a second plan landed on a cancelled first one in the phase 3 test |
| 56 | The pages of phase 4. No other day is dealt beside one left open. A day's chart shows the layers the simulation was made with, fixed, as a Backtest trade's are. A plan is drawn on the chart: an entry more than a hundredth of a percent on the pullback side of the price waits, any other enters at the price now. A waiting plan is changed by its three numbers in the panel, not by dragging a placed drawing. Edit the day changes the day's own words, and the earlier ones are kept. The first page counts only the days he ended. The label test reads headings, buttons, field labels and table heads. A form's choices (a style, a window, a chart layer) are values, and the chart is the Chart page's own | Dragging a placed plan. Counting open days | A placed drawing is locked so the day's record matches the chart. A day he has not ended has no result to count yet |
| 57 | Home and a system are two places, and the frame shows only what fits the one he is in. Home (the Simulator, the Chart, Help, Settings) shows nothing that needs a system. A system's own rail, its detector's state, Pause, the account, the Chart's Live trades and Plan of the day, the keys of Reviews, Settings' Trading part and Help's cycle, what to do and scout and bodyguard show only inside it, under its name. The bell's filters of setups and trades show once any system exists, since its alerts reach him anywhere. Today's session shows where today's market is on screen. A locked page leads to the Simulator, a simulation's system address to its own page while it is not a system, a part of Settings or Help that is not there to that page's first, and an address of nothing to a page that says so, answered 404. Settings' Trading part still saves to the one settings file: a store for each system is decided with phase 10 | Every part on every page. A store for each system now | The trader, 2026-11-23: "a simulator creates a system and we enter the system to see all needed features". The account and the detector are for one trader, and phase 10 decides how systems share them. Sources: Nielsen Norman Group, "Progressive Disclosure" (show a feature where it is needed, defer the rest), and Google Search Central on soft 404 errors (a page that says it is not found answers 404) |
| 58 | The condition format as built (phase 6). A check compares one fact, or a value an earlier step kept, with is, isnt, exists, within, or a comparison to one number or one other reference. A level is a price and at most one offset in percent of it. The target may also be N R from the entry, and the entry the forming close itself. Steps pass one a close, each at a later close than the one before. A fill needs the price to trade through, read from the 5m candle first and its minutes only when the candle crossed. A cancel is read at a close after that close's minutes, so the earlier minute wins. A plan still standing at the next Berlin day's first close inside the windows is called off there and forms again. The weekly structure is a fact of its own, not a sixth timeframe | An offset in the market's own price. A target only as a fact's price. The weekly timeframe beside the other five | A percent says the same on BTC at 100,000 and on a coin at 0.5. A target in R is how a trader states one and holds no market's number. The made up history is too short for a weekly timeframe's gaps and swings, so a sixth timeframe would hold facts no test can show |
| 59 | The check as built (phase 7). A day is sealed inside its deal, under the simulation's hold, with each setup's latest locked version, and only when a setup is locked. The day's chart waits for its seal. The gap allowed starts at 30 minutes and is his setting. Each share is shown with its 95 percent range (Wilson), and beside them the agreement by day with chance taken out (Cohen's kappa). A day counts for a setup when he traded it or passed: a day of his other setups says nothing of this one. "The system is right" is his word only on a day where they differ. A run again reads every finished day, the first ones he learned on too | A seal written after the deal answers. A fixed gap. A share alone. Every day for every setup | A seal written after the answer leaves a moment where the day is served unsealed. His real gaps decide the gap. 18 of 20 can truly be 70 to 97 percent. A day he spent on another setup is no evidence for or against this one |
| 60 | The scout as built (phase 8). A run is kept under the fingerprint and the history's stamp, one file a market, shared by every simulation, and is done only when no market was lost. The exam's first date comes from the day the setup was locked, so a run keeps its id from one day to the next. The pool runs three markets at once at most, never one under 6 GB of free memory, and ends a worker that gives no answer in three hours. The tick of a trade is read as the server reads it: the 30 days of minutes before the order. Each cell's trades a year are over its own years. His bar is written with the run it was asked under. The ten year stress on the real history is its own tool (tools/scout-stress.js), run detached | A run keyed by the simulation. The exam's dates from today. A tick read from the minutes after the order. One divisor for every cell | Two simulations of one locked setup on one history must share the work. Dates moving with today would start a new run every day. A minute after the order is lookahead. A year's cell divided by every market's years shows a tenth of its trades |
| 61 | The honesty checks as built (phase 9). The exam ledger is one file beside the simulations, keyed by a hash of the conditions, each setup with its line of descent (every version, every setup merged into it): an exam is refused when any of it spent months that overlap, so the same months are never taken twice by a later version, a rename, a merge or a second simulation. The months are spent the moment the exam starts. Mine or not mine draws 20 trades of the version's backtest with the run's seed, shows each without its levels or result, takes each mark for good, and shows the totals only once every one is marked. Its chart link sets the page's now at the order (asof) and cuts the replay there. A variant moves an offset by 0.05, a target by 0.25R, a wait, a time or a compared number by a tenth. A try is a fingerprint that produced a number (a count, a backtest, a variant), summed a family over every setup ever under it | Totals after each mark. A chart that can play on. One ledger a simulation | A total that changes with each mark gives each trade's result away. A chart that plays on shows the result. A ledger a simulation lets a second simulation take the same months again |
| 62 | The pages as their wireframes, with no dead end (phase 10, asked 2026-11-24). A simulation's page is one surface: the four steps, How you trade beside Your days, Your setups as a table, the trades that fit no setup, what the system cannot check yet. Correct it opens the workshop (/how): his lines, the setups to name, the trades to point. Each setup has its own page, and Mine or not mine its own page, one trade at a time. A simulation is renamed, archived and taken out again, deleted and restored: a delete keeps every event on disk, Settings restores it. One from an earlier build is renamed, archived or deleted like any other. Every page is held to the layout rules in a test (e2e/layout-rules.js) at 1280 and 390. A sample's mark is his across simulations. A cut chart's candles stand as they were at the cut (the candle route's cut) | Everything on one long page. A simulation from before kept read only and untouchable. A real delete | He could not find what to do next, and an untouchable simulation was a dead end. A real delete loses what cannot be rebuilt |
| 63 | The bodyguard as built (phase 11). The two rules of CLAUDE.md changed on his word on 2026-11-24. server/simulator_guard.py chooses above trader_book.py, which plays the shorter list it is given: only setups in the state Earned, one trade at a time, two at one moment to the stronger record (its average R on the history before its exam). Every trade left out is logged with its reason and its average R. A state is his word: on watch once its backtest ran, earned once it passed its exam, back to learning any time. An account starts on every day of the backtest's span, each played on a window of the trades after it that doubles until its first account ends before the window does: the same answer as the whole list, ten years in 23 s. Against no choice, shuffled orders (5th to 95th in a hundred) and the choice set on older years tested on later ones. Make it a system writes a release: each earned setup at its locked version | The book choosing by itself. A state set by numbers alone | The book stays one dumb player of the firm's limits. A state is his word, against his bar |

## Build order

Replaced by PLAN.md and the build order in PROGRESS.md (2026-11-25).

## Sources

- The playbook of a prop desk, one written setup at a time: https://atas.net/blog/playbook/ ,
  https://traderlion.com/trading-books/the-playbook-summary/
- Replay trades logged, tagged and reviewed: https://fxreplay.com/learn/how-to-journal-trades-inside-fx-replays-trading-simulator
- Overfitting hides in the optimising, the sensitivity and the trade order: https://kieranduff.substack.com/p/its-overfit
- The best of many backtests is overstated, count the trials: https://papers.ssrn.com/abstract=2326253 ,
  https://papers.ssrn.com/abstract=2460551
- Forward testing against data mining bias: https://arxiv.org/pdf/1901.01751v2
- A holdout that is reused stops being a holdout: https://arxiv.org/abs/1506.02629
- Raw agreement misleads, report it with chance taken out and a range: https://www-users.york.ac.uk/~mb55/msc/clinimet/week4/kappa.htm
- A setup is not a trigger, the plan comes before the order: https://tradeify.co/post/entry-and-exit-rules-the-ultimate-guide
- Fill on touch overstates results: https://docs.ninjatrader.com/ninjascript/isfilllimitontouch ,
  https://www.mql5.com/en/blogs/post/780879
- Replay testing and the chart you remember: https://fxreplay.com/learn/backtesting-biases-how-traders-fool-themselves-without-knowing-it
- Top down reading, the higher timeframes hold a veto: https://www.luxalgo.com/library/concept/top-down-analysis/
- When new sessions stop adding themes: https://pmc.ncbi.nlm.nih.gov/articles/PMC9359070
- Advance on a standard known in advance, retest because skill fades: https://www.ncbi.nlm.nih.gov/books/NBK555918/
- A protocol for backtests, the claim first and the tries counted: https://papers.ssrn.com/abstract=3275654
- Versions, change control and watching a model after it goes live: https://www.federalreserve.gov/supervisionreg/srletters/sr1107.htm
- Writing the claim and the test down before the data, and marking what is exploring: https://www.psychologicalscience.org/index.php/publications/psychological_science/preregistration
- A strategy against random entries with the same exits: https://www.luxalgo.com/library/concept/randomization-tests/
- Asking an expert how he decided, with probes set in advance: https://digital.ahrq.gov/health-it-tools-and-resources/evaluation-resources/workflow-assessment-health-it-toolkit/all-workflow-tools/critical-decision-method
- A short labelled stepper with three states: https://playbook.ebay.com/design-system/components/progress-stepper ,
  https://baymard.com/blog/progress-indicator-ui-ux
