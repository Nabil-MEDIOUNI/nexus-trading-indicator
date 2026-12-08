---
name: trade-review
description: Use when the trader asks to review journal trades, for example "I took trades this week, review them". Checks the process first (tilt after losses), then what the journal says about stops, targets and detection. For changing the detector, hand over to trade-improvement-analysis.
---

# Trade review

Review the trader's journal. Full process and reasons: `docs/cockpit.md` (section 4, the self-improving loop) inside the `nexus-trading-indicator` folder.

Run every command from the `nexus-trading-indicator/` submodule root.

## The principle first

Judge the process, never the result. A loss where the rules were followed is a good trade, and it must never be the reason to change the detection. The trader's own lesson: professional trading is not when you stop losing, it is when losing stops changing the way you trade. So read the report's **Process check** section before anything else: rules followed rate, and for every trade right after a loss, whether the size grew, the re-entry came within 30 minutes, or a rule was broken. Any tilt sign is the first thing to tell the trader, in a calm and plain way, before any talk about detection. If the process is clean and the sample is small, say so and stop. Only trades the trader took count here, never auto detections.

## Steps

1. **Fill the gaps, then run the review:** `node cockpit/tools/backfill-context.js` (with the server running), then `node cockpit/tools/review.js --no-network`. It writes `cockpit/data/reviews/<date>-review.md`.
2. **Read the report.** Process check first. Then **After the exit** (stops too tight or right, targets too close or right, from Kraken 5m candles after each exit) and **Stop and target placement** (the nearest structure level beyond each stop, in R). They describe what price did, so use them to find a repeated pattern, never to blame a single trade. Read every closed trade and the notes, open each screenshot listed (paths are relative to `cockpit/data/`). Any group under 20 trades cannot support a conclusion.
3. **Separate behaviour from detection.** Trades with rules broken are the behaviour pile. Talk about them with the trader, never use them to change detection. Skipped setups (one trade per coin) are counted apart.
4. **Judge by price.** A result is what price did. Do not re-grade a trade afterwards.
5. **Your selection versus the Cockpit.** It compares the setups the trader took with the detections left alone. It needs 20 or more trades in each pile.
6. **Missed by the app.** Trades the trader added by hand are the best evidence for widening detection. Each one carries `snapshot.classified` (why the Cockpit did not take it: gate, scenario, reward). Look for what they share.
7. **If a pattern repeats**, hand it to the `trade-improvement-analysis` skill, which tests it on the last year and puts at most one idea on the Progress page for your decision. If nothing repeats, say "not enough data yet" and name what to watch.

## Never change

1.5R minimum. Risk per grade (A+ up to 1 percent, A below 1 percent, day total never above 1 percent). Killzones London, NY AM and NY PM only. One SL and one TP set before entry. A trade runs until its stop or target is touched. One trade per coin.

## Style

Plain easy English. No em dashes. No filler. Always show the number of trades next to any result. Berlin time.
