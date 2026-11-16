# The trader's Fibonacci: how to draw it, how to trade it, what the data says

The lesson of the study of 2026-11-16 (`docs/concepts/fibonacci/`: the goal, the rules in the order they were written, the
ledger, the numbers in `read.md`). Every number is from the Cockpit's own engine on the 73 markets of
`cockpit/engine/markets.js`, years 1 to 3 (2021-11-16 to 2024-11-15) to describe and year 4 (to 2025-11-15) to check. The
last year is sealed and was not read. R is in the order's risk: a target pays its reward over risk, a stop costs 1R.

**Under review (2026-11-16, 14:00 Berlin).** The trader corrected the SUI 1H example: the 1 belongs at the low that swept
liquidity and started the move (1.7447), not at the last pivot inside it (1.791). On his fib the plain limit at the 0.5,
the stop under the 1 and the target -0.236 made +1.40R, where mine was stopped. Every number below uses the last pivot
rule and may be wrong for that reason. All 52 atlas examples are on the Reviews page for the trader to correct, and my
drawings are kept in `fibonacci/claude-drawings.json` to compare with his. Nothing below is to be trusted until then.

## 1. The tool

The Cockpit's fib (`cockpit/web/draw-tools.js`) has five levels: **1, 0.5, 0, -0.236, -0.618**.

**Drawn on the leg of a clean higher timeframe CHoCH** (the trader): the internal CHoCH of the timeframe (the chart's ChoCH
label, sensitivity 1), the 1H up to the weekly.

- **The 1** is where the leg that broke structure started: the last pivot before the break (a high above the candles on
  both sides for a bearish leg), with nothing beyond it up to the CHoCH candle. It is not the extreme since the last break
  the other way.
- **The 0** is the leg's extreme. It follows the leg while price runs on, until price comes back to the 0.5.
- A level c sits at `0 + c x (1 - 0)`: the 0.5 in the middle, -0.236 and -0.618 beyond the 0.

**The trader's own drawing**, the reference the code is held to (`cockpit/tests/fib-leg.test.js`): BTC daily, the CHoCH down
closing on 2026-10-08. The 1 at the 2026-10-05 high **86973.6**, near the previous week's high. The 0 at the 2026-10-08 low
**80328.6**, a swing HL. The 0.5 at 83651.1, -0.236 at 78760.4, -0.618 at 76222.0. The higher 2026-09-21 high (87446.7) is
not the 1.

**Checked on the chart:** 20 of 20 legs drawn the trader's way (1H, 4H, daily, internal and swing, calibration 3), after two
earlier definitions failed (13 of 20, then 16 of 17).

The leg is often a swing leg too, on the same timeframe or a lower one (`read.md`, swingToo).

**When a fib is valid** (the trader's tool, and the same in every source read, `references/outside-research.md` of the
skill and the sources below):
- It is drawn only on a leg that **broke structure** (the CHoCH). A swing that never broke structure gives levels with no
  meaning.
- It stays valid **until price breaks its 1**. Beyond the swing that started the move, the retracement idea is dead.
- It is **redrawn only when a new leg breaks structure** on that timeframe, never after the fact to fit the outcome. The 0
  follows the leg while it runs, until price comes back.
- A fib drawn hours or days ago on the 4H or the daily is still on the chart and still in play while the 5m and 15m trade.

## 2. How the trader uses it: the map, not the trade

**The fib does not give the entry.** It is the map the lower timeframe trades inside. At any moment on the 5m or 15m the
trader reads the live fib of each higher timeframe (1H, 4H, daily, weekly: the latest leg that broke structure, its 1
unbroken) and asks four things:
- **Direction:** the leg's way. The continuation is traded with it, the retracement against it until the 0.5.
- **Location:** where price is in the leg: between the 1 and the 0.5 (the retracement zone, premium for a short, discount
  for a long), at the 0.5, between the 0 and -0.236 (the target zone is near).
- **Invalidation:** the 1. Beyond it the map is gone, and the stop of a trade built on it belongs beyond the liquidity
  past the 1.
- **The draw:** -0.236 and -0.618, the targets the continuation points to.
Then the lower timeframe gives the entry (the sweep, the change of character, the come back into the gap), as the trader
taught. The fibs of several timeframes are read together: a 4H 0.5 inside the discount of the daily leg tells a stronger
story than either alone.

## 2b. The two trades

From the trader's picture: "goes from 1 to 0, trade the retracement back to 0.5, and trade the 0.5 down to -0.236, and the
same for the opposite direction."

- **The retracement (B):** after the leg reaches its 0, a lower timeframe CHoCH back the other way, the target the 0.5, the
  stop beyond the 0.
