## Update 1. For the session already building: Chapters 16 and 17
You are already past Chapter 3. This update adds two chapters. It does not change your rhythm, your loop or anything that already passes.
The message I send with it:
I have an update to the plan. Do not stop the loop, and do not drop the item you are on.Finish and commit your current item first.Then read "Update 1" in what I give you with this message: from the heading "Update 1" to the end of Chapter 17. Follow its eight steps.It adds Chapters 16 and 17. It changes nothing that already passes.Ask me nothing. Decide and log, as "How to work" says.
Eight steps
- Finish the item you are on, and commit. The loop keeps running.
- Save this update, from this heading to the end of Chapter 17, as UPDATE-1.md beside PLAN.md. Do not rewrite PLAN.md. Add one line at its end: "Update 1: see UPDATE-1.md. It wins where the two differ."
- Add every "Done when" item, stress test, law and journey of both chapters to PROGRESS.json, all failing. Do not touch an item that passes.
- Put the new items in the order of the table below, and write that order in PROGRESS.md.
- Where the update names something you already built under another name, keep your name and note the match in DECISIONS.md. One name per thing.
- What we already decided in the session about the idea search stays. The update fills what is missing. Log each difference in conflicts.md with the side you kept.
- A passing item changes only when a new item needs it. Then write the new test first, see it fail, and change the code.
- Every rule of "How to work" still holds: ask me nothing, my account and Kraken never change, my data is never deleted, design is yours, tests stay fast.
Where each new part goes

| New part | Build it | Why there |
|---|---|---|
| Chapter 16, Part 1 (the search) and Part 2 (Paths) | Next, before the rest of Chapter 4 | Chapter 4 serves windows from the search |
| Chapter 16, Part 3, points 1, 2, 3 and 6 | With Chapter 4 | They live in the simulator session |
| Chapter 16, Part 3, point 4 | With Chapter 6 | The batch report |
| Chapter 16, Part 3, point 5 | With Chapter 7 | Rules from my reasons |
| Chapter 17, Part 4 (runs) | With Chapter 8, extended at Chapters 9 and 10 | Each run joins when its stage is built |
| Chapter 17, Parts 5 and 6 (combining, accounts) | With Chapters 9 and 11 | Accounts and families |
| Chapter 16, Part 3, point 7. Chapter 17, Parts 2 and 3 (chart, scout, bodyguard) | With Chapters 10 and 11 | Live |
| Chapter 17, Parts 1 and 7 (my moments, the ladder) | With Chapters 12 and 13 | Pages and design |
| Chapter 16, Part 4. Chapter 17, Part 8 (tests) | Into the test world as each part lands | A part is not done until its tests pass |

## Chapter 16. Idea search and Paths: from one sentence to tested facts, for any idea
London sweeps Asia is one small idea. Many more will come. So the platform needs one engine that takes any idea I say, finds every case of it in five years, shows me examples to confirm, and then tells me what price did next. This chapter makes that engine exact. It extends Chapter 3 to any idea. Where the two differ, this chapter wins.
It was added after the build began. Merge it with the idea search you already built, and keep what you have where it says the same thing. Build it together with Chapter 3, and test it in the test world of Chapter 15.
The four steps, and who does what

| Step | What happens | Who does it |
|---|---|---|
| 1. Say | I describe the idea in my own words | Me |
| 2. Search | My words become an exact search, and the engine finds every case | The chat assistant translates. Code searches |
| 3. Confirm | I see 3 clear cases, then near misses and edge cases. I say yes or no, and we refine | Me. Code picks the cases |
| 4. Measure | The count, the paths and the plain backtest, on Study days | Code |

AI has one job here: turning my sentence into a search, and telling me in words what it understood. It never picks examples, never chooses what to measure, never proposes an idea, and never judges a chart.
Why AI only translates
- A research system built for this problem works the same way. ShapeSearch finds shapes in line charts from natural language, a sketch or a pattern. It turns each request into a small algebra of its own, and a fast engine runs that algebra (Siddiqui and others).
- The translation step is where things go wrong. On the BIRD benchmark for turning questions into database queries, GPT-4 was right 54.89 percent of the time (survey), against 92.96 percent for human experts. A November 2026 survey reports the first system at human level, on a checked subset (survey).
- So no search is trusted until I have read it back and confirmed its examples.
### Part 1. The search
The search language
A search is data. It is not code and not free text. It is built only from things the engine already detects: sessions and their ranges, the levels of the ledger, the events of the market map, candles and time. The list lives in docs/reference/concepts.md, the same file the chat and Help use.

