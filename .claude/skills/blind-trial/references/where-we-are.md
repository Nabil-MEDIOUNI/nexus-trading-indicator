# Where we are, for a new session

Read this first, then `reading-days.md`. Change it in the same turn whenever something here changes. Last change: 23 December 2026.

## The point of it all
His word, 23 December 2026: "we trying to build all the neccessary scripts that in snyc and order will untimately beconmes my
eyes and hands and no need for inteliggnece no more". So every piece he sees on a chart becomes a script, and the scripts run
in his order. Claude writes the scripts and talks with him. It never decides what a trade is.

- **The playground** is the classroom: a blind day where he shows what he sees.
- **The skill** is the method and the memory between sessions.
- **The answer key** (his yes, no and corrections) is the exam every script must pass.
- **The platform** is where the scripts end up: they watch, backtest and warn him live.

## The scripts, in his order
| # | Script | Answers | State |
|---|---|---|---|
| 1 | Zones | Where are the closest demand and supply, on each timeframe? | Works, being corrected by his answers |
| 2 | Bias | Which way do the weekly, daily and 4H point? | The table reads it. Not yet held against his answers |
| 3 | Trigger | Did price reach the zone, take liquidity and turn (change of character)? | The pieces are measured. His rule is not written |
| 4 | Plan | Entry, stop beyond the level, target at the next zone, at least 1R | Not started |
| 5 | Skip | When does he leave it? | Not started |
| 6 | Proof | The same scripts over years, against random entries, on Kraken accounts | The trial runner exists |
| 7 | Live | The warning about 5 minutes before | Exists, waits for a proven setup |

A script goes on to the next one when it agrees with him on at least 9 of 10 new zones or moments it never saw, over at least 30
(Claude's proposal, he can change it). What he expects of himself: say yes or no by number, move what is wrong, say why in one
sentence.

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
1. The wall stands since 23 December (`reading-days.md`, What is blind): on a blind day Claude gets no candle, no price and no
   picture. A fresh Claude then named 0 of 42 days, and 3 of 42 after four more days were played. Never go round it.
2. Two rules agreed but not in the code yet: a supply starts at the latest turn, not at older candles in the same place. A
   pause inside a range that price has not left is no zone. Both rest on his short "alright" and "great".
3. Committed and pushed on 23 December on his word (`0cca3a11` and the commit after it, the wall). Any later push again only on his word. The GitHub repository is
   public.
