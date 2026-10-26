# The system

Read first. This is the state of the Nexus desk as it stands, what runs, the bar a family must pass, and what is open. The
reasons behind the rules are in `cockpit/research/autopsy/00_rules.md`; the trading rules in `docs/trading-rules.md`.

## What it does

The scout watches 15 Kraken coins. Every five minutes, 40 seconds after a 5m candle closes and once every coin's last minute is
stored, it reads the closed candles and runs every setup of the eight families. When a setup's level is taken inside its window,
the row shows on Live as setting up, with the close it waits for; when the turn closes and the setup's conditions hold, the trade
enters at the rule's entry with its stop and target set once and never moved; the server settles it on the 1m candles, a wick
counts, no time exit. Every trade goes into the forward test, one per take and one per coin at a time.

The bodyguard is the account: 1 percent a trade, one trade at a time, the day stops after 1R lost from midnight Berlin, pass at
+10 percent, fail at the static 6 percent floor, no change of risk after a win or a loss. Live shows Your trade and Next from the
families the record allows.

The system starts paused. Start in the top bar starts the detector. Pause stops new detections; open trades still close.

## The level rules

A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. A zone or an S/R channel is used on
its first touch. A setup's take happens inside the window it trades; a level touched before the window opened is dead for that
window. One reader of a level's state: `cockpit/engine/level-ledger.js`; the detector, the backtest, the forward test and Live
read it. The audit that found the engine did not know this, and the fixes, are in `cockpit/research/audit/`.

## The families that run

Eight families, 98 setups, from `cockpit/research/autopsy/04_setups/setups.json`, built on the fixed engine on 2026-10-25.
Each family is one window, one reference level and one kind of trade. Its setups are the condition sets the search kept on
the four years to 25 April 2026 (each at 60 percent or more on the search's data, 10 points over its random baseline, the
level taken inside the window). The trades below are every setup's, recounted on the fixed engine over the last four years
to today (25 October 2022 to 24 October 2026).

| Family | Setups | Trades | Won | R a trade |
|---|---|---|---|---|
| After London: London high or low reversal | 31 | 4,428 | 58.7% | +0.47 |
| After NY PM: NY PM high or low reversal | 21 | 2,747 | 56.0% | +0.40 |
| NY midday: NY AM high or low reversal | 16 | 1,653 | 60.6% | +0.52 |
| London: Asia high or low break | 9 | 785 | 60.3% | +0.51 |
| London: Asia high or low reversal | 6 | 675 | 62.2% | +0.56 |
| Asia: yesterday's NY PM high or low break | 5 | 536 | 58.0% | +0.45 |
| Asia: yesterday high or low reversal | 7 | 296 | 60.8% | +0.52 |
| NY PM: NY AM high or low reversal | 3 | 188 | 63.8% | +0.60 |

Together 11,306 trades at 58.7 percent. 48 of the 98 setups are at 60 percent or more on their own trades. By 12 months,
the oldest first: 61.4, 60.1, 62.5, then 52.7 on the last 12 months. The page `/backtest/setups` shows the same numbers.

**What they have not done yet:** none held 60 percent on the six months after its four years (25 April to 25 October 2026,
read fresh), and the last 12 months are the weak ones. So they run in the forward test only, and a family is offered to the
account once it holds 60 percent on the forward record on the fixed engine, which starts on 2026-10-25. Until then Live shows
them, enters them and counts them, and the trader decides.

## The bar a family must pass

The judge in `00_rules.md`: 120 trades at 60 percent on four years, each year at 60, each coin group at 55, 10 points over
random, plain words, a shuffled control counted beside it, the result spread over many days, and 60 percent on a hold out the
search never read. The next hold out is the forward record.

## How to check it

- `npm run test:unit`, `npm run test:server`, browser tests one file at a time (`npx playwright test cockpit/e2e/desk.spec.js`),
  `npm run lint`, `npm run build`.
