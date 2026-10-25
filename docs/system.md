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

1. The forward record on the fixed engine, from 2026-10-25: the only honest hold out left. Weeks, not hours.
2. The robustness test against the judge's minimum (flagged 2026-10-25), rewritten before the next search.
3. The scenario research, each scenario written in `00_rules.md` before its run: the overnight extreme as a level of its own,
   where the window opens inside yesterday's range, the day's sequence of sessions, the bias alignment as a family, the
   retracement entry as the trigger, the trigger's timeframe, the windows beyond the killzones in their own right, the trap turn
   by session, the day of the week and the regime, the depth of the sweep.
4. Families judged on R per trade across 1R, 1.5R and 2R targets, not on the win rate alone.
5. The Improve page's Run the backtest is not wired to the eight families yet (it judged the first search's setups again,
   and those left with the broken levels). Pressed, it says so and does nothing. The families' trades are rebuilt with
   `cockpit/research/autopsy/04_setups/found_l.js` and loaded with `04_setups/import_found.js`.

## Decisions

Written here before they are built, with the alternatives and the reason. The ones of 2026-10-25: the level rules above; the
four years moved back six months to make an exam; the early take removed; the old setups archived and the detector given the
eight families, paused; the research records of before deleted from the repo (git keeps them), the builders kept.
