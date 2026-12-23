# The method behind Blind Trial, with its sources

Read on 21 December 2026. Where a number could not be confirmed in the original, it says so.

## The sources

| Source | What it prescribes | Its numbers |
|---|---|---|
| Kevin Davey, Building Winning Algorithmic Trading Systems (Wiley, 2014) | Goals before code. A monkey test: random entries, random exits, both. One walk-forward, never tweaked. Monte Carlo on the trade order. Months of incubation | Beat random in at least 70 of 100 runs. Return to drawdown of 2 or more. 1,000 Monte Carlo runs. 30 to 100 trades a rule. From a review and podcasts, not the book itself |
| Robert Pardo, The Evaluation and Optimization of Trading Strategies (Wiley, 2008) | Walk-forward: tune on one window, test on the next unseen one, judge only the joined unseen results | Walk-forward efficiency of 50 percent or more. A run is void if one trade or period makes over half the profit. From TradeStation's guide, not Pardo's text |
| Bailey, Borwein, López de Prado and Zhu, The Probability of Backtest Overfitting (J. Computational Finance, 2017) | Keep every variant's results. Split the history into blocks and measure how often the best variant on one half ranks below the middle on the other | 16 blocks. An overfit search scored 74 percent, a real effect 13 percent |
| Bailey and López de Prado, The Deflated Sharpe Ratio (J. Portfolio Management, 2014) | Judge a result against the best that luck gives for the number of tries. Plan the tries before | Pass at 95 percent |
| Harvey, Liu and Zhu, ...and the Cross-Section of Expected Returns (Review of Financial Studies, 2016) | Correct for every test already made | t above 3.0, not 2.0, after 316 tested factors |
| Harvey and Liu, Backtesting (J. Portfolio Management, 2015) | Turn the Sharpe into a t and adjust it for the number of tests | A flat 50 percent haircut is wrong |
| White, A Reality Check for Data Snooping (Econometrica, 2000). Sullivan, Timmermann and White (J. Finance, 1999) | Count the whole search when judging the best rule | 7,846 rules on 100 years of the Dow. The best held for 90 years and faded in the 10 unseen years |
| López de Prado, Advances in Financial Machine Learning (2018) and The 10 Reasons Most ML Funds Fail | "Backtesting is not a research tool." Report every try. Purge trades that overlap the test. A second model may only skip a trade, never make one | About 20 rounds of test and tweak give a false find at the 5 percent level |
| J. Scott Armstrong, Judgmental Bootstrapping (Principles of Forecasting, 2001) | Fit a simple model to an expert's own calls, then apply it the same way every time | The model beat the experts in 8 of 11 studies. No study of traders found |
| FPFX Tech data, reported by Finance Magnates (September 2024) | The base rate of prop accounts | 300,000 accounts at 10 firms. 14 in 100 passed. About 7 in 100 ever got a payout |

## How Blind Trial uses them

- **Theory first and a frozen card:** López de Prado, QuantConnect's research guide.
- **The bar before the result, few tries:** Davey, the deflated Sharpe paper.
- **The code agrees with his calls:** Armstrong.
- **Random entries beside every number:** Davey's monkey test, White.
- **Unseen days judge, once:** Pardo, Sullivan, Timmermann and White.
- **No lucky month carries it:** TradeStation's rule.
- **The count of tries printed:** Harvey and Liu, Bailey and López de Prado.
- **Accounts by Monte Carlo:** Davey.

The bar of t 2.5 by whole days on the Study weeks, with the strict reading spent on the unseen steps, comes from the
lab's own audit of 21 December 2026: a bar for 271 tries on the finding step left a true +0.20R edge about 18 chances
in 100 to show.

## Five ways a test fools people

1. Keeping the best of many variants. The best of many looks good by luck alone.
2. Reusing the unseen days. Once looked at and adjusted, they are study days.
3. Too few trades, or one lucky stretch carrying the result.
4. Lookahead, and trades that overlap the days that built the rule and the days that check it.
5. A result that does not survive a change of market. Strong rules for 90 years faded in the next 10.

## How the chart itself is checked

Nobody can hand over the right picture of a chart, so no test can compare with "the answer". Testers call this the
oracle problem. Three ways around it, all used on this chart:

- **Two builds compared.** A fresh agent that never read the platform's code rebuilds each drawing from the raw minutes,
  and the two must agree (Barr and others, The Oracle Problem in Software Testing).
- **Rules that always hold.** The same moment looks the same however it is reached, nothing after the moment shows,
  and live equals replay (Segura and others, A Survey on Metamorphic Testing).
- **Planted faults.** A fault is put into a copy of the chart on purpose. A check that does not see it is not a check.

TradingView's own pages on repainting say why this matters: a value read from a higher timeframe's open candle can
change, and a script can leak a later candle into the past.

## Links
- https://discovery.ucl.ac.uk/id/eprint/1471263/1/06963470.pdf
- https://eprints.whiterose.ac.uk/110335/1/segura16-tse.pdf
- https://www.tradingview.com/pine-script-docs/concepts/repainting/
- https://www.luxalgo.com/library/indicator/smart-money-concepts-smc/
- https://www.luxalgo.com/library/indicator/fair-value-gap/

- https://algoadvantage.substack.com/p/036-kevin-davey-part-i-its-all-about
- https://help.tradestation.com/09_01/tswfo/topics/walk-forward_summary_out-of-sample.htm
- https://www.davidhbailey.com/dhbpapers/backtest-prob.pdf
- https://www.davidhbailey.com/dhbpapers/deflated-sharpe.pdf
- https://ideas.repec.org/a/oup/rfinst/v29y2016i1p5-68..html
- https://people.duke.edu/~charvey/Research/Published_Papers/P120_Backtesting.PDF
- https://bashtage.github.io/kevinsheppard.com/files/teaching/mfe/advanced-econometrics/Sullivan_Timmermann_White.pdf
- https://www.garp.org/hubfs/Whitepapers/a1Z1W0000054x6lUAA.pdf
- https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/93-JSA-Judgmental-Bootstrapping-Inferring-Experts-Rules-for-Forecasting.pdf
- https://www.quantconnect.com/docs/v2/cloud-platform/backtesting/research-guide
- https://www.tradingview.com/news/financemagnates%3A3a251e333094b%3A0-exclusive-only-7-of-300-000-prop-trading-accounts-achieved-payouts/

## Blind reading

Found on 23 December 2026. Only the search summaries were read, not the full papers.

- **A model remembers prices it was trained on, and asking it not to look ahead does not stop that.** Names can often be
  rebuilt from small clues, so hiding them helps and is not perfect. Lopez-Lira, Tang and Zhu, "The Memorization Problem",
  https://arxiv.org/abs/2504.14765v2. Gao, Jiang and Yan, "Detecting Lookahead Bias in LLM Forecasts",
  https://arxiv.org/pdf/2512.23847. So the days hide the market, the date and the price level, on the server.
- **A model that reads candle pictures can look right by following the trend.** https://arxiv.org/pdf/2606.17423. So an agent
  is held against random entries and against the plain trend.
- **Models misread numbers off charts.** https://www.alphaxiv.org/abs/2607.15414. So Claude reads numbers from the code.
- **Few tools, short answers, clear errors** make an agent faster and more often right.
  https://www.anthropic.com/engineering/writing-tools-for-agents. So one command with short lines.
