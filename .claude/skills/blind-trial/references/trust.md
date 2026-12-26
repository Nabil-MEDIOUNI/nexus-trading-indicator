# Trust, as numbers

The trader, 26 December 2026 (241): "how can you know that the concept is well trained on all possible scenarios", "make trust ... a measurable goal".

The honest answer: nobody can prove "all possible scenarios", and no serious source promises 100 percent. What can be done: say each claim plainly, name the
number that proves it, measure it, and stop when it falls short. `python cockpit/lab/trust.py taken 25` prints the first four lines from the played charts.

## The claims

| # | Claim | What proves it | Today (26 Dec, liquidity, 56 exam charts on 28 days) | Holds |
|---|---|---|---|---|
| 1 | The scripts read the concept right | Years, close by close, against a judge without shared code: 0 different. Beside it the charts, counted by day | Years: 0 different in 34,196 and 25,073 closes. Charts: 56 of 56, 28 days without a miss prove 90 in 100 days | Partly |
| 2 | Claude reads it right alone | 19 of 20 charts fixed before they begin (now 78 to 97), and each timeframe for itself | 46 of 56. 5m 14 of 16, 15m 10 of 15, 1H 9 of 11, 4H 7 of 7, daily 6 of 7. 18 of 28 days prove 47 in 100 | No |
| 3 | The drawing is right | 20 charts without a fault since the last mend, every fault with a test | 50 of 56, none since chart 74 | Partly |
| 4 | Every situation was met | 20 charts in a row that bring none new on their timeframe, and each line of the plan's table marked: played, built or neither | 158 met, 6 new in the last 10 charts. The table is not marked yet | No |
| 5 | The tests notice a broken rule | Every rule broken by a hair, one at a time: a test fails | The critic broke 12, seven passed unseen. All seven are caught since (`edges.test.js`, `levels-years.js`). The other rules of concepts 2 and 4 are not broken one by one yet | No |
| 6 | The rule itself is right, not only read alike twice | At least two professional sources, the differences written down | Sources: yes. Script and judge share the author and so his misunderstandings | Partly |
| 7 | The critic finds what is wrong | Faults hidden from it, and a copy without any: found, missed, false alarms | 6 of 6 found, no false alarm (26 Dec). Worth less than it looks: the files' times and a file's name leaked, and no fault sat in a judge or the engine | Partly |
| 8 | A backtest and Live say the same | One code, 0 differences on the same candles | Waits until the mixes have passed (242) | Later |
| 9 | Every screen: no jump, no overlap, no lag | The browser tests at 1440, 1024 and 390 px, the words measured on over 3,000 drawings, a play's speed | Desk sizes yes, the phone no (round 7) | Partly |
| 10 | Every Cockpit tool is used right | A list of the 21 drawing tools and each indicator: drawn by command, read back, seen in Chrome | No such list yet | No |
| 11 | It can be told as a tutorial | A stranger follows it with the sound off, judged by fixed questions | The story reads well, no titles, no pauses (round 4) | No |
| 12 | It still holds after the last change | Each number carries its commit. A change of the scripts, the engine or the chart makes it old until it is run again | The lab's tests run at every commit, the years by hand | Partly |
| 13 | The same answer twice | The same day again in another disguise | Never done for any concept | No |
| 14 | It holds on wild days | The scripts on all Study weeks, Claude on days that are not calm | Scripts yes, Claude has seen calm days alone | Partly |
| 15 | It knows when it does not know | The share of moments handed on as "here somebody must decide", and whether those were the hard ones | Never counted | No |

12 to 15 came from the critic, who also corrected the first version of this page: it counted charts of one day as if they were apart, and it called claim 5 proven by the wrong test.

A concept is called passed when 1, 3, 4, 5, 6 and 13 hold for it, 2 reaches its bar, and the critic agrees. 7, 9, 10, 11, 14 and 15 belong to the platform: before the first mix. 8 waits until the mixes have passed (242).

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
  [Error analysis](https://www.youtube.com/watch?v=xFG1rp0ctGk) (1:38 the four moves, 4:34 when to stop). It speaks of kinds of failure, good records read too. New: the count above. Claim 4 borrows the idea for situations, that is ours.
- **100 percent is the wrong target. A limit of faults, and what stops when it is used up.** [Google's SRE book](https://sre.google/workbook/implementing-slos/) (the critic read the page). A limit has a time and names what stops.
  We had: one miss of 20, no drawing fault, else a new twenty begins.
- **No failure in n tries still allows about 3 in n.** [Rule of three](https://en.wikipedia.org/wiki/Rule_of_three_(statistics)). New: "proves at least" beside every score. It asks for tries drawn at random that do not lean on each other. Ours are picked for rare things, two a day, so days are counted.
- **Break the code on purpose, a test must notice.** [Mutation testing at Google](https://arxiv.org/pdf/2103.07189) (search summary). We had it for the judges, not for the scripts.
- **A safety case: claim, argument, evidence.** [A template for AI systems](https://arxiv.org/html/2601.22773v3) (search summary). It is the table above. Its own field says that a number for
  confidence as a whole is not solved, so there is no single "trust score" here.

None of these is about charts. That they fit is our judgement.

## Next, in this order

1. Claim 5: every rule of concepts 2 and 4 broken by a hair, one at a time. Claim 7 again at a later round: one time for all files, the key outside every folder, a fault in a judge, one in
   script and judge alike, one in the engine, and a copy without any.
2. Claim 4: the situations never met on a timeframe become made up charts, and `pick` deals the thin ones first.
3. Claim 10: the list of tools, each drawn, read back and seen.
4. Claims 9 and 11 before the first mix. Claim 8 only when setups begin (242, [method-of-training.md](method-of-training.md)).
