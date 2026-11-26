# The trading styles: what each knows about execution

The trader day trades: every idea is held to the criteria of `SKILL.md` (forming minutes before the entry, holds of
hours and 36 hours at most, stop or target only, the universe as the trade target). This file keeps what professionals
know about execution in each style, so an idea's orders and fills are modelled right. It never adds a bar of its own
and never replaces a line of the criteria. The Cockpit's styles and their numbers are in `cockpit/styles/styles.json`
(`docs/styles/design.md` of the project).

## Quick (minutes, key scalp)

A target of about one average bar, risk about the same, often in and out within a few bars. Al Brooks: most traders
should not scalp, a 1m scalp "bleeds to death from a thousand papercuts" unless the win rate is high and the target is at
least one average bar. The edge per trade is small, so execution decides it.

- Hours: liquidity and tight spreads while London and US stocks are open. On Kraken BTC, US hours hold a large share of
  the day's movement. Weekends and US holidays are thinner.
- Orders: a stop entry fills at or worse than its price. Model the fill at the worse of the trigger and the minute's
  open, plus slippage, on the entry and the exit. Ties inside a 1m candle go against the trade. No partial fills.
  Kraken spot has no bracket order: a conditional close attaches one exit, so the second leg must be managed.
- Prop rules: Kraken Prop has no minimum hold, no consistency rule, news allowed, but bans strategies hard to copy live
  and any latency edge, and may add latency to orders. Firms that ban "tick scalping" draw the line at trades under
  about 2 minutes making most of the profit.

For an idea with very short trades, test its execution before believing it: a slippage sweep of 0, 0.05, 0.10 and 0.15R
a trade, positive at 0.10R or more, and a late entry test (the order one minute late). The forming and hold criteria
still apply.

## Intraday (a day trade, key day)

Opened and closed within the day, minutes to hours. The higher timeframe sets the bias, the window the setup, 1m to 5m
the trigger. Losing is the base rate (under 1 percent of Taiwan's day traders kept an edge over 15 years).

- Timing: the killzones of London, NY AM and NY PM (New York time, with Berlin beside it). The US hours carry the most
  movement.
- Orders: the stop beyond the structure that proves the idea wrong. A late entry pushes the stop away and shrinks the
  target in R.
- Risk: BTC and ETH move together: two markets the same way are about one risk.

This is the trader's style. Its bar is the aim of `SKILL.md`.

## Multi-day (days, key position)

2 days to 4 weeks, the weekly chart for bias, the daily for the setup, the 4H or 1H for the trigger. It suits trends and
fails in ranges. Linda Raschke buys pullbacks in a trend 2 to 5 days after a swing high.

- Orders: stops on structure, wider stop and smaller size in wild markets.
- Risk: open swing trades on markets that move together add up. Kraken counts open losses in the day's loss.

A position idea holds past the trader's hold criterion: it is studied only if the trader asks for it.

## Honest testing for every style

Count every variant tried, judge by whole days resampled, read the result split by regime (bull, bear, range), walk
forward with windows of 30 trades or more (`research-protocol.md`).

## Sources

- Al Brooks, rules for scalping: https://www.brookstradingcourse.com/es/operacoes-ao-vivo/rules-for-scalping/
- The trader's equation (Topstep): https://www.topstep.com/blog/the-traders-equation-should-i-take-this-trade
- Barber, Lee, Liu, Odean, day trading skill over 15 years: https://econpapers.repec.org/RePEc:eee:finmar:v:18:y:2014:i:c:p:1-24
- Bitcoin intraday liquidity and spreads: https://arxiv.org/pdf/2109.12142
- Kraken BTC hours, weekends and holidays: https://cryptoslate.com/crypto-never-closes-but-bitcoin-ethereum-xrp-and-solana-now-move-on-wall-street-time/
- Kraken Futures order types: https://docs.kraken.com/api/docs/futures-api/trading/send-order
- Kraken spot conditional close: https://support.kraken.com/articles/360038640052-conditional-close
- Kraken Prop program rules: https://www.kraken.com/legal/program-rules
- Alpha Futures, tick scalping: https://intercom.help/alpha-futures-limited-f14467eeaf9c/en/articles/9508585-prohibited-trading-practices
- Stop entry fills logged live: https://www.mql5.com/en/blogs/post/775605
- Fill prices on bar data (NautilusTrader): https://nautilustrader.io/docs/latest/concepts/backtesting/fill-prices-and-matching/
- Raschke swing rules: https://www.traderslog.com/swing-trading-rules
