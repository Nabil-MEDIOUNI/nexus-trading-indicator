# The second recompute of today's score (item s0.8, the check)

Written 2026-10-26, about 21:50 Berlin (16:50 New York), by `09_concepts/01_audit/score_check.py` at commit 72924f8 on
found.json (SHA-256 6733db0c85d2). The script was built from the definition alone, rules.md sections 1, 2 and 4, without
reading `01_audit/score.py`. A first attempt at this check, written in the same session as score.py and so not independent,
was moved aside unread to `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/prev/`. The check's replay ran detached
through the queue (job `score-check`, 36 seconds for the replay, the comparison a few seconds more). Its files, all under
`%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/`: `score_check.json` (every trade), `score_check_compare.json`
(the agreement trade by trade and card by card) and `score_check_tables.md` (the tables quoted below).

The definition the check follows. The market entry fills at the open of the 1m Kraken candle 2 minutes after the signal's
close. The stop and the target stay where found.json set them. The stop counts on a touch to the tick and fills at the stop
price, the target on a trade through by one tick, a 1m candle touching both is the stop, no time exit, no result after 43,200
minutes. Your trades enter from 06:00 to 24:00 Berlin (00:00 to 18:00 New York, 01:00 to 19:00 in the clock change weeks)
with a stop within 3 percent of the entry. The account is `06_picks/accounts.py` simulate on your trades, sorted by the
signal's orderAt, ties by the tighter stop and then the coin's name. The sets are the learning years found.json holds
(2022-10-25 to 2026-04-25, 1,278 days), the used up months (2026-04-25 to 2026-10-25, 183 days) and everything (1,461 days).
When the wanted minute holds no candle (Kraken writes a 1m candle only when a trade happened) the check enters at the open
of the next traded candle within an hour, the way a market order fills at the next trade. The other reading, the empty
minute as a quiet market at the previous close (rules.md section 5), is computed beside it and reported at the end.

## The verdict

The trades and the winners agree 100 percent. On the learning years 7,708 of your trades and 4,735 winners in both scripts,
on the used up months 1,165 and 503, over everything 8,873 and 5,238. Trade by trade, all 11,306 trades of found.json have
the same entry minute, the same entry price, the same exit and the same R in both scripts. 8,873 trades are yours in both,
and the winner flag agrees on 8,873 of 8,873. The win rates (61.4, 43.2 and 59.0 percent), the total R (4,342.9, 150.1
and 4,493.0), the distinct days (1,144, 173 and 1,317), the passes (55, 3 and 58), the passes per year (15.7, 6.0 and 14.5),
the open accounts (1, 1 and 1), the longest losing streak (8, 10 and 10) and the deepest drop (11.2R, 16.0R and 16.0R) are
the same.