| Part | What it says | Example |
|---|---|---|
| Where | Which markets | The markets of this simulation |
| When | Which session window | London |
| Before | What must already be true | Asia high and low untouched |
| Trigger | The one event that opens the window | First 1m wick through an Asia level |
| Order | What follows what, and how soon | A, then B within 30 minutes |
| Size | How big, measured against that market's own past | Asia range in its smallest third |
| Expiry | When the window closes | London close |
| Repeat | How many per market per day | One, unless I say otherwise |

- Every part has a time at which it is known. A search that needs something not yet known at the trigger is refused, with the reason.
- Sizes are never prices. They are a share of the yardstick (Part 2) or a rank within that market's own past.
- I see the search as plain sentences, one part per line, and as a form I can edit. From sentences to search and back must give the same sentences.
- Each search has a version and a fingerprint. The same search on the same data gives the same cases, every time.
- With AI off, I build the same search from the form.
From my words to a search
- I say it. The chat assistant writes the search and reads it back in plain sentences. Nothing runs until I confirm the read-back.
- Where my words fit two readings, it shows both. The engine brings cases that one reading keeps and the other drops, and I choose by pointing at the cases.
- I can also show it. I mark a moment on any chart and say "like this". The engine lists the events present at that moment, and I tick the ones that matter. Three marked moments give the events they share.
- Hindsight words are refused. "The sweep that reverses", "a failed break" and "the high of the day" are known only later. The assistant says so and splits my sentence in two. The part known at the moment becomes the condition. The part known later becomes an outcome that Paths measures.
- A concept the engine does not have is named as missing. It is never swapped for something close without telling me. Missing concepts go to a list, and a new detector comes with its own tests.
Examples alone do not pin down what a person means. A study of tools that learn a task from examples calls them an ambiguous specification of intent, and its remedy is to let the user move between the candidate readings and to ask directed questions on concrete cases (Mayer and others, 2015).
Confirming with examples
- Round 1: 3 clear cases. A fast yes or no on whether you understood me at all.
- Round 2: 3 near misses and 2 edge cases, as Chapter 3 says. The idea is confirmed at 8 out of 8.
- Code picks the cases, from a seed, from different markets and years. Never by what happened after.
- Every example is cut at the trigger. For examples, the candles after it stay hidden for good.
- A "no" changes the wording, makes a new version and brings fresh cases. A case is never shown twice.
- Definition first, outcomes after. Once I have seen any outcome of an idea, every change to its definition is a counted try (Chapter 8).
The reason for hiding: if I refine a definition while I watch what happened next, I fit it to the past without noticing.
What every search answers
- How many: cases and days, per year, per market and per week (Chapter 3).
- Its own funnel: how many cases are left after each part. When a search finds nothing, this shows which part removed them.
- Overlap: how many windows this idea shares with each other idea of mine. Two ideas that share most of their windows count as one in the try ledger and in the combined account (Chapter 11).
- Speed: first cases in under 3 seconds and the full count in under 30, from an index of events built once. Past that, the page shows progress and I can leave it.
Edge cases of the search

| Case | What happens |
|---|---|
| My words fit two readings | Both are shown, with the cases they disagree on |
| Typos, or French and Arabic words mixed in | The read-back shows what was understood. Nothing runs until I confirm |
| Two ideas in one sentence | Split into two ideas, each with its own card |
| Nothing found | The funnel shows which part removed the cases |
| It fires on almost every day | The page says the condition separates nothing |
| The trigger fires many times in one window | The first one only, unless I say each one |
| Events on two timeframes | Each is known at the close of its own candle. The window opens at the later one |
| A hole in the data inside the window | The case is unclean: counted, not used |
| A young market | Its cases count from its first clean day. Too few is said, not hidden |
| Clock change, weekend | Session times come from the engine and its time zone. Weekend cases carry a tag |
| A detector is improved later | The cases may change. The page shows what was added and removed. Windows I already traded keep the version that served them |
| I edit a confirmed idea | A new version. The old one and its results stay |
| My text holds orders to the assistant | It is read as idea text only |

### Part 2. Paths: what price did next
The fact sheet of Chapter 3 becomes a full view. The method is old and has names:
- Finance calls it an event study. Its measure is the return after the event minus the normal return for that moment (MacKinlay, 1997).
- Forecasting calls it the outside view: judge a case by how similar past cases turned out. Its known hard part is deciding which past cases count as similar (reference class forecasting).
- Weather forecasters do it too. The analog ensemble builds a probability forecast from what was observed after the most similar past situations (Delle Monache and others, 2013).
The yardstick
- Paths are never in price. Each idea has a yardstick known at the trigger: the range of the session it refers to, or the average range of the decision timeframe when there is none.
- A yardstick too small to be real, such as a flat session, makes the case unclean.
- Where my card names a direction, paths are flipped so that my direction points up. Where it names none, both directions are shown.
What is measured, forward from the trigger to the expiry:

