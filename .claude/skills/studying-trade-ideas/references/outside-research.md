# Outside research: the sources behind the method

What published work and practitioners say about coding liquidity and killzone setups, why tests of discretionary
concepts fail, how AI reads charts, how serious systematic researchers validate, and how traders journal losses. Each
finding names its source. Vendor pages are marked as vendor pages: their numbers are unaudited. These are sources for
definitions to test, never rules to trust. The method that uses them is in the other references.

## Contents

1. Turning ICT and smart money analysis into an objective checklist
2. Why systematic tests of discretionary concepts find no edge, and what can be fixed
3. How LLMs and AI agents read charts
4. What validation serious systematic researchers use
5. Journaling losses so they change rules

## 1. Turning ICT and smart money analysis into an objective checklist

What coded versions use as definitions:

- **Sweep.** Price trades beyond a marked level (equal highs or lows, a session high or low) by a minimum distance, then the setup needs a reversal close. Backtrex: H1 equal high or low exceeded by at least 3 pips. https://backtrex.com/en/blog/liquidity-sweep-strategy-backtest-results
- **Liquidity as a level.** The smartmoneyconcepts Python library marks liquidity where several swing highs (or lows) sit within a small range of each other (`range_percent`, default 1 percent), and records the candle that swept it. https://github.com/joshyattridge/smart-money-concepts
- **Displacement.** Backtrex: within 2 candles of the sweep, a candle closes the other way with a body of at least 70 percent of its range. The open source ICT Session Scalper Toolkit: a body larger than 1.5 times the average body of the last 20 bars. LuxAlgo: a fast one sided move that leaves a fair value gap, and a swing break made with displacement counts as a market structure shift. https://de.tradingview.com/script/2oj5G1YF-ICT-Session-Scalper-Toolkit/ and https://www.luxalgo.com/library/concept/displacement/
- **Market structure shift or CHoCH.** Break of the last swing low in an uptrend or swing high in a downtrend, ideally by a displacement close. https://luxalgo.com/library/indicator/ict-concepts
- **FVG.** Three candles where candle 1 and candle 3 wicks do not overlap. Some tools only keep a gap made by a displacement candle. https://www.tradingview.com/scripts/ictfvg
- **Entry.** A limit order at the gap's midpoint on the retest (Backtrex), not a market order at the trigger close.
- **Stop.** Beyond the swept extreme plus a small buffer (Backtrex: 5 pips beyond the swept level).
- **Target as draw on liquidity.** The nearest untouched opposite liquidity pool, with a minimum reward. Backtrex: at least 1.5R. The offbeatforex test: nearest untouched pool at least 1R away, else a flat 2R. https://offbeatforex.com/is-ict-strategy-profitable/
- **Premium and discount.** Longs only below the higher timeframe leg's midpoint, shorts only above it (offbeatforex).
- **Signal timing.** Every condition read on the last closed candle, never the forming one, to avoid looking ahead (Backtrex).

Published results, good and bad:

- **offbeatforex, mechanical bot, EURUSD 15m, one year (2025 to 2026):** 125 trades, 29.6 percent wins, profit factor 0.81, minus 15.1R. The same detectors with an AI choosing the trade (bias, draw on liquidity, A+ selection) over two months: 47 trades, 40.4 percent wins, profit factor 1.99, plus 27.6R. The AI said "no trade" on 92 percent of charts. Only the higher timeframe bias had a confidence interval clear of zero, and only just. The sample is small and the window short. https://offbeatforex.com/is-ict-strategy-profitable/
- **Backtrex sweep, displacement, FVG retest, EURUSD and gold, H1, 2019 to 2024 (vendor):** 1,247 trades, 53.2 percent wins, profit factor 1.68 inside killzones, against 1.21 on all hours. In sample 1.66, out of sample 1.71. Losing year: 2022, when false sweeps kept running. 12 variants tried. https://backtrex.com/en/blog/liquidity-sweep-strategy-backtest-results
- **Backtrex FVG retest alone in the NY AM killzone, GBPUSD, 2016 to 2026 (vendor):** minus 30.3 percent. The full sweep, shift and gap chain was not tested. https://backtrex.com/en/backtests/ict-kill-zone-fvg-gbp-usd
- **Why liquidity can work at all.** Osler found from real order books that stop losses cluster just beyond round numbers and that prices move unusually fast when they reach those levels: the stop cascade that "sweeps" describe. https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr150.pdf and Journal of Finance 58 (2003), https://doi.org/10.1111/1540-6261.00588
- **Coding chart patterns.** Lo, Mamaysky and Wang turned "in the eye of the beholder" patterns into kernel regression rules and found some patterns carry a small amount of extra information over 31 years of stocks. https://web.mit.edu/~alo/www/Papers/techanal.html

