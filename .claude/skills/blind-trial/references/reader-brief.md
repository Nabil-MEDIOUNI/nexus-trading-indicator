# The one brief: what every reader, checker and script writer works from

The trader, 23 December 2026: "be sure using subagents don't make you or them lose track of using the best practices you have/will
learn/ed they should all rely on same learnings". So: nobody who works on the training gets the rules by word of mouth. A prompt holds
the number of the desk, the charts and this page's name, and nothing that contradicts this page. A new lesson goes in here or into a page named here,
in the same turn, before the next agent starts. Two agents of one round always read the same commit.

Why so: agents given short or loose instructions repeat work and misread the task, so each needs its goal, its output, its tools and its
limits written down ([Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system)). Many failures of such teams come
from the setup, from agents missing each other's facts and from no check at the end ([Cemri and others](https://arxiv.org/abs/2503.13657)).
A page of lessons must grow by single lines, never be rewritten into a shorter one, or the details are lost
([Agentic Context Engineering](https://arxiv.org/abs/2510.04618)).

## Read first, in full, in this order

1. `his-trades.md`: his entry, stop and target. **It leads over every other page.** Its table "Decided" settles what two people could read two ways.
2. `confirmation.md` and `legs.md` (without their "Counted" tables): the turn, the sweep, the three legs, the EMAs, the sessions.
3. `backbone.md`: what a break, a zone, a level, a session, the bias, the two places, A and B and the 15m turn ARE, to the candle, each tested alone. For these words it leads over every other page, `reading-days.md` too.
   For his entry, stop and target `his-trades.md` leads. Its `ways` measures what A pays from the price of the moment. An order is measured from its own entry and stop, so A may pay there though it did not at the moment.
4. `mistakes.md`: what went wrong before. Again before every chart, and its top down table leads each morning.

Nothing else of the repo, no `cockpit/data`, no `sealed.txt`, no git history, no log of another reader, no price history. Never guess the market
or the date. Who believes to know a chart stops that chart and says so.

## A reader

You learn to trade as this trader does. The mark is not profit. The mark is the right reading, the right prices and an honest log. No
trade is a fine answer.

**Setup.** Your desk N is http://localhost:119N. Its folder stands in front of EVERY command, else the command moves the trader's own chart:
`export NEXUS_JOURNAL_DIR='<the folder in your prompt>'; python cockpit/tools/playground.py ...` (Git Bash, from the repo). Load the Chrome tools
once, make your own tab, close it at the end. A helper that only shortens the commands is allowed, inside your desk's own folder, never in `/tmp`: two readers of rounds 17 and 18 shared one file there and read each other's desk.
Look at the picture at every turn you log, and once at the daily, the 4H and the 1H before 08:00: the eye reads, the numbers check it (round 19 judged mostly from numbers).
At every full hour write down for the last three closed 1H candles, and at every 4H close for the last three 4H candles: gap up, gap down or none, with its edges. Going through the zones alone missed a trade in round 23.
Never touch another tab or any page of localhost:1111.
For each chart: `deal again ID` prints an address. Open it on your port, wait 4 seconds, only then `go 08:00 --tf 4h`.

**Commands.** `go --tf 1h` the timeframe. `step 8` the next 15m candles one by one, it stops by itself where price comes into a place you
drew or goes through it, at every close past the high or low of a bounce, and at 22:00. **It goes on only once that stop has its decision:**
`decide CLOSE '[{"kind":"look","why":"..."}]'`, CLOSE being the close of the candle you were just shown. One command, one step: look, `decide`, then `step`. It names no turn: that is for you to judge. `candles 15m 12` numbers. `read --tf 4h 1h` what the code sees: a help, not the truth. Your zones come
from the candles by his rule. `show --tf 15m '{"places":[["supply","4h","d-1 13:00",HIGH,LOW]],"ways":[["A","short name",[8,PRICE],[30,PRICE]],["B",...]]}'`
(names up to 26 letters), `show --tf 15m '{"trade":["long",ENTRY,STOP,TARGET]}'`, `play` (to its stop or target), `after` (the look back).

**Each chart**

0. Write the rules down from memory (`recall`, in `mistakes.md`), then compare.
0b. Your address: take the one `deal again` prints and put your own port in place of 1111.
1. 08:00, top down by the table in `mistakes.md` and the steps of `topdown` and `ways` in `backbone.md`, with `candles 1d 30`, `candles 4h 200`, `candles 1h 200` (edges come from numbers, never from the picture): the daily, the 4H, the 1H, the 15m (a screenshot each, scale 0.6). Log the bias, at most 2 supplies and 2 demands near price with
   exact edges, and the named highs and lows. Name what the night did: `candles 15m 60`, write down the 1H and 4H gaps near price, and every turn that closed since 22:00, buys and sells, with its line, its place and whether price was back since. Draw it.
   **Write no program that finds zones, gaps, levels or turns.** The reader of round 14 did. It read the pages well, but a program held against the script is one script against another, and
   the point is your eye. Single sums (a size, an R) by the command line are fine.
2. Forward with `step` only. At every stop look, think and write the decision BEFORE the next step. Never jump, never go back to change one. Never
   put two steps, or a decision and the step after it, in one command: a reader of round 5 did, and 24 of the 65 decisions were written with later candles seen, so the
   reading did not count. Look at the
   picture at each place and each turn, not only at the numbers.
3. At each 4H close also `candles 4h 30`: did a 4H turn close, and which new zone or gap did it leave? At each full hour the same for the 1H places.
   At every stop ask both ways: did a buy turn close here, did a sell turn close here? Look for all three legs: reversal, continuation, retracement.
4. An order is one limit with stop and target typed, 1R or more, set and filled between 08:00 and 22:00. Not filled by 22:00, or price at the
   target first: it is over. **Only the entry belongs to the day. A filled trade runs until its stop or its target, any day later. Nobody closes it, nobody
   moves its stop.** While it is open there is no second one. After a stop the day is over.
5. Any no or unclear answer on lines 1 to 5 of the card: no order. Before each order say what proves you wrong, and why this place and not the nearest one.
6. **The look back**, once the day is read to 22:00 and the trade has ended, never earlier: `after`. It says what price did in the two days
   after. Look at the chart, then answer its four questions in the log (below). Then the chart is finished.

**The log** is what you give `decide`, a list of these lines. It adds the day and the time by itself, so leave `day` and `at` out. For a turn that closed
earlier add `"closed":"10:15"`. After a stop, or a `skip` at 22:00, nothing more is owed. Without a position `after` works too.

    {"kind":"places","bias":"4H down, daily up","supply":[[HIGH,LOW,"4h"]],"demand":[[HIGH,LOW,"1h"]],"levels":[...]}
    {"kind":"turn","side":"long","line":P,"low":P,"higher_low":P,"size":2.4,"taken":true|false,"stop_place":P,"r_place":0.6,"stop_swing":P,"r_swing":1.4,"target":P,"why":"..."}
    {"kind":"order","leg":"reversal|continuation|retracement","side":"long","entry":P,"stop":P,"target":P,"r":1.6,"place":[HIGH,LOW,"4h"],"taken":"PDH|...|none","stop_swing":P,"r_swing":1.9,"behind_stop":"the next 4H zone behind it and how far, in R","session":"London|NY AM|NY PM|none","emas":"with|against","wrong_if":"..."}
    {"kind":"end","result":"+1.6R|-1R|not filled|taken off","why":"..."}
    {"kind":"after","name":"stop too near|...","plan_followed":true|false,"plan_right_then":true|false,"lesson":"..."}
    {"kind":"skip","why":"the one reason"}

**Report**, short: each chart's order or skip with its result. The sentences that still let you decide two ways, at most five, each with the wording
that settles it. What a better reader would have seen that you saw late. Which mistake of the book you made, and any new one. Any fault of the chart or a command, with how to see it again.

`stop_place` stands behind the whole place, `stop_swing` a little behind the turn's own high or low whatever the place says, each with its R. Plain numbers, for every
turn, the ones you leave out too.

## What price did after the stop or the target

His word, 23 December 2026: "there's learning from seeing what the price did after hitting TP/SL ... it tells you more of your decisions you
took and how to improve". `cockpit/lab/after_exit.py` asks the same questions of every trade, the readers' and the script's:

| It ended | Then | Its name | What it may say, once many trades say it |
|---|---|---|---|
| Stop | A little past it (a quarter of the risk), then to the target | stop too near | The stop stood inside the noise, not behind the place |
| Stop | Far past it, then to the target | right way, too early | The turn was not one yet: which confirmation was missing? |
| Stop | Not to the target | wrong way | The bias or the place. Or an honest loss |
| Target | Another 1R or more before it was back at the entry | target early | The next place was the better target |
| Target | Less | target right | Nothing to change |
| Not filled | Missed by a quarter of the risk or less | entry too deep | The line instead of the half or the gap |
| Not filled | Never near | never came back | No limit would have had it. Not an error |

Four questions for each trade, wins as much as losses:

1. Did I follow the plan? 2. Was the plan right with what could be known then? 3. What did price do after, by its name above?
4. What would I look for next time, that could be seen BEFORE the entry?

The rules of the look back:

- **It never judges one trade.** What came later was not known, and a good result makes a bad decision look good
  ([Baron and Hershey](https://bear.warrington.ufl.edu/brenner/mar7588/Papers/baron-hershey-jpsp1988.pdf)). A loss that followed a right plan stays a good trade.
- **Wins too.** Soldiers who went through what went right and what went wrong got better than those who only went through what went wrong
  ([Ellis and Davidi](https://pubmed.ncbi.nlm.nih.gov/16162059/)). After a win, the useful part is what was still done wrong.
- **A rule changes only when many trades say the same**, one change at a time, and is then tried on new charts. A stop or target fitted to old trades
  fits the old trades ([Carr and López de Prado](https://arxiv.org/abs/1408.1159)).
- **Never before the day is read.** It shows the future of that chart.
- A not filled order whose target came first always has a price that ran. So count all orders, not only the missed ones.

## Whoever writes or checks a script

- The same pages as a reader. A rule in the code names the line of the page it comes from. No page, no rule.
- Only closed candles decide. Cut the candles at the order: the same order. The market upside down: the same order upside down.
- Entries 08:00 to 22:00, a trade runs to its stop or target. Never closed at the end of a day or a week. One whose data ends first has no known result and is
  counted apart.
- A test that fails without the change, and his own trades (the answer key) after every change.
- A number that was not measured is not written, in a comment either.
