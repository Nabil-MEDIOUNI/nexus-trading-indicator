# Idea 1: the rules, written before each run

Every section is dated from the clock when it was written. A number produced before its rule is thrown away and its try
is still counted in the register at the end of this file.

## 2026-11-07 17:50, step 0: set up

### The trader's words (2026-11-07, quoted from docs/ideas/idea-01/prompt.md section 1)

The window is London, 02:00 to 05:00 New York (08:00 to 11:00 Berlin most of the year). The Asia box is 20:00 to 24:00
New York. The condition: "both Asia levels stay untouched from the box's close until London opens." The event: "London
touches one of the two levels. The first touch is the event." One event a day on a coin: "we're trading once, one level
touch, we either go reversal or we go continuation, the second touch is no longer valid." The reversal: "a 5m change of
character against the sweep closes inside London, the entry is at that close." "The 5 minute change of character happens
before the 15 minute one, so I am aiming for 5 minutes more, but keep 15 minutes in mind, always check it in parallel."
The stop "beyond the sweep's extreme." The target "a level that says why": "I would never take a target under 1R. But
yes, I would take 1R plus, up to 2R, 3R. What matters is we need to be certain where and why." 1.5R when no level
decides. "We don't enter unless it's within the London kill zone." The continuation: "must have a story as well, I'm just
not sure what. Maybe there's been a BOS after the Asia sweep, maybe the market is too bearish, maybe RSI or volume can
help, maybe a certain Nexus mashup or a level. It's your job to find the way."

### What the earlier study found on this event (docs/ideas/README.md, 2026-11-06)

No setup. London leaned to continuation a few points over a random entry. The Nexus levels held the pullbacks no better
than chance. Every setup tried failed an unseen period or faded. Its best context: +0.26R a trade on the learning years,
every year positive in both records, +0.01R on the year it never saw.

### The sets

| Set | Days | Use |
|---|---|---|
| learning | 2022-01-01 to 2025-11-06 | every count of steps 1 to 6 |
| sealed | 2025-11-07 to 2026-11-07 | step 7 only, read once, a SEALED file beside it |
| check | 2026-10-17 to 2026-11-07 | the trader's 27 examples, step 0 and step 3 as checks of the event, never results |

Coins: ADA, ALGO, ATOM, BNB (from 2025-04-22), BTC, CRV, DOGE, DOT, ETH, JTO (from 2023-12-20), JUP (from 2024-01-31),
LINK, LTC, SOL, XRP. The check set lies inside the sealed year. Its 27 trades were drawn at the 5m change of character, the outcome not known (the trader, 2026-11-08).

### Step 0, what is counted

The reading of `reading.md` must give the trader's entry on their own examples before any count starts. The check, one
per example, with the event table of the earlier study's `events.js` on the check set (the same event code, run as
`node cockpit/research/ideas/idea-01/event/events.js late --from 2026-10-17 --to 2026-11-08`):

1. The example's day is an event on the table, with the side the trader traded against (a reversal).
2. The first 5m change of character against the sweep that closes after the touch and inside London is found by the
   engine (`engine/market.js` internalStructureSeries, the chart's own port).
3. The trader's entry is on that candle's close, or within the next two 5m candles (the trader enters at the close they
   see, sometimes one or two candles later), and the entry price is within 0.15R of that close.
4. The trader's stop is beyond the sweep's extreme between the touch and the entry, by at most 0.6R (the ALGO 5 Nov stop
   at the previous 4H low is the known outlier).

**Pass:** checks 1 to 3 hold on at least 25 of 27 and check 4 on at least 25 of 27. **Fail:** fewer, and then the reading
is wrong, not the trader, and the reading is rewritten before step 1.

**What is known before the run** (from the hand reading of 2026-11-07 in this session, not from this script): two of
the 27 entries fall after London's close on the New York clock (BTC 26 October at 10:05 Berlin, LINK 28 October at 10:10
Berlin, London closed 10:00 Berlin that week). By the trader's own rule they are not trades of this idea. So 25 of 27 is
the number expected, and the two are named in `examples.md` as the first lesson: the clock shift of late October.

### The grilling questions for step 0

1. What is counted: for each of the 27 drawn trades, whether the engine's first 5m change of character against the sweep
   lands on the trader's entry candle, which a trader can check on one chart in a minute.
2. What fails it: fewer than 25 of 27 on checks 1 to 3.
3. What nothing looks like: the trader drew in hindsight, so a match says the reading reproduces the trader's eye, not
   that the trade pays. No count of outcomes is made in this step.
4. What the step knows that the trader could not: nothing, the reading stops at the close.
5. The cheapest thing that would change the conclusion: the candle tolerance (0, 1 or 2 candles after). It is reported
   for each example, not only the pass.

Command: `node cockpit/research/ideas/idea-01/examples.js` (reads `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/examples.json`
and the earlier study's late set, rewrites the step 0 section of `examples.md`).

## 2026-11-07 17:53, step 0, try 2: the entry price is the line, not the close

Try 1 (the section above) matched the trader's entry on the candle in 25 of 27 (the two misses are the entries after
London's close, BTC 26 October and LINK 28 October) but on the price in only 15 of 27. The failing prices were 0.16R to
0.72R from the breaking candle's close. The hand reading of 2026-11-07 had found the entry on the line the change of
character broke (the internal pivot) within 0.03R in 25 of 27. So the trader's drawn entry is the line, and the candle's
close is often past it. Try 2 reads check 3 against the line: the entry price within 0.15R of the line, the candle rule
unchanged. The close's distance past its line is reported for every example, because it decides what order the trade is:
a market entry at the close, or a limit at the line that waits for price to come back (JTO 6 November never filled).

Pass and fail as in try 1. Nothing else changed. The question of the order goes to the trader in `progress.md`.

## 2026-11-07 18:00, step 1: the event table

### The rule

The earlier study's event, unchanged, on idea 1's sets: on a coin and London day whose Asia high and Asia low were both untouched
by any 1m wick from the box's close to London's open, the first Asia level a 1m wick reaches inside London is the event,
with its side and its minute. The day states, in the earlier study's order: no Asia box, set aside (a level touched before London,
which one, or both, a silence of the exchange before London, both levels in one minute), not reached, event. The code is
the earlier study's `events.js` `lines` with `lib/levels.js` and `lib/find.js`, called from `idea-01/events.js` with idea 1's sets and
folder. Nothing in the reading changed, and the summary of every set names the earlier study's thresholds fingerprint.

Commands: `node cockpit/research/ideas/idea-01/events.js learning`, `node cockpit/research/ideas/idea-01/events.js sealed`
(written with a SEALED file, not read before step 7), `node cockpit/research/ideas/idea-01/events.js check`.

### What is counted (the learning set and the check set only)

1. Days by state, by coin and by year. Events by side. The share of London days that are events.
2. Days with 5 or more coins at the same side (the `wide.sameSideByNow` reading at the touch and the day's count).
3. The data checks of the skill's protocol: 1m candles by coin and year with the share of missing minutes, the silences,
   duplicate or out of order minutes, a high under its low, and the session clock on one London day of each of the four
   daylight states (both on summer time, Europe on winter time first, both on winter time, America on summer time first).

### What fails the step

- The two example days: XRP 17 October 2026 must be an event at 08:14 Berlin on the high, BTC 26 October 2026 an event at
  09:41 Berlin on the high (London 07:00 to 10:00 Berlin that week), and ATOM 7 November 2026 must be not reached. Unit tests on fixtures cut from the history, like the earlier study's.
- The cut test on 1,000 events of the learning set: any difference on a field known at the touch is a leak and fails.
- The second reading of 1,000 days from the words alone, in Python on the raw candles: any disagreement not explained by
  a silence fails.
- A share of event days outside 15 to 45 percent of London days, or a coin twice its neighbours, is a surprise: the
  honesty file applies before any explanation.

### The grilling questions

1. Counted: for each coin and London day, whether both Asia levels survived until London and which one London reached
   first, which a trader checks on one chart in a minute.
2. Fails: the checks above. No number of events passes or fails the step.
3. Nothing: the event has no direction, so the count says how often the setting occurs, not whether it pays.
4. Known beyond the moment: nothing, the line is built from candles closed before the touch, and the cut test proves it.
5. Cheapest change of conclusion: the clock. One wrong offset moves every box by an hour. Checked on four days.

## 2026-11-07 18:35, step 2: a case file for every event

### The rule

`cases.js` writes one line per event of a set with the nine parts of `reading.md`, in its order, every value from candles
closed before its moment through the engine's ports (`tools/entry-state.js` for every timeframe at the touch and at the
trigger, `engine/market.js` for the 5m change of character, the event line for the session levels). The moment of parts
1 to 5 is the touch minute. The trigger (part 6) is the first 5m change of character against the sweep that closes after
the touch and inside London, if there is one. The map (part 7) and what happened (part 8) are read from the trigger's
close, with the entry at the line the change of character broke and the stop at the sweep extreme between the touch and
the close, so R is their distance. Where there is no trigger, parts 6 to 8 are read from the touch minute with the entry
at the touch and the stop at the other side of the touch candle, marked `noTrigger`, so the continuation days have the
same fields. The thresholds of the reading are in `idea-01/thresholds.json`, fingerprinted by `common.js`: a script
refuses to run on a file the rules did not fingerprint.

The story (part 9) is written by `cases.js` from the fields, in the order of `lab_claude.story` (the structure leading in,
the level and what happened at it, the trigger candle, the recent range, the stop and the target against it, the
timeframes with or against), not by `lab_claude.story` itself, which takes a trade and a chart the case has no use for.
The judgement is a separate field.

Commands: `node cockpit/research/ideas/idea-01/cases.js learning [--coins A,B]` (one process per coin group, detached,
logs in the scratchpad), `node cockpit/research/ideas/idea-01/cases.js check`. Never the sealed set.

Fingerprint of `thresholds.json` at this section: `d568b9a4fa9c80e2b9d4c23407916a971be9e74016182464f6da317f59c1d522`.

### The hand sample

A seeded sample of the learning set (seed 20261107): 60 events whose trigger came and whose path then reached the London
open, 60 whose trigger came and whose path then went back beyond the sweep extreme, 60 with no trigger inside London. Each
read on the Cockpit's replay chart on a probe server (`NEXUS_WARM=0`, a data copy, another port, stopped by its pid),
written in `docs/ideas/idea-01/cases/<coin>-<day>.md` under the nine headings, then compared with the code's line field
by field in `docs/ideas/idea-01/hand-vs-code.md`.

### What is counted

Nothing. The case files are read, not counted. The only numbers of this step are the agreement of the hand and the code
by field on the sample.

### What fails the step

A field on which the hand and the code disagree on more than 10 percent of the sample: the code's definition is wrong
or the field is missing, the code is fixed with a dated line here, and the sample is read again. The step ends when
every field agrees on 90 percent or more, and the disagreements left are listed with their reasons.

### The grilling questions

1. Counted: nothing. Written: for every event, what the chart said before its moment and what price did after.
2. Fails: a field the hand reads differently from the code on more than 10 percent of the sample.
3. Nothing: a case file has no direction and no result. It cannot look good or bad.
4. Known beyond the moment: part 8 only, marked after. Parts 1 to 7 come from candles closed before the moment, and the
   cut test of step 1 covers the event line they build on. A cut check of 100 case lines (parts 1 to 7 rebuilt from cut
   candles) is run before the hand sample.
5. Cheapest change of conclusion: the trigger's definition (the first 5m change of character against the sweep). It is
   the trader's words, and step 0 showed it lands on their entry in 25 of 27.

## 2026-11-07 18:37, step 2: two leaks caught by the cut check, before any case was read

The cut check of 7 check set cases found `sweep.touch_vol_rel` different when rebuilt from cut candles: it read the 5
minutes from the touch, and on a day without a trigger the moment is the minute after the touch, so 4 of those minutes
were after it. The touch volume is now the touch minute alone against the hour before (`touchVolumeMinutes` 1). The
second leak the check could not see: `sweep.first_5m_close` came from the event line's `later` part, which is after the
touch by definition. It moves to part 8 (`happened.first5mClose`), and the cut check now strips `later` from the event
line before rebuilding, so any case field built on it shows as a difference. The thresholds file changed, its
fingerprint is now `23fa3b1bec491d777f6813b2d8a5f57428eacc268d6936700e4d1d670675bb59`. The learning case files written before this line are rebuilt.

## 2026-11-07 18:48, step 2: the sample's groups by London's close, and a crash on a young coin

The first sample draw judged "reached the London open" and "went back beyond the sweep extreme" on the 24 hour path,
which made nearly every reversal a trap (605 of 941 on three coins): price touches the sweep extreme at some point in a
day far more often than it matters. The groups are now judged by London's close: a reversal reached the London open
when it did so before London closed and before the stop at the sweep extreme was hit, a trap when the stop was hit
before London closed and before 1R was reached. No count depends on this: it only picks what the hand reads.

The case run crashed on BNB: an event in a coin's first days has no previous week level, and the reading dereferenced
it. Every day and week level is read through a guard that gives null. The 995 case lines written before the crash were
written with the leaked reading of the 18:35 section and are rebuilt.

## 2026-11-07 19:15, step 2: the stand in stop of a day without a trigger sat on the wrong side

The hand reading of DOT 2022-01-09 (the third hand case) showed the stand in stop of a day without a trigger on the
wrong side of the touch candle for a long: the code took the candle's high for a low touch. It takes the far side now
(the high for a high touch, the low for a low touch). Only parts 7 and 8 of the days without a trigger change. The
learning cases are rebuilt, the cut check and the sample draw repeated. The three hand cases written so far stand.

## 2026-11-07 19:41, step 2: two definitions changed by the first nine hand readings

`hand-vs-code.md` after nine cases: `path_to_touch` agreed on 5 of 9, `first_target` on 2 of 9, every other field on
9 of 9. The path measured a retrace against the distance covered from London's open, so when London opened a few
ticks from the level any wiggle was a retrace (ATOM 29 Jan, ETH 15 Feb, LINK 13 Jan, SOL 9 Mar). The retrace and the
fake are now both measured against the Asia range (`retraceShareOfAsiaRange` 0.25, `fakeShareOfAsiaRange` 0.25). The
map offered the 5m and 15m EMAs as targets (SOL, LTC, DOT 9 Jan): an EMA stays in the map and is never a target. One
hand case was wrong, not the code: LINK 13 Jan missed the 5m swing low at 1.56R, corrected in the case file. The
thresholds fingerprint is now `47a536c9305d43c702d12e3ecb34183d37ca5854e65bcf6e1b2c00dc9e308a3e`. The learning cases are rebuilt and the nine hand cases compared again.

## 2026-11-07 19:51, step 2: the week story and the 15m swing after 33 hand cases

`hand-vs-code.md` after 33 cases: `week_story` agreed on 28 of 33 and `m15_swing` on 28 of 33, both under the 90
percent the 18:35 section demands. `path_to_touch` (14 of 33) and `first_target` (16 of 33) were compared against the
cases built before the 19:41 fix and are compared again after the rebuild.

The 15m swing: the code reads it at the touch (parts 1 to 5 of the reading), the hand printer showed the chart at the
trigger, and the hand read the trigger's value in five cases where the swing flipped between the two moments (ATOM 17
Jun, BTC 31 May, ETH 28 Jun, LTC 25 May, SOL 25 May). A diagnostic over the 33 cases: at the touch the code agrees on
28, at the trigger on 22, so the hand itself mixed the moments. The definition stays at the touch. The printer now
prints the 15m and 5m swing at the touch under the 1m candles, and the five cases are corrected with a dated note. A
hand mistake caused by the tool, not a code change.

The week story: the code called "reversal in progress" when the first three and the last two of the five days moved
against each other, even when the first three nearly cancelled (CRV 11 Sep: three days summing to a tenth of the five
day range), and called a trend on a net move of a sixth of the range (DOT 2 Apr, DOT 15 Dec). The eye calls both a
range. Guard: a reversal needs each half to move at least `weekMoveShareOfRange` (0.2) of the five day range, a trend
needs the net move to. Tried 0.15, 0.2, 0.25, 0.3, 0.35 against the 33 hand readings: 29, 30, 28, 28, 26 agree. 0.2 is
chosen on the same cases it was tested on, so it is a fit until the next batches, read by hand first, confirm it. The
three that still differ at 0.2: BTC 31 May (the hand split the week two and three, the code three and two), DOT 15
Dec (net 24 percent of the range, a hair over the guard), LTC 4 Jul (the hand read seven days, the rule says five).
The thresholds fingerprint is now `58046e92f817678d8397feb20b97b276b043af5e658403d2b2c21e5429018ca7`. The learning cases are rebuilt and the hand cases compared again.

## 2026-11-07 20:21, step 2: the target by its price, the 5m S/R in the map, no map on a day without a trigger

`hand-vs-code.md` after 60 hand cases (20 of each group): every field at 92 percent or more except `first_target`, 34
of 60. Read case by case with a diagnostic of the code's map beside the hand's:

- The code's map had no 5m S/R channel and no 5m liquidity (a guard left from an early draft). The hand names the 5m
  S/R on most days, the trader's chart shows it. Both are in the map now.
- The code offered P4HH as a live target on the price of the Asia high the sweep had just touched (LINK 25 Aug, ETH 28
  Jun), and an S/R edge on a taken PDL (ADA 9 Oct). A level on the price of a used level is used too, within
  `mapSamePriceR` (0.02R).
- One price carries several names: the Asia high is the 15m S/R bottom (BTC 16 Feb), P4HH is the 5m swing high (ETH
  17 Feb). The hand and the code are compared on the target's distance in R (`first_target_r`, within 0.1R), the names
  stand beside it for reading. Every hand case got its `first_target_r` from its part 7.
- A day without a trigger has no trade, so it has no map and no stop: `first_target` and `stopped_by_close` read
  `no trigger` on both sides. The stand in stop of the 19:15 section stays inside the code for the path only. Eight
  of the twenty days without a trigger had a stand in stop of one tick or less (DOT 15 Dec, LINK 3, 12 and 14 Feb,
  ETH 26 Feb, ATOM 11 Aug, SOL 27 Aug with R exactly zero, CRV 6 May), unreadable by hand.
- The hand printer read the levels of a day without a trigger one minute after the touch, the code at the touch (CRV
  3 Dec read a gap the touch minute filled). The printer reads at the touch now and the two gap fields were read again.
- The hand's own mistakes, corrected with a dated note in the case: XRP 11 Aug's 15m swing was read at the trigger
  (the raw material had no touch line yet); ADA 11 Dec and CRV 14 Oct misread "reached the London open" (the price,
  on either side of the entry); five paths were read before or against the 19:41 definition (ATOM 11 May, DOT 9 Jan
  and 24 Jul, ETH 16 Sep and 26 Feb).
- Left at 95 percent or more and listed with their reasons: `week_story` on BTC 31 May (the hand split the week two
  and three), DOT 15 Dec (a net move of 24 percent of the range, a hair over the guard) and LTC 4 Jul (the hand read
  seven days). ETH 17 Feb's P4HH is the high of the 4H candle that closed at 09:00, reached at 08:05 before it was
  born, alive by the ledger: the hand called it used, the code is right.