Two lines differ, and both are traced to one cause: the fails (the check 2, 4 and 5 against score.py's 1, 2 and 2) and the
trades the account takes (1,442, 203 and 1,645 against 1,450, 198 and 1,648), with the days per pass and per fail that
follow from them. The cause is the time stamp handed to simulate, see the first difference below. The score of the item,
passes per year, is the same under both stamps.

## The card side by side, the main reading

| Line | Learning: check | Learning: score.py | Used up: check | Used up: score.py | All: check | All: score.py |
|---|---|---|---|---|---|---|
| Trades backtested (your trades) | 7,708 | 7,708 | 1,165 | 1,165 | 8,873 | 8,873 |
| Winners | 4,735 | 4,735 | 503 | 503 | 5,238 | 5,238 |
| Losers | 2,973 | 2,973 | 662 | 662 | 3,635 | 3,635 |
| Win rate at 1.5R, percent | 61.4 | 61.4 | 43.2 | 43.2 | 59.0 | 59.0 |
| Total R | 4,342.9 | 4,342.9 | 150.1 | 150.1 | 4,493.0 | 4,493.0 |
| Distinct days with trades | 1,144 | 1,144 | 173 | 173 | 1,317 | 1,317 |
| Trades taken by the account | 1,442 (differs) | 1,450 | 203 (differs) | 198 | 1,645 (differs) | 1,648 |
| Taken and won | 805 (differs) | 812 | 85 (differs) | 86 | 890 (differs) | 898 |
| R of the taken trades | 645.6 (differs) | 651.3 | 24.1 (differs) | 32.0 | 669.7 (differs) | 683.2 |
| Accounts passed | 55 | 55 | 3 | 3 | 58 | 58 |
| Accounts failed | 2 (differs) | 1 | 4 (differs) | 2 | 5 (differs) | 2 |
| Accounts still open | 1 | 1 | 1 | 1 | 1 | 1 |
| Passes per year | 15.7 | 15.7 | 6.0 | 6.0 | 14.5 | 14.5 |
| Days per pass | 22.9 (differs) | 22.9 | 28.1 (differs) | 43.8 | 23.9 (differs) | 24.2 |
| Days per fail | 12.6 (differs) | 13.5 | 24.1 (differs) | 25.2 | 15.9 (differs) | 27.4 |
| Longest losing streak | 8 | 8 | 10 | 10 | 10 | 10 |
| Deepest drop in R from a high | 11.2 | 11.2 | 16.0 | 16.0 | 16.0 | 16.0 |

The days per pass on the learning years agree to one decimal (22.9 in both) although the accounts differ by one fail, so
that cell carries no mark.

The families, your trades, learning years then used up months.

| Family | Learning trades: check | score.py | Learning winners: check | score.py | Used trades: check | score.py | Used winners: check | score.py |
|---|---|---|---|---|---|---|---|---|
| After London: London high or low reversal | 3,806 | 3,806 | 2,322 | 2,322 | 554 | 554 | 242 | 242 |
| After NY PM: NY PM high or low reversal | 1,103 | 1,103 | 647 | 647 | 215 | 215 | 79 | 79 |
| Asia: yesterday high or low reversal | 1 | 1 | 1 | 1 | 0 | 0 | 0 | 0 |
| Asia: yesterday's NY PM high or low break | 3 | 3 | 2 | 2 | 0 | 0 | 0 | 0 |
| London: Asia high or low break | 620 | 620 | 384 | 384 | 108 | 108 | 52 | 52 |
| London: Asia high or low reversal | 569 | 569 | 365 | 365 | 82 | 82 | 35 | 35 |
| NY PM: NY AM high or low reversal | 158 | 158 | 108 | 108 | 26 | 26 | 12 | 12 |
| NY midday: NY AM high or low reversal | 1,448 | 1,448 | 906 | 906 | 180 | 180 | 83 | 83 |

## Every difference and its cause

**1. The fails and the trades the account takes.** simulate reads one time stamp per trade, `orderAt`, for two rules: one
trade at a time (a trade whose stamp comes before the open trade's exit is refused) and the day of the day stop. The check
hands it the signal's orderAt, the task's wording. score.py handed it the entry minute, which is the signal's close plus the
2 minutes plus any wait for a traded candle. The two stamps are 2 to 60 minutes apart, so a trade whose signal comes while
the previous trade is still open, but whose entry comes after that trade's exit, is refused by the check and taken by
score.py, and the taken sequences drift apart from there. The proof: the check's account ordered by the entry minute gives
score.py's numbers exactly, 1,450 taken, 55 passes, 1 fail, 1 open on the learning years, 198 taken, 3 passes, 2 fails, 1
open on the used up months, 1,648 taken, 58 passes, 2 fails, 1 open over everything, 15.7, 6.0 and 14.5 passes per year.

| Set | Stamp | Taken | Passes | Fails | Open | Passes per year |
|---|---|---|---|---|---|---|
| Learning | the signal's orderAt (the check) | 1,442 | 55 | 2 | 1 | 15.7 |
| Learning | the entry minute (score.py, and the check ordered that way) | 1,450 | 55 | 1 | 1 | 15.7 |
| Used up | the signal's orderAt (the check) | 203 | 3 | 4 | 1 | 6.0 |
| Used up | the entry minute (score.py, and the check ordered that way) | 198 | 3 | 2 | 1 | 6.0 |
| All | the signal's orderAt (the check) | 1,645 | 58 | 5 | 1 | 14.5 |
| All | the entry minute (score.py, and the check ordered that way) | 1,648 | 58 | 2 | 1 | 14.5 |

This is a choice the definition leaves open, not an error in either script. The entry minute is the moment the trade
starts and the moment one trade at a time is tested in the Cockpit's book, so it is the better reading, and rules.md section
4 should name it. The item's score, passes per year, does not move either way. The days per pass and per fail follow the
taken trades and differ with them.

**2. The label of 22 trades that are not yours either way.** 2,305 trades are not yours in both scripts. The check tests
the hours first and the stop limit second, score.py the other way round, so 22 trades with an entry before 06:00 Berlin and
a stop beyond 3 percent carry the label "before 06:00 Berlin" in the check and "stop beyond 3 percent" in score.py: hours
2,211 against 2,189, stop limit 94 against 116, the same 2,305 in all. Entry, exit and R agree on all 22. No effect on any
card.

**3. The 16 skipped trades** with no 1m candle within an hour of the entry minute are the same 16 in both scripts, and so
are the 61 skipped because the target was already passed at the entry and the 51 because the stop was already reached.

**4. The check on the signal** gives the same counts as score.py: the found entry equals the 1m close of the signal's last
minute on 7,516 of 11,306 trades, there is no 1m candle in that minute on 3,757, and the close differs on 33. The 2 minute
replay ends the way found.json did (stop or target) on 11,174 of 11,306 trades in the main reading and on 11,255 in the
quiet market reading.

## The other reading of an empty entry minute

rules.md section 5 says an empty minute is a quiet market at the previous close. Read that way, a trade whose wanted minute
holds no candle enters at the previous close in that minute and plays out from the next traded candle. 98 more trades are
yours (8,971), the no candle skips vanish, and the win rate moves by 0.2 points. The score does not move.

| Set | Trades | Winners | Win rate, percent | Total R | Taken | Passes | Fails | Open | Passes per year |
|---|---|---|---|---|---|---|---|---|---|
| Learning | 7,799 | 4,776 | 61.2 | 4,149.8 | 1,460 | 55 | 1 | 1 | 15.7 |
| Used up | 1,172 | 509 | 43.4 | 122.8 | 202 | 3 | 3 | 0 | 6.0 |
| All | 8,971 | 5,285 | 58.9 | 4,272.6 | 1,662 | 58 | 3 | 0 | 14.5 |

Against score.json this reading agrees on the status of 11,151 trades and on the exit of 11,225, and differs on the entry
minute and price wherever the wanted minute was empty (4,101 trades with a later entry in score.py), which is the reading
itself and nothing else. Both scripts used the next traded candle, and rules.md should say which reading holds. The
trader's choice does not change the item's score under either.

## For the trader

Two points for rules.md, neither moves the passes per year: the time stamp of one trade at a time and the day stop (the
entry minute, as score.py and the Cockpit's book read it, or the signal's close) and the empty entry minute (the next traded
candle, as both scripts read it, or the previous close). Until they are written, every later card states which it used.
