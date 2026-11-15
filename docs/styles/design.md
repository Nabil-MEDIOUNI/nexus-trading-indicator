# Trading styles on the Cockpit: the design

Status: a design for the trader to approve. No code yet. Worked in `play-styles` (branch `styles`), brought into the main
folder only on the trader's word. The wickless branch rebases onto it after.

## The aim

One platform, three styles: **Quick** (minutes), **Intraday** (inside a session or a day) and **Multi-day** (days), named so since
2026-11-15 (Scalp, Day and Position before; their keys scalp, day and position stay, so every stored trade keeps its style). Each style
has its own rules and its own bar. All three share the big rules. An idea, a setup, a trade and a finding each belong to
exactly one style. The top bar's switch always holds one style, and the Accounts page says the styles side by side.

## What is shared, what is per style

| Shared by every style (one code, one rule) | Per style (one profile record) |
|---|---|
| The account: 1 percent risk, the day stop at 1 percent, +10 percent passes, -6 percent fails | How long a setup is seen before its order (the forming time) |
| Everything in R, fees never | How fast a trade may close, and its longest hold |
| The strict player (`lab_result.py` `play_strict`) and its JS twin | The order type and the fill model (a market at a close, a stop or limit at a price, the tape for Scalp) |
| The level ledger, no lookahead, the engine | The timeframes: bias, setup, trigger |
| The research honesty rules, the sealed year | How often the detector looks, and how loud its alert is |
| A trade runs to its stop or its target (the trader, 2026-11-08) | Trades a year expected, and the bar to accept a setup |