- The patch script that applied this stopped half way the first time (a target distance it could not find in one
  case's prose) and was finished by a second script that skipped what was done: the hand files up to ATOM carry the
  first run's notes, the rest the second's, both at the clock above.

A P4HH that is the Asia high is the rule, not the exception: the previous 4H candle at a London touch is Asia itself.
The thresholds fingerprint is now `31aa49ce01f694bed47f0a613f40f9d2102db80c81cdd0a452d9a3476e445463`. The learning and check cases are rebuilt and the sixty compared again.

## 2026-11-07 20:50, step 2: a zone is one level at its near edge, and the hand against the written rules

`hand-vs-code.md` after 87 hand cases: every field at 93 percent or more except `first_target_r`, 76 of 87. The
diagnostic of the code's map beside the hand's shows one definition gap and a run of hand mistakes.

The definition gap. The code put both edges of a gap or an S/R channel into the map as two levels, each alive on its
own. So it offered the far edge of a channel whose near edge sat under 1R (ADA 9 Oct, LTC 4 Dec), and the bottom of a
channel whose top the sweep had touched (LINK 25 Aug, BTC 2 Jan and 19 Apr). The rule of this project is older than
the code: a zone is used on its first touch (CLAUDE.md, `level-ledger.js` rule 4). From this section a zone is one
level, priced at the edge the trade reaches first, and it is used when it holds the entry, when the engine marks the
gap touched, or when a 1m wick reached its near edge between Asia's open and the trigger (the ledger's `touch` over
the day's minutes). Its far edge stays in the map for reading and is never a target. The thresholds file carries the
note, the code `levelMap` the rule. Expected after the rebuild: the code agrees with the hand on BTC 2 Jan (the 5m
gap's top at 1.52R), LTC 4 Dec (the 15m S/R bottom at 1.31R) and ADA 9 Oct's channel, and the hand is corrected where
it missed a level the printer showed.

The hand's mistakes, each corrected in its case with a dated note:

- Seven targets missed a level the printer printed: the 5m swing point (BTC 31 May, BTC 19 Apr, ETH 6 Aug, LTC 9 May,
  LINK 25 Aug), the 15m bearish gap (SOL 25 May), the Asia low (ADA 9 Oct, read as "none"). Two took the far edge of a
  zone whose near edge sat under 1R (BTC 19 Apr, ETH 26 Jun). ETH 17 Feb's P4HH stands (20:21).
- Six paths were read on 5m candles or against the order of the 19:41 rule: a 1m dip to the level before the rise
  (ADA 12 Jan), a 1m pullback of 0.35 ranges inside five minutes (BTC 2 Jan), a 1m low under the 5m low (DOT 23 Jan),
  a pullback measured from the open instead of the nearest approach (XRP 23 Oct), a fake first called a retrace
  because the fake test comes first (ALGO 11 Nov), a rise of 0.24 ranges called a retrace (DOT 15 Mar).
- Four week stories were read against the 19:51 rule: BTC 31 May (first three days 0.10 of the range, under the
  guard, so a trend up), DOT 15 Dec (last two 0.10, so a trend down by the net 0.24), DOT 10 Jan (the same shape, a
  trend down), LTC 4 Jul (two down days of five, so a range).
- DOGE 10 May: the box closed above its open (an up box by a tick), and the 15m's break at 08:15 was in the sweep's
  direction, so the 15m had not turned. ALGO 20 Jun: the entry 0.11582 sits inside the 5m gap 0.11571 to 0.11583, so
  the gap is inside, not near.

The code has no birth time for an S/R channel, so "reached since Asia opened" stands in for the ledger's "reached since
it was drawn": a channel whose edge is a pivot Asia made counts as used, and the same price rule then uses a swing point
on that price too (LTC 1 Jul, the 5m low 104.14 under the night's crash). The hand follows the same written rule. A
faithful birth time needs the channel history and is noted, not built.

Open point for the trader: the 1m path rule calls a 0.35 range wiggle inside five minutes a retrace (BTC 2 Jan). The
rule is mechanical and stays until the counts of step 3 say whether the path matters at all.

The thresholds fingerprint is now `d7aa1d32efbadc7cc6d11604187b6978aa719e2906bc3a4b71241f0115143b18`. The learning and check cases are rebuilt and the 87 compared again.

## 2026-11-07 21:10, step 2: a mark behind the entry was "reached" at once, and a gap read the night's wicks

Two mistakes found while reading batch 32 by hand, both fixed before the rebuild that was running was stopped and
started again (the first run of 21:03 had the 20:50 zone rule but not these two):

- `whatHappened` marked the London open, the other Asia side and the day level as reached when price was on the
  entry's side of them: for a short it asked for a low under the mark, so a London open above the entry (between the
  entry and the stop) was "reached" at the first candle after the trigger. CRV 12 Feb 2024 (the open 0.2R behind the
  entry, never reached before London closed) and ALGO 26 Jan 2024 (the hand wrote "dipped to the London open at
  09:06" from the code's minute, the candles never got there) showed it. A mark is reached when price gets to it from
  the entry's side: above the entry by a high, below by a low. This changes `reached_open_by_close` on every case
  whose London open sat behind the entry, and so the group that `sample.js` would draw. The sample drawn at 19:00
  stands as the list of 180 days to read, the group named in a case file is corrected where the new flag differs,
  with a dated note. The hand case of ALGO 26 Jan is corrected the same way.
- The 20:50 zone rule read the day's 1m wicks since Asia's open for gaps as well as for S/R channels. A gap has the
  engine's own first touch from its birth (`fvg.js`), and the night's wick before the gap was born is not a touch of
  it (CRV 12 Feb, the 5m bullish gap the rebound made over the night's low). Gaps keep the engine's flag only, S/R
  channels keep the day's wicks.

The hand printer showed "London open undefined" when the first London minute had no candle (CRV): it reads the first
candle from London's open to the touch now, as the code does.

## 2026-11-07 21:20, step 2: a swing point is used by the ledger too

Found while reading ETH 21 Nov 2023 by hand: the code offered the 15m higher low 2,015.89 as a target 1.11R above the
entry, a pivot the night had fallen through at 03:45. The map added swing points alive always, so a broken pivot stayed a
target. The rule of this project applies to every level: used the moment a 1m wick reaches it, from its birth. A swing
point has its bar in the entry state (`at`), so from this section a swing point is used when a 1m wick reached its price
after its bar closed and before the trigger, judged by the coin's ledger over every 1m candle (`level-ledger.js`), a
touch after the moment counting as none. The S/R channels keep the stand in of 20:50 (the day's wicks since Asia's
open) because they have no birth time, and from 21:30 an S/R edge no longer uses the levels on its price: the
edge is a pivot price by construction, so the day's wicks always reach it at its own making, and it killed P4HH and
the 5m high on ETH 17 Feb 2023 (the check of the swing points against the candles, `swing-check.js` in the
scratchpad, showed it). Day levels, the Asia sides and swing points still spread. The rebuild of 21:12 was stopped and
started again with these rules at 21:30.

## 2026-11-07 22:15, step 2: the hand against the code on 138 cases, and two more code gaps

The comparison of 20:56 (135 hand cases) had four fields under or near the bar: `first_target_r` 70 percent, `depth_asia`
90 percent, `reached_open_by_close` 92 percent, `path_to_touch` and `fvg_at_entry` 99 percent. Every disagreement was
read against the 1m candles (`settle-check.js` and `swing-check.js` in the scratchpad: for every level of a case's map
between 1R and 4R, the first 1m wick that reached it since Asia opened and the first after the moment, and the London open
against the entry's side). The outcome, by field:

- **depth_asia, 14 cases.** The hand wrote the touch minute's penetration, `reading.md` defines the field as the sweep's
  extreme before the moment in Asia ranges, and every hand file names that extreme in part 5 with the code's number. The
  14 fields are corrected to the extreme with a dated note. The hand convention "touch minute only" is withdrawn.
- **first_target_r, 41 cases.** 44 hand files are older than the rules of 20:50, 21:20 and 21:30 and named levels those
  rules kill. 27 named an S/R channel edge a 1m wick had reached since Asia opened (the ledger's time is in each note,
  most in the night's first hours, since the channels are drawn on the night's own pivots). 5 named the far edge of a
  zone (ALGO 15 Aug 2022, BTC 19 Apr 2023, ETH 26 Jun 2022, LINK 20 May 2023, XRP 1 Aug 2022). 4 read a swing point
  wrongly: ADA 13 Apr 2023 and ETH 28 Sep 2023 named a pivot a wick had reached after its bar closed, LTC 1 Jul 2023 and
  XRP 2 May 2024 called a pivot used by a night that traded its price before the pivot was born (a level is used from
  its birth, 21:20), and ADA 1 Oct 2023 and LTC 1 Jul 2023 spread a channel edge's death onto a pivot (21:30). ADA 9 Oct
  2022 called the Asia low taken by the night that made it: an Asia side is used only by a wick after the box closed.
  ATOM 11 May 2023 kept its R and takes the level's name (the Asia high, not the dead channel edge on its price). JTO 22
  Oct 2024 took the 09:26 low as the 5m internal low, the engine's confirmed internal low is 2.19869, so its entry,
  stop, R, target and London open change (the note holds the new map). Each file carries a dated note with the reason.
- **reached_open_by_close, 11 cases.** Hand files written before 21:10 marked a London open behind the entry as reached
  at once. By the sides rule price must come back to it: 9 become "no" (ADA 9 Oct 2022, ATOM 11 May 2023, CRV 11 Sep
  2022, DOGE 31 Jan 2022, JTO 22 Oct 2024, LINK 20 May 2023, LTC 14 Jan 2023, SOL 31 Aug 2022, XRP 8 Apr 2023), 2
  become "yes" (ADA 11 Dec 2022, price came back to the open 0.04R below the entry at 09:29, and JTO 18 Aug 2024, whose
  part 8 listed 10:40 under "after London" by mistake).
- **path_to_touch, 2 cases.** ATOM 28 Apr 2024 moved 0.31 ranges away from the level before the touch: fake first, the
  move away is checked first (19:51). LINK 9 Jul 2024 fell to 12.969 at 08:06 and pulled back 0.32 ranges to 13.089 at
  08:27: retrace first, the hand read the 08:27 high as the opening move.
- **fvg_at_entry, 2 cases, both the code's.** ALGO 13 May 2024 has no trigger, so the entry state is read at the touch
  with no entry price and the engine's "inside" is by the last close (0.17739, the top edge of the 5m bullish gap
  0.17578 to 0.17739), not by the stand in entry 0.17783, which sits outside it. ATOM 28 Apr 2024 has its stand in
  entry 8.40 on the top edge of the 1H bullish gap and the code said near. From this section a gap is "inside" when it
  holds the entry, edges included, whatever the engine's own flag, else near within `fvgNearR`, else none.

Two code gaps found by the candles, both fixed in `cases.js` before the rebuild of 22:14:

1. **The other Asia side and the day levels were alive by the touch alone.** ADA 23 Aug 2024: the trigger candle's
   spike (08:45 to 08:50) ran through the Asia high 0.379 before the trigger closed at 08:50, and the map still offered
   it at 1.46R. The event table knows these levels untaken at the touch (`lib/levels.js`, by the ledger from their
   birth), and now a 1m wick between the touch and the moment uses them too, by the coin's ledger, a touch after the
   moment counting as none. The London open is a mark, not a level, and stays. The hand had it right (no target).
2. **A gap's "inside" by the entry**, as above. Amended at 22:22, before the first rebuild had finished: "near" is read
   from the gap's nearer edge too. The engine's "above" and "below" are by the last close, and the code measured the
   edge that faces the last close, so on a day without a trigger a gap just under the level (JUP 17 Jan 2025, the 5m
   bearish gap 0.805 to 0.8071 a tick under the Asia high 0.8074) was read from its far edge and called none. The
   rebuild was stopped and started again at 22:22 (learning pid 29776, check pid 22524, logs `cases-learning-12.log`
   and `cases-check-12.log`).

What this leaves to the trader, not to a rule: the S/R channels. Read since Asia's open, nearly every channel edge within
4R is dead by the time London triggers (27 of the 41 target disagreements), because the channels are drawn on the
night's own pivots. Whether a channel the night traded through is still a target for the trader, or whether its edge
counts only from the window's open, is the trader's call. Until then the 20:50 stand in holds and the counts of step 3
carry the channel edges as "used" levels. The 4R radius of the map and the empty maps stay questions too.

Three more hand files were written before this comparison (SOL 12 Nov 2024, LTC 12 Jul 2024, ALGO 8 Dec 2024), 138 in
all. The rebuild (learning pid 28184, check pid 21112, logs `cases-learning-11.log` and `cases-check-11.log` in the
scratchpad) started at 22:14 with these two fixes. The fingerprint of `thresholds.json` is unchanged (no threshold
moved). After the rebuild: `hand-vs-code.js` again, `cut-cases.js` on both sets, and the sample order checked
unchanged.

## 2026-11-08 01:40, step 3: the anatomy of the reversal

Written before any number of the step. The prompt's step 3 is quoted in `docs/ideas/idea-01/prompt.md`. Nothing in this section
uses a result of the step. The fingerprint of `thresholds.json` stays `d7aa1d32...3b18`: this step adds no threshold to
it, its grid is written here.

### The events

Every event of the learning set (2022-01-01 to 2025-11-06, `cases-<coin>.jsonl`, rebuilt 2026-11-07 22:44) whose 5m
change of character against the sweep closed inside London: the 5m path. Beside it, the 15m path: the first 15m
internal change of character against the sweep (the engine's `internalStructureSeries` on the 15m candles, the same
call as the 5m in `cut-cases.js`) whose 15m candle closes after the touch and inside London. Its stop is the sweep
extreme between the touch and that close, read on the 1m candles closed before it. The 15m path is reported beside the
5m, it replaces nothing (the prompt, step 5).

### The trade read

- **Entry at the close.** A market order at the open of the first 1m candle at or after the trigger candle's close
  (`lib/sim.js` `fillOf`, kind market). Beside it, **entry at the line**: a limit at the line the change of character
  broke, from the close until the window's end (`fillOf` kind limit, a fill only on a trade through the price). The
  trader has not said which they trade (question 1): both are counted.
- **The stop** beyond the sweep extreme. Its distance from the fill is d. The grid reads the stop at 0.5, 0.75, 1,
  1.25 and 1.5 times d from the fill, and R is the stop's distance in each cell.
- **The targets** 1R, 1.5R, 2R and 3R from the fill.
- **The race** is `lib/sim.js` `play` with the exchange silences of the event table (`silences.json`): the stop on a
  touch from the fill minute, the target on a trade through from the next minute, both in one minute the stop, at most
  24 hours (`afterHours`). A target is reached when the result is a win. Open and unknown results are counted apart and
  are not wins.
- **The window's edges.** W0: the fill allowed from the trigger's close until London's close. W1: the trading rules'
  variant (`docs/trading-rules.md`, "no fill in a window's first 30 minutes or its last 10"): no fill in London's first
  30 minutes or its last 10.
- **The latest change of character.** Any inside London, or at most 30, 60 or 90 minutes after the touch.

The grid: 2 paths, 2 entries, 5 stops, 4 targets, 2 windows, 4 latest moments, 640 cells. Every cell is counted and
written, none is dropped.

### The levels of the map

For the 5m path with the entry at the close and the stop at 1 d: for each level kind of the case line's map that is
alive and in front of the entry (the kinds grouped as London open, other Asia side, previous day, previous 4H, previous
week, swing point, gap edge, S/R edge, liquidity), the share of the events that have one where price reaches it before
the stop, with the same share for the random minute below raced to the same level. Reach is a trade through the
level's price, as for a target.

### The baseline (lessons 5 and 8)

For every event and every cell, ten random minutes drawn uniformly between the touch's next minute and the cell's
window end (seed 20261108), each a market entry at that minute's own open, in the trade's direction, with the stop at
the cell's stop distance in price from its own fill and the targets in R of that distance, raced the same way. The
random minute knows the touch, never the trigger. The baseline rate of a cell is the mean over the ten draws.

### What is written per cell

The trades, the days, the wins and the reach rate p, the baseline rate b, the difference p minus b with its 95
percent interval from whole days resampled (2,000 draws, seed 20261108), the Wilson 95 percent lower bound of p against
the break even of the target R (50 percent at 1R, 40 at 1.5R, 33.3 at 2R, 25 at 3R), the open and unknown counts. The
same by learning year (2022, 2023, 2024, 2025) and by coin group, the groups fixed here by the thin books of step 1
(question 3), not by any result: majors BTC and ETH, large SOL XRP BNB ADA DOGE LTC LINK DOT, thin ALGO ATOM CRV JTO JUP.

### The shuffled count

200 shuffles (seed 20261108): within each day, each event's trade outcomes and its baseline outcomes swap places with
probability one half, and the largest difference p minus b over the 640 cells is taken. The real largest difference is
written beside the 95th percentile of the shuffled largest differences. A real best cell under that percentile is what
the search finds when there is nothing to find.

### What is counted, what fails, what stops everything

Counted: the 640 cells and the level table, on the learning years only. The sealed year is not read. Step 3 decides no
trade: it says at which R, stop and moment the reversal beats the random minute after the same touch, and that feeds
the grid of step 4. The step's question fails when no cell has both its day interval of p minus b above 0 and its
Wilson lower bound above the break even, and that is written as the finding with its numbers. A cell with p over 90
percent, or a cell with no losing year at a target of 2R or more, stops the reading for a leak check first (protocol 9).

Two readings fixed at 01:50, before the script was written: under W1 a trigger that closes in London's first 30
minutes keeps its order, which may fill from 30 minutes in (the market at the open of that minute, the limit from
then), and a trigger closing in the last 10 minutes has no fill. The reach rate p and the baseline rate b divide by the
trades with a fill, less the unknown ones (a silence of the exchange before the result): an open trade (neither price
within 24 hours) is not a win and stays in the denominator. A fill at or beyond the sweep extreme (no room for a stop)
is counted apart as "no room" and is not a trade.

Commands: `node cockpit/research/ideas/idea-01/anatomy.js learning` (detached, one log in the scratchpad), writing
`%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/anatomy.json` and `docs/ideas/idea-01/anatomy.md`.

### The grilling questions

1. Counted: how often the reversal trade reaches each R and each level before its stop, against a random minute after
   the same touch, in 640 cells and by year and coin group.
2. Fails: no cell beats the baseline from whole days and clears its break even at once.
3. The baseline: a random minute after the touch, its own price, the same stop distance and R.
4. Whole days: every interval resamples days.
5. The sealed year: not read.
6. Tries: 640 cells, one row of the register for the step with the count of cells beside its best.

## 2026-11-08 01:50, step 4: the trade on the strict player

Written before any number of the step, after step 3's result (`findings.md`, 01:43). The flag first: `the-bar.md`
section 4 says "a setup whose events reach 1.5R before 1R less than half the time is read again before any trade is
built", and step 3 measured 38.8 percent at 1.5R against a 40 percent break even. The prompt's step 4 still asks for the
trader's trade on the strict player, so it is played, and the flag stands beside its result.

### The trade, in the trader's words and drawings

- **The events:** the learning set's events whose 5m change of character against the sweep closed inside London (the
  case lines' trigger, 2022-01-01 to 2025-11-06). The 15m path is reported beside it.
- **The entry:** a limit at the line the change of character broke (25 of the trader's 27 drawn entries sit there),
  placed at the trigger's close, expiring at London's close. Beside it, the entry at the close (a market order), since
  question 1 is open.
- **The stop:** the sweep extreme (the case line's `map.stop`, the 15m path's own extreme). Variants at 0.75 and 1.25
  times its distance from the order's price.
- **The target rule, written first:** the nearest level of the case line's map that is alive, a target kind (no EMA, no
  far edge of a zone), in front of the fill and at 1R or more from it, measured on the risk from the fill. When none
  sits within the map's 4R, 1.5R. Variants: a fixed 1R, 1.5R, 2R and 3R.
- **The latest change of character:** any inside London, and at most 30, 60 or 90 minutes after the touch.
- **The window:** W0 (from the trigger's close to London's close) and W1 (no fill in London's first 30 minutes or its
  last 10, the trading rules).
- **The player:** `cockpit/research/ideas/lib/candles.py` `Candles.play`, which is `server/lab_result.py` `play_strict`
  with the coin's tick and the exchange's holes. No time exit (the trading rules): a trade is read for a month at most.
  A level target is a price, the fixed ones are `target_r`.

The grid: 2 paths, 2 entries, 3 stops, 5 target rules, 4 latest moments, 2 windows, 480 variants. Every one is counted
and is one row group of the register.

### The baseline

For every trade, ten random minutes between the touch's next minute and the variant's window end (seed 20261108), each a
market order at that minute's open, in the trade's direction, with the stop at the trade's own risk in price from its
own fill and the target at the trade's target R from its own fill, played by the same player.

### What is written per variant

Trades (target or stop), the open, unknown, not triggered and no trade counts apart, the win rate with its Wilson 95
percent lower bound against the break even of the variant's target R (for the level rule, the break even of the median
R of its targets, written beside), the R a trade with its 95 percent interval and t statistic from whole days resampled,
the random entry's R a trade and the difference with its interval from whole days, the count by year and by coin group
(majors, large, thin as in step 3), and for the variant the trader names (5m, line, stop 1, level rule, any, W0) the
account: `engine/prop-math.js` `simulate` on its R multiples (bootstrap order, 2,000 runs), with the trader's rules from
the memory of this project (+10 percent before -6 percent static, 1 percent risk, a 1 percent day stop).

### The shuffled count

200 shuffles: within each day each trade's R swaps with its random entry's mean R with probability one half, and the
largest R a trade difference over the 480 variants is taken. The real largest is written beside the 95th percentile.

### What fails, what stops everything

The bar of the prompt: at each target R the Wilson 95 percent lower bound above its break even (50 percent at 1R, 40 at
1.5R, 33.3 at 2R, 25 at 3R), here only as the screen. The step fails for a variant when its lower bound sits at or under
its break even, or its R a trade's day interval reaches 0, or the random entry is not beaten from whole days. Expected
from step 3: every variant fails. A variant passing would contradict step 3 and is checked for a leak before it is read:
the trades listed, ten of them read by hand on the candles, the cut test on its entries. A win rate over 90 percent or no
losing year stops everything for a leak check (protocol 9).

Commands: `python cockpit/research/ideas/idea-01/strict.py learning` (detached, its log in the scratchpad), writing
`%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/strict.json`, then
`node cockpit/research/ideas/idea-01/strict-report.js` for the day intervals, the shuffle, the account and
`docs/ideas/idea-01/strict.md`.

### The grilling questions

1. Counted: the trader's reversal trade, entry at the line, stop at the extreme, target at the nearest level of 1R or
   more, played by the one strict player on the learning years, against ten random entries after the same touch.
2. Fails: the Wilson lower bound at or under the break even, or no edge over the random entry from whole days.
3. Nothing there: the shuffled count over the 480 variants.
4. Known at the moment: the line, the extreme, the map's levels at the trigger's close, all read before the order.
5. Cheapest change: the entry at the close instead of the line, counted beside.

## 2026-11-08 01:57, steps 3 and 4: the random minute knew the trigger was coming

Found in step 4's leak check, before any variant was read as a result. The random minute of the step 3 and step 4
sections was drawn between the touch's next minute and the window's end. But a cell holds only the events whose change
of character came, so a random minute drawn before the trigger's close already knows that the reversal will come: it is
lesson 5 of `docs/ideas/README.md`, a baseline that knows the future. The sign of it: on the 15m path (entry at the close,
stop 0.75, 2R) the random entry earns +0.316R a trade, against +0.101R for the trade. The trade's own numbers (its win
rate against the break even, its R a trade) used no baseline and stand. Every "against the random minute" number of the
two steps is biased against the trade and is withdrawn.

The corrected baseline, from this section on: the ten random minutes are drawn between the trade's own moment (the
trigger's close, or 30 minutes into London under W1 when the trigger closed earlier) and the window's end, so the random
minute knows the touch and the trigger, as the trade does, and nothing else. Everything else of the two sections stands:
the same 640 cells, the same 480 variants, the same seeds, the same shuffled count. The runs of 01:41 and 01:49 stay in
the register as tries with the flawed baseline. The steps are run again as new tries.

## 2026-11-08 02:10, step 5: learning from the losers, the trader's way

Written before any number of the step. The prompt's step 5 is quoted in `docs/ideas/idea-01/prompt.md`.

### The trade read

The trader's trade of step 4, unchanged: the 5m path, entry at the line, stop at the sweep extreme, the nearest map level
of 1R or more (else 1.5R), any moment, London to its close (`strict-<coin>.jsonl`, key `line|W0|1.0|level`, the run of
02:12). Its 2,163 trades with a target or a stop. The 15m path beside it, with the entry at the close, stop 1, the level
rule, any moment, W0 (`close|W0|1.0|level`), reported beside, replacing nothing.

### The sort of every loser

A loser is a trade that hit its stop. Each is sorted into the first of these that holds:

1. **A rule not followed: the fill in the window's first 30 minutes or its last 10** (the trading rules), the fill
   minute read on the 1m candles as `lib/sim.js` `fillOf` reads a limit.
2. **A rule not followed: a target with no level**, the level rule fell back to 1.5R (no live map level of 1R or more in
   front of the line).
3. **A rule not followed: the stop inside the sweep** cannot happen in this trade (the stop is the sweep's extreme by
   construction) and the entry outside London cannot either (the order expires at London's close): both written as 0
   with that reason.
4. **The rules followed and the market went the other way:** every other loser.

The winners are sorted the same way, so the two kinds can be compared on equal terms.

### What the second kind shares against the winners

For the trades whose rules were followed (kinds 4 among the losers and its twin among the winners), the prompt's six
features, each cut into buckets fixed here before any count:

| Feature | Field of the case line | Buckets |
|---|---|---|
| Touch minutes into London | `london.minutes_in` | 0 to 60, 61 to 120, over 120 |
| Coins at the same side by the touch | `london.same_side_by_now` | 0, 1 to 3, 4 or more |
| Sweep depth in Asia ranges | `sweep.depth_asia` | under 0.1, 0.1 to 0.3, 0.3 or more |
| 15m swing at the touch, against the trade's direction | `sweep.m15_swing` | with the trade, against it |
| 1H swing of the night, against the trade's direction | `night.h1_swing` | with the trade, against it |
| The previous day's level on the swept side taken | `dayBefore.pd_high` or `pd_low` taken by the touch, or reached by the sweep's extreme before the trigger | taken, not taken |
| The first 5m close after the touch | `happened.first5mClose`, a close known before the trigger | inside the box, beyond the level |

"With the trade" means the swing points the trade's way (up for a long, down for a short). For each bucket: the trades,
the days, the win rate, the R a trade, and the difference of the R a trade against the rest of the trades, with its 95
percent interval from whole days resampled (2,000 draws, seed 20261108).

### The shuffled count

200 shuffles: within each day the trades' results swap places at random among the day's trades, and the largest
absolute R a trade difference over the 17 buckets is taken (17, not the 18 first written at 02:10: corrected at 02:13, before the script). The real largest is written beside the 95th percentile.

### A refinement

One rule, written in a dated section of this file after the reading above and before it is played, as an added condition
on the trader's trade. It is played once on the learning years by the same strict player (its trades are a subset of
step 4's, so the subset is read from step 4's trades). It is kept only when its R a trade's day interval sits above 0 and
above the random entry, in every learning year, and when it keeps the trader's examples of the learning years that are
trades as trades. It counts in the register. A refinement that fails is written with its numbers and dropped. At most one
refinement for the 5m path and one for the 15m path in this step.

### What fails

The step reads, it decides nothing alone: no bucket whose difference has a day interval clear of 0 and is above the
shuffled 95th percentile means the losers share nothing the winners lack, and that is written with its numbers. The
refinement fails as written above.

Commands: `node cockpit/research/ideas/idea-01/losers.js` (reading `strict-<coin>.jsonl`, `paths.jsonl`, `cases-<coin>.jsonl`
and the 1m candles), writing `docs/ideas/idea-01/losers.md` and `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/losers.json`.

### The grilling questions

1. Counted: how many of the trader's losers broke a rule, and for the rest, which of six features known at the trigger
   tell them from the winners.
2. Fails: no feature clear of 0 from whole days and above the shuffled count.
3. Nothing there: the shuffled count over 17 buckets.
4. Known at the moment: every feature is read at or before the trigger's close.
5. Cheapest change: the bucket edges. They are fixed here and not moved.

## 2026-11-08 02:12, step 5: R from the fill when a limit gaps onto the stop

Found while reading the first run of `losers.js`: the kind "a target with no level" lost 0.886R a trade, more than a
whole stop. 43 of the 2,163 trades lost more than 1.5R, 232R together, the worst 80.5R. Two read on the raw 1m candles:

- JTO 2024-05-14, a long. Line 3.98699, sweep extreme 3.9733. The limit filled at 10:02 Berlin (04:02 New York) at a
  gapped open of 3.97349, two ticks above the stop. The stop minute opened at 3.9582. `play_strict` measures R on the
  risk from the fill, 0.00019, so the trade lost 80.5R.
- LINK 2023-08-06, a long. Line 7.17469, extreme 7.1746: a risk of 0.00009, 0.0013 percent of the price. The stop
  minute opened below it and the trade lost 51.9R.

A trader sizes the order on the line to stop distance before it fills. A fill that gaps almost onto the stop does not
make that trade 80 times larger. So the strict player's R is kept, and a second measure is put beside it.

Already printed before this section, while the cause was looked for, and counted as a try in the register: the same
2,163 trades on the order's risk lose 0.082R a trade (0.115R on the fill's risk). By year 0.119, 0.109, 0.039 and 0.055R
lost. The 2,093 trades whose order risk is at least 0.1 percent of the price won 33.6 percent and lost 0.110R a trade
on the fill's risk, 0.056R on the order's.

### The rule

- **R on the order's risk** is the strict player's R times the fill's risk over the order's risk (line to stop). It
  changes no fill, no exit and no trade. On the 15m path the entry is a market at the close, so both measures are one.
- Every report of step 5 and later gives the trader's trade on both measures. Step 4's numbers stand as written.
- The losers reading is run again with R on the order's risk, the same kinds, buckets, day intervals and shuffle as
  the section of 02:10. It counts in the register.
- No filter on a small risk is added. The trader's rules hold none, and a floor chosen after these numbers would be fit
  to them.
- The random entry is a market with the trade's risk in price, so its R is the same on both measures (0.048R lost a
  trade in step 4). The trade is compared with it on both.