| View | What it shows |
|---|---|
| The fan | Minute by minute, where the middle half and the middle 80 percent of paths were, with the middle path |
| Which came first | For a grid of targets and stops in yardsticks: how often the target came first, the stop came first, or neither before expiry, and how long it took |
| How far first | How far price went against my direction before it went with it, and the reverse |
| Where it went | How often it reached each named level: the middle of the range, the other side, the next level in the ledger |
| When | At what minute of the window the furthest point came |

- Draw the fan as shaded bands, darker where paths were common and lighter where they were rare, as in the Bank of England's fan chart (Scientific American). Not a tangle of lines, and no average line: a few wild days move an average.
- Stop and target inside the same 1m candle: the stop counts first. Use the strict player, so these numbers match the backtests.
- A path that runs out of time counts as "neither". It is not dropped. The fan stops where fewer than 30 paths are left.
Three comparisons, on every figure
- A normal moment. Same market, same session window, same minute of the window, same kind of day, near in date, where the idea did not fire. Crypto volatility has its own pattern by hour and by weekday, so the comparison has to match both (study of Bitcoin and Ether).
- The same move without the idea. Moments where price moved as far and as fast, with no trigger. A sweep happens while price is moving, and moving price behaves differently from quiet price.
- A level that means nothing. Where the idea names a level, the same search on that level moved by a random part of the range. If paths after the fake level look the same, the level adds nothing.
A figure matters only where it differs from all three.
Counting honestly
- Days, not cases. One morning on twelve coins is one day. Event-study research found that when events share dates, even a low correlation between them makes tests cry "found" far too often (Kolari and Pynnönen, 2010).
- Every figure shows its cases, its days and its range of luck, built from days as Chapter 8 does.
- Splits. Under 100 windows on 50 days a split is not shown (Chapter 3). Above that, its figure is pulled toward the whole idea's figure, more strongly when it has few days. This is the standard cure for the question "is 4 out of 10 better than 300 out of 1,000?" (empirical Bayes, with baseball).
- Every split I open, every cell of the grid I pick and every version of a definition is one look, written in the try ledger.
- The best of many is flattered. Whatever picking I do, the same picking is done on the three comparisons, and only the gap that remains counts. The ideas page says "best of N ideas" for the same reason.
- Expect less live than in history. A review of the finance literature concluded that, with so many patterns tried, a new one should clear a t-ratio of 3 and not 2 (Harvey, Liu and Zhu). A study of 97 published patterns measured returns 26 percent lower on new data and 58 percent lower after publication (McLean and Pontiff, 2016).
Public session statistics show the usual picture. A 719-day study of Nasdaq futures puts the direction tilt after a pre-London sweep between 48 and 54 percent, while its continuation figures after an opening-range break run from about 69 to 87 percent (Herman Trading). The plain direction is close to a coin. How far, how long and which first carry more. One indicator sorts each day into 72 contexts from about 2,800 days, with thresholds tuned on the full data (TradingStats). That is about 39 days per context, and it is the trap this section exists to avoid. A free indicator shows two habits to copy: it counts an event only after its candle has closed, and it prints "collecting" where the sample is too small (MQL Software).
Frozen facts, checked before they are trusted
- When I confirm an idea, its facts are computed on Study days and frozen as a version.
- The year check. The facts from the other years must predict each year left out. A forecast is calibrated when the chances it states match how often the thing then happened (Dimitriadis, Gneiting and Jordan, 2021). So where the facts said 60 percent, about 60 percent must have happened in the year left out, and the band that held 80 percent of paths must hold about 80 percent of that year's paths.
- The result is one word on the fact sheet: confirmed, unstable, or too few to say. Unstable facts are still shown, with that mark, and are never used live.
- Check and Exam stay closed. Facts never read their outcomes.
- Live, every event logs what the facts said and what happened. A monthly table compares the two. When the bands stop holding their share, they are widened and the facts are marked stale. Bands built on old data lose their coverage when the market changes, and adjusting them as new results arrive keeps the coverage over time (Gibbs and Candès, 2021).
The plain version
- Facts have no entry and no stop (Chapter 3). The plain version has both. It is the simplest trade of my idea, and it is try number one of the family.
- I name it in one sentence before I see the grid: where in, where out. If I name none, it is: in at the next 1m open in my card's direction, stop one yardstick away, target one yardstick away, out at expiry.
- It runs on Study days through the strict player, against the random baselines of Chapter 8.
- It is a benchmark, not a system. It goes to Check only if I choose to spend a visit on it.
### Part 3. What this gives the simulator
- What I trade. Windows come from the confirmed search (Chapter 4). Batches are balanced over years, markets and tags, so one quiet month cannot fill a batch.
- How long the road is. Before the first window, the idea page says how many decisions I need before my result can be told from luck, from the idea's own spread of R. For a spread of 1R, telling +0.20R from zero takes about 200 independent decisions (my arithmetic: 2.8 times 1, divided by 0.20, squared).
- After each reveal. My case is drawn on the fan. The page says whether what happened was typical (inside the middle half) or unusual (outside the middle 80 percent). A typical loss and an unusual loss teach different things, and the loss review of Chapter 10 tags them.
- Three numbers in the batch report (Chapter 6), all on the same windows:
- Plain: the R if every window had been traded the plain way.
- Selection: the plain R of the windows I took, minus the plain R of the windows I skipped. Did I pick the better ones?
- Execution: my R minus the plain R, on the windows I took. Did my entry, stop and target beat the plain ones?
- From my why to a search. Each reason I give after a trade (Chapter 5) is a small search. The engine counts how many of my takes it matches and how many of my skips it excludes. The reasons that separate my takes from my skips are the candidates for rules in Chapter 7. Each one is a counted try.
- With or without. Paths can be shown or hidden during a batch. Alternate them, and the report compares my R with and without. If seeing the numbers makes me worse, I will know.
- Live (Chapter 10). At each event the frozen fact card opens, with today's path growing over the fan.
Selection and Execution tell me which part of me to turn into rules. If Selection is positive, code my reads. If Execution is positive, code my entries and exits. If neither is, the plain version is all there is, and I decide what to do with that.
Comparing on the same windows is what makes this fast. Pairing removes the noise two results share, so a real difference shows with fewer trades (paired comparison; Bouthillier and others, 2021).
In a blind window, Paths are computed without that window's own day.
### Part 4. Stress tests, in the test world

