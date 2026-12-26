# Trust, as numbers

The trader, 26 December 2026 (241): "how can you know that the concept is well trained on all possible scenarios", "make trust ... a measurable goal".

The honest answer: nobody can prove "all possible scenarios", and no serious source promises 100 percent. What can be done: say each claim plainly, name the
number that proves it, measure it, and stop when it falls short. `python cockpit/lab/trust.py taken 25` prints the first four lines from the played charts.

## The claims

| # | Claim | What proves it | Today (26 Dec, 55 exam charts of liquidity) | Holds |
|---|---|---|---|---|
| 1 | The scripts read the concept right | 299 charts in a row without a miss prove 99 in 100. Beside it 0 differences over years, close by close | 55 of 55, proves 95 in 100. Years: 0 different in 34,196 and 25,073 closes | Partly |
| 2 | Claude reads it right alone | 19 of the last 20, and 59 without a miss prove 95 in 100 | 45 of 55, proves 71 in 100 | No |
| 3 | The drawing is right | 20 charts without a fault, and every fault has a test | 49 of 55. None since chart 74 | Partly |
| 4 | Every situation was met | 20 charts in a row that bring none new on their timeframe. What stays rare is built as a made up chart | 158 met, 6 new in the last 10 charts | No |
| 5 | The tests notice a broken rule | Every fault planted on purpose is caught | 2,218 spoilt answers all caught (the critic, round 6) | Yes |
| 6 | The rule itself is right, not only read alike twice | At least two professional sources, the differences written down, a judge that shares no code | Sources: yes. The judge shares the author and so his misunderstandings | Partly |
| 7 | The critic finds what is wrong | Faults hidden from it: how many it finds. Its points checked: how many were true | Never measured | No |
| 8 | A backtest and Live say the same | One code, 0 differences on the same candles | Not one machine yet (the critic, round 5) | No |
| 9 | Every screen: no jump, no overlap, no lag | The browser tests at 1440, 1024 and 390 px, the words measured on over 3,000 drawings, a play's speed | Desk sizes yes, the phone no (round 7) | Partly |
| 10 | Every Cockpit tool is used right | A list of the 21 drawing tools and each indicator: drawn by command, read back, seen in Chrome | No such list yet. The training uses the levels, the light and the words | No |
| 11 | It can be told as a tutorial | A stranger follows it with the sound off, judged by fixed questions | The story reads well, no titles, no pauses (round 4) | No |

A concept is called passed when 1, 3, 4, 5 and 6 hold for it, 2 reaches its bar, and the critic agrees. 7, 9, 10 and 11 belong to the platform: before the first mix. 8 waits until the mixes have passed (242).

## What the 10 missed charts have in common

Error analysis: read every failure, name it, count it, and mend the biggest group first. In most of them Claude overlooked something that stands on the chart: an older
pair, a session's first candle, a small high, two equal prices, a third level of the same name. The scripts had every one of them right.

**So:** the bookkeeping belongs to the scripts, in the system with an AI too. Claude's place is where a rule has no answer: a borderline V, a story told, a gap nobody
thought of. That fits his word that scripts do the work, not the AI.

## What the professionals do, and what we take

- **The one who judges is not the one who works.** Anthropic's own team: agents praise their own work, and a separate judge is still too kind until it is tuned to be
  sceptical. Give it fixed questions with a hard limit each, examples of a good and a bad judgement, and the running page to click. Agree on what "done" means before
  the work begins. [Harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps), and the talk:
  [Build agents that run for hours](https://www.youtube.com/watch?v=mR-WAvEPRwE) (19:02 the judge, 21:31 taste made into questions, 26:00 the contract, 33:35 and 62:00 reading the record by hand).
  We had: a separate critic, the plan before the test. New: claims 7 and 11.
- **Read about 100 records, name the failures, count them, turn the biggest into a test, go on until no new kind shows up.**
  [Error analysis](https://www.youtube.com/watch?v=xFG1rp0ctGk) (1:38 the four moves, 4:34 when to stop). New: claim 4 and the count above.
- **100 percent is the wrong target. A limit of faults, and what stops when it is used up.** [Google's SRE book](https://sre.google/workbook/implementing-slos/) (read as a search summary).
  We had: one miss of 20, no drawing fault, else the count begins again.
- **No failure in n tries still allows about 3 in n.** [Rule of three](https://en.wikipedia.org/wiki/Rule_of_three_(statistics)). New: "proves at least" beside every score.
- **Break the code on purpose, a test must notice.** [Mutation testing at Google](https://arxiv.org/pdf/2103.07189) (search summary). We had it.
- **A safety case: claim, argument, evidence.** [A template for AI systems](https://arxiv.org/html/2601.22773v3) (search summary). It is the table above. Its own field says that a number for
  confidence as a whole is not solved, so there is no single "trust score" here.

None of these is about charts. That they fit is our judgement.

## Next, in this order

1. Claim 7 at the critic's next round: faults hidden in a copy of the scripts, never in the running ones. It is told that there may be some, not how many. Found under 4 in 5: its brief is mended.
2. Claim 4: the situations never met on a timeframe become made up charts, and `pick` deals the thin ones first.
3. Claim 10: the list of tools, each drawn, read back and seen.
4. Claims 9 and 11 before the first mix. Claim 8 only when setups begin (242, [method-of-training.md](method-of-training.md)).