What fails: the same as the section of 02:10. A bucket counts only when its day interval is clear of 0 and its
difference is above the shuffled 95th percentile, on the measure it is read on.

## 2026-11-08 02:22, step 6: the continuation story

Written before any number of the step. The prompt's step 6 is quoted in `docs/ideas/idea-01/prompt.md`. Learning years only, the
sealed year stays unread. The push is the way price went through the touched level: up for an Asia high, down for an
Asia low. "The push's way" below means up on a high touch and down on a low touch.

### The two kinds of day

Every event of the learning years (`cases-<coin>.jsonl`) is one of two kinds, read on the 1m candles:

- **A reversal day:** a 5m change of character against the sweep closed inside London (the case's trigger), and no 1m
  wick went back beyond the sweep extreme between the trigger's close and London's close.
- **A continuation day:** no such change of character inside London, or one that failed: a 1m wick beyond the sweep
  extreme after the trigger's close and before London's close.

The share of continuation days is written by year and by coin group.

### Part 1: what the continuation days share

Each feature below is cut into buckets fixed here. For each bucket: the events, the days, the share of continuation
days, and its difference against the rest of the events with a 95 percent interval from whole days resampled (2,000
draws, seed 20261108), and the share by year.

**The trader's candidates**, all read at the touch unless the line says otherwise. "With the push" means the swing points
the push's way. An RSI "on the push's side" is the RSI on a high touch and 100 less the RSI on a low touch.

| Feature | Field | Buckets |
|---|---|---|
| A 5m or 15m break with the push in the first 30 minutes | the engine's internal breaks (`internalStructureSeries`, BOS or CHoCH) in the push's way closed after the touch, within 30 minutes and inside London. Read at the touch plus 30 minutes, only on the events with no 5m change of character against the sweep closed in those 30 minutes | a break, none |
| Daily swing | `week.d_swing` | with the push, against it |
| 4H swing | `dayBefore.h4_swing` | with the push, against it |
| 15m and 1H swings | `sweep.m15_swing`, `night.h1_swing` | both with the push, both against, mixed |
| 15m RSI at the touch, on the push's side | `sweep.m15_rsi` | under 50, 50 to 60, 60 to 70, 70 or more |
| 5m RSI at the touch, on the push's side | `sweep.m5_rsi` | the same |
| Touch volume against the hour before | `sweep.touch_vol_rel` | under 1, 1 to 2, 2 to 4, 4 or more |
| The previous day's level on the push's side | `dayBefore.pd_high` on a high touch, `pd_low` on a low | taken by the touch, not taken |
| A Nexus combination: the daily, 4H and 1H swings | the three fields above | all with the push, all against, mixed |
| A level beyond the Asia level the push can run to | the nearest of the previous day's and the previous week's level on the push's side, not taken, beyond the Asia level, its distance in Asia ranges | under 0.5, 0.5 to 1.5, 1.5 or more, none |

**What the reading finds on its own**, the other fields of parts 1 to 4 of the reading, read at the touch:

| Feature | Field | Buckets |
|---|---|---|
| The week's story | `week.story` | trend with the push, trend against, range, reversal in progress |
| Daily EMA | `week.d_ema` | with the push, against it, other |
| Daily RSI on the push's side | `week.d_rsi` | under 50, 50 to 60, 60 to 70, 70 or more |
| Daily range against its median | `week.d_range_rel` | under 0.75, 0.75 to 1.25, 1.25 or more |
| The day before's direction | `dayBefore.pd_dir` | with the push, against it |
| Where the day before closed, on the push's side | `dayBefore.pd_close_pos`, 1 less it on a low touch | under 0.33, 0.33 to 0.67, 0.67 or more |
| Asia's direction | `night.asia_dir` | with the push, against it |
| Asia's range against its median | `night.asia_range_rel` | under 0.75, 0.75 to 1.25, 1.25 or more |
| Where Asia closed, on the push's side | `night.asia_close_pos`, 1 less it on a low touch | under 0.33, 0.33 to 0.67, 0.67 or more |
| 1H RSI of the night on the push's side | `night.h1_rsi` | under 50, 50 to 60, 60 to 70, 70 or more |
| Where London opened in the box, on the push's side | `london.london_open_pos`, 1 less it on a low touch | under 0.33, 0.33 to 0.67, 0.67 or more |
| The path to the touch | `london.path_to_touch` | straight, retrace first, fake first |
| Touch minutes into London | `london.minutes_in` | 0 to 60, 61 to 120, over 120 |
| Coins at the same side by the touch | `london.same_side_by_now` | 0, 1 to 3, 4 or more |
| BTC's SMT | `london.smt` | its values as written |
| 5m or 15m RSI divergence at the touch | `sweep.m5_div`, `sweep.m15_div` | against the push on either, with the push on either and none against, none |

The sweep's depth, its minutes and the first 5m close are left out: they are measured after the touch.

**The shuffled count.** 200 shuffles: the kinds of day swap places at random among the events of the same day, and the
largest absolute difference over every bucket of both tables is taken. The real largest is written beside the median and
the 95th percentile.

**A share counts** when its day interval is clear of 0, its difference has the same sign in all four learning years, and
the difference is above the shuffled 95th percentile.

### Part 2: the continuation trade

On every event, two moments in the push's way, each closed inside London:

- **The first close:** the first 5m candle after the touch that closes beyond the Asia level.
- **The break:** the first 5m break with the push (as in part 1, any time in London).

Each moment is a path record for `strict.py`, in the schema of `paths.jsonl`: the side is the push's way, `closeAt` the
moment, `line` the Asia level, `extreme` the stop anchor. The anchor is the far side of the level: on a high touch the
lower of the Asia high and the lowest 1m low from the touch to the moment, on a low touch the mirror. `strict.py` then
plays its two entries: **close** is a market at the moment (the first close, or the break close), **line** is a limit back
at the Asia level from the moment (the return to the level). The same grid as the reversal: windows W0 and W1, stops
0.75, 1 and 1.25 times the anchor's distance, targets the level rule, 1R, 1.5R, 2R and 3R, ten random entries from the
moment to the window's end with the trade's risk and target R. The level rule takes the levels of the map built at the
moment by `cases.js` `levelMap` (alive at the moment, a target kind, no EMA), the nearest one 1R or more in the push's way,
else 1.5R.

The trade is read on every event, and inside each bucket of part 1 that counts, if any. The target question of the
prompt ("the level the push reached in 6 of 10 cases") is answered by a count on the continuation days: how often the
first close's path reached the level rule's target, 1R, 1.5R, 2R and 3R before its stop, by London's close.

**The gate** is the reversal's (`rules.md` 2026-11-08 01:50, step 4): 100 trades or more, the Wilson low above the
break even, the day interval of R a trade above 0 and above the random entry, all four years above 0, t of 3 or more,
and the search's best difference against the random entry above the shuffled 95th percentile over the grid. 4 moments by
entry (2 moments, 2 entries) times 2 windows times 3 stops times 5 targets: 60 variants, all counted.

### The decision rule at the touch

If a share of part 1 counts and is read at the touch, the rule is: that bucket says continuation, the rest says
reversal. It is scored on the events with a kind, by year: how often it is right, against always naming the more common
kind. If no share counts, no rule is made and that is written with the base rates.

What fails: no share counting, or no variant passing the gate. Either is written with its numbers. The continuation trade
goes to step 7 only if a variant passes the gate.

Commands: `node cockpit/research/ideas/idea-01/continuation.js learning` (part 1, the kinds, the moments, writes
`cont-paths.jsonl` and `continuation-shares.json`), `python cockpit/research/ideas/idea-01/strict.py learning --paths
cont-paths.jsonl --out cont`, `node cockpit/research/ideas/idea-01/cont-report.js` (part 2 and the rule). The story goes in
`docs/ideas/idea-01/continuation.md`.

### The grilling questions

1. Counted: what the days that do not reverse share at the touch, and whether a trade the push's way beats a random entry.
2. Fails: no share clear of 0 in every year and above the shuffle, no variant through the gate.
3. Nothing there: the shuffled count over every bucket, the random entry beside every trade.
4. Known at the moment: parts 1 to 4 at the touch, the break at its close, the map at the trade's moment.
5. Cheapest change: the bucket edges and the 30 minutes. They are fixed here and not moved.

## 2026-11-08 02:31, step 6: a bucket of one event decided the shuffled count

The first run of `continuation.js` (02:30) printed a largest difference of 51.1 points, equal to the shuffled 95th
percentile. The largest was the bucket "none" of the RSI divergence, with 1 event on a day with no other event. A
shuffle within the day cannot move the kind of a lone event, so that bucket is the largest in the real count and in
every shuffle, and the shuffled count read nothing. My rules of 02:22 set no floor on a bucket's size. That is the flaw.

The correction, before the next count: a bucket with fewer than 30 events is still written in the table but left out of
the shuffled count, in the real largest and in every shuffle, and it cannot count. 30 is the floor of step 4's shuffled
count. Nothing else changes: the same kinds, buckets, intervals and rule for a share that counts. The run of 02:30 is
kept as `continuation-shares-before-floor.json` and its numbers are not read again.

Already seen in that run, and written here so it is not taken for a finding later: the touch minutes into London lead
the list (a touch after 120 minutes is a continuation day 76.2 percent of the time). A touch in London's last hour
leaves less time for a 5m change of character to close before London ends, so part of that share comes from how the
kind of day is defined, not from the market. The report says so beside the bucket.

## 2026-11-08 02:42, step 7: the sealed year, read once

Written before the sealed year's cases, paths or trades exist. The prompt's step 7 is quoted in `docs/ideas/idea-01/prompt.md`.

### What is played

- **The chosen reversal trade**, unchanged from step 4: the 5m path, entry at the line, stop at the sweep extreme, the
  nearest live map level of 1R or more (else 1.5R), any moment, London to its close (key `line|W0|1.0|level`). Step 5
  chose no refinement, so this is the trader's trade as written.
- **The 15m record beside it**, as in step 5: the 15m path, entry at the close, stop 1, the level rule, W0
  (`close|W0|1.0|level`). It replaces nothing. "Both records" of the prompt are these two paths.
- **No continuation trade.** None passed step 6's gate.

Each with its random entry (ten minutes from the trade's own moment, as `rules.md` 01:57), on the fill's risk, and the
5m trade also on the order's risk (`rules.md` 02:12).

### The pipeline, every script on the sealed set for the first time

`node cockpit/research/ideas/idea-01/cases.js sealed`, `node cockpit/research/ideas/idea-01/paths.js sealed`,
`python cockpit/research/ideas/idea-01/strict.py sealed`, the same code as the learning years. These print counts of
cases and paths, never a result. Then `node cockpit/research/ideas/idea-01/sealed-report.js` reads the trades once: it
refuses to run when `<data home>/idea-01/sealed/READ` exists and writes that file before it prints. Its numbers are
final. A bug found after the read is written as a mistake and fixed for the report, with the read numbers kept beside.

### What is reported

For each record: trades, days, win rate, Wilson low, break even, R a trade with its day interval and t, the random entry
and the difference with its day interval, by quarter and by coin group, and the 5m trade on the account
(`engine/prop-math.js simulate`, the rules of step 4, 2,000 runs).

### What holds

The trade holds on the sealed year when all three are true: the Wilson low of its win rate above its break even, the day
interval of its R a trade above 0, and the day interval of its difference against the random entry above 0. Anything less
is "did not hold", said with its numbers. The 15m record is read the same way and decides nothing alone.

### The trader's examples

The 27 locked examples (2026-10-17 to 2026-11-07, inside the sealed year) are listed beside the sealed 5m trades, each
**found** (a sealed trade on the same coin and Berlin day, the same side, its line within 0.15R of the trader's entry and
its fill inside London), **found differently** (an event on that coin and day, but no 5m trade, another side, or a line
more than 0.15R off), or **not found** (no event). A check of the event, never a result.

### The grilling questions

1. Counted: the trader's trade on a year nothing was tuned on.
2. Fails: any of the three conditions above.
3. Nothing there: the random entry and the day intervals.
4. Known at the moment: the same code and cut tests as the learning years.
5. Cheapest change: none. Nothing is changed after the read.

## 2026-11-08 08:30, phase 2 round 0 and round 1: whole prices, then the first wide search

Written before any number of phase 2. The trader's words are in `docs/ideas/idea-01/prompt.md` section 7.

### Round 0: the rounding bug

`cases.js` rounded the map's prices, the entry and the stop to 4 decimals. On every coin under 1 and on LINK the 5m stop
sat off the real sweep extreme (1,225 of 3,191 5m path records of the search years, 364 of 894 in the read year) and the
levels off their real price (ALGO 5 November 2026: the P4HL at 0.09881 written 0.0988). Fixed: prices are kept to 10
significant digits (`px`), with `cockpit/tests/idea01-cases.test.js`, which fails on the old code. The cases and paths of
the search years and of the read year are built again. The rounded files of phase 1 are kept apart in
`%LOCALAPPDATA%/nexus-trading-indicator/idea-01/phase1-rounded/`. Phase 1's numbers stand as written, with this flaw named.

### Round 1: the grid

`node cockpit/research/ideas/idea-01/search.js learning r1`, then `node cockpit/research/ideas/idea-01/score.js learning
r1`. Every event of the search years, the reversal side (short on a high touch, long on a low touch).

**Entries (8):** the 5m line as a limit (as phase 1), the same cancelled when a 5m change of character against the trade
closes before the fill (the DOGE case), the same cancelled after 30 minutes unfilled, the 5m close as a market, the 15m
close as a market, the 15m line as a limit, the same cancelled on a 5m change against, and the 5m line armed only once
the 15m change of character has closed too (both timeframes agree). Every order is armed inside London and fills inside
London.

**Stops (7):** at the sweep extreme, at half its distance, the extreme and 10 percent more, the extreme and 25 percent
more, beyond the next level past the extreme (the map's live levels: day, 4H, week, Asia, swings, liquidity, zone edges)
when it is within 3 times the extreme's distance (else no trade), the same falling back to the extreme, and beyond the
next day, 4H, week or Asia level within 4 times. "Beyond a level" is 5 percent of its distance from the entry past it.

**Targets (5):** 1R, 1.2R, 1.5R, 2R, and the nearest live level between 1R and 2R in front, else 1.5R.

**Filters (31):** every event, and 30 conditions known at the trade's moment: the other coins at the same side (at most
3, at most 1, none), the touch in London's first 2 hours or first hour, the daily, 4H, 1H and 15m swings with the trade
and their combinations, the touch volume against the hour before (2 times or more, 4 times or more), the 5m and 15m RSI
stretched on the push's side, an RSI divergence against the push, the path to the touch, the first 5m close after the
touch back inside or beyond, Asia's range, the trigger within 30 or 60 minutes of the touch, BTC's 1H swing with the
trade, a sweep under 0.3 Asia ranges, the 15m turned at the 5m trigger, a risk of 0.2 percent of the price or more, and
the coin groups. The list is `score.js` `FILTERS.r1`.

**Measured per slice (entry, stop, target, filter), 30 trades or more:** trades, trades a year, win rate and its Wilson
low, break even, R a trade on the order's risk (a stop -1R, a target its R), a random entry beside it (three random
minutes from the trade's own moment to London's close, a market with the same stop distance and target R), the years
above 0R, and for the slices above 0R with 100 trades or more, the share of prop accounts passed (`engine/prop-math.js`,
+10 percent before -6 percent static, 1 percent risk, 1 percent day stop, 500 runs, bootstrap order).

**The reading of the losers** of the base trade (your 5m line, the stop at the extreme, 1.5R, every event): the losers
whose target traded after the stop within 24 hours, those that reached 1R first, those that never went 0.5R the trade's
way, those filled 30 minutes or more after the trigger.

**What the round decides:** nothing alone. It ranks. The next round is written from it: the fixes that lifted the share
of accounts passed and the win rate beside the random entry, combined two and three at a time. The racer is the
exploration player (`search.js`): a stop at its price, no slippage. The finalists are played again on `play_strict`.
Every slice counts as a try in the register.

## 2026-11-08 08:35, phase 2 round 2: the helpful conditions combined

Written after reading round 1 (`round-1.md`) and before round 2 runs.

**What round 1 said.** 8,640 slices. The top 10 by accounts passed are all the 15m entry (the close, or the line with a
cancel). Their win rates at 1R and 1.2R run 53 to 57 percent with 30 to 140 trades a year. In many of them the random
entry on the same days earns almost as much, so the days chosen carry the result more than the moment. The few that beat
the random entry by 0.1R or more: the 15m trigger within 60 minutes of the touch, no other coin at the same side, with the
stop at half the sweep's distance. The losers of your 5m trade (the line, the extreme, 1.5R): 1,483, of which 966 saw the
target trade after the stop (the stop in the way), 1,081 never went 0.5R the trade's way, 156 reached 1R first, 208 filled
30 minutes or more after the trigger.

**Round 2.** The same plays (round 1's grid, no new play), read under 12 conditions alone, in pairs and in threes, never
two of one kind together (two coin counts, two trigger times, two bias rules): the trigger within 60 or 30 minutes, no
other coin, at most 1, at most 3, the first 5m close beyond the level, daily, 4H and 1H with the trade, not all against,
the 15m swing with the trade, the touch in the first 2 hours, an RSI divergence against the push, the touch volume 2
times or more. `node cockpit/research/ideas/idea-01/score.js learning r2`. Every slice counts as a try.

**What round 2 decides:** the finalists for the judge are chosen after round 3 (the reading of the leaders' own losers).
A slice is a candidate when it has 100 trades or more (about 26 a year), is above 0R in all four years, beats the random
entry, and passes the most accounts.

## 2026-11-08 08:40, phase 2 round 3: the leading family tuned (first headed 08:45, a guessed time)

Written after reading round 2 and before round 3 runs.

**What round 2 said.** 61,759 slices. The leaders are one family: the 15m change of character against the sweep within
60 minutes of the touch, on a coin with at most 1 other coin at the same Asia side by the touch, a market at the 15m
close, the stop at half the sweep's distance. At 1R: 215 trades, 56 a year, 59.1 percent, +0.181R, the random entry
-0.008R, every year 55 percent or more. The win rate rises step by step as the trigger comes sooner (90, 60, 45, 30
minutes) and as fewer coins share the side (any, 3, 2, 1, 0): a slope, not one lucky cell. Inside the family the limit
back at the 15m line, the 5m line armed at the 15m close and the 5m close all lose (47.6, 40.2 and 41.7 percent at 1R):
the trades that come back to the line are the weak ones. Stops beyond the next level do no better than the extreme.

**Round 3.** New plays (`search.js learning r3`): the 15m close as a market, the stop at 30, 40, 50, 60, 75 and 100
percent of the sweep's distance from the entry, the target at 1R, 1.1R, 1.2R, 1.3R and 1.5R. Read (`score.js learning
r3`) under: the family's edges one step each way (the trigger within 45, 60 or 75 minutes, at most 0, 1 or 2 other coins),
and each other condition of rounds 1 and 2 added on top of the family (60 minutes, at most 1) one at a time.

**What round 3 decides:** the finalists for the judge, at most four, written in a dated section before the unseen years
are built: the family's base, and at most three refinements that lift the win rate or the accounts passed on the search
years in at least 3 of 4 years without cutting the trades under 30 a year.

## 2026-11-08 08:42, phase 2: the reversal finalists and the judge

Written after reading round 3 and before the unseen years are built or read.

**What round 3 said.** 1,110 slices. Inside the family the result is flat across the stop at 40 to 75 percent of the
sweep's distance and the target at 1R to 1.3R: 58 to 64 percent won with no other coin at the same side, every year above
0R. At the stop 50 percent and 1.2R, added to the family (the 15m within 60 minutes, at most 1 other coin, 54.9 percent,
215 trades): no other coin lifts every year (60.1 percent, 148 trades), the 15m swing at the touch with the trade lifts
every year (59.1 percent, 93 trades, under 30 a year), the touch in London's first hour lifts 3 of 4 (56.8 percent, 139
trades). The touch volume 2 times or more (49.6) and the 15m RSI stretched on the push's side (42.7) make it worse.

**The finalists (four, fixed here).** Each: the 15m change of character against the sweep closed inside London, a
market at its close (the next minute's open), the stop at 50 percent of the distance from the entry to the sweep's
extreme (the extreme from the touch to the 15m close), the target 1.2R, the stop and target read on the 1m candles.

| | The event's condition beside the trade |
|---|---|
| F1, the family | the 15m within 60 minutes of the touch, at most 1 other coin at the same Asia side by the touch |
| F2, alone | the 15m within 60 minutes, no other coin at the same side |
| F3, the family early | F1 and the touch in London's first hour |
| F4, the family faster | the 15m within 45 minutes, at most 1 other coin |

**The judge.** `judge.py` plays the four on `play_strict` (lib/candles.py, the strict player of the Cockpit, with the
coin's tick and the exchange's holes), the R on the fill's risk, beside a random entry (five random minutes from the 15m
close to London's close, a market with the same stop distance and 1.2R), on three sets: the search years (the confirm of
the racer), the year read in step 7 (no longer unseen, reported beside), and **the unseen years 2019-01-01 to
2021-12-31**, built now with the same code (`events.js`, `cases.js`, `paths.js` on the new set `unseen`) and read once by
`judge.py`. The account (`engine/prop-math.js`, the rules of step 4) on each set.

**A finalist holds on the unseen years** when its win rate is above the 1.2R break even (45.5 percent) with its R a
trade above 0 and above the random entry, in at least 2 of the 3 years, on 30 trades or more. Each finalist is reported
with its numbers whether it holds or not. Phase 2 then turns to continuation and to the 5m questions the trader asked
(the stop in the way of 966 losers of the 5m trade).

## 2026-11-08 09:02, phase 2 round 4: every year as its own judge

Written after the unseen years were read once (`judge.md`) and before round 4 runs.

**What the judge said.** None of the four finalists held on 2019 to 2021: F1 47.0 percent at 1.2R on 100 trades,
-0.127R a trade, 0 accounts passed and 1 failed in real order. F2 45.7 percent, F3 39.1, F4 41.1. On the year read in
step 7 none held either (F1 48.2 percent on 56 trades). On the search years they won 54.7 to 60.3 percent. The 66,000
slices of rounds 1 to 3 picked what fit 2022 to 2025. The slope by trigger time and coin count did not carry over.

**What changes.** A rule chosen on four years and judged on three is too easy to fit. From round 4 the search reads
every year from 2019 to 2026 (the old unseen years, the search years and the read year, 11 to 15 coins) and keeps only
what holds **year by year**:

- The years: 2019, 2020, 2021, 2022, 2023, 2024, 2025 and 2026 (to 7 November). A slice counts only when its win rate
  is above its break even in at least 7 of the 8 years, it beats the random entry over all years, and it keeps 30 trades
  a year or more over the 15 coins.
- The final judge is a set no round has read: **BTC and LTC from 2013, ETH from 2015, XRP from 2017, ADA from late
  2018, to 2018-12-31** (the set `old`), read once by the round's finalists, at most four, fixed in a dated section
  before it is built.
- Every slice is counted. With 8 years each slice must win 7 times, which chance alone rarely does on 30 trades a year.

**Round 4 plays.** `search.js <set> r1` and `search.js <set> r3` on the sets `unseen` and `sealed` (the search years
have them), then `score.js all r4`: rounds 1 and 3's entries, stops and targets under round 1's single filters and the
family's edges, the years counted as above. The losers of the leaders are then read by how they lost (the stop, the
target, the entry, the wrong day), as the trader asked on 2026-11-08: a loser share is a share of something wrong.

## 2026-11-08 09:10, phase 2 round 4 read: four finalists for the strict player and the old years

Written after `round-4.md` and before the strict confirm or the set `old` is built.

**What round 4 said.** 11,969 slices of 100 trades or more over 2019 to 2026, 154 win above their break even in 7 of
8 years with 30 trades a year and beat the random entry. The leaders are all the 15m close as a market with the 15m
change of character within 60 minutes of the touch, and the coin filters matter less than in round 3: without any coin
filter, the stop at half the sweep's distance and 2R wins 41.9 percent against a 33.3 break even in all 8 years, 582
trades, 74 a year, +0.258R a trade against +0.107R for the random entry, 18 accounts passed and 3 failed in real order
on the racer. The racer takes a stop at -1R. On the unseen years the strict player showed gapped stops cost more, so the
strict player decides.

**The finalists (fixed here).** The 15m change of character against the sweep closed inside London within 60 minutes of
the touch, a market at its close:

| | Stop, share of the distance to the sweep's extreme | Target | Coins at the same side |
|---|---|---|---|
| G1 | 50 percent | 2R | any |
| G2 | 60 percent | 1.5R | any |
| G3 | 50 percent | 1.2R | at most 2 others |
| G4 | 50 percent | 2R | at most 1 other |

**The strict confirm.** `judge.py` with these four on 2019 to 2026 (the sets `unseen`, `learning`, `sealed`), year by
year, with the accounts in real order. A finalist goes to the old years only when on the strict player its win rate
beats its break even in at least 7 of 8 years and its R a trade is above 0 and above the random entry over all years.

**The old years (the final judge).** The set `old`: 2013-10-01 to 2018-12-31, the coins with 1m candles then (BTC and LTC
from 2013, ETH from 2015, XRP from 2017, ADA from late 2018), built with the same code and read once by `judge.py`. A
finalist holds when it beats its break even with R above 0 and above the random entry over the set, on 100 trades or
more, and in most of its years.

## 2026-11-08 09:13, phase 2 round 5: G1's losers, the stop to the entry and the trades to skip

Written after reading G1's 338 losers (racer, 2019 to 2026, `findings.md` phase 2) and before round 5 runs.

**The questions the losers ask.** 71 went 1R or more the trade's way and came back to the stop: would the stop moved to
the entry once the trade is up turn them into scratches without costing winners? 193 never went 0.5R the trade's way:
they lean to a 15m RSI stretched on the push's side (44 percent of them, 35 of the winners) and a touch volume 2 times
the hour before or more (60 against 55): would skipping those days cut more losers than winners? 195 were stopped before
the target traded, and a wider stop costs more winners than it saves (round 1 and the reading): the stop stays at 50 or
60 percent.

**Round 5 plays** (`search.js <set> r5` on unseen, learning and sealed): the 15m close as a market, the stop at 50 or 60
percent of the sweep's distance, the target 1.5R, 2R or 2.5R, and the stop managed three ways: left where it is, moved
to the entry once the trade has gone +1R, moved to the entry once it has gone +0.8R. The move takes effect from the
minute after the one that reached the level. A trade that comes back to the entry is a scratch, 0R.

**Round 5 read** (`yearly.js r5`): the trigger within 60 minutes (G1's event), and on top of it one or two of: the 15m
RSI at the touch under 60 on the push's side, the touch volume under 2 times the hour before, at most 1 other coin, the
15m within 30 minutes. With scratches a year is judged by its R a trade above 0 (not by the win rate), 7 of 8 years, 30
trades a year, above the random entry. The win rate and the scratches are written beside.

**Then** the best of round 5 is played on the strict player with the stop move (two legs: the trade to the move level,
then from the move with the stop at the entry), before anything is called better than G1.

## 2026-11-08 09:20, phase 2 round 6: continuation on the search engine

Written before round 6 runs. Phase 1's step 6 found no continuation trade on 2022 to 2025 (0 of 120 variants, the first
5m close beyond the level -0.001R a trade). Round 6 asks again with the engine of phase 2, every year 2019 to 2026 a judge.

**The moments** (`continuation.js <set>` on unseen, learning and sealed, writing `cont-paths.jsonl` with the map built at
each moment, now with whole prices): the first 5m close beyond the Asia level, and the first 5m break with the push. The
trade goes the push's way.

**Round 6 plays** (`search.js <set> c1`): a market at the first close, a market at the break close, and a limit back at
the Asia level after the first close. The stop at 50, 75, 100 and 125 percent of the distance to the far side of the
level (the lowest low since the touch on a high touch, the highest high on a low touch). The target 1R, 1.2R, 1.5R, 2R,
or the nearest level between 1R and 2R in front, else 1.5R.

**Round 6 read** (`yearly.js c1 --plays c1`, the filters `score.js` `FILTERS.c1`): every event, the crowd (4 or more other
coins at the same side) and its opposite, a fake move first, London opened in the third of the box far from the level,
the touch volume 1 to 2 times or 4 times or more, the daily, 4H and 1H with the push, the 15m swing with the push, the
moment within 15 or 30 minutes, the touch in the first hour or after 120 minutes, and the crowd with each of the four
leans of step 6. A slice counts when its R a trade is above 0 in 7 of 8 years, it keeps 30 trades a year and beats the
random entry. Then the best go to the strict player as the reversal did.

## 2026-11-08 09:35, phase 2: the racer took every stop at -1R

Found when round 6's continuation leader (+0.275R on the racer, every event) was set beside phase 1's strict numbers for
the same trade: the win rates agree (40.4 percent at 2R on the racer, 40.9 on play_strict) but the R does not (+0.211R
against -0.014R). `play_strict` fills a stop at the minute's open when that minute opens beyond it, and on small risks
(a 5m close near the far side of the level, half the sweep's distance) the minutes often jump past the stop, so the
losers average about -1.5R. The racer took every stop at exactly -1R. It favoured tight stops: G1's half stop and the
continuation leaders. The strict judge of G1 caught part of it (racer +0.258R, strict +0.173R).

**The fix.** `search.js` takes a stop as `play_strict` does: at the stop, or at the minute's open when it opens beyond.
A scratch after the stop move the same. A gapped limit fill beyond the stop loses at its fill. The random entries the
same. The real R is the play's 8th value and `score.js` and `yearly.js` read it. `cockpit/tests/idea01-search.test.js`
fails on the old racer.

**The rerun.** Every round's plays again on the three sets (r1, r3, r5, c1), then `yearly.js r4`, `r5` and `c1` again.
Each round's earlier report is kept as `round-<n>-racer-at-1R.md` and not read again. The finalists already judged on
play_strict (G, H) stand as judged. A leader of the rerun goes to play_strict before it is reported as a result.

## 2026-11-08 09:40, phase 2 round 6 read again: the continuation finalists

Written after the rerun on the fixed racer (`round-6.md`) and before play_strict reads them.

**What the rerun said.** Reversal: the leaders are unchanged and the racer now agrees with play_strict (G1 +0.184R on
the racer, +0.173R strict). Continuation: 6 of 980 slices hold in 7 of 8 years with 30 trades a year and beat the random
entry. The strongest family: a fake move first (London first moved the other way, then pushed through the Asia level), a
market at the first 5m close beyond the level, the stop at 125 percent of the distance to the far side of the level, 2R:
694 trades, 88 a year, 43.8 percent against a 33.3 break even, +0.171R, the random entry -0.048R. A fake move first was
one of the four leans of phase 1's step 6.

**The continuation finalists**, each: a fake move first, a market at the first 5m close beyond the Asia level inside
London, the trade the push's way, the stop at 125 percent of the distance from the entry to the far side of the level:

| | Target |
|---|---|
| C1 | 2R |
| C2 | 1.5R |

**The strict check.** `judge.py <set> C` on 2019 to 2026 (unseen, learning, sealed), year by year, with the random
entry and the accounts in real order. A finalist holds when on play_strict it beats its break even in 7 of 8 years with
its R above 0 and above the random entry. The old years were read once by the G finalists and are not read again.

## 2026-11-08 10:15, phase 3 step 1: the scoreboard, the locked trades check and the baseline

Written before any number of phase 3. The trader's words are in `docs/ideas/idea-01/prompt.md` section 8.

**The trades.** Every setup is played on `play_strict` by `play3.py` (one runner for every setup of phase 3) on the sets
unseen, learning and sealed (2019-01-01 to 2026-11-07), writing one row per trade: the alert (the touch, when the setup
starts forming), the order, the fill, the exit, the entry, stop and target prices, the R on the fill's risk, the exit.

**The scoreboard** (`scoreboard.js`), the same every round, on 2019 to 2026 and year by year:

| Measure | How |
|---|---|
| Win rate | targets over targets and stops |
| Trades a year | trades over 7.85 years |
| R a trade | the mean R on play_strict |
| Accounts at 1 percent and at 0.5 percent risk | in real order, the day stop at 1 percent, +10 percent passes, -6 percent fails, the next account starts with the next trade |
| Longest losing streak | stops in a row in time order |
| Fast trades | the share closed within 5 and within 15 minutes of the fill |
| Time | the median minutes from the alert to the fill and from the fill to the exit |
| Years won | the years whose R a trade is above 0 |
| Locked trades found | of the trader's 23 locked winners (the Reviews page, `cockpit/data/lab/trades.json`, read only), the ones the setup trades on the same coin, Berlin day and side, filled within 30 minutes of the trader's entry, with the entry, stop and target offsets in the trader's R written beside |

**The baseline.** Three setups through the scoreboard, unchanged: the trader's 5m trade of phase 1 (a limit at the 5m
change of character's line, the stop at the sweep extreme, the nearest live level of 1R or more, else 1.5R), G1 and C1
of phase 2. Every later round is set beside this table.

**The stop buffer, measured before it is used.** On the search years 2022 to 2025 only, for every 5m trigger: how far
the price went beyond the sweep extreme before reaching 1R the trade's way, in units of the 15m average range (ATR 14 on
15m candles closed before the trigger). The buffer of round 1 is written from this reading in its own dated section.

**Progress.** A round is progress only when it moves the accounts (more passed, or fewer failed at the same passes) or
the win rate at the same trades a year, without losing a locked trade and without more fast trades. Two rounds without
progress: the next concept.

## 2026-11-08 10:23, phase 3 round 1: the trader's 5m reversal with a stop that has room

Written after the baseline (`scoreboard.md`) and the stop buffer reading, before round 1 runs.

**What the baseline and the reading said.** B0, the trader's 5m trade, finds 17 of the 23 locked winners but wins 33.7
percent, -0.086R a trade, 38 accounts passed and 51 failed, the longest losing streak 22. G1 finds 3, C1 none (and 23
percent of C1 closes within 5 minutes). On 2022 to 2025 (`pierce.js`): 2,239 of the 3,191 5m triggers filled at the
line, 1,259 then reached 1R, and 35 percent of those first went past the sweep extreme. A buffer of 0.5 of the 15m
average range (ATR 14) past the extreme keeps 76.7 percent of them, 1 ATR 84.4 percent, against 65.2 at the extreme.
The line sits a median 1.44 ATR from the extreme.

**Round 1 (concept 1 of section 8).** The trader's trigger: the first 5m change of character against the sweep, closed
inside London. The alert is the touch (the setup forming). The order: a limit at the line the change of character broke,
until London's close. Played on the racer of `search.js` (the gapped stop fix of 09:35), every variant counted:

| Part | Variants |
|---|---|
| The stop | at the extreme, 0.25, 0.5 and 1 ATR past it |
| The order | kept until London's close, or cancelled when a 5m change of character against it closes before the fill (the DOGE case) |
| The target | the story: the nearest live level in front at 1R or more of the stop's risk, up to 3R, no trade when there is none. Beside it a fixed 1.5R |

**The slop rule, for every variant:** no trade when the risk is under 1 ATR of the 15m (a stop inside a few candles'
noise).

**Read** (`yearly.js p1`) on 2019 to 2026, every year a judge, with the trades a year, the win rate, the accounts in real
order, the closed within 5 and 15 minutes. The best two are then played on play_strict by `play3.py` and put on the
scoreboard with the locked trades check. Progress is the accounts or the win rate moving against B0 and G1 without losing
locked winners below B0's 17 and without more fast trades than G1.


## 2026-11-08 10:29, phase 3 round 2: the 5m entry on the days the 15m turns

Written after round 1 (`round-p3-1.md`) and before round 2 runs. The last round of concept 1 before the guard.

**What round 1 said.** A stop 1 ATR past the extreme lifts the trader's 5m trade from 33.7 to 39.6 percent with the
story target, still -0.079R a trade, below the random entry, 21 accounts passed and 24 failed. The stop is not the main
cause. The days are: G1, the 15m turning within 60 minutes, is the only reversal that held every year.

**Round 2.** Only the events whose 15m change of character against the sweep closed within 60 minutes of the touch
(known when that 15m closes, so no order is armed before it):

| Part | Variants |
|---|---|
| The entry | the 5m line as a limit, armed at the 15m close (the trader's entry, confirmed by the 15m), or a market at the 15m close (G1's entry) |
| The stop | 0.5 or 1 ATR past the sweep extreme, no trade with a risk under 1 ATR |
| The target | the story (the nearest live level of 1R to 3R, else no trade), 1.5R, 2R |

Read by `yearly.js p2` on 2019 to 2026. The best two go to play_strict and the scoreboard. Progress against G1 (41.5
percent, 14 passed and 5 failed, 3 locked trades) and B0 (17 locked trades).

## 2026-11-08 10:33, phase 3 round 3: continuation with a stop that has room (concept 4)

Written after round 2 and the clash count, before round 3 runs.

**What round 2 said.** On the days the 15m turns within 60 minutes, the trader's 5m line armed at the 15m close still
loses (37.8 percent, -0.110R with the story target), and a market at the 15m close with an ATR stop stays below G1 (best
+0.147R, 5 accounts passed and 1 failed, against G1's +0.173R and 14 and 5). Concept 1 made no progress in two rounds:
the guard moves on. Concept 2 (the 15m beside the 5m) was read in the same round. **Concept 3, the clash rule:** G1 and
C1 trade the same coin on the same day 23 times in 2019 to 2026, and the C1 trade was closed before G1 filled every
time. There is nothing for the rule to change. It is not built.

**Round 3, concept 4.** C1's event (a fake move first, the first 5m close beyond the Asia level) with a stop beyond the
structure: the far side of the level (the lowest low since the touch on a long, the highest high on a short) plus 0.5 or
1 ATR of the 15m, no trade with a risk under 1 ATR (the slop rule). The entries: a market at the first close (as C1), or
a limit back at the Asia level, placed at the first close (a forming trade: the order waits for the return). The target:
the story (the nearest live level of 1R to 3R, else no trade), 1.5R, 2R. Read by `yearly.js p3` with the filters every
event and a fake move first. Progress: C1's accounts or win rate held or better with far fewer trades closed within 5
and 15 minutes (C1: 23.3 and 43.7 percent).


## 2026-11-08 10:41, phase 3 round 4: the losers of G1 and C4a, skips chosen walk-forward

Written after the loser reading (`losers3.js G1`, `losers3.js C4a`) and before round 4 runs.

**What the losers said.** C4a: 401 losers of 700. 51.6 percent saw the target trade after the stop, 49.1 percent never
went 0.5R the trade's way. The conditions most common among the losers against the winners: Asia's range over 1.25
times its median (28.2 against 19.7 percent), 4 or more other coins at the same side (25.2 against 17.4), a risk over 1
percent of the price (31.9 against 25.1). G1: 334 losers of 571, 59.3 percent with the target after the stop, 56.6
percent wrong from the start. Most common among the losers: the touch volume 2 times the hour before or more (62.3
against 55.3) and the 15m RSI 60 or more against the trade (39.8 against 35.4), and fewer with no other coin at the same
side (39.8 against 44.7). Waiting for the price to come back to the level (the forming limit of round 3) earned +0.033R:
the trades that come back are the weak ones again.

**Round 4, walk-forward** (`walkforward.js`). The candidate skips, fixed here: the 14 conditions of `losers3.js`, each
read as "skip the trade when the condition holds". For each test year from 2022 to 2026, a skip is chosen when, on the
years before the test year only, the share of losers with the condition is at least 5 points above the share of
winners, on 30 losers or more. The chosen skips are applied to the test year. The test years together are the result,
set beside the same years with no skip: the trades, the win rate, the R a trade, the accounts in real order at 1 and 0.5
percent. Progress: more accounts passed or fewer failed on the test years, without cutting the trades under 30 a year.


## 2026-11-08 11:11, phase 3 round 5: the first story to form decides

Written after reading the 11 undrawn days (`ledger.md`) and before round 5 runs.

**What the undrawn days said.** On 6 of the 10 days the trader's 5m reversal lost, the push through the level fired
first and won 1.5R before the 5m change of character came. So reversal and continuation are not two setups. They are one
question at each touch: which story forms first.

**The two moments after the touch, inside London:**

- **The push confirms** at the close of the first 5m break with the push (`cont-paths.jsonl` "break": the engine's
  internal break in the push's way after the touch). The first 5m close beyond the level is read beside it.
- **The reversal confirms** at the close of the first 5m change of character against the sweep (`paths.jsonl` "5m").

**The decision.** Whichever closes first decides the side, the other is not traded that day. Played on play_strict by
`play3.py` for every year, the trades merged per event by `decide.js` into a setup of its own:

| Setup | The push first | The 5m reversal first |
|---|---|---|
| D1 | a market at the break's close, the stop 1 ATR (15m) past the far side, 1.5R | the trader's 5m trade (B0: a limit at the line, the stop at the extreme, the nearest level) |
| D2 | the same, 2R | the same |
| D3 | a market at the first 5m close beyond the level (the moment beside the break), 1 ATR, 1.5R | the same |

**Read** on the scoreboard with both sets of locked trades (the trader's 23, Claude's 7), 2019 to 2026. Progress: a
higher win rate than B0 (33.7 percent) and C5 at more trades, or more accounts passed with fewer failed, without losing
locked trades against B0 (17 of 23) and without more fast trades.

## 2026-11-08 11:26, phase 3 round 6: a combination of facts per story, chosen walk-forward

Written after round 5 (`scoreboard.md` D1 to D3) and before round 6 runs.

**What round 5 said.** The first story to form decides the side, but on every touch it is a coin flip: D1 40.1 percent
at 1.5R, +0.005R, 781 trades a year. Split by story: the 5m reversal when it forms first 36.2 percent, +0.001R (B0 on
every day -0.086R). The push when it forms first 41.5 percent, +0.007R. No single skip passes the walk-forward on the
mixed trades. Two rounds without progress: the approach changes.

**Round 6 (`model.py`).** For each story of D1 (the push first, the 5m reversal first), a logistic regression on the
facts known at the order, weighs them together:

| Facts (relative to the trade's side) |
|---|
| The daily, 4H, 1H swing and the 1H internal, the 15m swing and internal at the touch: with +1, against -1 |
| BTC's daily, 4H and 1H swing: with +1, against -1 |
| The other coins' 5m changes of character of the day before the order, the same side and the opposite side |
| The coins at the same Asia side by the touch, the touch minutes into London, the minutes from the touch to the order |
| The path to the touch (straight, a retrace first, a fake move first), Asia's range and where London opened in the box |
| The touch volume against the hour before (log), the 5m and 15m RSI on the trade's side, a divergence against the push |
| The risk in percent of the price, the target in R |

**Walk-forward.** For each test year from 2022 to 2026: the model is fit only on the years before it (L2 weight 1, the
facts scaled on those years), and the probability cut is the one that gives the highest mean R on those years while
keeping at least 20 percent of their trades. The cut is applied to the test year. The test years together are the result,
beside the same years with every trade taken: trades a year, win rate, R a trade, the accounts in real order. The facts
with the largest weights of the last model are written in plain words.

**Progress:** a story whose kept test trades beat its own every-trade test numbers in win rate and R, in at least 4 of 5
test years, at 30 trades a year or more.


## 2026-11-08 11:44, phase 4 rounds 1 to 4: the facts never tested, read walk-forward on every path

Written before `context.js` runs. The trader's words are in `docs/ideas/idea-01/prompt.md` section 9, the method in the skill's
`references/context-and-funnel.md`.

**The paths read** (play3 trades on play_strict, 2019 to 2026, every event, no filter): the 5m reversal B0, the 15m
reversal R15 (a market at the 15m close, the stop at half the sweep, 2R, every 15m trigger in London, G1 without its 60
minute condition), the 5m continuation CB2 (a market at the first 5m break with the push, 1 ATR past the far side, 2R)
and CX2 (the first 5m close beyond the level, the same). A 15m continuation has no trigger yet and is not read.

**The facts** (`context.js`), measured on candles closed before the order, relative to the trade's side:

| Fact | Measure | Buckets |
|---|---|---|
| 1H RSI regime | the 1H RSI 14 over the last 30 closed 1H candles: held 40 or more (a bull range), held 60 or less (a bear range), else neither | with the trade, against it, neither |
| 4H RSI regime | the same on 4H | the same |
| 5m RSI and volume together | the 5m RSI on the push's side 70 or more AND the touch volume 2 times its time of day or more | yes, no |
| Touch volume against its time of day | the 5m candle of the touch, its volume over the mean of the same 5m slot of the 20 days before | under 1, 1 to 2, 2 to 4, 4 or more |
| Absorption at the touch | that volume 2 times its time of day or more AND the touch candle's range under 0.5 ATR (15m) | yes, no |
| The turning leg's volume against the sweep's | `turn_leg_vol_rel` of the case (reversal trades) | under 1, 1 or more |
| The regime | the efficiency of the last 20 daily closes (the net move over the sum of the moves): under 0.25 a range, 0.25 or more a trend | range, trend with the trade, trend against it |
| The draw on liquidity | the nearer of the last 1H and 4H swing high and low and the previous day's high and low, above or below the entry, in ATR | the draw with the trade, against it |
| The trigger's displacement | the trigger candle's close past the line, in ATR (15m) | under 0.25, 0.25 or more |
| The trigger candle's body | body over range | under 0.5, 0.5 or more |
| SMT | the case's BTC against ETH reading | its values |
| The EMAs | the 5m fast and slow EMA on the stop's side of the entry (with the trade) | both, else |
| A gap at the entry | the case's gap holding or near the entry | yes, no |

**Read** (`wf2.js`): for each path, every bucket is a candidate skip ("skip when the fact is in this bucket"), chosen for
a test year when on the years before it the losers hold the bucket at least 5 points more than the winners, on 30
losers or more. Test years 2022 to 2026, beside every trade of the same years. Progress: a path whose kept test trades
beat every trade in win rate and R in at least 4 of 5 test years at 30 trades a year or more. Round 5 (the AND
conditions) reads the facts together.

## 2026-11-08 11:47, phase 4: a fact that helps by being taken, read walk-forward

Written after the skip reading of rounds 1 to 4 (`wf2.js` on B0, CB2, CX2) and before the take reading runs.

**What the skip reading said.** No bucket passes the skip rule on any path (the losers never hold a bucket 5 points more
than the winners). Over all years some rare buckets win far more than the path: absorption at the touch (a touch candle
of 2 times its time of day's volume or more with a range under 0.5 ATR) 45.8 percent at 2R on CB2 (179 trades) and 46.9
on CX2 (194), against 34.6 and 36.4. A daily trend with the push 38.1 percent on CX2. The 5m EMAs with the trade 37.1
percent on B0 against 33.7. These were read on every year at once, so they are leads, not results.

**The take reading** (`wf2.js <setup> take`): for each test year from 2022, the bucket of each fact with the highest win
rate on the years before it, if that rate is at least 5 points above the path's on those years with 100 trades or more,
is the take condition. The test year's trades in any chosen bucket are kept. The test years together beside every trade.
Progress as before: kept beats every trade in win rate and R in at least 4 of 5 test years, at 30 trades a year or more.

## 2026-11-08 11:49, phase 4 round 5: the facts as AND conditions, walk-forward

Written after rounds 1 to 4 (the skip and take readings of `wf2.js` on B0, R15, CB2, CX2) and before round 5 runs.

**What rounds 1 to 4 said.** No single fact holds walk-forward on any path (the skips better in 0 of 5 test years, the
takes better in 1 or 2 of 5 on a handful of trades). Over every year at once: absorption at the touch lifts the
continuation (45.8 and 46.9 percent at 2R, 179 and 194 trades), and every reversal path is better when the daily trend
runs with the push (R15 40.7 percent against 37.0, B0 the opposite bucket the worst at 30.6). R15, the 15m reversal on
every trigger, is positive on the test years by itself: 38.3 percent at 2R, +0.090R, 32 accounts passed and 9 failed.

**Round 5 (`wf2.js <setup> pairs`).** The candidates are every pair of buckets of two different facts (both must hold),
the facts of `context.js` and of the cases (the daily, 4H, 1H and 15m swing with or against the trade, the coins at the
side, the path to the touch). For each test year from 2022: on the years before it, the pairs with 100 trades or more
whose win rate is at least 8 points above the path's, the best three by win rate. The test year keeps the trades in any
of the three. The test years together beside every trade. Every pair counts as a try (written in the register as the
number of pairs read). Progress as before: better in at least 4 of 5 test years at 30 trades a year or more.


## 2026-11-08 12:08, phase 5 discovery step 2: the 5m reversal at its trigger, observations only

Written before `why5m.js` runs. Phase 5 builds no setup (`docs/ideas/idea-01/prompt.md` section 10). Part A reads every loser of the
trader's 5m trade (B0) that fell on a reversal day of `discovery.md`, on the 1m candles, and gives it one cause: went 1R
or more first (the target further than where price turned), stopped by a little (half R or less past the stop, then the
target within 24 hours), stopped deep then the target, filled 20 minutes or more after the trigger, or the move against
in full. Part B reads every B0 trade's facts at the minute its 5m change of character closed (the time since the touch,
the 15m turned or not, the push before the trigger, the risk, the turning leg's volume, the close past the line, the 5m,
15m, 1H and 4H structure, EMAs, RSI and last break) and splits each bucket by the kind of day and the win rate. No rule
is chosen from it. `docs/ideas/idea-01/discovery-trigger.md`.

## 2026-11-08 12:15, phase 6 step 1: the geometry after the 5m change of character, observations only

Written before `geometry.js` runs (`docs/ideas/idea-01/prompt.md` section 11). For every 5m change of character against the sweep
inside London, 2019 to 2026: from its close, the first level price reaches the trade's way (the other Asia side, the
London open, the untaken previous 4H, day and week highs and lows, the 15m, 1H and 4H swing points at the trigger) and
when, and the deepest point beyond the sweep extreme before that level, in 15m ATR, split by the kind of day. The stop
and target categories of step 2 are written from it in their own section before they are played.

## 2026-11-08 12:19, phase 6 step 2: the categories of the 5m reversal

Written after the geometry (`geometry.md`) and before step 2 runs.

**What the geometry said.** After a 5m change of character on a reversal day, the deepest point beyond the sweep
extreme stays within 0.25 ATR of the 15m for 91.7 percent of the triggers (55.4 percent never go beyond). The first level
price reaches back is the London open on 49.1 percent of reversal days (a median 1.14 ATR from the line), a 15m swing
point on 12.7, the previous 4H high or low on 14.4.

**The trades (`play3.py`, play_strict):**

| Setup | Entry | Stop | Target |
|---|---|---|---|
| RVL | a limit at the 5m change of character's line until London's close (the trader's entry) | 0.25 ATR of the 15m past the sweep extreme | the nearest live level at 1R or more, else 1.5R |
| RVM | a market at the 5m change of character's close | the same | the same |

No trade when the risk is under 1 ATR (the slop rule).

**The categories, fixed here** (`categories.js`), each a fact known at the trigger's close, from `discovery-trigger.md`:

| Category | The fact |
|---|---|
| K1 a quick trigger | the 5m change of character within 30 minutes of the touch |
| K2 a shallow sweep | the push beyond the level under 0.5 ATR before the trigger |
| K3 the 5m turned | the 5m swing with the trade at the trigger |
| K4 the 5m EMAs turned | the 5m EMAs with the trade |
| K5 the 15m not stretched | the 15m RSI on the trade's side 50 to 60 |
| K6 the 15m turned | a 15m change of character against the sweep before the trigger |
| K7 the 1H broke the trade's way | the 1H last break a change of character with the trade |
| K8 a retrace first, the daily with the trade | phase 4's B0RD |

**Walk-forward.** For each test year from 2022: a category is kept when on the years before it its win rate is at least
5 points above the setup's with 50 trades or more. The test year takes the trades in any kept category, one trade per
coin and day. The book of the test years beside every trade of the setup, on the scoreboard measures. Each category's
test-year trades are reported too, so the categories that hold can join the book of step 4.

## 2026-11-08 12:30, phase 6 step 2b: the reversal's categories with nearer targets

Written after step 2 (`categories.js RVL`, `RVM`) and before step 2b runs.

**What step 2 said.** The market at the 5m change of character's close with the stop 0.25 ATR past the extreme (RVM)
finds 18 of the trader's 23 locked winners, 40.6 percent, -0.024R, 638 trades a year. The limit at the line (RVL) does
worse (35.3 percent, -0.147R). Walk-forward, only K8 (a retrace first, the daily with the trade) is kept, in all five test
years: on RVM 50.6 percent, +0.201R, 6 accounts passed and 1 failed, no trade closed within 5 minutes. The categories that
sort the days best at the trigger (K3 the 5m swing turned, K4 the 5m EMAs, K5 the 15m RSI 50 to 60) win only 36 to 40
percent: the first level back on a reversal day sits a median 0.7R from the line, so a target of 1R or more past the
nearest level asks for more than those days give.

**Step 2b.** RVM with a fixed target of 1R (RVM10) and 1.2R (RVM12), the same entry and stop, then `categories.js` on
each: the same K1 to K8, the same walk-forward rule. The trader's floor stays: no target under 1R.

## 2026-11-08 12:33, phase 6 step 3: the categories of the continuation

Written before step 3 runs. The continuation trades: CX2 and CX15 (a market at the first 5m close beyond the Asia level,
the stop 1 ATR of the 15m past the far side, 2R or 1.5R, every event). The categories, fixed here, each a fact known by
the first close (`discovery.md`, phase 4's `context.js`), relative to the push:

| Category | The fact |
|---|---|
| K1 | a fake move first |
| K2 | absorption at the touch (the touch candle 2 times its time of day's volume or more, a range under 0.5 ATR) |
| K3 | the daily closes trending the push's way |
| K4 | at most 3 other coins at the same side and Asia's range at most 1.25 times its median (C5's skips) |
| K5 | the 1H RSI regime with the push |
| K6 | the 15m swing with the push at the touch |
| K7 | the draw on liquidity the push's way |
| K8 | a small Asia (under 0.75 times its median) |

The same walk-forward rule as step 2 (`categories.js CX2`, `CX15`): kept on the years before each test year when 5 points
above the setup with 50 trades or more. The book is written as `play3-<setup>K.jsonl` for the scoreboard.


## 2026-11-08 12:40, phase 6 step 4: the book of idea 1

Written after steps 2, 2b and 3 and before the book is read. Every category that held on its test years, one trade per
coin and day (the first to fill), on play_strict (`book.js`):

| Book | Categories |
|---|---|
| BOOKR, for R | G1 (the 15m reversal within 60 minutes, 2R), C5 (the continuation after a fake move, 2R, its skips), RVMK (the 5m reversal at the trigger's close, a retrace first with the daily with it, the level target), CX2 with absorption at the touch (2R) |
| BOOKW, for the win rate | G1, CX15K (the continuation's K1 and K2 at 1.5R), RVM10K (the 5m reversal K8 at 1R) |

Read on 2019 to 2026 and on the test years 2022 to 2026 with the scoreboard's measures. G1 and C5 were chosen on every
year (phase 2 and 3), so their years are not all unseen: the report says so beside the numbers.


## 2026-11-08 12:44, phase 6 step 5: the book's losers, G1 with the geometry's stop

Written after the book (`book.js`) and before step 5 runs.

**What the book's losers said** (`losers3.js BOOKR`): 683 losers of 1,276. 59.2 percent saw the target trade within 24
hours after the stop (the stop in the way), 54.2 percent never went 0.5R the trade's way. No condition at the touch tells
them from the winners by more than 5 points. The stop in the way weighs most on G1, whose stop sits at half the sweep's
distance, inside the zone the geometry says price still visits (`geometry.md`: 0.25 ATR past the extreme survives 91.7
percent of reversal days).

**Step 5.** G1's event (the 15m change of character within 60 minutes of the touch, a market at its close) with the
stop 0.25 ATR of the 15m past the sweep extreme, no trade with a risk under 1 ATR: G1A2 with 2R, G1A15 with 1.5R, G1AL
with the nearest live level of 1R or more, else 1.5R. Each against G1 on the test years 2022 to 2026 and every year. The
better one replaces G1 in the book only if it beats G1 in R and accounts on the test years.


## 2026-11-08 12:50, phase 6 step 6: the categories of the 15m reversal

Written before step 6 runs. The base: R15, every 15m change of character against the sweep inside London, a market at
its close, the stop at half the sweep's distance, 2R (G1 is R15 within 60 minutes). The categories, fixed here, each a
fact known at the 15m close:

| Category | The fact |
|---|---|
| K1 | the 15m within 60 minutes of the touch (G1) |
| K2 | the 15m within 30 minutes |
| K3 | the daily closes trending the push's way (phase 4: the reversal's best regime) |
| K4 | a retrace first and the daily swing with the trade |
| K5 | the 5m EMAs with the trade at the 15m close |
| K6 | a 5m change of character against the sweep closed before the 15m one |
| K7 | the push under 0.5 ATR before the 15m trigger |
| K8 | the 1H RSI regime against the trade (the push's regime) |

The same walk-forward rule (`categories.js R15`). The book of step 4 takes the R15 categories that hold in place of G1
only if they beat G1 on the test years in R and accounts.



## 2026-11-08 13:21, phase 7: what was never tested, on the book

Written before phase 7 runs (`docs/ideas/idea-01/prompt.md` section 12). The trader dropped items 1 (partial profits) and 4 (closing
at London's end): full trades only, each runs to its stop or target. The rest, on the book BOOKR, the test years 2022 to
2026, every choice made only on the years before each test year:

- **5, each coin** (`book2.js`): a coin is kept for a test year when the book's trades on it had an R a trade above 0 on
  20 trades or more on the years before.
- **6, the risk per category** (`book2.js`): 1 percent on the categories whose R a trade on the years before is above the
  book's, 0.5 percent on the others, against 1 percent on all, read by the accounts.
- **3, the first level as the target**: the 5m reversal category with the target on the nearest live level ahead at
  0.3R or more (it can be under 1R, shown beside the trader's 1R floor).
- **2, the pullback into the gap**: the 5m reversal category with a limit at the near edge of the gap the turning move
  leaves (the 5m FVG of the engine formed by the trigger candle or the two after it), until London's close.

Each is kept only when it lifts the accounts or the win rate at the same trades a year or more.


## 2026-11-08 13:24, phase 7: the reversal after a failed continuation (the flip)

The trader's ETH of 2026-11-07: the system read the 5m reversal (it won, +1.02R at the market, +1.39R at the line), but
the book dropped it twice: the continuation C5 filled first at 10:00 and the book keeps one trade per coin and day, and
the 5m reversal category needs a retrace first while that day was a fake move first. BTC the same day: the 5m reversal
won too, dropped because London went straight to the level.

Written before the run (`book3.js`), one fixed rule, no choice, read over 2019 to 2026 and on the test years:

- **F1, the flip.** When a continuation of the book (C5 or absorption) is stopped, the 5m reversal of that coin and day
  the other way is taken at the market at the close of its 5m change of character (RVM: stop 0.25 ATR past the sweep,
  the nearest level of 1R or more), when that close comes after the stop. One more trade at most on that day.
- **F2, one trade at a time.** The book as now, but a second trade of a coin and day is allowed once the first has
  closed (any category of the book, the first to fill after the close).
- **F3, every 5m reversal beside the book.** RVM on every day the book has no trade open on that coin, to show what
  the narrow category leaves out.

A rule is kept when the accounts (passed against failed at 1 percent) and the R a trade on the test years are not
worse than the book's (30 and 4, +0.287R).


## 2026-11-08 14:13, phase 8 round 1: the map, the grid and the screen

Written before the run (`search-plan.md`, `map.md`). The rows of the map this round covers are marked there.

**The years.** Every year 2019 to 2026 (the unseen, learning and sealed sets). The test years are 2022 to 2026, each chosen
only on the years from 2019 to the year before it. The sealed year was read in phases 3 to 7, so it is a test year like
the others, not a sealed one. The untouched check is the old years (October 2013 to 2018) on the coins with history,
read once at the end on the final categories only.

**The grid** (`search.js` rounds m1 and m2, the racer, every coin and day once):

- Reversal (m1): a market at the 5m change of character's close, a limit at its line until London's close, the same on
  the 15m. Stops: the sweep extreme, and past it by 0.1, 0.25, 0.5 or 1 15m ATR, half or three quarters of the sweep
  measured from the entry, beyond the nearest level past the extreme (within 3 times the extreme's distance).
- Continuation (m2): a market at the first 5m close beyond the Asia level, at the first 5m break with the push, the same
  on the 15m (new moments of `continuation.js`). Stops: past the far side by 0.25, 0.5 or 1 ATR, 0.75, 1 or 1.25 of the
  distance to the far side, beyond the nearest level behind the far side.
- Targets: 1, 1.2, 1.5, 2 and 2.5R, the nearest level from 1R to 2R (else 1.5R), the first level from 0.5R to 3R (no
  trade without one).
- No minimum risk in the grid. The slop rule is part of a cell: none, a risk of 0.5 ATR or more, a risk of 1 ATR or more.

**The facts** (`screen.js`): every field of `discover.jsonl` at the touch (the day before, Asia, London's path, the coins
at the same side, BTC's daily, 4H and 1H, SMT, the touch volume, and on 5m, 15m, 1h, 4h and 1d the swing, the internal
structure, the last break, the EMAs, RSI, divergence, inside a gap, the nearest gap, liquidity ahead and behind, inside an
S/R channel, the volume, the legs), the order block facts (`obfacts.js`), the coin, and at the trade: the minutes from the
touch, the sweep depth in ATR, the wait to the fill. Numbers are cut into three buckets at the terciles of 2019 to 2021
(before every test year). RSI is read on the trade's side.

**A cell** is an entry, a stop, a target and a slop rule, with no fact, one fact or two facts. Pairs are made only of facts
that alone lift the cell's win rate by 5 points or more on 50 trades or more on the years before.

**Chosen for test year Y** when on the years 2019 to Y-1 the cell has 40 trades or more, a win rate of 55 percent or more,
an R a trade of +0.10 or more and above the random entry's R in the same cell. A category is a chosen cell. Its trades of
year Y are its test trades.

**The luck check.** The same screen 20 times with the facts shuffled across the days of each year (the trades stay, their
facts are swapped). The number of cells chosen on shuffled facts is the luck level. A round is real only well over it.

**The bar.** A category: 55 percent or more at its target in 4 of the 5 test years. The idea: the kept categories, one
trade per coin and day (the first to fill), 150 trades a year or more on the test years, 8 accounts passed for every 1
failed at 1 percent risk. Every cell looked at is a try and is counted. The trader's locked trades are counted every round
(found: the same coin, day and side, filled within 30 minutes of the trader's entry, a winner).

## 2026-11-08 14:59, phase 8 round 1b: the honest book, nested walk-forward

Written after the screen of round 1 and before reading any book of it. The rule of 14:13 kept a category when it held 55
percent in 4 of the 5 test years. That rule looks at the test years to choose, so a book of those categories is not a
test of anything: its 57.4 percent and 45 accounts passed and 7 failed are chosen after the fact and are not reported as
a result.

The honest book, written now: for a book year Y (2024, 2025 and 2026), a category is taken when it was chosen for Y on the
years before Y (the 14:13 bar) and it was also chosen for at least two earlier test years and reached 55 percent in each
of them with 5 trades or more. Only its trades of year Y count. One trade per coin and day, the first to fill. The same
for the luck: the shuffled screens are not kept per choice, so the book is read against the share of chosen trades that
win in the year after, compared with the cell's own trades without facts.

Reported: the book year by year, its accounts in real order at 1 and 0.5 percent, the locked trades found.


## 2026-11-08 15:01, phase 8 round 2: chosen by R, year by year

Written before the run. Round 1 chose by win rate and its choices fell to break even in the year after. Round 2 keeps the
same grid, facts, pairs and years, and changes only how a cell is chosen and how its book is read.

**Chosen for test year Y** when on the years 2019 to Y-1: 60 trades or more, an R a trade of +0.15 or more, above the
random entry's R of the same cell, and an R a trade above 0 in every year before Y with 10 trades or more of the cell
except at most one. No win rate bar.

**The book of year Y** is every choice for Y, its trades of Y, one per coin and day, the first to fill. It is honest by
construction: nothing in it looked at year Y. Read for 2022 to 2026: trades a year, win rate, R a trade, accounts in real
order at 1 and 0.5 percent, the locked trades found. The luck check: 10 shuffles of the facts across the days of each year,
the number of choices and the book of each.

A round that does not beat its shuffles and break even changes the approach again.


## 2026-11-08 15:26, phase 8 round 3: the few strongest stories

Written before the run. Rounds 1 and 2 made no progress: the book of every choice is almost every trade, so it shows the
idea's base rate and hides any category. The approach changes: a book of the few strongest stories only.

The choices of round 2's bar (by R, year by year). A story is an entry with its facts. Its variant is the stop, target and
slop rule with the best R a trade on the years before. For test year Y, every story chosen for Y is scored by its R a trade
on the years before times n / (n + 200), n its trades then (a small count weighs less). The book of year Y: the 10 best
stories, their trades of Y, one per coin and day, the first to fill. Shown beside it: the best 5 and the best 20.

The same on each of 10 shuffles. Progress only when the book of 10 beats every shuffled book of 10 in R a trade and is at
+0.10R or more over 2022 to 2026. Else this is the third round without progress, and the trader decides the next step.


## 2026-11-08 15:48, phase 8 round 4: the facts at the trade, the coins together

The trader said go on with the rounds (2026-11-08 15:47). Written before the run. Rounds 1 to 3 read the facts at the
touch. Round 4 reads the facts at the trade's own moment, the map's rows X12, M3 and M4, on the same grid and years.

**The facts at the trigger** (`trigfacts.js`): for every moment of every path (the 5m and 15m change of character, the
first 5m and 15m close beyond, the first 5m and 15m break), the Cockpit's entry state at its close (`tools/entry-state.js`)
on 1m, 5m, 15m and 1h: the swing, the internal structure, the last break, the EMAs (each with or against the trade), RSI on
the trade's side, divergence, inside a gap, inside an S/R channel, liquidity taken, the last volume against its average, the
last leg. Numbers cut at the terciles of 2019 to 2021.

**The setup's context** (`context-*.jsonl` of phase 4): RSI on 1h and 4h, volume, absorption, the turn leg, the regime,
the draw, displacement, the body, SMT, the EMAs, a gap, for the 5m and 15m reversal and the 5m continuation entries.

**The coins together** (from the paths of the same day): BTC's same moment closed earlier the same morning on the same
side (yes, no, BTC has none), and the number of other coins whose same moment closed earlier on the same side (0, 1 to 3,
4 or more).

**The luck check, corrected.** In rounds 1 to 3 the trade's own facts (the minutes from the touch, the wait) stayed with
their trade in the shuffles, so the shuffles kept that information. From round 4 the trade's own facts are shuffled across
the trades of the same entry and year, the touch facts across the days of the year as before. Rounds 1 to 3 stand: their
choices with own facts were few and their books did not beat even this weaker check.

The bar and the books are round 2's and round 3's: chosen by R year by year, the book of every choice and the book of the 10
strongest stories, each against 10 shuffles. Progress: a book that beats every shuffled book of its kind in R a trade and is
at +0.10R or more over 2022 to 2026.

## 2026-11-08 15:57, phase 8 round 5: the pullback entries, the trader's fib

The trader (2026-11-08 15:55): "it might require you learn how to use RSI or learn how use volume or learn how to draw order
block cause it's not an indicator, or require you learn how to use my fibb tool". Written before the run. The map's rows
E9 to E12 and S7, never screened: the entry on the pullback after the moment, as the trader's own script for this event
reads it (`engine/killzone-setups.js`, the London Asia sweep: a limit at the fib 0.5 of the leg after a quick change of
character).

**The leg** of every moment (the 5m and 15m change of character, the first 5m and 15m close beyond, the first 5m and 15m
break): from the extreme behind it (the sweep for a reversal, the far side for a continuation) to the furthest price of the
trade's way by the moment's close, on the moment's own timeframe (`pullmoments.js`).

**The entries** (limits from the moment's close to London's close): the trader's fib 0.5, 0.618, 0.705 and 0.79 (1 at the
leg's start, 0 at its end), the near edge of the latest fair value gap the leg left, the near edge of the order block of the
leg (the trader's definition in `engine/order-blocks.js`, valid until a close through its far edge). A limit whose target
trades before it fills is cancelled (the trader's script).

**Stops**: the extreme, past it by 0.1, 0.25 or 0.5 15m ATR, beyond the nearest level, beyond the order block's far edge.
**Targets**: 1, 1.2, 1.5 and 2R, the nearest level from 1R to 2R, the first level from 0.5R, the trader's fib extensions
-0.236 and -0.618 of the leg (from 0.3R).

The screen, the bar and the books are round 4's (`screen.js --by r --trade-facts`, the facts at the touch and at the
trade, 10 shuffles of both): progress is a book that beats every shuffled book of its kind and is at +0.10R or more over
2022 to 2026. The plain cells (no fact) of the pullback entries are read too, year by year, against the same cells of round
1's market and line entries.

## 2026-11-08 16:12, phase 8 round 6a: the higher timeframe swing, its fib, its stop and its target

The trader (2026-11-08 16:10): "i wouldn't use fib on 5min, i use 5min and 15min internal for just entry usually, their
swings are more important, and higher timeframes work well with fib". Written before the run. Each tool in its role: the 5m
and 15m internal change of character times the entry, the 15m, 1H, 4H and daily swing gives the location, the stop and the
target.

**The swing leg** of a timeframe at the moment's close: its last two swing points (the Cockpit's entry state, swing
structure, `htffib.js`). The fib is the trader's: for a long the leg's high is 0 and its low is 1, for a short the mirror.

**The facts** (added to round 4's facts at the trade, `screen.js --trade-facts`), for 15m, 1h, 4h and 1d: where the moment's
extreme sits in the leg (under 0.382, 0.382 to 0.5, 0.5 to 0.618, 0.618 to 0.79, 0.79 to 1, beyond 1), whether the leg runs
with or against the trade, discount or premium (past 0.5 on the trade's side or not).

**The grid m4** (`search.js`): the market entries at the 5m and 15m change of character's close and the four continuation
moments. Stops: round 1's (the extreme, past it by 0.1, 0.25 or 0.5 ATR), beyond the 1H swing point behind the extreme,
beyond the 4H swing point behind it, beyond the untaken previous day's high or low behind it (the trader's script). Targets:
1, 1.2, 1.5 and 2R, and the 0, -0.236 and -0.618 of the 1H and of the 4H leg (from 0.3R).

The screen, the bar and the books are round 4's. Progress: a book that beats every shuffled book of its kind and is at
+0.10R or more over 2022 to 2026.

## 2026-11-08 16:15, phase 8 round 6a corrected: the internal leg on 1H and 4H, the swing on 5m and 15m, understanding first

The trader corrected 16:12 the same minute it ran (stopped before any result, nothing read): "swings of 5min and 15min are
more reasonable but higher timeframes i would focus on internal for the fib with them", and "when you try don't aim for
wining just understand how it works first ... learn how everything works together". This replaces 16:12.

**The legs** (`htffib.js`): on 1H and 4H the internal leg, the last confirmed internal pivot high and pivot low of the
Cockpit's internal structure (`engine/market.js`, the indicator's length) by the moment's close. On 5m and 15m the swing
leg (the entry state's last two swing points). The trader's fib on each: 0 at the trade's far end, 1 at its near end.

**First, understanding** (`fibread.js`, no setup, no choice): for every touch, where its sweep extreme sits in each leg
(under 0.382, 0.382 to 0.5, 0.5 to 0.618, 0.618 to 0.79, 0.79 to 1, beyond 1) against what the day did after (`discover`'s
reversal, continuation or chop, read only here as the outcome), and how far price went the reversal's way in the 1H internal
leg's own fib (did it reach the leg's 0.5, its 0, its -0.236). By year, with the share of all touches as the baseline.

**Then the grid m4 and the screen** as written at 16:12, with the 1H and 4H internal leg in place of the swing for the fib
targets and the stop behind the extreme ("stop 1h internal", "stop 4h internal"), and the facts of all four legs.

## 2026-11-08 16:27, phase 8 round 4b: round 4 again, its lookahead removed

Round 4's fact "BTC turned earlier" split "no" from "BTC has none": telling them apart needs to know whether BTC moves later
that day, which a trader at the moment cannot know. Its book (the 5 strongest stories +0.114R against shuffles up to
+0.111R) used that fact in 11 of its 50 stories and is void. Found by reading the fact year by year, before any setup.

The fact now reads only the moments closed before the coin's own (`coinFlow` in `screen.js`, a test holds it): BTC moved
earlier the same way, the other way, or not yet, and the number of coins that moved earlier the same way and the other way
(0, 1 to 3, 4 or more). Everything else is round 4's (15:48), the bar, the books, 10 shuffles, the same progress rule.

A reading of the corrected fact was done before this run (`btcfirst.js`, every year, not a choice): the continuation at the
first 5m close beyond when BTC had already moved the other way, 114 trades 2019 to 2026, 60.5 percent at 1.5R, +0.453R,
above 0R in all 8 years. It is a reading picked on every year, so the walk-forward screen decides.

## 2026-11-08 16:31, phase 8 round 6b: the tools read as a sequence

Written before the run. The map's rows Q4, Q5, Q7, Q9 to Q13 and H5, the research of 2026-11-08 (`references/
context-and-funnel.md` section 6), measured at every moment from candles closed by it (`seqfacts.js`, tests hold the New
York midnight and the last candle): stopping volume at the sweep, absorption at the sweep, the trigger's volume against the
sweep's, the turning leg's displacement, the sweep's depth, a close back inside within 3 candles, the 15m touch candle's
close beyond, a double sweep with the previous day's level, BTC's own Asia level taken on the same side (SMT), the sweep
beyond the New York midnight open (power of three), the 1H and 4H RSI range regime, the sweep inside a 1H or 4H gap of the
trade's way. Q1 is read as the divergence already in the facts. Q2, Q3, Q6 and Q8 need an entry after a pullback and wait
for the pullback entries' round.

**First, understanding** (`seqread.js`): each fact against what the day did after and the plain trade, by year, as
`fibread.js` does for the fib. **Then the screen** with every fact of rounds 4b, 6a and 6b together on grids m1, m2 and m4,
the bar, the books and the 10 shuffles of round 4. Progress: a book that beats every shuffled book of its kind and is at
+0.10R or more over 2022 to 2026.

## 2026-11-08 16:34, phase 8 round 7: the reclaim, a category built from the readings

Written before the run, from rounds 6a and 6b's readings (understanding, not a choice): a sweep that stays shallow, closes
back inside and does not take the previous day's level is a reversal day far more often, every year, but the trade at the
5m change of character comes too late. The trade is built where the reading points.

**The moment** (`reclaim.js`): the first 5m candle from the touch that closes back inside the Asia range, inside London.
**The entry**: a market at its close. **The stop**: the sweep's extreme so far, and past it by 0.1 and 0.25 15m ATR.
**The targets**: 1, 1.2, 1.5 and 2R, the Asia range's middle (half a range back, the reading's own measure of a reversal
day), the London open, the other Asia side. Targets under 1R are kept and shown beside the trader's 1R floor.

**The facts**, known at the moment's close, fixed now and only these: the sweep's depth (under 0.25 ATR, 0.25 to 0.5, 0.5 to
1, 1 ATR or more), the previous day's level taken by the move (yes or no), BTC at its own same Asia level by then (yes or
no, or BTC itself), stopping volume on the sweep candle (yes or no), the 4H internal leg's way and the sweep's place in it
(round 6a's buckets), minutes from the touch (the first 5m candle, within 15 minutes, later).

**The reading** first, every cell year by year. **The choice** walk-forward as round 2's bar (by R, above 0 in every year
before but one, 60 trades or more), each fact alone and in pairs, the book of every choice and of the 5 and 10 strongest,
against 10 shuffles of the facts across days of the same year. Every cell tried is counted.

## 2026-11-08 16:40, phase 8 round 8: the trader's eye as a hypothesis, tested on the years it never saw

Written before the run. Read against round 6b's facts, the trader's 27 locked Reviews trades (Oct and Nov 2026) share:
the move never took the previous day's level on that side, a 5m close back inside within 3 candles on 20 of 27, BTC not at
its own same Asia level on most, 3 of the 4 losers a sweep of 1 ATR or more.

**The hypothesis, fixed now** (category T1): the 5m reversal where the move did not take the previous day's level, a 5m
candle closed back inside within 3 candles of the touch, and BTC had not taken its own same Asia level by the moment. T2: T1
and a sweep under 1 ATR.

**The test**: the hypothesis came from Oct and Nov 2026, so it is judged on 2019-01-01 to 2026-10-16, the trader's weeks
(from 2026-10-17) left out. On grid m1's two 5m entries (the market at the close, the limit at the line) and grid m4's 5m
entry, every stop and target, the slop rule (a risk of 1 ATR or more) and without it, year by year, against the same cells on
every 5m reversal. A cell holds when it is above 0R in 7 of the 8 years and above the same cell on every reversal. Every
cell looked at is counted. Then the trader's own weeks are read: which locked trades T1 and T2 find.



## 2026-11-08 17:05, phase 8 round 9: every fact on every grid, the trader's own floor

Written before the run (a first start at 17:01 was stopped after its real pass, before any shuffle or book was read). Every
fact of rounds 4b, 6a, 6b and 7 (the trade, the setup context, the coins together, the 5m and 15m swing and the 1H and 4H
internal fib, the sweep's sequence, the reclaim's facts) on grids m1, m2, m4 and m5. The slop rules of a cell: the trader's
own floor (a risk of 0.1 percent of the price or more, the locked trades run from 0.11 percent) in place of no rule, a risk
of 0.5 and of 1 15m ATR or more. Round 2's bar by R year by year, the books of every choice and of the 5, 10 and 20
strongest stories, 10 shuffles of the touch facts across days and of the trade facts across trades of the same entry and
year. Progress: a book that beats every shuffled book of its kind and is at +0.10R or more over 2022 to 2026.

## 2026-11-08 17:09, phase 8 round 10: a few categories built by hand from understanding

The trader's theory (2026-11-08 17:08), in short: the day can be read but the trade is not built to collect it. Many
losers are stopped by a second sweep and then reach the target, the rest fall on continuation days, the entry at the change
of character comes late, and choosing among millions of combinations found luck. "Stop screening millions of fact
combinations. Build a few categories by hand from understanding, then test them walk-forward with the tries counted."
Written before the run, every number below fixed now.

**The split.** Measure on 2019-01-01 to 2023-12-31 (the stops and targets are set there only). Test on 2024-01-01 to
2026-11-08, read once per category. The trader's floor: a risk of 0.1 percent of the price or more.

**The reversal day** (from rounds 6a and 6b's readings): D1, the sweep under 1 ATR past the level, a 5m close back inside
within 3 candles, the previous day's level not taken, BTC not at its own same Asia level (BTC itself counts). D2, D1 and the
sweep under 0.5 of a 4H internal leg that runs the trade's way.

**The measure** (`handcat.js`): for every 5m and 15m reversal moment (a market at the change of character's close) on D1
days of the measure years, the path from the entry to London's close and 6 hours more: whether each target is reached (the
1H internal leg's 0, the Asia range's middle, the London open), the worst move against the entry before it is reached, in
15m ATR. The stop of a category: past the entry by the 80th percentile of that worst move among the trades that reached
its target. Its target: that level.

**The second sweep** (the trader's point 2): first count, per setup of grid m1, the losers whose target traded after the
stop. Then the entry after the second sweep fails: after the 5m change of character, price goes past the first sweep's
extreme (the second sweep), then a 5m candle closes back past the first extreme on the trade's side: a market at that close,
the stop past the second extreme by 0.1 ATR, the same targets.

**The categories**, 5m and 15m each, D1 and D2 each: A (the measured stop, the 1H internal leg's 0), B (the measured stop,
the Asia middle), C (the stop past the 1H internal point, the 1H internal leg's 0), E (the second sweep entry, the 1H
internal leg's 0). 16 categories, 16 tries. Each read on the test years: trades a year, win rate, R a trade, accounts in real
order at 1 percent (passed and failed), and the trader's locked trades found.

**The phase 6 book, honestly** (the trader's point 5): its categories were found on 2022 to 2025, so its honest years are
2019 to 2021 (read once in phase 2 for G1 and C1 only) and Nov 2025 to Nov 2026 (read in phases 3 to 7). Reported on those
years apart, and called what it is.


## 2026-11-08 17:17, phase 8 round 11: the entry after the second sweep, near targets

Written before the run. Round 10: winners first go 3.7 to 4.7 ATR against the 5m entry before the target, so the entry at
the change of character is early. The entry after the second sweep fails waits for that move, but round 10 gave it only the
1H internal leg's 0. Round 11 keeps round 10's entry E (after the change of character, price past the first sweep's extreme,
then a 5m close back past it, a market at that close, the stop 0.1 ATR past the second extreme), its day readings D1 and D2
and the trader's floor, and gives it near targets: 1R, 1.5R, the Asia range's middle, the London open. 5m and 15m, D1 and
D2: 16 categories, 16 tries. Nothing is measured, so each is read on 2019 to 2023 and on 2024 to 2026 apart (the D1 and D2
facts came from readings over every year: the later years are the honest ones).



## 2026-11-08 17:48, phase 8 round 12: the phase 6 book, its reversal categories skip the continuation days

Written before the run. One fixed rule, one try. The phase 6 book (BOOKR: G1, C5, RVMK, the continuation after absorption)
held on its honest years (2019 to 2021 and the last year: 502 trades, 45.8 percent, +0.289R). Round 6b's readings showed,
every year, which reversal moments fall on continuation days: the move also took the previous day's level (72.7 percent
continuation), a sweep of 1 ATR or more (56.6), no 5m close back inside within 3 candles (57.3).

**The rule**: the book's reversal categories (G1 on the 15m, RVMK on the 5m) skip a day when, at their moment, the move took
the previous day's level, or the sweep went 1 ATR or more past the level, or no 5m candle closed back inside within 3
candles (`seqfacts.jsonl` of their own moment). The continuation categories stay as they are. One trade per coin and day as
before.

**Read**: every year, the honest years (2019 to 2021, Nov 2025 to Nov 2026) and the rest apart, against the book without the
rule: trades a year, win rate, R a trade, accounts in real order at 1 and 0.5 percent, the trader's locked winners found.


## 2026-11-08 17:49, phase 8 round 13: the continuation stories that hold, grown

Written before the run. Round 12: on the honest years the continuation categories hold best (C5, the fake move first, 51.6
percent +0.531R, the absorption at the touch 50.6 percent +0.472R). Round 13 keeps their stories and their stop (1 15m ATR
past the far side), the book's skips (4 or more coins at the same side, an Asia range over 1.25 times its usual, a risk over 1
percent of the price) and the trader's floor, and grows them on grid m2: the first 15m close beyond, the first 5m and 15m
break, the targets 1.2 and 1.5R beside 2R. The stories: F (London moved the other way first, discover's path "fake first"),
A (absorption at the touch, context-CX2, for the first 5m close only). Fixed now: 4 entries times 3 targets for F, 3 targets
for A: 15 tries. Read every year, the honest years (2019 to 2021, Nov 2025 to Nov 2026) apart, trades a year, win rate, R a
trade, accounts at 1 percent, and with one trade per coin and day, the whole set as a book.


## 2026-11-08 18:02, phase 8 round 14: the continuation day signs as continuation stories

Written before the run. Round 6b read, every year, which reversal moments fall on continuation days: the move also took the
previous day's level (72.7 percent continuation), a sweep of 1 ATR or more (56.6). Round 14 turns them into continuation
stories beside round 13's, read at the continuation's own moment from candles closed by it (`cont14.js`): P, the push took
the previous day's untaken level on that side by the moment. D, the push went 1 15m ATR or more past the Asia level by the
moment. P or D, either. On round 13's 4 entries, its stop (1 ATR past the far side), its skips and the trader's floor, at
1.2, 1.5 and 2R: 3 stories, 4 entries, 3 targets, 36 tries. The readings came from every year, so no year is honest for
them: a story holds only when it is above 0R on 2019 to 2021, on 2022 to Nov 2025 and on the last year apart, for an entry
and target. Then the book of every story that holds beside round 13's, one trade per coin and day.


## 2026-11-08 18:08, phase 8 round 13 on the strict player: the fake move family confirmed or not

Written before the run. Round 13's numbers come from the racer (`search.js`). The family is played again on the Cockpit's
strict player (`play3.py`, play_strict), as C5 was: the story from the case file (London's path to the touch "fake first"),
the skips (4 or more coins at the same side by the touch, an Asia range over 1.25 times its usual, a risk over 1 percent),
the stop 1 15m ATR past the far side, a market at the moment's close. The four moments (the first 5m and 15m close beyond,
the first 5m and 15m break) at 1.2 and 1.5R: 8 setups K1-*, no new choice. Read as round 13: the honest years apart, the book
of the four entries one trade per coin and day, accounts in real order. The family stands only if the strict player agrees.


## 2026-11-08 18:29, phase 8 round 15: the book of the families that hold

Written before the run. Two families hold in every period on the strict player: K1, the fake move continuation (round 13,
the four entries at 1.2R), and K2, the pullback reversal (London retraced first and the daily swing runs the trade's way, the
5m change of character at its close, the stop 0.25 ATR past the sweep, read on 2019 to 2021 from the plain trades: 1R 55 to
59 percent, 1.2R 52 to 54 percent, the nearest level 49 to 51 percent, every period above 0R). G1 (the 15m reversal within 60
minutes, 2R) is above 0R in every period at about 41 percent.

The books, fixed now, one trade per coin and day (the first to fill): B1 = K1 at 1.2R and K2 at 1.2R. B2 = B1 and G1. B3 =
K1 and K2 at 1.5R (the R side). Three tries. Read per period and every year: trades a year, win rate, R a trade, accounts in
real order at 1 and 0.5 percent, the longest run of losers, the share closed within 5 minutes, the trader's locked winners
found.


## 2026-11-08 18:52, phase 8 round 16: the straight days, by data

The trader (2026-11-08 18:51): "answer by data ... check all possibilities and which works well by proof, and take every
timeframe, indicator, etc. seriously". Written before the run. 18 of the trader's 27 locked trades are straight days
(London went straight to the Asia level), where the 5m reversal is about break even in every period.

**The trades**: the strict player's 5m reversal at the change of character's close, the stop 0.25 ATR past the sweep, at 1R,
1.2R and the nearest level (play3 RVM10, RVM12, RVM), on straight days only. **The facts** (`straight.js`): every fact the
system holds at that moment, each value on its own: the touch (`discover.jsonl` through `screen.js`'s facts), the trigger on
1m, 5m, 15m and 1h (`trigfacts.jsonl`), the setup's context (`context-B0.jsonl`), the fib on the 5m and 15m swing and the 1H
and 4H internal leg (`htffib.jsonl`), the sweep's sequence (`seqfacts.jsonl`), the coins together.

**A value holds** when on each of 2019 to 2021, 2022 to Nov 2025 and the last year it has 25 trades or more and an R a trade
of +0.10 or more. Every value of every fact for each of the three targets is a try and is counted. **The luck level**: the
same count with the facts shuffled across the straight day trades of the same year, 20 times. A value is kept only when the
real count is well over the luck level. Pairs of kept values are read the same way after.


## 2026-11-08 18:53, phase 8 round 17: the book without the straight days' 15m reversal

Written before the run. Round 16: on straight days every trade type sits near 0R, the 15m reversal G1 included, while G1 on
the days London first moved away or pulled back is above 0R in every period (fake first +0.47, +0.57, +0.49R, retrace first
+0.66, +0.37, +0.06R, small counts). One try: K3 is G1 on days that are not straight. B4 = K1 at 1.2R, K2 at 1.2R and K3, one
trade per coin and day, read as round 15 (`book15.js`).


## 2026-11-08 19:05, phase 8 round 18: the fake move family without the wide Asia skip on the first 5m close

Written before the run. The racer reading of 19:04: on the first 5m close beyond, the days the wide Asia skip removes win
about 60 percent at +0.29 to +0.35R in every period, while the 4 or more coins skip removes losers. One try: K1W-5c, the
first 5m close beyond at 1.2R with only the coins skip and the risk cap, on the strict player (`play3.py`). B5 = B4 with
K1W-5c in place of K1-5c, read as round 15.


## 2026-11-08 19:31, phase 8 round 19: the trader's straight day trades, the same trigger with a stop and target that fit

The trader (2026-11-08 19:30): "i am certain i like to take trades that look like them at that exact date and coin, it may
be different R to fit, but not to say they are invalid as trades". Written before the run. 18 of the 27 locked trades are
straight days, entered at the 5m change of character. The baseline to beat is the book B5 (106 a year, 55.9 percent,
+0.245R, 21 passed and 1 failed): a round is adopted only when the book with it is better on accounts and R a trade and has
more trades a year.

**The cells** (`straight19.js`, the racer's grids m1 and m4 on straight days): the 5m change of character at its close and at
its line, every stop (past the extreme by 0 to 1 ATR, half or three quarters of the sweep, beyond the nearest level, the 1H
and 4H internal point, the previous day's level) and every target (1 to 2.5R, the nearest and the first level, the 1H and 4H
internal leg's 0 and extensions), the trader's floor, split by the daily's way (with, against, either). **A cell holds**
when on each of 2019 to 2021, 2022 to Nov 2025 and the last year it has 50 trades or more and +0.05R or more. Every cell is
a try. **The trader's check**: for each cell that holds, how many of the 18 straight day locked trades it takes (the same
coin, date and side, filled within 30 minutes) and how many of those it wins.

If a cell holds and takes the trader's trades, it is played on the strict player and joins the book only if the book beats
B5.


## 2026-11-08 19:35, phase 8 round 19b: the trader's straight day trades on the Backtest page, apart from the book

Written before the run. Round 19 found no straight day cell above 0R in every period, but the trader takes these trades and
they are valid trades. One category is played on the strict player and shown on the Backtest page apart, named as break even
over the years, never in the book: S1, the 5m change of character on a straight day with the daily against the trade, a
market at its close, the stop 0.1 ATR past the sweep, 1.5R (racer: 40 to 42 percent, -0.015, +0.024, -0.020R, it takes 8 of
the 19 straight day locked trades and wins 7).

## 2026-11-08 19:42, phase 8 round 20: levels as targets on the book's categories

Written before the run. The trader: "adjust more levels, try more nexus/indicators/fib drawings mashups". The baseline is
B5. Each category keeps its story, entry and stop, and its target is tried on the levels the system holds (racer grids m2,
m1 and m4): K1 (the fake move continuation, the stop 1 ATR past the far side) at 1.2R, the nearest level from 1R to 2R, the
first level from 0.5R; K2 (the pullback reversal, the stop 0.25 ATR past the sweep) at 1.2R, the nearest and first level, the
1H and 4H internal leg's 0 and -0.236 (the trader's fib). 4 entries times 3 targets for K1, 7 targets for K2: 19 tries. A
target replaces 1.2R in a category only when it is above 1.2R's R a trade in every period with its win rate no more than 5
points lower. Then the book with the changes on the strict player, adopted only when it beats B5 on accounts and R.


## 2026-11-08 19:43, phase 8 round 21: confluence on each category, every indicator and fib in its place

Written before the run. The trader: "try more nexus/indicators/fib drawings mashups". Each category of B5 (the strict
trades, `play3-B5.jsonl`) against every fact the system holds at its own moment (`confluence.js`): the touch, the trigger's
state on 1m, 5m, 15m and 1h (EMAs, RSI, the swing, the internal structure, the last break, a gap, an S/R channel, liquidity
taken, volume, the last leg), the setup's context, the fib on the 5m and 15m swing and the 1H and 4H internal leg, the sweep's
sequence, the coins together. **A value lifts a category** when in each of the three periods it has 15 trades or more, a win
rate 5 points or more above the category's and an R a trade not lower. Every value is a try. The luck level: 20 shuffles of
the facts across the category's trades of the same year. **The book** with each category kept only on its lifting values (a
category with none stays whole) is adopted only when it beats B5 on accounts and R a trade with at most 10 percent fewer
trades a year.


## 2026-11-08 19:53, phase 8 round 22: the 5m reversal works in stretches, the stretch read from trades already closed

The trader (2026-11-08 19:52): "you're supposed to have the trades like i have in review, by will not force, example
yesterday there's been so much potential on reversal 5min trades, what makes you not have them? maybe we need a category
meant for 5min reverse". The plain 5m reversal (RVM12) took all five of 6 and 7 Nov and won them, but breaks even over the
years, and its months swing (Feb and Mar 2026 +0.20 and +0.22R, Apr -0.15R, May +0.23R, Jun -0.17R). Written before the run.

**The stretch** (`stretch.js`), read only from 5m reversal trades of any coin that closed before the trade's fill: R1, the
last 20 closed trades sum above 0R. R2, the last 50 closed trades sum above 0R. D1, a 5m reversal of the same London session
(any coin) already reached its target before the fill. On the strict 5m reversal (RVM12 at 1.2R, RVM10 at 1R, RVM at the
nearest level), every day and straight days apart. 3 rules, 3 setups, 2 day sets: 18 tries. **A rule holds** when the kept
trades are above 0R in each of 2019 to 2021, 2022 to Nov 2025 and the last year with 30 trades or more. A rule that holds
becomes K4, joins the book only if the book beats B5 on accounts and R a trade.


## 2026-11-08 19:55, phase 8 round 23: the 5m reversal with the 5m and 15m swing as its stop and target

Written before the run. The plain 5m reversal finds 19 of the trader's 23 locked winners by its own rule and sits just
under 0R (48.5 percent, -0.04R at 1R). The trader (2026-11-08): "swings of 5min and 15min are more reasonable". Never tried:
the stop beyond the 5m or 15m swing point behind the sweep, the swing's far point as the target.

`htffib.js` adds, from the 5m and 15m swing legs at the moment's close, "stop 5m swing" and "stop 15m swing" (the leg's
point behind the extreme, when the extreme has not passed it) and "fib 5m swing 0" and "fib 15m swing 0" (the leg's far
point). Grid m4 adds these two stops and two targets. Read (`swing23.js`) on the 5m reversal at its close, every day and
straight days apart, each new stop with 1R, 1.2R, 1.5R and the two swing targets, and the old stops with the two swing
targets: about 40 cells, each a try. A cell holds when above 0R in each period with 50 trades or more, and is reported with
the trader's locked winners it finds. A cell that holds becomes K4 on the strict player and joins the book only if the book
beats B5 on accounts and R a trade.


## The register of tries

| Date | Step | The rule in one line | Trades | Won | R a trade | Years held | Shuffled | Decision |
|---|---|---|---|---|---|---|---|---|
| 2026-11-07 17:55 | 0 | the trader's entry on the first 5m CHoCH candle (or the next 2) within 0.15R of its close, stop beyond the extreme | 27 examples | | | | | failed on the price, 15 of 27 (25 of 27 on the candle, 25 of 27 on the stop): the entry is the line, try 2 |
| 2026-11-07 17:53 | 0 | the trader's entry on the first 5m CHoCH candle (or the next 2) within 0.15R of the line it broke, stop beyond the extreme | 27 examples | | | | | passed, 25 of 27 on the entry (the 2 misses entered after London closed), 25 of 27 on the stop |
| 2026-11-08 01:43 | 3 | (random minute from the touch, withdrawn at 01:57) the anatomy grid: 2 paths, 2 entries, 5 stops, 4 targets, 2 windows, 4 latest moments | 640 cells, 3,047 trades in the main cell | main cell 38.8 percent at 1.5R against 43.6 random | | below random in all 4 years | best +8.6 points against shuffled 95th percentile 11.8 | not shown, no cell beats the random minute and its break even |
| 2026-11-08 01:54 | 4 | (random entry from the touch, withdrawn at 01:57) the trader's trade on play_strict, 480 variants | 2,163 named | 33.4 percent | -0.115R | 1 of 4 | best +0.346R against p95 0.432R | not shown |
| 2026-11-08 02:10 | 3 | the anatomy grid again, the random minute from the trigger's close | 640 cells, 3,040 in the main cell | 38.8 percent at 1.5R against 40.8 random | | 5m under random in 3 of 4 years | best +17.5 points against p95 12.7 | 5m not shown, 34 cells pass, all 15m path, a lead for the trader |
| 2026-11-08 02:12 | 4 | the trader's trade on play_strict again, the random entry from the trigger's close, 480 variants | 2,163 named | 33.4 percent against 39.5 break even | -0.115R | 1 of 4 | best +0.412R against p95 0.433R | not shown, 2 variants pass the screen on 82 and 81 trades (15m, under the floor) |
| 2026-11-08 02:12 | 5 | the trader's trade on the order's risk, printed while the cause of the 80R losers was looked for | 2,163 named, 2,093 with a risk of 0.1 percent or more | 33.4 percent, 33.6 | -0.082R on the order's risk, -0.056R on the 2,093 | 0 of 4 | | not shown, below the random entry -0.048R |
| 2026-11-08 02:30 | 6 | (no floor on a bucket, withdrawn at 02:31) the share of continuation days by bucket, 26 features, 78 buckets | 4,494 events | 49.0 percent continuation | | | largest 51.1 points equal to p95 51.1 (a bucket of 1 event) | not read |
| 2026-11-08 02:33 | 6 | the share of continuation days by bucket again, a floor of 30 events in the shuffled count | 4,494 events, 78 buckets | 49.0 percent continuation | | 1 bucket all 4 years and counts | largest 34.6 points against p95 23.5 | 1 counts: touch over 120 minutes into London, mostly the definition, the rule right 62.1 against 51.0 |
| 2026-11-08 02:36 | 6 | the continuation trade on play_strict, 2 moments, 2 entries, 2 windows, 3 stops, 5 targets, and inside the late touch bucket | 7,727 moments, 3,630 in the first close market level variant | 43.3 percent against 40.0 | -0.001R | 2 of 4 | best +0.149R against p95 0.750R | not shown, 0 of 120 pass the screen, 0 of 120 inside the bucket |
| 2026-11-08 02:49 | 7 | the sealed year, read once: the trader's trade and the 15m record beside it | 632 and 299 | 33.1 percent against 39.5, 45.8 against 40.0 | -0.062R, +0.109R | | | did not hold, either record |
| 2026-11-08 08:34 | P2 r1 | 8 entries, 7 stops, 5 targets, 31 filters on the search years | 8,640 slices, 4,494 events | 53 to 57 percent at 1R to 1.2R in the top 10 | +0.14 to +0.24R | 3 or 4 of 4 | random entry beside each, many level with it | the 15m entry leads, round 2 combines |
| 2026-11-08 08:44 | P2 r2 | rounds 1 plays under 12 conditions alone, in pairs and threes | 61,759 slices | the family: 59.1 percent at 1R, 215 trades | +0.181R | 4 of 4 | random entry -0.008R | the 15m within 60 minutes, at most 1 other coin, half stop, round 3 tunes it |
| 2026-11-08 08:41 | P2 r3 | the 15m close, stops 30 to 100 percent, targets 1R to 1.5R, the family's edges and 36 conditions on top | 1,110 slices | 58 to 64 percent with no other coin | +0.27 to +0.35R | 4 of 4 | random +0.03 to +0.12R | four finalists fixed for the judge |
| 2026-11-08 09:01 | P2 judge | the four finalists on play_strict, the read year and the unseen years 2019 to 2021, read once | 100, 70, 69, 56 unseen | 47.0, 45.7, 39.1, 41.1 percent at 1.2R | -0.127 to -0.349R | | random -0.05 to -0.16R | none held, round 4 changes the method |
| 2026-11-08 09:08 | P2 r4 | rounds 1 and 3 plays, single filters and the family's edges, judged year by year 2019 to 2026 | 11,969 slices of 100 trades or more | 154 win in 7 of 8 years, G1 41.9 percent at 2R | +0.258R racer | 8 of 8 | random +0.107R | four finalists for the strict player |
| 2026-11-08 09:16 | P2 r5 | G1 with the stop moved to the entry at +1R or +0.8R, 50 or 60 percent, 1.5R to 2.5R, and the skips of its losers | 126 slices of 100 trades or more | the stop move lowers R (G1 +0.258R, moved +0.173R), the RSI skip 43.6 percent at 2R | +0.309R racer | 7 of 8 | random +0.103R | the stop stays, the RSI skip goes to the strict player |
| 2026-11-08 09:30 | P2 r6 | continuation on the racer, 3 entries, 4 stops, 5 targets, 18 filters | 980 slices of 100 trades or more | 42.5 percent at 2R every event | +0.275R racer | 8 of 8 | random +0.146R | withdrawn at 09:35: the racer took stops at -1R |
| 2026-11-08 10:27 | P3 r1 | the trader's 5m line, the stop at the extreme or 0.25 to 1 ATR past it, cancel on a change against, the story target or 1.5R | 32 slices of 100 trades or more | best 39.6 percent with the story target | -0.079R racer | 0 of 8 | random -0.032R | no progress, round 2 on G1's days |
| 2026-11-08 10:31 | P3 r2 | G1's days: the 5m line armed at the 15m close or a market at it, 0.5 or 1 ATR past the extreme, the story, 1.5R, 2R | 24 slices | best +0.147R, 38.8 percent at 2R | | 6 of 8 | random +0.107R | no progress, concept 1 closed, concept 3 not needed |
| 2026-11-08 10:40 | P3 r3 | continuation, the first close or back to the level, 0.5 or 1 ATR past the far side, the story, 1.5R, 2R | 24 slices, 2 on play_strict | C4a 42.7 percent at 2R | +0.259R strict | 7 of 8 | random +0.142R racer | progress: 23 accounts passed and 2 failed, 2.0 percent closed within 5 minutes |
| 2026-11-08 10:44 | P3 r4 | the losers' skips of C4a and G1, chosen walk-forward on the years before each test year 2022 to 2026 | C4a 246 test trades, G1 126 | C4a 50.0 percent at 2R | C4a +0.477R | 5 of 5 test years better | | C4a progress (11 passed, 0 failed), G1 none |
| 2026-11-08 11:20 | P3 r5 | the first story to form decides, D1 to D3, and walk-forward skips on them | 3 decisions, 6,133 to 6,913 trades | D3 42.5 percent at 1.5R | +0.005 to +0.041R | 5 to 6 of 8 | | no progress: a coin flip on every touch, the stories split are flat too |
| 2026-11-08 11:29 | P3 r6 | a logistic regression on 24 facts per story of D1, fit walk-forward | push 820 kept test trades, reversal 286 | 42.8 and 40.9 percent | +0.035R and +0.029R | 2 and 3 of 5 test years better | | no progress, the guard hands the reversal side to the trader |
| 2026-11-08 11:48 | P4 r1-4 | 13 new facts (RSI regimes, volume against its time of day, absorption, the turning leg, the regime, the draw, displacement, body, SMT, EMAs, a gap) as skips and takes, walk-forward, on B0, R15, CB2, CX2 | 8 readings | no single fact better in 4 of 5 test years | | | | no progress alone. Leads over every year: absorption lifts the continuation, reversals better with the daily trend in the push's way |
| 2026-11-08 11:52 | P4 r5 | pairs of facts as AND conditions, walk-forward, the best three per test year | 15,685 pairs read on 4 paths | CX2 40.8 percent at 2R, B0 36.7 | CX2 +0.187R, B0 +0.000R | 4 of 5 test years on CX2, B0, CB2 | | CX2 and B0 progress, B0 still at 0R. Lead: B0 with a retrace first and the daily with the trade |
| 2026-11-08 11:55 | P4 r6 | the paths as one decision, one trade per coin and day: G1, C5, and B0RD (the 5m reversal with a retrace first and the daily with the trade) | 1,096 trades, 140 a year | 44.7 percent | +0.265R | | | progress: 32 passed and 5 failed against 30 and 6, at 0.5 percent 15 and 0. B0RD finds 1 of 23 locked |
| 2026-11-08 12:28 | P6 s2 | the 5m reversal, stop 0.25 ATR past the extreme, a limit (RVL) or a market (RVM), categories K1 to K8 walk-forward | RVL 3,437, RVM 5,012 | RVM K8 50.6 percent on the test years | +0.201R | 4 of 5 test years | | progress: RVM K8 holds every test year, 6 passed and 1 failed, 50 a year. RVM finds 18 of 23 locked |
| 2026-11-08 12:35 | P6 s3 | the continuation at the first close (CX2, CX15), categories K1 to K8 walk-forward | 6,311 and 6,329 | CX2 book 42.3 percent at 2R, CX15 book 50.9 at 1.5R | +0.240R, +0.236R | 4 and 5 of 5 test years | | progress: K1 a fake move first and K2 absorption hold, CX2 book 17 passed and 2 failed |
| 2026-11-08 12:38 | P6 s2b | the 5m reversal at the trigger's close with 1R and 1.2R, categories K1 to K8 walk-forward | 5,044 and 5,029 | K8 at 1R 58.7 percent on the test years, at 1.2R 52.7 | +0.168R, +0.154R | 4 of 5 test years | | progress for K8 only, the other categories stay at break even |
| 2026-11-08 12:41 | P6 s4 | the book of every category that held, one trade per coin and day: BOOKR (for R) and BOOKW (for the win rate) | 998 and 956 on the test years | BOOKR 46.6 percent, BOOKW 49.5 | +0.287R, +0.213R | BOOKR 8 of 8 years | | progress: BOOKR 206 trades a year, 30 accounts passed and 4 failed at 1 percent, 14 and 0 at 0.5, on 2022 to 2026 |
| 2026-11-08 12:47 | P6 s5 | G1 with the stop 0.25 ATR past the sweep extreme, 2R, 1.5R and the level | 547 to 558 | 36.0 to 43.5 percent | +0.061 to +0.067R | | | no progress: the wider stop pushes the target away, G1 keeps its stop |
| 2026-11-08 12:55 | P6 s6 | the 15m reversal R15, categories K1 to K8 walk-forward | 2,092 | the book 40.5 percent on the test years, K1 (G1) 42.0, K2 50.7 on 69 | +0.153R, +0.201R, +0.468R | | | no progress: G1 stays, K2 is inside it |
| 2026-11-08 12:56 | P6 s7 | the continuation at the 5m break (CB2, CB15), the continuation categories walk-forward | 5,651 and 5,673 | only K2 absorption kept, 46.8 and 50.4 percent | +0.363R, +0.223R | | | no new category: the same touches as the book's absorption. The guard closes the round, the report is report-phase6.md |
| 2026-11-08 13:23 | P7 5 | the book on the coins above 0R on the years before, walk-forward | 853 on the test years | 46.5 percent | +0.290R | | | no progress: 24 passed and 2 failed against 30 and 4, the book keeps every coin |
| 2026-11-08 13:23 | P7 6 | the risk per category, 1 percent on the categories above the book before, 0.5 on the others | 998 | 46.6 percent | +0.287R | | | no progress: 21 passed and 2 failed against 30 and 4, one risk for all |
| 2026-11-08 13:27 | P7 F1 | the flip: the 5m reversal after a stopped continuation | 56 flips | 37.5 percent | -0.129R | | | no progress: the flip loses |
| 2026-11-08 13:27 | P7 F2 | one trade at a time per coin and day | 1,017 on the test years | 46.2 percent | +0.277R | | | no progress: 29 passed and 2 failed, the R a trade lower |
| 2026-11-08 13:27 | P7 F3 | every 5m reversal beside the book | 4,120 RVM | 38.8 percent | -0.067R | | | no progress: the plain 5m reversal loses, 49 passed and 17 failed |
| 2026-11-08 15:00 | P8 r1 | the map's grid, every fact alone and in pairs, chosen by 55 percent on the years before, 20 shuffles | 2,488,171 tries | the honest book 53.6 percent | +0.006R | 2024 to 2026 | | no progress: the facts chosen by win rate do not carry, the book is break even. The guard: change the approach |
| 2026-11-08 15:26 | P8 r2 | chosen by R year by year, the book of every choice, 10 shuffles | 2,682,750 tries | 47.9 percent | +0.013R | 2022 to 2026 | | no progress: the shuffles do as well. Second round without progress: the approach changes, a third without progress goes to the trader |
| 2026-11-08 15:44 | P8 r3 | the 10 strongest stories of each year, the best 5 and 20 beside, 10 shuffles | 2,682,750 tries | 32.2 percent | +0.039R | 2022 to 2026 | | no progress: 4 of 10 shuffles do better. Third round without progress: the trader decides the next step |
| 2026-11-08 16:25 | P8 r4 | facts at the trade, the setup context, the coins together, 10 shuffles | 3,661,350 tries | the 5 strongest 35.0 percent | +0.114R, shuffles up to +0.111R | 2022 to 2026 | | void: the fact "BTC turned earlier" looked at the rest of the day (BTC has none against BTC later). Rerun as round 4b |
| 2026-11-08 16:44 | P8 r8 | the trader's eye as a hypothesis (T1, T2) on 2019 to 2026-10-16, the 5m entries of m1 and m4 | every stop and target, two slop rules | no cell holds | best +0.137R on 95 trades | | | no progress: the shared facts of the locked trades do not make them win |
| 2026-11-08 17:01 | P8 r4b | round 4 without the lookahead, 10 shuffles | 3.7 million tries | the 10 strongest 33.2 percent | +0.075R, shuffles +0.022 to +0.127R | 2022 to 2026 | | no progress: inside the shuffles |
| 2026-11-08 17:16 | P8 r10 | 16 hand-built categories, stops measured on 2019 to 2023, read on 2024 to 2026 | 16 tries | 15m D2 A 59.5 percent, 15m D2 B 71.9 | +0.130R and +0.096R on 15 and 11 a year | 2024 to 2026 | | partial: a high win rate with a measured stop, but R near 0 except the 15m with the 4H location, too few trades |
| 2026-11-08 17:24 | P8 r11 | the entry after the second sweep, near targets, 5m and 15m, D1 and D2 | 16 tries | 5m D1 at the Asia middle 33 percent | +0.103R then +0.085R | 2019 to 2023, 2024 to 2026 | | no progress: near break even, no high win rate |
| 2026-11-08 17:48 | P8 r9 | every fact on every grid, the trader's floor, 10 shuffles | 8,364,332 tries | the 10 strongest 14.0 percent | -0.125R, shuffles -0.245 to +0.205R | 2022 to 2026 | | no progress: the screening of facts ends here |
| 2026-11-08 17:49 | P8 r12 | the phase 6 book, G1 and RVMK skip the continuation day signs | 1 try | 46.4 percent on the honest years | +0.306R against +0.289R, fewer trades and accounts | honest years | | a wash: it helps RVMK and hurts G1. The continuation categories hold best on the honest years |
| 2026-11-08 17:51 | P8 r13 | the fake move and absorption continuation stories on 4 entries, 1.2, 1.5 and 2R | 15 tries | the book at 1.2R 58.5 percent | +0.263R, 12 passed, 0 failed | 2019 to 2026, honest years 57.1 percent | every F entry positive in both periods | progress: the first category family that holds |
| 2026-11-08 18:08 | P8 r14 | the continuation day signs (P, D, P or D) on round 13's entries | 36 tries | none holds | mostly below 0R | 3 periods | | no progress: the move is spent by that moment |
| 2026-11-08 18:16 | P8 r13s | the fake move family on the strict player, 8 setups, no new choice | 0 new tries | the book at 1.2R 58.9 percent | +0.275R, 11 passed, 0 failed | 2019 to 2026, each period positive | every entry positive in every period | confirmed |
| 2026-11-08 18:36 | P8 r15 | the books of the families that hold (B1, B2, B3), the strict player | 3 tries | B1 56.0 percent, B2 49.8 | B1 +0.217R 17 passed 1 failed, B2 +0.196R 26 and 1 | every period above 0R | | progress: a book of categories that hold |
| 2026-11-08 18:53 | P8 r16 | the straight days, every fact value against the 5m reversal at 1R, 1.2R and the nearest level, 20 shuffles | 1,713 tries | 0 values hold | luck 0.1 | 3 periods | | no progress on straight days: they are noise for every trade type, the edge is on the other paths |
| 2026-11-08 18:56 | P8 r17 | the book B4: K1 and K2 at 1.2R and K3 (G1 off straight days) | 1 try | 55.8 percent | +0.251R, 21 passed, 2 failed | every period above 0R | | progress: the best book so far |
| 2026-11-08 19:09 | P8 r18 | the first 5m close beyond without the wide Asia skip, the book B5 | 1 try | 55.9 percent | +0.245R, 21 passed, 1 failed, 106 a year | every period above 0R | | progress: a little, the current best book |
| 2026-11-08 19:33 | P8 r19 | the 5m change of character on straight days, every stop and target, by the daily | 546 tries | none holds | the best about 0R in every period | 3 periods | takes 7 or 8 of 19 locked straight day trades | no progress: break even, shown on the Backtest page apart, not in the book |
| 2026-11-08 19:43 | P8 r20 | levels as targets on K1 and K2, the book B6 | 19 tries | B6 55.0 percent | +0.259R, 22 passed, 3 failed | every period above 0R | | not adopted: more failed accounts than B5 |
| 2026-11-08 19:50 | P8 r21 | confluence on each category of B5, every fact value, 20 shuffles each | about 3,100 tries | 2 lifting values | luck up to 3 and 4 | 3 periods | | no progress: B5 stays |
| 2026-11-08 19:54 | P8 r22 | the stretch of the 5m reversal from trades closed before (R1, R2, D1) | 18 tries | D1 at 1.2R 48.6 percent | +0.055R, 59 a year, finds 0 locked winners | 3 periods barely above 0R | | no progress: not adopted |
| 2026-11-08 20:05 | P8 r23 | the 5m reversal, the stop beyond the 5m or 15m swing point, the swing's far point as the target | 36 tries | none holds | -0.00 to -0.23R | 3 periods | finds 16 to 17 of 23 with the old stops | no progress |