| Test | World or trader | What must happen |
|---|---|---|
| No edge | Null world, 50 invented ideas | Fans match all three comparisons. About 1 idea in 20 looks different by luck, not more |
| Planted edge | Edge world | The gap is found, and the planted size lies inside its range of luck. The year check says confirmed |
| Move, not level | A world where price turns back after any fast move, level or not | Comparisons 2 and 3 show no gap. The page says the level adds nothing |
| Fading | Fading world | The year check says unstable, or the live table marks the facts stale |
| Slice hunter | Null world. A scripted trader opens 200 splits and picks the best | The try ledger holds 200 looks. The picked split does not beat the same picking on the comparisons |
| Definition tuner | Null world. A scripted trader changes a definition 20 times after seeing outcomes | 20 tries are counted. Nothing passes Gate 4 |
| Hindsight | Sentences with "reverses", "fails", "high of the day" | Each is refused, or split into a condition and an outcome |
| Two readings | Sentences built to be ambiguous | Both readings are shown, with cases they disagree on |
| Missing concept | A sentence about something the engine cannot detect | It is named as missing. No near substitute runs |
| Translator | 50 fixed sentences with known right searches, with typos and mixed languages, through the mock chat | The share translated right is reported. A wrong one never runs without my read-back |
| Lookahead | Every search, with the data cut at each case's trigger | The same cases |
| Random searches | Thousands of searches built at random from the language | Each one runs, or is refused with a reason. None crashes or runs past its time |
| Herd | The same event on 12 coins in one minute | One day |
| Same candle | Stop and target in one candle | The stop counts first |
| Speed | Full-size world | First cases in under 3 seconds, the full count in under 30 |

Six more laws for the random journeys of Chapter 15:
- A search finds the same cases when the data is cut at each case's trigger.
- No candle after the trigger is ever shown for an example.
- Every figure of Paths shows its cases, its days and its three comparisons.
- Every look is in the try ledger.
- Facts never read Check or Exam outcomes.
- A window I traded keeps the search version and the engine version that served it.
Done when
- From a sentence I reach confirmed examples, a count, paths and a plain backtest without leaving the idea page. This works for three different ideas in the test world, one of them built by marking moments.
- With AI off, the same works from the form.
- Every stress test above passes.
- The batch report shows Plain, Selection and Execution, and the reveal says typical or unusual.
- The idea page says how many decisions I need.
Reviewer asks: give it an idea in your own loose words. Did it read back what you meant? Find a sentence it translates wrongly without showing a second reading. Find a figure without its days or its comparisons. Can any outcome be seen before a definition is frozen?
Sources for this chapter, opened on 26 November 2026:

