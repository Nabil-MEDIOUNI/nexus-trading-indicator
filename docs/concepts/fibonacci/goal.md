# The Fibonacci of a clean higher timeframe CHoCH: the goal sheet

The trader, 2026-11-16: "study Fibonacci use yourself right now on higher time frames and entry on low, we have the tool
already, study it and make a conclusion and save the concept in main folder learnings on how to use the tool properly with
bias included and liquidity and killzones and EMAs". And: "the fib I used for clean CHoCH of higher time frame used for
internal structure, not swing leg necessarily, it can be both at the same time, but what's important used for clean CHoCH of
higher time frame". Before any new idea starts.

## The deciding test

`docs/concepts/fibonacci.md` answers each question below with numbers from `cockpit/research/concepts/fib/` run on the 73
markets of `cockpit/engine/markets.js` under the rules written in `rules.md` before the run: years 1 to 3 describe, year 4
checks, year 5 stays sealed. Each answer stands against its chance (the 0.5 is a coin flip by geometry) and the random twin,
with the count of tries, and says how to use the tool and when not to.

## The checks

| # | Check | Measure | State |
|---|---|---|---|
| 1 | Rules written and committed before any run | `rules.md` section with the clock read, a commit before the run's log | passed: f6ae87e and every later rule committed before its run |
| 2 | The leg and the fib drawn right | 20 legs drawn on the desk's replay chart, the origin, the end and the 0.5 match what code says, 19 of 20 or better | passed: 20 of 20 (calibration 3) |
| 3 | Q1: how often price comes back to the 0.5 of a clean 1H and 4H CHoCH leg before its origin breaks | rate by timeframe and clean flag, against the twin | passed: 95 percent, twin 90 to 95 (read.md, lesson section 3) |
| 4 | Q2: from the 0.5, the continuation (a new leg extreme) before the origin breaks | rate against 50 percent and the twin, years 1 to 3 then year 4 | passed: read as the continuation to -0.236, the limit at the 0.5 under chance, better than the twin |
| 5 | Q3: the lower timeframe entry at the 0.5 (the 5m CHoCH the leg's way, market and come back), stop beyond the 5m leg origin, target the leg's end, 1R or more | win rate, R a trade against chance and the twin, years 1 to 3 then 4 | passed: the 5m CHoCH entry +0.12 and +0.18R, a general mechanic |
| 6 | Q4: the context: the daily and 4H swing bias, the killzone of the touch, the EMA on the CHoCH timeframe, the liquidity taken at the origin | each split written before, its numbers on years 1 to 3 and 4 | passed: no split above chance on 54,306 trades |
| 7 | The lesson written in the main folder, with examples | `docs/concepts/fibonacci.md`: how to draw the fib (the trader's example and 6 or more atlas examples with their dates and prices), the trades (retracement, continuation), the entry methods and when each works, the stops, the targets, the context (bias, EMAs, liquidity, killzones, FVG at the 0.5), the numbers, when not to use it | passed: docs/concepts/fibonacci.md |
| 8 | The skill points at it and holds the outside research | `SKILL.md` and `trading-principles.md` name `docs/concepts/fibonacci.md`, `references/outside-research.md` is listed | passed: SKILL.md and trading-principles.md name it, outside-research.md listed |
| 9 | The main folder clean | `git status` clean in the main folder and the workspace, no stray files (`.playwright-mcp`, scratch), unit, server and lint pass, the fib test passes | open |
| 10 | The skill clean | no reference contradicts the tools of 2026-11-16 or the teacher method, every file it names exists | open |
| 11 | The new folder clean and current | `play-killzones-top-down` on the latest main commit, its desk starts, no idea files yet | open |
| 12 | A fresh reviewer finds nothing blocking | a reviewer that never saw the reasoning reads the rules, the code, the lesson and the skill changes | open |
| 13 | The prompt for the new session | given to the trader last, naming the folder, the desk, the lesson and the skill | open |

## Out of scope

A new idea, the chart drawing of the 0.5 (research only for now), the Pine script, order blocks, S/R, RSI, volume.
