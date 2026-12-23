# Where we are, for a new session

Read this first, then `reading-days.md`. Change it in the same turn whenever something here changes. Last change: 23 December 2026.

## What we do
He and Claude read blind days together in his Chrome. The code draws the closest demand and supply to price, he confirms or
corrects by number, and each answer is saved. The rule is code, never a model's opinion.

The path: 1 zones judged on many days (at least 30 answers). 2 each correction fixes the rule, not one chart. 3 the code
alone on unseen days. 4 the next pieces the same way: the turn, the entry, the stop, the target. 5 years of days, then Kraken
accounts, then a setup that warns him live.

## How he wants it
- His words lead: "up to weekly", "down to 1h". One timeframe at a time, lower only on his word. Never zones stacked.
- After "open a new random day", clean up, open it and wait. No trade plan until he asks.
- Fit the view first (`go --tf 4h --show 70`). Short messages, trading words, the two edges of each zone, a doubt said plainly.
- A move to the next timeframe with no correction has been taken as a yes. Say so when you save it.

## Where everything is
| What | Where |
|---|---|
| His rule for a zone, and the lessons | `reading-days.md` |
| The rule as code | `cockpit/engine/supply-demand.js`, its test `cockpit/tests/supply-demand.test.js` |
| His answers with their candles (the answer key) | `cockpit/data/playground/zones.jsonl` (`playground.py zones` counts them) |
| Claude's commands on his chart | `python cockpit/tools/playground.py -h`, `where` says the day on his screen |
| Every word he said, and his rules | `~/.claude/requirements/` |

## Open now
1. **Claude recognises charts from memory.** He said: "we can't have that no more we should solve it now". Measured before: from
   52 weekly candles a fresh Claude named market and date on 21 of 21 days, from 60 daily ones 17 of 21, from 60 of 4H 5 of 21.
   Being built: a wall in `playground.py`, so its answers hold nothing a chart is known by, measured again after. Until it
   stands: `near` draws on the weekly and daily, and Claude takes no candles, no `read` and no screenshot of them. Never open
   the sealed record. A day that is recognised is said so and dropped, its market and date never named.
2. Two rules agreed but not in the code yet: a supply starts at the latest turn, not at older candles in the same place. A
   pause inside a range that price has not left is no zone. Both rest on his short "alright" and "great".
3. Nothing of 23 December after commit `1797168a` is committed. It needs clean full runs: unit, server, lint, every browser
   file. One server test failed in the last run (`test_exam_ledger`, a double click on the exam), cause not known yet.