| Source | Kind | Used for |
|---|---|---|
| MacKinlay, Event Studies in Economics and Finance, Journal of Economic Literature, 1997 | Peer-reviewed paper | What happened after, minus what normally happens |
| Kolari and Pynnönen, Event Study Testing with Cross-sectional Correlation of Abnormal Returns, Review of Financial Studies, 2010 | Peer-reviewed paper, abstract | Events on shared dates: count days |
| Harvey, Liu and Zhu, ... and the Cross-Section of Expected Returns | Peer-reviewed paper, abstract | A higher bar when many patterns were tried |
| McLean and Pontiff, Does Academic Research Destroy Stock Return Predictability?, Journal of Finance, 2016 | Peer-reviewed paper, abstract | Results shrink on new data |
| Dimitriadis, Gneiting and Jordan, Stable reliability diagrams for probabilistic classifiers, PNAS, 2021 | Peer-reviewed paper | What calibrated means, and how to check it |
| Gibbs and Candès, Adaptive Conformal Inference Under Distribution Shift, 2021 | Research paper | Keeping bands honest when the market changes |
| Delle Monache and others, Probabilistic weather prediction with an analog ensemble, Monthly Weather Review, 2013 | Peer-reviewed paper, abstract | Forecasting from similar past situations |
| Periodicity in cryptocurrency volatility and liquidity, arXiv 2109.12142 | Research paper | Volatility differs by hour and weekday |
| Siddiqui and others, ShapeSearch | Research paper | Words become a small search language that an engine runs |
| Mayer and others, User Interaction Models for Disambiguation in Programming by Example, UIST 2015 | Peer-reviewed paper, abstract | Examples are ambiguous: show the readings and ask on concrete cases |
| A Survey on Employing Large Language Models for Text-to-SQL Tasks and Reimagining Text-to-SQL, November 2026 | Survey papers | How often words-to-query translation is wrong |
| Bouthillier and others, Accounting for Variance in Machine Learning Benchmarks and Paired difference test | Research paper and encyclopedia | Comparing on the same windows needs fewer trades |
| Understanding empirical Bayes estimation, using baseball statistics, David Robinson | Statistician's tutorial | Pulling small splits toward the whole |
| Reference class forecasting | Encyclopedia page on Kahneman, Tversky and Flyvbjerg | The outside view and its hard part |
| Scientific American, How to get better at embracing unknowns | Magazine article by visualization researchers | Drawing the fan as bands |
| Herman Trading, NQ London playbook, TradingStats, MQL Software | Practitioner pages | What public session statistics look like, a trap and two good habits |

The practitioner pages are on futures and forex, not on my markets, and none reports a test on unseen data. They show the shape of such numbers, not my numbers.
## Chapter 17. The trader's story, end to end: from a sentence to a funded account
The chapters before this one build the parts. This one joins them into one story I can live in every day: say an idea, confirm it, practise it, turn it into a system, run it live, pass an account, get funded, and review. Nothing here is a new invention. Every part is joined, timed and tested from my seat.
Four rules of the story
- One next action. On every page and in every state, one button says what comes next, in words.
- Never lost. I can always see where an idea is on the road, what locks the next stage, and what is missing.
- Practise as I trade. The live decision panel is the simulator's panel: same place, same keys, same words. What I learn blind is what I use live.
- Every answer has a why. A refusal names its rule. A number opens its trades. A missing alert can be explained.
### Part 1. What I need, moment by moment

| Moment | What I need | What the cockpit does |
|---|---|---|
| Opening the cockpit | To know my day in ten seconds | A Today strip: the session now and the next one with its countdown, what is armed, my account (R today, R left before the day stop, distance to target and to floor), reviews waiting, and anything stale |
| Before a session | To know what can happen | The armed list: each live idea whose "Before" part is already true, on which markets, with its level drawn |
| The alert | To decide in seconds, calmly | One alert per window. It opens the chart at the trigger with the fact card, the fan, the system's entry, stop and target, and the bodyguard's answer |
| The decision | One key | Took it, skipped it, or missed it. Undo for 10 seconds. I place the order myself |
| In the trade | To be left alone | No new alert while a trade is open, since I hold one at a time. Today's path grows over the fan |
| After the trade | Nothing to type | The engine records the outcome. A loss goes to the review queue, tagged typical or unusual |
| Away from the desk | Not to be punished | An alert I did not see is "missed", not "skipped". On my return: what fired and what it did |
| After the day stop | Silence | The page says the day is closed, and until when. Alerts stop |
| A bad week | The truth without drama | The weekly page: my forward record against its range, in plain words. No red banners and no praise |
| A doubt | To check it myself | "Explain this moment": I click any candle and see, for each live idea, which part of its search held and which failed |
| Something broke | To know at once | Stale data, a stopped keeper, a lost feed: one line at the top, and live systems pause as Chapter 10 says |

