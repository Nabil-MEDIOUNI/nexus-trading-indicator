# Nexus Trading Project

Owner: Nabil Mediouni. Goal: pass the 5,000 USD prop evaluation, activate the funded account, receive the first payout. Everything here serves that goal.

Write in plain English. Never use an em dash. Use Berlin time when giving clock times.

## Repo layout

This file lives in the `nexus-trading-indicator/` git submodule. Everything project-related is inside it. Paths below are relative to it.

| Path | What it is |
|---|---|
| `src/nexus-indicator.pine` | The whole indicator, one file, Pine v6. |
| `scripts/validate-pine.sh` | Run after every Pine edit: `bash scripts/validate-pine.sh` |
| `scanner/` | Local web app (plain scripts, no build): engine (`engine.js`, `killzones.js`, `setups.js`, `live.js`, `zones.js`), journal logic (`outcome.js`, `journal-core.js`, `autopsy.js`), UI (`index.html`, `style.css`, `*-ui.js`, `chart.js`, `app.js`), `server.py`, `tv-bridge.js`. |
| `scanner/tools/` | CLI tools: `backtest2.js`, `review.js`, `control_sweep.js`, `check_norepaint.js`, `parity_table.js`, `evolve.js`. |
| `scanner/research/` | Edge research and studies (they write `docs/research/`). |
| `scanner/test/` | Unit tests (`*.test.js`), `test_server.py`, saved candles in `fixtures/`. |
| `scanner/trade-journal/` | The trader's journal, screenshots, TradingView drawing records and reviews. Not in git. |
| `docs/` | `trading-rules.md`, `scanner.md` (the scanner in full, including the detection changelog), `research/` (generated studies), `diagrams/` (Mermaid `.mmd` plus PNG). |
| `e2e/` | Playwright browser tests. Each test starts its own server with a temporary journal. |

Outside the submodule, in the parent folder: `.agents/skills/` (project skills, linked into `.claude/skills/` so Claude finds them) and a one-line `CLAUDE.md` that imports this file. The submodule has its own commits (conventional commits, husky and commitlint). Commit inside it first, then update the pointer in the parent repo.

Current uncommitted work in the submodule: session box history limit split out from the pivot line limit in the Pine indicator, plus the whole scanner, docs and e2e folders.

## 1. The Nexus indicator

TradingView overlay, `NEXUS`. It draws observations. The trader makes every decision.

Modules:
- **Market structure**: internal and swing HH / HL / LH / LL. Wick or body pivots. Pivot length is 8 below 1H and 10 at 1H and up.
- **CHoCH / BOS**: confirmed structure breaks with sensitivity and display limits.
- **EMA channel**: fast and slow EMA. Execution confluence only, never the Daily bias.
- **Sessions**: Asia, London, NY AM, NY Lunch, NY PM boxes, midpoints, high/low extensions. Default timezone America/New_York.
- **Previous-period levels**: previous Daily, 4H and Weekly high and low.
- **Equal highs / lows**: ATR-based sensitivity.
- **Market Direction Table**: rows for Weekly, Daily, 4H, 1H, 15m, 5m, 1m. Each row shows internal structure, swing structure, EMA state and session context, built with `request.security`.

Pine rules that must hold:
- Never delete or reorder an `input.*`. TradingView maps saved settings by position, so new inputs go at the end (see the "declared last" comment near `ses_box_limit`).
- Indicators use `lookahead_on` for higher-timeframe data. Strategies use `lookahead_on` plus a `[1]` shift.
- The table is a thin projection of existing modules. Do not write a second copy of any logic for the table.
- Continuous signals (EMA) show live values. Discrete events (CHoCH, BOS) show only on a confirmed bar. Guessing an event mid-bar causes false signals.
- The drawing and the table must use the same pivot length.
- TradingView limits: 500 lines, 500 labels, 500 boxes. Session box history is capped separately from session pivot lines.

## 2. The Nexus scanner

Everything in detail, with the numbers and the detection changelog, is in `docs/scanner.md`. Read it before touching detection. The flow is in `docs/diagrams/scanner-detection-flow.png`.