- **The continuation (A):** from the 0.5, the targets -0.236 and -0.618, the stop beyond a level where the story is wrong.

## 3. What the data says about the levels

**Read this as facts about the levels, not a verdict on the tool.** The study below measured each fib as if it were a
trade on its own (the wrong question for a map, the trader 2026-11-16). What it says about the levels stays true: how often
price comes back to the 0.5, how often it goes on to -0.236, how the daily and weekly legs fit day trading. How the map
helps a lower timeframe setup is the open question (section 6).

### The come back to the 0.5

Price comes back to the 0.5 of **95 percent** of internal 1H and 4H legs before the 1 breaks (1H 95.2 of 65,738, 4H 95.3
of 14,856, years 1 to 3), the daily 92 and the weekly 87. A random leg of the same length does it 90 to 97 percent of the
time. **Reaching the 0.5 is the normal, not a signal.** What matters is what price
does there.

### The continuation from the 0.5 (target -0.236, the stop beyond the 1)

| Leg | Entry | Win rate Y1 to 3 | Chance | R a trade Y1 to 3 | R a trade Y4 | A random leg |
|---|---|---|---|---|---|---|
| 1H | the limit at the 0.5 (E1) | 37.1 | 40.7 | -0.089 (-0.103 to -0.074) | -0.066 | -0.171 |
| 4H | the limit at the 0.5 (E1) | 35.7 | 40.6 | -0.119 (-0.162 to -0.076) | -0.074 | -0.197 |
| 1H | the 0.382 reached before the 0.618 (E6) | 47.1 | 45.9 | +0.030 (-0.003 to +0.059) | +0.038 | +0.045 |
| 4H | the FVG that holds the 0.5 (E4) | 46.2 | 44.7 | +0.035 (-0.132 to +0.203), 171 trades | +0.077, 113 | -0.012 |

- **The limit at the 0.5 loses**, about 3 to 5 points under its chance. A real CHoCH leg does better than a random leg
  (-0.09R against -0.17R): the fib carries some information, not enough to trade alone.
- **The 0.382 before the 0.618 (the 0.5 held its first test)** lifts the win rate to chance, no more.
- **The FVG at the 0.5 on the 4H** is the one entry above chance in both periods and above the twin, on too few trades
  (171 and 113) to trust. It is the first thing to grow in a research round.

### The lower timeframe confirmation at the 0.5 (the CHoCH the leg's way, at market)

| Leg | Confirmation | Stop | Win rate Y1 to 3 | Chance | R a trade Y1 to 3 | R a trade Y4 | A random leg Y1 to 3, Y4 |
|---|---|---|---|---|---|---|---|
| 1H | 5m CHoCH | beyond the retracement | 24.5 | 22.5 | **+0.120** (+0.087 to +0.153) | **+0.179** (+0.125 to +0.235) | +0.137, +0.170 |
| 1H | 15m CHoCH | beyond the retracement | 26.8 | 25.5 | +0.053 | +0.088 | +0.074, +0.101 |
| 1H | 5m CHoCH | beyond the 1 | 37.1 | 37.8 | -0.022 | +0.036 | +0.031, +0.057 |
| 4H | 15m CHoCH | beyond the retracement | 20.6 | 20.3 | +0.005 | -0.025 | +0.067, +0.057 |
| 4H | 1H CHoCH | beyond the retracement | 22.6 | 25.0 | -0.167 | -0.160 | -0.087, -0.045 |

- **The 5m CHoCH at the 0.5 of a 1H leg, the stop beyond the retracement's extreme, pays +0.12R a trade on years 1 to 3
  and +0.18R on year 4**, both intervals above 0, on 32,126 and 19,371 trades. The R is high (a tight stop, a far target):
  about one trade in four wins.
- **A random leg pays the same.** So this is a general mechanic (a 5m CHoCH after a pullback, aimed at a far level), not
  the fib's own. Under the trader's gate of 2026-11-16 the twin is a label, not a gate: it is a real positive entry
  labelled "a general mechanic", and its accounts are the next question.
- **The come back into the confirmation's FVG (E3) loses everywhere** (-0.10 to -0.17R on the 1H).

### The retracement from the 0 to the 0.5

The 5m CHoCH against the 1H leg, target the 0.5, stop beyond the 0: +0.061R (+0.030 to +0.091) on years 1 to 3, +0.064R on
year 4, and the random leg pays +0.091R. Again a general mechanic. On the 4H and the daily it loses.

### The context (bias, killzone, EMA, liquidity)

The atlas's hypotheses, read on 54,306 trades of the 1H limit at the 0.5 (target -0.236, R a trade on years 1 to 3):