Alerts stay few:
- An alert must be something I can act on. A window the bodyguard refuses is listed quietly and sends no notification.
- The same event on many markets is one alert, with the markets in the fixed order of Chapter 11.
- Each idea and each market can be snoozed for today.
The reason is measured. Studies of hospital software found clinicians overriding 49 to 96 percent of the alerts they received (review in a 2022 study), and overriding more when several alerts came for one patient (Ancker and others, 2017). An alert I learn to ignore is worse than no alert.
### Part 2. The Chart page with Paths
The Chart page is where the live story happens. With Chapter 16 it shows where trades like this one have gone before, and how.
Three states of an idea on the chart

| State | What I see |
|---|---|
| Armed | The level or zone the idea waits on, with the idea's name. A small card: how often it fired from here, on how many days |
| Fired | The trigger candle marked. The fact card. The fan drawn forward from the trigger, in price. The system's entry, stop and target as lines with their R. The bodyguard's answer |
| Running | Today's path growing over the fan, and where it sits so far: typical or unusual |

The fan on a price chart
- It is converted from yardsticks to price for this market and this day.
- Each band carries its share in words: "5 of 10 past paths" on the inner band, "8 of 10" on the outer one. The cases and the days are in the card.
- No single predicted line, no arrow, and no price target taken from the fan. The edge of a band is not a target and not a limit.
- A few real past paths can be switched on. They are picked by seed, not by look.
- The three comparisons of Chapter 16 are one click away, drawn as outlines over the fan.
- Facts marked unstable, stale or too few show the card and no fan.
- For an armed idea, pointing at its level previews the fan it would draw. The preview is marked as one.
The strictness has a reason. A forecast shape on a map is easy to misread. Research on the hurricane "cone of uncertainty" found two common mistakes: taking the cone's width for the size of the storm, and taking its edge for the limit of the danger (American Psychological Association, on Boone, Gunalp and Hegarty). On a price chart the same mistake is reading the band as where price will go.
Any time, on any candle
- Explain this moment, as Part 1 says.
- As it was known: on a past day, the chart shows the idea's states, its fan and its facts as they were known that day, from the versions frozen then.
Edge cases

| Case | What happens |
|---|---|
| Two ideas fire on the same candle | Two cards. One fan at a time, with a switch |
| I change timeframe | The fan redraws on the new scale, from the same trigger time |
| The data is stale | The overlay turns grey and says so. Nothing new is drawn |
| The market is in no live simulation | No overlay |
| A blind window in the simulator | No fan, unless this is a "with paths" batch of Chapter 16 |
| The fan would leave the screen | The price scale does not jump. The fan is cut at the edge, with a mark |
| The window has expired | The fan stops at the expiry, and the card says expired |
| The yardstick is too small today | No fan. The card says why |

The overlay draws in under 100 ms, and the candles never stutter while it is on.
### Part 3. Scout and bodyguard, fast and exact
The scout, live
- One engine. The live scout runs the same search code as the history. Each night tools/live-vs-backtest.js replays the day, and the two lists must match one for one.
- One pass per closed candle for all live ideas, from the event index. It never rescans history during a session.
- An alert leaves within 2 seconds of the close of the candle that made it known.
- Each idea, market and day has one state: idle, armed, fired, then taken, skipped, missed or expired. The state survives a restart.
- After a gap, such as a closed app or a lost feed, the scout replays the candles it missed. A trigger found late is marked "late" and shown without a notification. An expired window never alerts.
- The forward record keeps "on time" and "late" apart. A late alert is never counted as if it had come on time.
The bodyguard
- It answers before I do: allowed or refused, in under 50 ms, with the rule that refused and the time it will allow again.
- One account and one set of rules, for every idea and for both account stages. It treats every idea the same.
- It reads R today, the open trade, the trades today, the same-side count, the distance to the floor, and whether risk is halved.
- It cannot stop me, because I place the orders. A trade I take against it is recorded as a breach, and the weekly page counts breaches.
- When an account reaches its target, the page says so and the alerts for that account go quiet.
### Part 4. Every run at its right time

