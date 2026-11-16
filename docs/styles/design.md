# Trading styles on the Cockpit

One platform, three styles: **Quick** (minutes), **Intraday** (inside a session or a day) and **Multi-day** (days). Their
keys in every record are `scalp`, `day` and `position`. Each style has its own numbers and its own bar. All three share the
big rules. An idea, a setup, a trade and a finding each belong to exactly one style. A record with no style is an Intraday
one.

## What is shared, what is per style

| Shared by every style (one code, one rule) | Per style (one profile record) |
|---|---|
| The account: 1 percent risk, the day stop at -1 percent, +10 percent passes, -6 percent fails | How long a setup is seen before its order (the forming time) |
| Everything in R, fees never | How fast a trade may close, and when an open trade is read apart |
| The strict player (`lab_result.py` `play_strict`) and its JS twin (`engine/position-play.js`) | The order type and the fill model (a market order at a close, a stop or limit at a price, the tape for Quick) |
| The level ledger, no lookahead, the engine | The timeframes: bias, setup, trigger |
| The research honesty rules, the sealed year | How often the detector looks, and how loud its alert is |
| A trade runs to its stop or its target, with no time exit | Trades a year expected, and the bar to accept a setup |

Every order and signal carries its style, each style has its own risk budget under the one account limit, and one desk
shows every style with a filter. Two styles that cannot see each other on one coin would end in a position nobody meant.

## The style profile

One file, `cockpit/styles/styles.json`, read by the server (`server/styles.py`), the page and the tools
(`engine/styles.js`, the page gets it from `/api/styles`). A style's number is never written anywhere else.
`cockpit/tests/styles.test.js` holds both readers and the page's buttons to the file.

| Field | Means |
|---|---|
| `name`, `what` | the name the page shows and one line about it |
| `risk_pct` | the style's risk a trade, never above the account's 1 percent |
| `forming_min` | minutes a setup is seen forming before its order |
| `fast_close` | a trade closed within `within_min` minutes, allowed for at most `max_share` of the trades |
| `open_after_h` | hours after which an open trade is read apart in the numbers, never closed by the clock |
| `order`, `fill` | the order type (`stop`, `market`, `limit`) and the fill model (`tape`, `1m`) |
| `tf` | the bias, setup and trigger timeframes |
| `detector_s`, `alert` | how often the detector looks, and the alert (`now`, `forming`, `digest`) |
| `trades_a_year` | the trades a year the style expects |

The bar of each style in words is in the skill `studying-trade-ideas` (`references/trading-styles.md`).

## One account, three styles

1. **One day stop for the account:** closed R plus the open loss of the day, every style summed.
2. **A risk budget per style inside it** (`risk_pct`): Intraday and Multi-day at 1 percent, Quick at 0.25 percent, so one
   Quick loss never ends the day for a London setup.
3. **One position per coin.** The slower style wins: a Quick signal against an open Intraday or Multi-day trade on the
   same coin is skipped and said so. The same direction on coins that move together (BTC and ETH) counts as one risk.
4. **One trade per event.** When two styles fire on the same level taken, the trade goes to the slower style.
5. **A Multi-day trade's open loss** counts toward the day it happens in.

## Page by page

| Where | With styles |
|---|---|
| The top bar | one switch (`web/style-switch.js`): Quick, Intraday, Multi-day, with no All. One style is always chosen, Intraday at first, kept per browser. The account strip always shows the whole account |
| Backtest | the top bar's switch is its style filter, each idea named with its style, the style's bar at the top of its list |
| Forward | filtered by style, each style judged by its own bar |
| Statistics | the chosen style's numbers only |
| Accounts | always the whole account, with a table by style and each trade's style beside its setup |
| Help | one part for the styles, each from its profile |

`cockpit/e2e/styles.spec.js` holds the switch and the filters.

## Not built yet

- The account's day (`server/trader_book.py`) does not read `risk_pct`: every trade risks 1 percent. The account rules 3
  to 5 above are not coded.
- The detector (`detect-live.js`) runs once for every style. Per style, it runs at the style's pace and tags what it finds.
  Quick needs the price stream, Intraday and Multi-day the closed candles.
- `live-vs-backtest.js` runs once per style.
- Live: filtered by style. Quick: the order ready to place in one click, an alert at once. Multi-day: a digest at the
  candle's close.
- Chart: the style's own timeframes first in the timeframe row.
- Settings: the risk budget of each style.

## Open, for the trader

1. Whether the style budgets may add up to more than the day stop.
2. Whether a Multi-day trade's open loss counts toward the day stop.
3. A time limit for Quick, or no time exit in any style.
4. Quick orders: one click from the alert, or automatic on Kraken.

## Sources

- NautilusTrader strategies and execution: https://nautilustrader.io/docs/latest/concepts/strategies/ , https://nautilustrader.io/docs/latest/concepts/execution/
- QuantConnect LEAN framework: https://www.quantconnect.com/docs/v2/writing-algorithms/algorithm-framework/overview
- NinjaTrader, two strategies on one instrument: https://forum.ninjatrader.com/forum/ninjatrader-8/platform-technical-support-aa/1186440-execute-2-different-strategies-on-the-same-instrument
- Pod desks, limits per book: https://resonanzcapital.com/insights/systematic-multi-strategy-vs.-discretionary-pod-platforms-different-engines-different-risk
- TradingView, alerts once per bar close: https://www.tradingview.com/support/solutions/43000474415
- TradeZella strategy tags: https://intercom.help/tradezella-4066d388d93c/en/articles/7190691-analyzing-tags
- Kraken Prop rules: https://www.kraken.com/legal/program-rules
