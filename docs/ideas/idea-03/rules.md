# Idea 3: the rules, written before each run

Every section is dated from the clock when it was written. A number produced before its rule is thrown away and its try
is still counted in the register at the end of this file.

## 2026-11-07 17:50, step 0: set up

### The trader's words (2026-11-07, quoted from IDEA_03_PROMPT.md section 1)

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

### What idea 2 found on this event (docs/ideas/README.md, 2026-11-06)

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
LINK, LTC, SOL, XRP. The check set lies inside the sealed year. Its 27 trades were drawn knowing the outcome.

### Step 0, what is counted

The reading of `reading.md` must give the trader's entry on their own examples before any count starts. The check, one
per example, with the event table of idea 2's `events.js` on the check set (the same event code, run as
`node cockpit/research/ideas/idea-02/events.js late --from 2026-10-17 --to 2026-11-08`):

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

Command: `node cockpit/research/ideas/idea-03/examples.js` (reads `%LOCALAPPDATA%/nexus-trading-indicator/idea-03/examples.json`
and idea 2's late set, rewrites the step 0 section of `examples.md`).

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

Idea 2's event, unchanged, on idea 3's sets: on a coin and London day whose Asia high and Asia low were both untouched
by any 1m wick from the box's close to London's open, the first Asia level a 1m wick reaches inside London is the event,
with its side and its minute. The day states, in idea 2's order: no Asia box, set aside (a level touched before London,
which one, or both, a silence of the exchange before London, both levels in one minute), not reached, event. The code is
idea 2's `events.js` `lines` with `lib/levels.js` and `lib/find.js`, called from `idea-03/events.js` with idea 3's sets and
folder. Nothing in the reading changed, and the summary of every set names idea 2's thresholds fingerprint.

Commands: `node cockpit/research/ideas/idea-03/events.js learning`, `node cockpit/research/ideas/idea-03/events.js sealed`
(written with a SEALED file, not read before step 7), `node cockpit/research/ideas/idea-03/events.js check`.

### What is counted (the learning set and the check set only)

1. Days by state, by coin and by year. Events by side. The share of London days that are events.
2. Days with 5 or more coins at the same side (the `wide.sameSideByNow` reading at the touch and the day's count).
3. The data checks of the skill's protocol: 1m candles by coin and year with the share of missing minutes, the silences,
   duplicate or out of order minutes, a high under its low, and the session clock on one London day of each of the four
   daylight states (both on summer time, Europe on winter time first, both on winter time, America on summer time first).

### What fails the step

- The two example days: XRP 17 October 2026 must be an event at 08:14 Berlin on the high, BTC 26 October 2026 an event at
  09:41 Berlin on the high (London 07:00 to 10:00 Berlin that week), and ATOM 7 November 2026 must be not reached. Unit tests on fixtures cut from the history, like idea 2's.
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

## The register of tries

| Date | Step | The rule in one line | Trades | Won | R a trade | Years held | Shuffled | Decision |
|---|---|---|---|---|---|---|---|---|
| 2026-11-07 17:55 | 0 | the trader's entry on the first 5m CHoCH candle (or the next 2) within 0.15R of its close, stop beyond the extreme | 27 examples | | | | | failed on the price, 15 of 27 (25 of 27 on the candle, 25 of 27 on the stop): the entry is the line, try 2 |
| 2026-11-07 17:53 | 0 | the trader's entry on the first 5m CHoCH candle (or the next 2) within 0.15R of the line it broke, stop beyond the extreme | 27 examples | | | | | passed, 25 of 27 on the entry (the 2 misses entered after London closed), 25 of 27 on the stop |