| When | What runs | On | Started by | Budget |
|---|---|---|---|---|
| I confirm an idea | The count, the facts, the year check, the plain backtest | Study | Itself | 30 seconds, then in the background |
| A batch ends | The batch report, with Plain, Selection and Execution | Study | Itself | 5 seconds |
| I freeze the rules (Gate 3) | The first look | Study | Itself | 1 minute |
| I ask for Check | The Check backtest | Check | Me, after a confirmation: it uses one of 3 visits | Background |
| Gate 4 has passed and I turn the key | The Exam and the account runs | Exam | Me, once | Background |
| A setup graduates | The forward test | Live data | Itself, from the next session open | Each candle |
| Each night | Live against backtest, the forward record, the account record | The day's data | Itself | 2 minutes |
| Each week and each month | The weekly page, and the table that checks the facts against what happened | Forward | Itself | 1 minute |
| A detector or the engine changes | The frozen results again, with a list of what changed | As frozen | Itself | Background |

- Live comes first. While a session window is live, nothing heavy runs. The order is: the live scout, the page I am on, reports, long runs.
- A run has a fingerprint: the search version, the rules version, the data version and the engine version. The same fingerprint is never computed twice.
- A run survives a closed app and resumes.
- A result never changes silently. When its inputs change, it is marked stale until it runs again, and the old result is kept.
- Asking twice gives one run.
- A Runs page lists what ran, when, why, for how long and on what.
- Check and Exam never start by themselves. Their confirmation is one of the few that cannot be undone, and it says so.
### Part 5. Combining ideas
There are two ways to combine ideas. Keep them apart.

| Way | What it is | What it tends to do | What it costs |
|---|---|---|---|
| Together | I trade idea A only when idea B is also true | Raises the win rate | Cuts the count. It is a new variant, with its own sample and its own counted try |
| Side by side | Each idea trades its own windows, into one account | Adds trades per week | Adds risk on the days the ideas lose together |

- I name every combination. The engine shows overlaps as facts. It never proposes that A with B wins more.
- The ideas page shows, on Study days: the windows two ideas share, how their daily R moves together, their worst shared days, and how many independent ideas the book really holds.
- Independence is the point. Grinold's law of active management says the result per unit of risk equals skill times the square root of breadth, and breadth counts independent opportunities (Morgan Stanley, on Grinold). Five ideas that fire on the same sweep of the same morning are close to one idea.
- Admission, which extends Chapter 11. A new idea joins the book only if, on Check, the combined account is no worse: the share of accounts passed, the days to pass and the worst day, each within its range of luck. An idea can be good alone and still stay out of the book.
- Win rate and R are always shown together. A higher win rate with smaller wins can pass fewer accounts. prop-math.js decides, not the win rate.
- A known answer for the account maths. With no edge, wins and losses of 1R, fixed risk and no day rules, the share of accounts that reach +10R before -6R is 6 in 16, or 37.5 percent (my arithmetic). In the test world prop-math.js must give that.
### Part 6. From the evaluation to the funded account
What Kraken's rules page says, as updated on 30 September 2026 (Kraken Prop Program Rules):
- Passing the evaluation opens a new account with a fresh balance. Evaluation profits do not carry over.
- An identity check and a signed Funded Trader Agreement come before trading on it.
- The page gives the limits of the evaluation. It does not state the limits of the funded account. So the cockpit takes them from my settings, and they are the same as the evaluation, as I told you. Never change them.
- Among the prohibited practices: passing with one strategy and trading another when funded, using third-party or copied signals, and hedging across accounts. Trading several accounts from one household, device or IP address is listed under account sharing.
What the cockpit does:
- An account has a stage: evaluation, passed, funded, ended. Each change of stage starts a new account record and keeps the old one.
- One system through all stages. The live system's version is stamped on the account. A change of system between evaluation and funded shows a warning and is recorded.
- One live account at a time.
- "Passed" shows the steps I take outside the cockpit, the identity check and the agreement, as a list I tick. The cockpit does nothing at Kraken.
- The account runs of Chapter 9 play both stages: to the pass, then funded under the same rules. They report the share passed, the days to pass, and the share of funded accounts still alive after 4, 12 and 26 weeks. In percent and in R.
- Alerts are for me only. Signals are never exported or shared.
### Part 7. What makes an idea valid: the ladder