- `node cockpit/tools/live-vs-backtest.js --days 45`: the detector replayed against the backtest, one for one.
- `node cockpit/tools/stress-forming.js --hours 24`: the detector every five minutes over a day, no row flickers, no position
  moves.
- `python cockpit/tools/self-check.py`: yesterday and today as Live recorded them against the replay.
- `python cockpit/research/audit/check/second_calc.py BTC 2026-10-03`: the independent level calculator, from the rules alone.
- The replay page `cockpit/research/audit/replay/index.html` draws any trade with every level's state.

## What is open

1. The forward record on the fixed engine, from 2026-10-25: the only honest exam left for the eight families (the six exam
   months and the hold out of the deep research are both read). Weeks, not hours.
2. The hold out survivors of the deep research (`cockpit/research/autopsy/08_deep/held_round1.json`, `round2.json`: a
   reversal at the 5m event on a 5m zone, the previous 4H or a 1H FVG in Asia, London and New York midday) as forward test
   candidates, if the trader wants them judged: the detector needs a level take engine for the indicator levels first, and
   they would run beside the families, never on the account, until 60 percent on 30 forward trades.
3. Families judged on R per trade across 1R, 1.5R and 2R targets, not on the win rate alone (stage 2 of the deep research
   read them: 1R +0.24R, 1.5R +0.42R, 2R +0.41R, the next level +0.48R a trade on the families' trades).
4. The 12 candidates of `04_setups/candidates.json`, if the trader wants the detector to run them.
5. The Improve page's Run the backtest is not wired to the eight families yet.

## The deep research (2026-10-25 night, branch `deep-research`, done)

One program in seven stages, the rules in `00_rules.md` "The deep research" written before the runs, the answers in
`cockpit/research/autopsy/07_scenarios/deep.md`, the scripts and tables in `cockpit/research/autopsy/08_deep/`, the data in
`%LOCALAPPDATA%/nexus-cockpit/research/deep/`, all of it on the Research page. The hold out was every fourth week of the four
years, never read while learning, read once per round. What it found: the map holds 1.17 million level takes and 164,000
session takes in four years, eight of ten turn within ten minutes and the median turn runs 1.1R, so every level wins 41 to 43
percent raw at 1.5R. The search with four conditions kept 1,692 rules at 60 percent on the learning set, which made 44
percent on the hold out (54 for the rules of 200 trades or more), and the system with them passed fewer accounts than the
families alone. The ten changes from the families' winners and losers held nothing. The retracement entry wins 36 percent
as a trigger. Two rounds added nothing on the hold out and the loop stopped. Nothing changed the detector: the eight families
run paused as they were, the forward record is the last judge, and the hold out survivors are candidates only the forward
record can judge.

## The scenario research (2026-10-25, running)

The trader's seven scenarios, written in `00_rules.md` before the run: the overnight level, the open inside yesterday, the
day's sequence, the retracement entry, the trigger, the depth of the sweep, the regime. Each is tested alone on the four
years 2022-04-25 to 2026-04-25 and on the six exam months apart, at 1R, 1.5R and 2R, by window, against random, one trade per
coin at a time, and only a scenario that holds alone is combined with one condition from another. The script:
`research/autopsy/03_judge/scenarios.py`, its report `research/autopsy/07_scenarios/scenarios.md` (on the Research page).
The account simulation: `research/autopsy/06_picks/accounts.py` (the eight families, one trade at a time on the account, 1R a
trade, the day stopped after 1R lost: 80 accounts in the four years to today, 76 passed, 3 failed, 1 open, 1,827 trades at
57 percent, a pass in 18 days on average).

**What it found (2026-10-25 evening):** no scenario alone is a setup. The 148 variants sit between 34 and 50 percent at
1.5R on the four years (random about 40), at 1R about 49. The overnight level turns as often as any other level (42
percent), the 5m and the 15m trigger win the same (41), the 5m confirmed by the 15m no more, deeper sweeps turn no more
often, the Daily regime moves the rate by one point, the retracement read as a condition 42 to 44. The stop is not the lever
either: on 49,011 takes with every stop known, the sweep stop wins 41.3 at 1.5R, the zone stop 40.1, the 15m swing stop 40.3.
The 60 percent of the families comes from the selection (two or three conditions at once in one window on one level), so
the full search runs on the rebuilt base with the scenario columns as conditions, its shuffled control beside it, judged on
the exam. The 98 setups judged again on the rebuilt base: the same numbers to the fourth decimal (5 of 98 at the bar on
the four years to today).

**The loss autopsy loop** (`00_rules.md`, "The loss autopsy loop", `03_judge/loss_autopsy.js` and `lessons.py`, the
report `07_scenarios/lessons.md`): every losing take of the four years read on the 5m candles (the stop wicked or closed
through, price back at the entry within 3, 6 or 12 candles, the target within 48 candles after the stop, the turn never a
turn, the best excursion), ten lessons in the trader's words with three fixed values each, tested alone on every take, on the
families and on the scenarios with the shuffled control, combined only when held, the exam read once per round, the
accounts after the kept lessons, five rounds at most. Nothing changes the detector by itself. **Its result:** no lesson
holds. Of the losers, the stop was wicked in 25 percent, price came back to the entry within 6 candles in 17 percent, the
turn was never a turn in 38 percent, the best excursion reached 1R in 16 percent. A wider stop lifts the pool by a point or
two and costs the families five. Taking 1R lifts the win rate nine points on real and on shuffled outcomes alike (the payoff,
not an edge) and the families with it reach 53 percent on the exam. The loop stopped after one round. On the exam months
the families' trades put through the account simulation give 5 accounts, 3 passed, 1 failed, at 44 percent won.

**The full search** (`07_scenarios/search.md`): 187 million rules tried on the four years with the scenario columns as
conditions, 187 kept at the bar against 29 on shuffled outcomes. On the exam 12 of 187 reach 60 percent with 10 trades,
about what chance gives (10 expected at the exam pool's 41 percent), and all 179 rules with exam trades together make 3,896
exam trades at 39.6 percent. The four years hold structure the shuffle does not, but it does not carry into the next six
months. Nothing from it goes live; the 12 are in `04_setups/candidates.json`, not run.

How it was built: four new window pairs in the engine (`Asia|gap`, `London|gap`, `NYAM|gap`, `NYPM|gap`, the range since the
previous session's end as the reference), labelled alone (`LABEL_PAIRS`, rows `session-edge2/v7-gap`), base L rebuilt with
the scenario columns (`openPosPD`, `seqLondon`, `seqNYAM`, `m5Before`, `depthAtr`, `R_sweep_R1`, `ROWS2_EXTRA`,
`AUTOPSY_START`, the master tables of `edge/v2` through `EDGE_OUT`), rows of pairs the engine no longer has skipped.

## Decisions

**2026-10-25 night, the deep research.** The trader asked for one program in seven stages (the map of every level in every
window, the winners against the losers of the families, the search on the pairs without a setup, the retracement entry as a
trigger, the changes one cause at a time, the rounds, the system). Alternatives weighed: (a) another search on the four years
judged on the six exam months, rejected because those months were read by three searches on 2026-10-25 and are used up as a
hold out; (b) the forward record alone, rejected as the only judge because it holds a few weeks of trades and the trader asked
for the four years to be read; (c) a hold out cut from inside the four years by a rule written before any search, every
fourth week, never read while learning, read once per round: chosen, with the plain statement that it shares its regimes
with the learning set and that the forward record stays the last judge. The indicator levels (equal highs and lows, Liquidity
Swings, S/R channel edges, FVG and order block edges, the previous 4H and week) get a base of their own, read from the master
dataset, because the window rows know only the session, day and overnight references.

Written here before they are built, with the alternatives and the reason. The ones of 2026-10-25: the level rules above; the
four years moved back six months to make an exam; the early take removed; the old setups archived and the detector given the
eight families, paused; the research records of before deleted from the repo (git keeps them), the builders kept.
