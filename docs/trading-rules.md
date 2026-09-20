# Trading rules

The rules the trader follows, and the checklist for every entry. The indicator, the scanner and the journal serve these rules. They never replace them. How the scanner works is in [scanner.md](scanner.md).

## Goal

The main goal is the first payout. The evaluation is the first gate, the payout is the real goal.

Path: pass the 5,000 dollar evaluation, activate the funded account, trade the same system until the payout conditions are met, receive and document the first payout.

![Road to the first payout](diagrams/goal-roadmap.png)

## The strategy in one sentence

Trade clear retracements and reversals during London, New York AM and New York PM. Use the Daily bias and the 4H and 1H context for direction and location. Wait for clear confirmation on 5m or 15m, enter from a retracement zone, check the EMAs as confluence, and target at least 1.5R.

## Daily process

1. Write the Daily bias.
2. Mark the important levels and the liquidity.
3. Wait for London, New York AM or New York PM.
4. Watch price without forcing a trade.
5. Take a clear setup, or wait.
6. Review the result, and judge the process before the outcome.

![Trade decision flow](diagrams/trade-decision-flow.png)

## Sessions and killzones

Trade only during London, New York AM and New York PM. Asia is reference only: use its high and low when useful, but do not trade it. New York Lunch is excluded: never open a new trade there, only manage an existing one.

Killzones follow New York time, so the Berlin times shift by one hour for a few weeks in March and October.

| Killzone | Berlin time |
|---|---|
| Asia | 02:00 to 06:00 |
| London | 08:00 to 11:00 |
| New York AM | 15:30 to 17:00 |
| New York Lunch | 18:00 to 19:00 |
| New York PM | 19:30 to 22:00 |

## Daily bias

Write the Daily bias before looking for an entry. It gives a preferred direction and explains the current phase. It is based on the market story, not on the EMA state. Use 4H and 1H internal and swing structure to understand context. They do not need to be perfectly aligned on every trade.

Market structure means the last leg and the one before it. HH and HL is up, LH and LL is down. A live leg that breaks the prior extreme overrides.

## Common trade sequence

Context, then an important level or liquidity, then clear confirmation, then a retracement to an entry zone, then the EMA check as confluence, then the risk and target check, then one planned trade. No clear story means no trade.

## Three setups

**Continuation.** The higher-timeframe story supports the direction. Price retraces to an important area. Lower-timeframe confirmation appears. Enter from the retracement zone.

**Killzone sweep.** London or New York sweeps a previous high or low. Price then shows a clear CHoCH or BOS. Wait for the retracement before entering.

**4H POI reversal.** Price reaches an obvious 4H point of interest: an order block, FVG, major level, equal high or low, equilibrium, premium or discount, or strong support or resistance. The 1H must create a clear CHoCH after the interaction. The 5m or 15m then confirms the new direction. Enter from the retracement zone. This is the special case where the 4H and 1H do not need to be perfectly aligned at the beginning.

## Entry rules

- The entry comes from a retracement zone. Do not chase an extended move.
- Use 5m or 15m confirmation according to what the market gives you.
- Check the EMAs before entry as confluence. They never create the Daily bias.
- The first realistic target must offer at least 1.5R.
- If the bias, location, confirmation, retracement, EMA check, risk or target is unclear, wait.

## Risk rules

- 1R is 1 percent of nominal capital. On the 5,000 dollar evaluation, 1R is 50 dollars. Think in percentages, never pips.
- The personal daily loss limit is 1R. The target is 3 to 4 percent a week, 1.2 to 1.5R per trade.
- An A+ setup can risk up to 1R. A valid setup below A+ uses less than 1R. The sum of the day's trades never exceeds 1 percent.
- The next trade is allowed only when risk remains, the killzone is active, the setup is fresh, and confidence comes from the setup rather than the previous result.
- There is no fixed maximum number of trades.
- Never overleverage, average into a loser, increase risk after a loss, or increase risk after a win.

## Trade management

One stop loss and one take profit, both set before entry, not moved during normal management. Break-even is rare and is not the default. No adding, reducing or averaging. No overnight positions.

## Psychology

No FOMO. No revenge trading. No forced trades. No greed-based risk increase. No trade taken to recover money. Not knowing is not failure, acting without clarity is the mistake.

**Process first.** A planned loss is a normal result in a probability game. A loss where the rules were followed is a good trade. Professional trading is not the day you stop losing. It is the day losing stops changing the way you trade: the same plan, the same size, no revenge, no trying to win the money back. After a loss, the next trade has to pass the same checklist as any other, and the daily loss limit still applies.

![Psychology firewall](diagrams/psychology-firewall.png)

## Review

Review the setup before judging the result. Separate normal losses from rule violations. Record the setup type, Daily bias, location, confirmation, entry, risk, target, EMA check and emotional state. Improve one repeated weakness at a time, and never change the system because of one trade. The journal review starts with a process check (rules followed, and what happened after each loss) before it looks at detection. See [scanner.md](scanner.md).

---

## The killzone checklist

A simple, mechanical checklist for entering a trade with the Nexus indicator. Killzones decide *when* you may look for a trade. Everything else in Nexus decides *if* and *which direction*. Picture version: `diagrams/killzone-entry-flow.png` (source `diagrams/killzone-entry-flow.mmd`).

![Killzone entry flow](diagrams/killzone-entry-flow.png)

**Two different labels, do not mix them.** Step 7 is the trader's manual level check: a setup is either *level-backed* or not, and that only decides how much of the planned size to use. The scanner has its own grade, A+ or A, set by fixed rules (see [scanner.md](scanner.md)). Risk always follows the risk rules above.