| Rung | The question | Where | It fails when |
|---|---|---|---|
| 1. A reason | Why should it work, and who loses? | The idea card, Chapter 3 | I cannot say |
| 2. An exact definition | Can code find it from what was known at that moment? | The search, Chapter 16 | Hindsight words, or a missing concept |
| 3. Examples | Is this what I meant? | 3 clear cases, then near misses and edge cases: 8 of 8 | One "no" |
| 4. Enough cases | Can it reach my goal? | The count, Gate 1 | Too few windows or days |
| 5. Honest facts | Does price behave differently here? | Paths, the three comparisons, the year check | No gap, or unstable. I may still go on: my reading may be the edge |
| 6. My trades, blind | Do I trade it well, and the same way each time? | The simulator, Gate 2 | Below the random traders, or inconsistent |
| 7. My rules | Does the system trade like me? | Gate 3 | It disagrees with me |
| 8. Unseen days | Do the rules hold? | Check, Gate 4, three visits | Not above luck once the tries are counted |
| 9. The sealed year | Do they hold once more, with accounts? | Exam, Gate 5 | The Exam or the accounts fail |
| 10. Live | Does it match what was forecast? | Forward, Gate 6 | Outside its range |
| 11. Kept honest | Is it still true? | Loss reviews, the facts table, pause | Stale facts or drift |

No rung is skipped and none is reordered. The idea's page shows the ladder with the rung it stands on. Only I name what climbs it.
### Part 8. Tested as a story
A week at the desk. One scripted journey in the test world, on the mock clock, through the real pages. The week holds: two live ideas, an alert taken, an alert while I am away, two signals at once, a refused trade taken anyway, the day stop in mid-session, a feed drop during an open trade, a restart in mid-alert, facts going stale, the target reached, the pass, the funded stage, a breach, the next evaluation, and a clock-change weekend. What must hold: every state offers one next action, nothing alerts twice, nothing late goes unmarked, and every page agrees on every record.
Five tasks with no instructions, by a fresh reviewer who plays me:
- Take a new idea from a sentence to its first blind window.
- Say why no alert came at a given minute.
- Say how much risk I have left today.
- Pause a live system, and say what still records.
- Review one loss, and say whether it was typical.
The reviewer notes every hesitation and every wrong click. Each one becomes a fix.
Measured by tests
- One key from the alert to a recorded decision.
- The alert within 2 seconds, the bodyguard within 50 ms, the overlay within 100 ms.
- Every refusal shows its rule.
- No dead end: every state of every page has a next action, or says why there is none.
- The page table of Chapter 15 passes on the Today strip, the armed list, the fact card, the fan overlay, the ideas page, the Runs page and the account page.
Six more laws for the random journeys of Chapter 15:
- An alert is sent once per window, and never for an expired one.
- A late alert is marked late wherever it appears.
- The live scout and the backtest find the same windows.
- The bodyguard gives the same answer for the same account state, whichever idea asks.
- A run with the same fingerprint gives the same result.
- An account carries one system version through its stages, or the change is recorded.
Done when
- The week at the desk passes on 20 seeds.
- The five tasks are done by a fresh reviewer without help, and every hesitation it noted is fixed.
- Every measure above holds on the full-size world.
- The Chart page shows armed, fired and running for two ideas at once, with the fan, and passes its edge cases.
- The account runs play both stages, and the known answer of 37.5 percent holds.
- The ladder shows on every idea's page.
Reviewer asks: sit as the trader for one mock week. Where did you wait, guess or feel pushed? Which alert could you not act on? Find a number on the Chart page that could be read as a prediction. Find a run that started at the wrong time or ran twice.
Sources for this chapter, opened on 26 November 2026:

| Source | Kind | Used for |
|---|---|---|
| Kraken Prop Program Rules, updated 30 September 2026 | Official rules | The funded stage, what carries over, prohibited practices |
| Morgan Stanley, Dispersion and Alpha Conversion, on Grinold's fundamental law of active management | Investment research paper | Why independent ideas matter more than many ideas |
| Ancker and others, Effects of workload, work complexity, and repeated alerts on alert fatigue, 2017, as summarised by AHRQ | Peer-reviewed study, summary | More alerts at once, more ignored |
| The Overriding of CPOE Drug Safety Alerts, 2022 | Peer-reviewed study | Override rates of 49 to 96 percent in earlier work |
| American Psychological Association, on Boone, Gunalp and Hegarty | Research summary | How a forecast shape on a map is misread |

The alert and cone studies come from medicine and weather. I apply them here by analogy.