**Run and test.** `python scanner/server.py 8000` (or `npm run dev`; `npm start` serves the minified production bundle), then open `http://localhost:8000`. Run `npm run watch` in a second terminal to get Windows alerts, auto-journaling and settling while the browser is closed (see `docs/scanner.md`). Hot reload is on: saving a file in `scanner/` updates the open page (`NEXUS_DEV_RELOAD=0` turns it off, the e2e servers do). Tests: `npm run test:scanner` (202 unit tests), `npm run test:server` (77), `npm run test:e2e` (195 browser tests), `npm run lint`. Backtest: `node scanner/tools/backtest2.js --days 700`. `npm run evolve` runs an evolutionary tournament of detector settings on 700 days (train, select and holdout blocks, the current settings always kept as the control) and reports a champion only when it beats the control on data it never trained on. It never edits the detector.

**Detection (engine 2026-09-20-a, no order blocks, no FVGs).** 15 Kraken USD pairs from the trader's watchlist (BTC, ETH, SOL, XRP, DOGE, LTC, ADA, ALGO, BNB, DOT, JUP, ATOM, CRV, LINK, JTO). Killzones London, NY AM and NY PM, each compared with the previous one (Asia, London, NY AM). NY Lunch is ignored. Two default styles:
- **Sweep**: the killzone trades beyond the previous killzone's low or high, then a 5m or 15m CHoCH closes back inside its range. Gate: 1H swing agrees and neither the 15m nor the 5m EMA is against it. Entry at the confirmation close, stop just beyond the sweep extreme, target 1.5R. Grade A+ when the 4H swing is not with the trade, otherwise A.
- **Broken level retest**: the killzone breaks the previous high or low, comes back to the broken level and holds, then a 5m or 15m CHoCH or BOS in the break direction. Gate: 15m EMA at the killzone start and 1H swing agree. Stop beyond the retest wick, target 1.5R. Grade A+ when the Daily, 4H and 1H swing all agree.
- A setup is skipped when the round-trip fee would cost more than 0.15R. When two styles fire together, sweep wins over level retest. Break and continue and breakout are built but not scanned (they lost more). Confluence points do not set the grade because they did not predict outcomes.

**One trade state.** `outcome.js` `tradeState` decides where a trade stands from closed 5m candles only (entry is the close of the confirmation candle, the stop counts first, a price or the forming candle is only a hint). The table, the trade panel, the chart and the automatic settling all read it, and a saved result keeps its candle time. The address bar (`app-state.js`) holds the tab, list, filters, sort, open trade and chart timeframe, with Back and Forward.

**Live and Journaled (there is no Taken tab).** Every trade has its own unique key (coin, killzone, style, direction, day), so several trades on one coin in a day never overwrite or block each other. Rows of the same coin and Berlin day carry #1, #2 next to the coin, and a badge says where the trade came from: AUTO (found by the scanner), TAKEN, or MISSED (a setup the trader spotted that the scanner did not find, added with the Add missed trade button in Journaled; it uses risk only when the trader ticks that they took it, and it feeds the Missed by the app section of the review).
- **Live** shows only what the trader could take right now: running, inside its 60 minute window, not at its stop or target, at least 1.5R, plus the trader's own running trades. **Journaled** shows closed entries and auto-saved setups that can no longer be entered.
- Every detection is saved to the journal automatically as `source: "auto"` and never uses the trader's risk. A trade the trader takes is `source: "manual"`, and only manual trades count toward Risk today (`journal-core.js`).
- Stops and take profits are settled from closed 5m candles on startup and every minute, with or without the chart open (`outcome.js`): stop first, then target, or the 16:00 New York day end, fees included. `autopsy.js` then describes what price did after each entry (best and worst move, stop width in ATR, wick then target, near miss), shown as What happened in the trade panel and in the review. The trader is never asked who won.
- Alerts fire once per valid setup, remembered in the browser (`nexusAlerted`), so a reload never repeats one. There are no alerts for setups still waiting for confirmation.
- The TradingView buttons draw the position, open TradingView on that coin, and remove the app's own drawing. They need TradingView Desktop open with `--remote-debugging-port=9222`. Only drawings the app made are ever removed.