| Split | Values |
|---|---|
| The daily and 4H bias | both with -0.107, both against -0.075, mixed -0.086 |
| The killzone of the touch | London -0.089, NY AM -0.114, NY PM -0.059, none -0.091 |
| Both with and outside a killzone | -0.114 against -0.082 |
| The EMA at the touch | with -0.075, flat -0.101, against -0.101 |
| The sweep at the 1 | swept -0.085, none -0.094 |
| The FVG at the 0.5 | with -0.083, none -0.089 |

**None moves the limit at the 0.5 above chance.** What the atlas saw in 52 examples (the bias with and outside a killzone
11 to 3, the killzone 6 to 13) did not hold on fifty thousand trades. Those patterns were the luck of a small sample.

**The CHoCH before or after the 0.618:** a 5m CHoCH that comes before price reaches the 0.618 wins 43.6 percent against
33.9, but its chance is 44.2 against 34.7. The entry simply sits nearer the target. **A higher win rate from a nearer
entry is geometry, not an edge**: always read a win rate with its chance.

### The daily and the weekly

With the trader's hold of 36 hours at most, **81 percent of daily legs and 97 percent of weekly legs are still open after
36 hours** (the 4H 36 percent, the 1H 10 percent). Their -0.236 is days or weeks away. For day trading, **the daily and
weekly fib are the story and the draw** (where price is in the bigger retracement, where it is heading), and **the 1H and
4H legs are where the entries are**.

## 4. The examples (the atlas, read blind on the chart)

52 legs of years 1 to 3 across 27 markets, read top down at the moment price reached the 0.5, then forward. Notes in the
data home, `concepts/fib/atlas-notes.json`.

| # | Market, leg | The fib | What happened | The lesson |
|---|---|---|---|---|
| A10 | LDO daily, bullish, CHoCH 2024-06-16 | 1 at 1.815, 0 at 2.098 | the 0.5 on 06-17 10:03 UTC, low at 0.54, a 15m CHoCH up at 0.43 after 1.5 hours, the 0 and -0.236 in one run 8 hours later, back through the 1 after 15 hours | the 15m CHoCH gave a tight stop under the return low: +6.3R at -0.236. Take -0.236, the move died after it |
| A06 | SUI 1H, bullish, CHoCH 2024-10-10 22:00 | 1 at 1.791, 0 at 1.8292 | a 5m CHoCH up at 0.47, then a slow bleed, the 1 broken by a hair, then straight to -0.618 in 3 hours | the swept low (1.7447) sat under the 1: **the stop belongs beyond the liquidity under the 1, not at the 1** |
| A17 | ETH 4H, bearish, CHoCH 2021-12-25 | 1 at 4135.98, 0 at 4012.08 | fell first, then a 20 hour climb took the 1 by 0.02 of the leg, then the fall to -0.618 | the previous day's high at the 1 was liquidity, a high at 4155 sat above: **the stop over the level beyond the 1** |
| A26 | ARB daily, bearish, CHoCH 2023-08-14 | 1 at 1.1695, 0 at 1.1399 | down first, a day back up to 0.89, then -0.236 and -0.618 | many winners went to 0.73 to 0.89 first: **a stop at 0.786 is inside the noise, the one that survives is beyond the 1** |
| A34 | AAVE daily, bullish, CHoCH 2022-08-06 | 1 at 88.59, 0 at 103.78 | a 15m CHoCH up, its low swept by 0.01 of the leg nine hours later, then -0.236 | a stop right under the first turn's low is where the second dip goes |
| A01 | LINK 4H, bearish, CHoCH 2023-02-21 | 1 at 8.069, 0 at 7.730 | a V from the 0, the 0.618 in 3.6 hours, the 1 in 14 hours, two lower timeframe CHoCHs failed | **a V into the 0.5 against the daily trend is not a retracement**, the first lower timeframe CHoCH inside it is a trap |
| A02 | DOT daily, bullish, CHoCH 2024-06-26 | 1 at 5.39, 0 at 5.967 | the 0.618 in 30 minutes, the 1 after 23 hours, never back to the 0 | **a flush that reaches the 0.618 in the first half hour keeps going** |
| A03 | STX weekly, bearish, CHoCH 2024-06-03 | 1 at 2.277, 0 at 1.80 | the 1 taken after a day, -0.236 ten days later | a weekly leg's stop lives beyond the 1 or not at all |
| A05 | BTC weekly, bullish, CHoCH 2022-10-31 | 1 at 18163.1, 0 at 21074.4 | a sell off faster into the 0.5, three 4H breaks down, the 1 in 15 hours | a sell off that speeds up into the 0.5 is a continuation of the other way, skip it |
| A08 | ATOM 1H, bullish, CHoCH 2023-05-30 04:00 | 1 at 10.7378, 0 at 10.8046 | -0.236 and -0.618 within 5 hours | a 0.66 percent leg: -0.236 is 0.16 percent away, reaching it says little. **The leg must be big enough to matter** |

