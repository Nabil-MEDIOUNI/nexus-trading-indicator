# Trading rules

The rules the trader follows. The indicator, the app and the research serve these rules and never replace them. How an
idea becomes a setup, and the bar a setup must pass, is in [ideas/IDEA_TEMPLATE.md](ideas/IDEA_TEMPLATE.md).

## Goal

Pass the 5,000 dollar Kraken evaluation, activate the funded account, trade the same system until the payout conditions are
met, receive the first payout. The evaluation is the first gate, the payout is the real goal.

## Daily process

1. Write the Daily bias.
2. Mark the important levels and the liquidity. A level that was touched is gone.
3. Wait for a window. The system watches every window of the day, the trader trades London, New York AM and New York PM.
4. Watch price without forcing a trade.
5. Take a clear setup, or wait.
6. Review the result, and judge the process before the outcome.

## Sessions and windows

The windows follow New York time, so the Berlin times shift by one hour for a few weeks in March and October.

| Window | New York time | Berlin time (most of the year) |
|---|---|---|
| Asia | 20:00 to 24:00 | 02:00 to 06:00 |
| London | 02:00 to 05:00 | 08:00 to 11:00 |
| After London | 05:00 to 09:30 | 11:00 to 15:30 |
| New York AM | 09:30 to 11:00 | 15:30 to 17:00 |
| New York midday | 11:00 to 13:30 | 17:00 to 19:30 |
| New York PM | 13:30 to 16:00 | 19:30 to 22:00 |
| After New York PM | 16:00 to 20:00 | 22:00 to 02:00 |

No fill in a window's first 30 minutes (the fake move) or its last 10.

## Levels

A level is used the moment a 1m wick reaches it, on every timeframe, and is dead for good. Touched and swept are one state.
A supply or demand zone and an S/R channel are used on their first touch. An untouched level stays alive until it is
touched, it never dies by age. A setup never uses a dead level, and its take happens inside the window it trades: a level
touched before the window opened is dead for that window.

## Daily bias

Write the Daily bias before looking for an entry. It gives a preferred direction and explains the current phase. It is based
on the market story, not on the EMA state. Use 4H and 1H internal and swing structure to understand context.

Market structure means the last leg and the one before it. HH and HL is up, LH and LL is down. A live leg that breaks the
prior extreme overrides.

## The trade sequence

Context, then an important level or liquidity, then clear confirmation, then a retracement to an entry zone, then the EMA
check as confluence, then the risk and target check, then one planned trade. No clear story means no trade.

The system's setups follow this sequence: a window takes a reference level (the session before it, yesterday's sessions,
yesterday's range, two days ago), a closed 5m or 15m candle turns, the conditions of the setup hold, the entry is the turn's
close or the middle of the turn, the stop sits past the sweep, the zone or the 15m swing, the target is 1.5R, 2R or the next
untouched level when it pays 1.5R. The families that run are listed in [ideas/families.md](ideas/families.md).

The retracement concept on 1H and higher: after a clear CHoCH (the breaking leg left an FVG and no wick came back into the
origin area), the zones are the leg's 0.5, the FVG and the order block (the last opposite candle before the move). One is good,
two better, all three best.

## Entry rules

- The entry comes from a retracement zone or a closed turn. Do not chase an extended move.
- Use 5m or 15m confirmation according to what the market gives you. A CHoCH or BOS counts only on a closed candle.
- Check the EMAs before entry as confluence. They never create the Daily bias.
- The first realistic target must offer at least 1.5R. A stop beyond 3 percent is no trade.
- If the bias, location, confirmation, retracement, EMA check, risk or target is unclear, wait.

## Risk rules

- Everything is measured in R. 1R is 1 percent of the account. On the 5,000 dollar evaluation, 1R is 50 dollars. Think in
  percentages, never pips.
- Every trade risks 1R. One trade at a time on the account, one trade per coin at a time in the system.
- The day runs from midnight Berlin. After 1R lost on the day, no new trade until the next day.
- Pass at +10 percent. The floor is 6 percent under the starting balance and does not move. An account that passes or touches
  the floor is closed and the next one starts.
- Never overleverage, average into a loser, increase risk after a loss, or increase risk after a win.
- The next trade is allowed only when risk remains, a setup is fresh, and confidence comes from the setup rather than the
  previous result.

## Trade management

One stop loss and one take profit, both set before entry, never moved. No break even by default. No adding, reducing or
averaging. The trade runs until price touches the stop or the take profit, a wick counts, even past the New York close or
midnight: there is no time exit. One candle touching both counts the stop.

## Psychology

No FOMO. No revenge trading. No forced trades. No greed-based risk increase. No trade taken to recover money. Not knowing is
not failure, acting without clarity is the mistake.

**Process first.** A planned loss is a normal result in a probability game. A loss where the rules were followed is a good
trade. Professional trading is not the day you stop losing. It is the day losing stops changing the way you trade: the same
plan, the same size, no revenge, no trying to win the money back. After a loss, the next trade has to pass the same checklist
as any other, and the daily stop still applies.

## Review

Review the setup before judging the result. Separate normal losses from rule violations. Record the setup, the bias, the
location, the confirmation, the entry, the risk, the target, the EMA check and the emotional state. Improve one repeated
weakness at a time, and never change the system because of one trade. A setup is reviewed only once it fades over 30 forward
trades, winners and losers together, and the answer is to keep it or retire it, never to twist it.

The bar a setup must pass before it goes to shadow, and from shadow to live, with its numbers, is in [the-bar.md](the-bar.md).

## Words

- **Window, session, killzone:** a fixed time window each day. Nexus draws each one as a box on the chart.
- **Sweep, take:** price pushes past an old high or low to trigger other traders' stop orders. This old money is called
  **liquidity**. The level is used from that moment.
- **Fake move:** the first push of a window often goes the wrong way before the real move.
- **Swing structure:** the pattern of highs and lows. HH and HL is an uptrend, LH and LL a downtrend.
- **CHoCH, BOS:** the short-term trend changed (Change of Character, Break of Structure). Wait for the close.
- **PDH, PDL, P4HH, P4HL, PWH, PWL:** the previous day's, 4H's and week's high and low.
- **EQH, EQL:** equal highs and lows, a row of highs or lows at almost the same price, liquidity waiting to be taken.
- **FVG, order block:** the gap a strong candle leaves, and the last opposite candle before a move.