**Fees and results.** Fee assumption 0.05 percent per side, the Kraken perpetual futures taker rate (maker 0.02 percent, spot 0.80 percent taker so spot is not viable). The real fee is the biggest open item. Backtests (15 coins, 700 days) show **no proven edge after fees**: both default styles net -0.06R per trade, and the styles are only about 0.05R better than random entry before fees. The A+ split of the sweep (+0.05R net) is a lead, not proof. Edge research (2026-09-20) found no rule that survives holdout, older years and multiple-testing correction. Never judge anything on under about 700 days or fewer than about 100 trades.

## 3. The trading system (the rules the tools serve)

Full text and the entry checklist: `docs/trading-rules.md`.

- Daily, 4H and 1H swing structure set direction. The killzone sets timing. A closed 5m or 15m flip is the trigger.
- Three setups: Continuation, Killzone Sweep, 4H POI reversal.
- Entry only from a retracement zone. Never chase. EMA is confluence, never the bias.
- Minimum 1.5R on the first realistic target. One SL and one TP set before entry, not moved. No adding, no averaging, no overnight.
- Risk per trade: A+ takes up to 1 percent. An A setup takes less, always below 1 percent. The sum of the day's trades never exceeds 1 percent.
- Kraken prop account rules: think in percentages, never EUR or pips. 1R is 1 percent of nominal capital, which is 50 USD on the 5,000 USD evaluation. Daily loss cap is 1R. Target 3 to 4 percent a week, 1.2 to 1.5R per trade.
- Market structure means the last leg and the one before it. HH+HL is up, LH+LL is down. A live leg that breaks the prior extreme overrides.
- Psychology: no FOMO, no revenge trades, no forced trades, no risk increase after a win or a loss. No clear story means no trade.
- **Process first.** A loss where the rules were followed is a good trade. Professional trading is when losing stops changing the way you trade. The review (`scanner/tools/review.js`, `trade-review` skill) checks the process first: rules followed, and after every loss whether the size grew, the re-entry came within 30 minutes or a rule broke. One loss never changes the detector.

## 4. What we are building

1. **Payout path**: a repeatable, rule-based process the trader can follow without discretion drift. The tools remove decisions, they do not add signals.
2. **Scanner as the filter**: only valid A and A+ setups are shown and alerted. Everything else is silently dropped. The journal records everything, so a later review can check whether A and A+ match reality.
3. **Indicator and scanner stay in step**: the scanner is a port of the Pine math. When structure logic changes in one, check the other. Validate a change against real candles (the parity test, the scanner backtest) instead of reasoning about it.
4. **Strategy design**: Nexus BTCUSD strategy designs appear in the commit history (parent commit "add nexus btcusd strategy design", submodule commit "design fixed 1h target trend and staged entries"). Check `git log` before designing again. Any strategy version must keep backtests honest.
5. **Self-improving loop** (`docs/scanner.md`, section 3): every detection is snapshotted, price decides the outcome, an analyst agent reviews it, and only approved, tested changes reach the detector, recorded in the changelog with a new engine version. Rules the agent must never change: 1.5R minimum, risk per grade, 1R daily cap, killzones, no overnight, one SL and one TP.

Open items (details in `docs/scanner.md`, section 5): the trader's real Kraken fee, the 4H-not-with-the-trade grade (needs more journal trades), Daily 0.5 fib and Asia sweeps are not detectors, and the swing labels on the 15m chart could not be matched bar by bar (the Daily sequence does match).

## Working agreements

- Inspect TradingView through the MCP tools (`data_get_*`, `draw_*`, `pine_*`). Avoid screenshots and hand-rolled OHLCV math for anything numeric. Check the chart symbol first, drawings are per symbol, and only remove your own drawing ids.
- Screenshot any HTML in a real browser before sharing it.
- Diagrams live as `.mmd` under `docs/diagrams/`, rendered with the `design-doc-mermaid` skill.
- Keep markdown to `README.md`, this file, `docs/trading-rules.md`, `docs/scanner.md` and the two generated studies in `docs/research/`. Add to those instead of creating new files.
- Do not commit or push unless asked.
