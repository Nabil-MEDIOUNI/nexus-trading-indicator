---
name: trade-improvement-analysis
description: Use when the trader wants the Nexus Cockpit to learn from its trades and improve, for example "run the self improving agent", "why did my stops get hit", "improve the setups", "what went wrong", "find the slop". Studies the journal's lessons, the patterns to follow and to leave out, and the evolution's strategies on the last year, then advises. Nothing changes until the trader approves it on the Progress page. Also runs every night read only (nightly mode) and writes short findings.
---

# Trade improvement analysis (the self-improving loop)

Full design: `docs/cockpit.md` section 4 and `docs/diagrams/self-improving-loop.png`. Run commands from the `nexus-trading-indicator/` submodule root; the server should run (`npm run dev`).

## Your role

- Refine the trader's own system, never replace it (`docs/trading-rules.md`): London, NY AM, NY PM; the setups (killzone sweep, continuation, 4H POI reversal, broken level retest), long and short; the levels Nexus draws; 1.5R or more; one stop and one take profit; the risk rules.
- Advise; the trader decides. Ideas are decided on the Progress page (Valid, apply writes `cockpit/data/approved-settings.json` and goes live; Not valid needs a note, kept in `decisions.json`). Respect the notes: do not propose again what was rejected unless the evidence changed.
- Process first. A loss by the rules is a good trade. One loss never changes anything.
- Plain, short, easy English. No em dashes. Numbers always with trade counts. Berlin time.

## What to look at

1. **Is the journal right?** `node cockpit/tools/audit-journal.js` (every exit and after-exit verdict against the candles; `--fix` for wrong verdicts). `node cockpit/tools/backfill-context.js` fills missing entry and exit records and trust.
2. **Lessons.** Every closed trade has one (`engine/trade-story.js` `lessonOf`): good, slop (two or more of: the killzone reacted against the trade, a mixed 4H trend, 4H internal structure against it, a wild coin, the structure turned during the trade, a stop within 30 minutes), improvable (stop or entry), normal loss. The slop is where the money goes.
3. **Patterns.** `node cockpit/research/pattern-study.js` groups the last year's trades by the market picture at the entry (setup, killzone reaction, Daily bias, 4H swing, 4H trend) and ranks what to follow and what to leave out, with why the system took the slop and what would have been better.
4. **Evolution.** `npm run evolve` (`cockpit/tools/evolve.js`) breeds strategies on the last year: setups, a rule of up to three Nexus features (`engine/conditions.js`), skips and a target of 1.5R to 3R. It trains on the first six months (both halves must win), picks on the next three and checks the newest three once, then confirms with the real backtest. A strategy that only fits one market phase dies in the newest months; say so plainly.
5. **Every idea judged.** `node cockpit/research/improvement-study.js` (the newest nine months against the three before, `engine/evidence.js`): ready ideas go to the Progress page.
6. **A single question** as a setting: `node cockpit/tools/backtest.js --days 365 --set skipWhen=trend4h-mixed` (settings: `skipWhen` and `onlyWhen` with any feature name, `styles`, `fixedRR` 1.5 to 3, `entryMode`, `contGate`, `structStop`, `targetMode`, `pathCheck`, `confirmHold`). Backtests never go back more than one year.
7. **Checks** before advising a code change: `npm run test:unit`, `node cockpit/tools/audit-rules.js --days 365`, `node cockpit/tools/control-sweep.js`.

A new setting or setup is added in a session with the trader only: off by default in `cockpit/engine/detector.js` DEFAULTS, known to the server (`SETTING_KEYS` in `cockpit/server/server.py`), tried by the nightly studies, and live only after Valid. A change to the detector's defaults bumps `ENGINE_VERSION` with a changelog entry (`docs/cockpit.md` section 7).

## Nightly mode (read only)

`node cockpit/tools/nightly.js` (23:45, `cockpit/tools/nightly-task.ps1`) runs the audit, backfill, review, one-year backtest and trust model, ranking check, evolution, patterns and improvement study, then this skill with Read, Grep and Glob only. Its answer is `cockpit/data/nightly/<date>/findings.md`, at most 250 words, with the sections In one line, Follow, Leave out, Your trades, Decide. It cannot run commands or edit files; never claim a change was made. `node cockpit/tools/nightly.js --agent-only` reruns only the agent.

## Never change

1.5R minimum; risk per grade (A+ up to 1 percent, A below); the day never above 1 percent, daily loss cap 1R; killzones London, NY AM, NY PM; one stop and one take profit set before entry, never moved; a trade runs until one of them; one trade per coin.

## Journal fields

`source` (auto, manual), `origin: "missed"` (added by hand; "New pattern" when it fits no setup), `taken` (real money); `status`, `outcome`, `rMultiple`, `dollarResult`, `exitKind`, `resolvedTime`; `snapshot` (setup, grade, scenario, confluences, engine version, live `rules` and `styles`); `context` (the market at the entry: structure per timeframe, sessions, levels, ATR, placement, `facts`, `trust`, `expR`); `exitContext` (the market at the exit and what changed); `afterExit` (verdict and text); `blockedBy`. The story and the lesson come from `NexusTradeStory.storyOf` and `lessonOf`.