### Words used here

- **Killzone / session:** a fixed time window each day. Nexus draws each one as a box on the chart.
- **Sweep / grab:** price quickly pushes past an old high or low to trigger other traders' stop orders, then often turns around. This old money is called **liquidity**.
- **Judas / fake move:** the first push of a killzone goes the wrong way on purpose, before the real move.
- **Swing structure:** the pattern of highs and lows. HH and HL is an uptrend, LH and LL a downtrend.
- **CHoCH / BOS:** Nexus signals that the short-term trend changed (Change of Character, Break of Structure). Always wait for the candle to close before trusting one.
- **PDH / PDL:** Previous Day High and Low. **P4HH / P4HL:** Previous 4-Hour High and Low. Nexus draws only the current one of each.
- **EQH / EQL:** Equal Highs and Equal Lows, a row of highs or lows at almost the same price. This is liquidity waiting to be grabbed.

### Step by step

Follow the steps in order. If any step says no, stop and do not enter.

1. **Bias.** Look at the Nexus table. Check Daily swing and 4H swing. Both point the same way: continue. They disagree: no full-size trade, smallest size only, or wait.
2. **Structure.** Look at the swing labels (HH/HL or LH/LL) on your trading timeframe. They agree with step 1: continue. They disagree: stop.
3. **Timing.** Check which killzone is active. London, New York AM or New York PM: continue. Anything else (Asia, New York Lunch): do not enter a new trade, just watch and mark levels.
4. **Ignore the first move.** The first 20 to 40 minutes of the killzone is usually a fake move. Do nothing during it.
5. **Wait for the sweep.** Has this killzone broken the high or low of the killzone right before it? Not yet: wait. Yes: go to step 6.
6. **Read the close.** The candle **closed beyond** the old high or low: a **continuation** setup, trade in the direction of the sweep. The candle **closed back inside** the old range: a **reversal** setup, trade against the sweep.
7. **Check for a level.** Does the sweep sit on a Previous 4-Hour high or low line, or did it take an Equal High or Low? Yes: the setup is **level-backed**, trade it with your full plan. No: use half of the planned size, or skip it.
8. **Wait for the trigger.** Has Nexus printed a CHoCH or BOS in your direction, on a **closed** candle? No: stand down, do not enter early. Yes: enter now.
9. **Set stop and targets.** Stop just beyond the high or low that got swept. Target 1: the opposite edge of the current session box, or the EMA. Target 2: the Previous 4-Hour high or low on the far side. Target 3: the Previous Week level, only if the Daily bias agrees and the move is big enough to reach it. The first realistic target still needs 1.5R.

**Extra rules that always apply**

- Never open a new trade during New York Lunch. Manage an existing trade only.
- If two killzones in a row go against your step 1 bias, close the trade or go flat.
- If a sweep keeps going without a CHoCH or BOS, do not chase it. Wait for the next killzone.

### The scenario table

Use this any time you are not sure what is happening. Numbers come from the 15 watchlist coins on the 5m and 15m charts (15m: 76.8 days, 385 killzone sessions per coin; 5m: 17 to 30 days, about 115 to 150 sessions per coin). A range means the lowest coin to the highest coin. The 700 day study is in [research/killzone-behavior.md](research/killzone-behavior.md).

| If this happens | How often (across 15 coins) | What to do |
|---|---|---|
| A new killzone opens | It sweeps the previous killzone's high or low 83 to 88% of the time | Never trade the first push |
| A sweep closes beyond the old level | It keeps going (continuation) 63 to 74% of the time | Trade with the sweep |
| A sweep closes back inside the old range | It reverses, usually for one session, 26 to 37% of the time | Trade against the sweep, expect one session of follow-through |
| Any session just finished | The next session repeats its direction only 46 to 53% of the time (a coin flip) | Never enter just because the last session was green or red |
| A killzone's first move happens | It is a fake move roughly 80 to 100% of the time, depending on the session | Ignore the first 20 to 40 minutes, on every session |
| Price reaches the **Previous 4-Hour** high or low | It turns around 39 to 54% of the time | Your best reversal level |
| Price reaches the **Previous Day** high or low | It runs straight through, rejecting only 20 to 42% of the time | Treat it as a target, not a wall |
| London or Asia builds the session range | Together they set the day's high or low on most days, on every coin | Mark their box before trading the New York sessions |
| New York Lunch is active | Smallest range and lowest volume of the day, on every coin | Never open a new trade here |

**Always true on all 15 coins:** a session sweeps the one before it 83 to 88% of the time, the first move is a fake move most of the time, the Previous 4-Hour level rejects about twice as often as the Previous Day level, the next session's direction is a coin flip, and New York Lunch is the weakest session.

**True only for the current market, and can change:** London often pushes price up first and then sells it (a trap) on almost every coin, which matches the pullback the market is in. When the bigger trend flips this can reverse. How well the Previous Day level holds changes a lot from coin to coin, so do not rely on it the way you rely on the Previous 4-Hour level.

### Coin size groups

The rules work the same on every coin. Only the size of a normal move differs, so size the position by group.

| Group | Coins | Typical killzone move |
|---|---|---|
| Calm | BTC, BNB | 0.5% to 1.1% |
| Medium | ETH, LTC, LINK, ATOM, DOGE, XRP | 0.8% to 1.9% |
| Volatile | SOL, ADA, DOT, ALGO | 1.0% to 2.4% |
| Most volatile | JUP, CRV, JTO | 1.3% to 3.3% |

Trade the calm group at full size. Cut size roughly in half for the volatile group, and again for the most volatile group, so one stop loss costs about the same on any coin.