What is commonly found not to be mechanizable (offbeatforex and the ICT teaching pages above):

- Which liquidity is the draw (which pool price is heading for).
- Manipulation versus a real move (the "Power of 3" read).
- Picking the A+ setup out of many valid triggers.
- Trade management (partials, break even, runners).
- The single pattern that matters most in the two real tests is the selection, not the trigger.

## 2. Why systematic tests of discretionary concepts find no edge, and what can be fixed

- **Loose or many definitions.** Each concept has several versions across educators (LuxAlgo, TradingView scripts disagree on candle counts). Fix: freeze one written definition per concept with numbers, and count each other version as a separate try. Source: the definition spread above.
- **Market entry instead of retracement.** The coded setups that showed results enter with a limit at the gap middle (Backtrex). Fix: test limit entry at the FVG middle or the 0.5 of the displacement leg, with a fill window, beside the market entry.
- **Stops inside noise.** Backtrex's main failure was false sweeps that kept running in volatile 2022. Osler shows stops cluster just past obvious levels, so a stop at the obvious place is itself liquidity. Fix: stop beyond the swept extreme plus a buffer scaled to recent range (ATR), and check the adverse excursion of winners before choosing it.
- **Fixed R targets.** Both tests set the target at the next opposite liquidity with a minimum R and skip trades that cannot reach it. Fix: target the next untouched level and drop the trade if that level is under the minimum R.
- **Averaging every trigger.** In the offbeatforex test, all triggers lost (PF 0.81) while the selected 7 percent won. Fix: meta labeling. A first model fires on every trigger (high recall), a second model or a written score decides which to take. Lopez de Prado, Advances in Financial Machine Learning, explained at https://hudsonthames.org/meta-labeling-a-toy-example/ and https://hudsonthames.org/does-meta-labeling-add-to-signal-efficacy/. Caution: it helps most when the first model is simple, and it can overfit (https://www.quantconnect.com/forum/discussion/14706/why-meta-labeling-is-not-a-silver-bullet/).
- **Regime dependence.** Backtrex lost only in 2022. VLM research also finds chart signals work mainly in steady trends (https://arxiv.org/abs/2604.12659). Fix: report every result by regime (higher timeframe trend or range, high or low volatility) and by year, decided before the run.
- **Session filter.** The killzone filter moved profit factor from 1.21 to 1.68 (Backtrex). Windows matter more than most parameters.
- **Too many tests.** Aronson tested 6,402 rules on the S&P 500 and none survived White's reality check. The best rule's backtest was inflated by selection. https://www.oreilly.com/library/view/evidence-based-technical-analysis/9780470008744/xhtml/Chapter09.html. Harvey, Liu and Zhu ask for a t statistic above 3 when many tries are made. https://papers.ssrn.com/abstract=2513152. Fix: count every try and use a family wide test.
- **Too strict a bar.** A bar can also kill a real but small edge. Harvey and Liu show the haircut depends on the strength of the result (big for weak Sharpe ratios, about 25 percent at most above Sharpe 1). https://people.duke.edu/~charvey/Research/Published_Papers/P120_Backtesting.PDF. Fix: use one family test instead of a fixed bar on each slice, so a real effect is not split into slices too small to pass.

## 3. How LLMs and AI agents read charts

- **Simple visual tasks fail.** On counting line crossings and similar shapes, frontier models (GPT-4o, Gemini 1.5, two Claude models) averaged about 59 percent. https://arxiv.org/abs/2407.06581
- **Candlestick forecasting.** Seven VLMs against XGBoost: models do well only in persistent trends, show strong bias, and barely react to the horizon asked. XGBoost on features was steadier. https://arxiv.org/abs/2604.12659
- **Do they use the candles at all.** Martingale Doppelganger Eval: models rely on the past trend and ignore or reverse the meaning of injected candlestick evidence. https://arxiv.org/abs/2606.17423
- **Chart benchmarks.** ChartBench (includes candlestick charts) and CharXiv show large gaps to humans on reasoning questions. https://arxiv.org/abs/2312.15915 and https://arxiv.org/abs/2406.18521
- **Looking ahead through memory.** Models remember what happened after a known date and symbol. Memorization inflates apparent forecasting skill. https://arxiv.org/abs/2512.23847 and https://arxiv.org/abs/2504.14765. Masking helps only partly, models can recover the entity from small clues.
- **What works better.** QuantAgent feeds structured indicators computed from OHLC to the language model and uses images only for pattern shape. The authors argue the structured price signals are the direct route. https://arxiv.org/abs/2509.09995. FinAgent combined chart images with numbers and text. https://arxiv.org/pdf/2408.06361 (survey)
- **The practical rule.** Code measures prices, counts and levels. The model reads an image that code has already annotated (levels, swings, gaps with their prices printed), in a fixed top down order. The model never reads exact prices or counts bars from pixels. Its reads are checked against code labels on a sample.

## 4. What validation serious systematic researchers use

- **Pre-registration.** Writing the hypothesis, the data, the test and the failure line before the run is what lets a result be believed after many tries. Lopez de Prado: do not backtest until the research is complete. Bailey, Borwein, Lopez de Prado and Zhu show that a few dozen tries on a few years almost guarantee a good looking backtest at a true edge of zero. https://www.ams.org/notices/201405/rnoti-p458.pdf
- **Multiple testing.** Deflated Sharpe ratio corrects the best result for the number of tries, the sample length and fat tails. https://papers.ssrn.com/abstract=2460551. Probability of backtest overfitting via combinatorial cross validation. https://papers.ssrn.com/abstract=2326253. White's reality check (Econometrica 2000) and Hansen's superior predictive ability test test the best of a whole family against a baseline by bootstrap. https://www.econometricsociety.org/publications/econometrica/2000/09/01/reality-check-data-snooping and https://economics.brown.edu/sites/g/files/dprerj726/files/papers/2003-9_paper.pdf. The false discovery rate (Benjamini and Hochberg 1995) bounds the share of kept rules that are luck when several are kept at once. Harvey, Liu and Zhu apply it to trading factors and ask for a t statistic above 3. https://papers.ssrn.com/abstract=2249314
- **Walk forward does not catch selection across families.** Running walk forward on many templates and keeping the best walk forward curve moves the overfitting up one level. The family wide test and the register of tries are still needed.
- **Whole period resampling.** Observations of one day move together, so a bootstrap of single events understates the noise. Block or whole day resampling keeps that link.
- **Walk forward, Monte Carlo, incubation.** Kevin Davey's process: write goals first (drawdown, minimum trades), walk forward, Monte Carlo resampling of trades for drawdown and return ranges, then live incubation. https://www.interactivebrokers.com/campus/ibkr-quant-news/algo-advantage-036-kevin-davey-part-i-its-all-about-process-in-algo-trading/. Secondary sources cite at least 100 independent out of sample trades, not confirmed from Davey himself. This study takes the walk forward and the Monte Carlo, never the incubation: its answer comes from the backtest and the sealed year.
- **Account pass Monte Carlo.** Prop simulators replay thousands of evaluations day by day with the firm's real daily stop and floor, from win rate, R per win and trades a day. Pass rates swing a lot with the rules. In one example all failures came from the floor, not the daily stop. Vendor guide: above 65 percent pass is comfortable, 50 to 65 percent is a coin flip. https://www.luxalgo.com/prop-firm-sim/
- **Permutation tests on detrended data.** Aronson and Masters: shuffle or detrend to build the null. https://www.oreilly.com/library/view/evidence-based-technical-analysis/9780470008744/xhtml/Chapter08.html
- **Applied to a family.** Test the family as one hypothesis: SPA or reality check across all its variants against the random baseline, then report the chosen variant with a deflated result. Pool trades of variants that share the event to reach the trade count, and judge the family's combined account curve, since accounts pass on the sum of setups.
- **The pass math first.** Plus 10 percent at 1 percent risk is plus 10R. In 10 to 15 trading days that is about 0.7 to 1R a day. At 1.5R and 55 percent wins (0.375R a trade) that needs about 27 trades, about 2 a day. This sets the frequency a family must reach before any edge question.

## 5. Journaling losses so they change rules

- **Steenbarger.** Review wins as well as losses, look for patterns in the market and in the trader, review with a mentor. https://nexusfi.com/a/psychology/trading-journal-how-to-build
- **Tag and filter.** Practitioner guides tag every trade by setup and cause and audit setups monthly: which have held an edge over 1 to 3 months. https://www.tradezella.com/blog/trading-journal-complete-guide and https://daytradingtoolkit.com/beginners-guide/post-market-review-checklist
- **Process apart from outcome.** Judge each trade on whether it followed rules, separately from its result (same sources).
- **A loss taxonomy code can apply (built from the coded definitions above):**
  - Bias: the higher timeframe leg broke against the trade within the hold.
  - Entry: the limit filled but price ran through the gap without reaction.
  - Stop: stopped, then the target was hit within N bars without a new low or high.
  - Target: reached 1R, never the target, came back to the stop.
  - Timing: the event fired at the edge of the window or before a news hour.
  - False sweep: price closed beyond the swept level and kept going (Backtrex's main failure).
- **Making it a loop without curve fitting.** Each round reads the loss classes on the in sample block only, proposes at most one rule change written down before testing, counts it as a try, tests it on the next untouched walk forward block, and keeps it only if the family test still passes. A change that fixes losers must be scored on winners too, because a filter that removes losses usually removes wins. Meta labeling is the formal version of this loop.