## 5. How to read it

1. **Draw it right:** on the internal CHoCH of the 1H to the weekly, the 1 where the breaking leg started, the 0 at its
   extreme, the 0 moving with the leg until the 0.5.
2. **Read the higher fib as the story:** the daily and weekly fib say which way the bigger move goes and where it heads.
   Their -0.236 is a swing target, not a day target.
3. **Do not buy the 0.5 blind.** Price reaches it 95 percent of the time, and the limit at the 0.5 loses 0.07 to 0.12R a
   trade on the 1H and 4H.
4. **The entry comes from the lower timeframe**, inside the map: at the 0.5 of a 1H leg, the 5m CHoCH the leg's way with
   the stop beyond the retracement's extreme paid +0.12R and +0.18R a trade, but a random leg paid as much. By this
   study's rule (above chance and the random leg) it does not hold as the fib's own edge.
5. **Skip the V and the flush:** a return to the 0.5 that is fast, against the higher trend, or reaches the 0.618 in its
   first half hour keeps going.
6. **Put the stop beyond the liquidity, not on the level:** winners often went to 0.73 to 0.89 and a hair past the 1.
7. **Read every win rate with its chance:** a nearer entry wins more by geometry.

## 6. What is open, for the research

- **The map at the moment of a lower timeframe setup:** for each setup of an idea (a sweep and a change of character in a
  window), the live fib of the 1H, 4H, daily and weekly (the latest leg that broke structure, its 1 unbroken), where price
  sits in each, whether their 0.5 was tested. Does the setup do better where the map says so? This is the question the
  study above did not ask.

- **The FVG at the 0.5 on the 4H** (E4): above chance and the twin in both periods, on too few trades. Grow it (more
  markets, the 1H's FVGs on a 4H leg) before trusting it.
- **The stop beyond the liquidity beyond the 1** (A06, A17): not tested yet. Written as a rule before its run.
- **A smallest leg** (A08): legs too thin to matter, not tested yet.
- **The 5m CHoCH at the 0.5 with the tight stop**: positive in both periods. Its accounts through `trader_book.py` against
  accounts of random legs are the next question, by the gate of 2026-11-16.

## Sources

- Babypips, why Fibonacci retracements fail: https://www.babypips.com/learn/forex/when-fibonacci-fails
- Backtrex, ICT Fibonacci settings and OTE: https://backtrex.com/en/blog/ict-fibonacci-settings-levels-complete-guide and
  https://backtrex.com/en/blog/ict-optimal-trade-entry-ote-fibonacci-guide
- FXNX, the ICT Fibonacci retracement: https://fxnx.com/en/blog/mastering-the-ict-fibonacci-retracement-a-traders-guide
- Premium and discount, the higher timeframe zone and the lower timeframe trigger:
  https://forexmt4systems.com/education/smart-money-concepts/premium-and-discount/ and
  https://innercircletrader.net/tutorials/ict-fibonacci-levels/
- Extensions as targets: https://nexusfi.com/a/indicators/fibonacci-retracement-extension and the CHoCH based fib of
  https://www.tradingview.com/script/d7i2KmxR-Fibonacci-Structure-Engine-WillyAlgoTrader/

## 7. The honesty of it

- **Tries counted:** four definitions of the leg (three failed the chart), two readings of R (the reward cap and R in the
  order's risk, both written before their numbers), six entry methods, two stops, two targets, the retracement on two
  lower timeframes, six context splits.
- **Trades still open after 36 hours are left out**, which leans against slow winners. It matters little on the 1H (10
  percent open), more on the 4H (36 percent), and makes the daily and weekly rows unreadable as day trades.
- **Year 4 was printed in the same table as years 1 to 3.** Nothing was chosen or tuned after it was seen. The sealed year
  was not read.
- **The data is rebuilt, not kept:** `node cockpit/research/concepts/fib/legs.js all` (about 10 minutes, into the data home
  `concepts/fib/`), then `node cockpit/research/concepts/fib/read.js` writes `fibonacci/read.md` again. Only the atlas's
  notes and key are kept.
- **The atlas reader's blind verdicts did not pick winners** (15 of 29 takes and 11 of 23 skips reached -0.236): reading
  the 0.5 by eye was not enough either.