How professional platforms do it: every order and signal carries its strategy's id (NautilusTrader, QuantConnect LEAN),
each book has its own limit under one account limit (pod desks), and journals show one dashboard with a style filter
(TradeZella, TradesViz). Two strategies that cannot see each other on one instrument end in a position nobody meant
(NinjaTrader's own support says so). The sources are in the skill's `references/trading-styles.md` and at the end.

## The style profile

One file, `cockpit/styles/styles.json`, read by the server, the page, the detector and the research tools. Never a
number of a style written anywhere else.

```json
{
  "scalp":  { "name": "Quick",  "forming_min": 0,    "fast_close": { "within_min": 2, "max_share": 0.5 },
               "max_hold_h": 2,   "order": "stop",   "fill": "tape", "tf": { "bias": "1h", "setup": "5m", "trigger": "1m" },
               "detector_s": 5,   "alert": "now",    "trades_a_year": 150 },
  "day": { "name": "Day", "forming_min": 15,   "fast_close": { "within_min": 15, "max_share": 0.15 },
               "max_hold_h": 36,  "order": "market", "fill": "1m",   "tf": { "bias": "1d", "setup": "15m", "trigger": "5m" },
               "detector_s": 60,  "alert": "forming", "trades_a_year": 100 },
  "position":   { "name": "Multi-day",   "forming_min": 1440, "fast_close": { "within_min": 240, "max_share": 0.05 },
               "max_hold_h": 672, "order": "limit",  "fill": "1m",   "tf": { "bias": "1w", "setup": "1d", "trigger": "4h" },
               "detector_s": 300, "alert": "digest", "trades_a_year": 40 }
}
```

Each style's bar in words lives in `docs/the-bar.md` (one section a style), and `cockpit/tests` holds the file and the
doc to the same numbers.

## One account, three styles: the day and the positions

1. **One day stop for the account**, as today: closed R plus the open loss of the day, every style summed.
2. **A risk budget per style inside it.** Day and Position trade at 1 percent. Scalp trades at a smaller risk
   (proposed 0.25 percent), so one scalp loss never ends the day for a London setup. The budgets are in the profile.
   The trader decides the numbers.
3. **One position per coin.** The slower style wins: a Scalp signal against an open Day or Position trade on the same
   coin is skipped and said so. The same direction on coins that move together (BTC and ETH) counts as one risk.
4. **One trade per event.** When two styles fire on the same level taken, the trade goes to the slower style.
5. **A Position trade's open loss** counts toward the day it happens in (Kraken counts it so). To be confirmed by the
   trader.

## What changes, page by page

| Where | Today | With styles |
|---|---|---|
| The top bar | none | one switch: Scalp, Day, Position, with no All (2026-11-13). One style is always chosen, Day at first. Kept per browser. The account strip always shows the whole account |
| Live | forming rows, entry rows | the same, filtered. Scalp: the order ready to place in one click, an alert at once. Position: a digest at the candle's close |
| Backtest | the idea filter | the top bar's switch is its style filter (one control, one state), each idea named with its style, the style's bar shown at the top of its list |
| Forward | one list | filtered by style, each style judged by its own bar |
| Statistics | one view | the chosen style's numbers only |
| Accounts | one view | always the whole account (it holds every style), with one small table by style and each trade's style beside its setup |
| Chart | one set of indicators | the style's own timeframes first in the timeframe row, a trade's own indicators as today |
| Help | how it works | one page a style: what it is, its bar, how its trades are entered |
| Settings | one risk | the risk budget of each style |

## Under the hood

- `styles.json` and a small reader on each side (`server/styles.py`, `engine/styles.js`), with a test that both read
  the same.
- Every setup (`setups.json`), finding, forward trade and journal trade gets `style`. A trade without one is a Day
  trade (everything that exists today), so nothing of idea 1 changes.
- The detector (`detect-live.js`) runs once per style at that style's pace, and tags what it finds. Scalp needs the
  price stream, Day and Position the closed candles they read today.
- The strict player takes the style's fill model: the stop entry (already built), and the longest hold as the point where
  a trade is read as still open, never closed by the clock.
- The JS twin (`engine/position-play.js`) gets the same stop entry, and `live-vs-backtest.js` runs once per style.
- The research: every idea's `prompt.md` names its style, `post_books.py` posts it, the skill's intake asks it first.

## The order of the work

1. This design, approved.
2. The profile file, the readers, the tests. The style on every record, with idea 1 as Day.
3. The switch and the filters on Backtest, Forward, Statistics, Accounts. Done 2026-11-12 (`web/style-switch.js`, `e2e/styles.spec.js`). The style's bar stands at the top of the Backtest list, and Help has one part for the styles.
4. The risk budgets and the position rules, with tests on the account.
5. The detector per style, Live per style, the alerts.
6. Help, the speed checks (each page and switch timed), every suite, a fresh review.
7. Into the main folder on the trader's word. Then `wickless` rebases onto it.

## Open, for the trader

1. The Scalp risk budget (0.25 percent proposed) and whether the budgets may add up to more than the day stop.
2. Whether a Position trade's open loss counts toward the day stop.
3. No time exits in any style (the rule of 2026-11-08), so "longest hold" only marks a trade as still open in the
   numbers. Or a time limit for Scalp only.
4. Scalp orders: one click from the alert now, automatic on Kraken later.

## Sources

- NautilusTrader strategies and execution: https://nautilustrader.io/docs/latest/concepts/strategies/ , https://nautilustrader.io/docs/latest/concepts/execution/
- QuantConnect LEAN framework: https://www.quantconnect.com/docs/v2/writing-algorithms/algorithm-framework/overview
- NinjaTrader, two strategies on one instrument: https://forum.ninjatrader.com/forum/ninjatrader-8/platform-technical-support-aa/1186440-execute-2-different-strategies-on-the-same-instrument
- NinjaTrader workspaces: https://ninjatrader.com/support/helpGuides/nt8/workspaces_menu.htm
- Pod desks, limits per book: https://resonanzcapital.com/insights/systematic-multi-strategy-vs.-discretionary-pod-platforms-different-engines-different-risk
- Daily loss limits in R, a soft line then a hard stop: https://nexusfi.com/a/risk-management/daily-loss-limits
- TradingView, alerts once per bar close: https://www.tradingview.com/support/solutions/43000474415
- TradeZella strategy tags: https://intercom.help/tradezella-4066d388d93c/en/articles/7190691-analyzing-tags
- Sharpe across horizons (Lo 2002): https://rpc.cfainstitute.org/research/financial-analysts-journal/2002/the-statistics-of-sharpe-ratios
- Kraken Prop rules: https://www.kraken.com/legal/program-rules
