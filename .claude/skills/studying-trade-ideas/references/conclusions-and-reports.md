# Conclusions and reports

How a finding earns its words, and how a report, a round summary or a reply with results is written so the trader can
act on it. Feynman: the first principle is that you must not fool yourself, and you are the easiest person to fool.
Heuer's analysis of competing hypotheses: lay out every story that fits, and reject the stories the evidence
contradicts rather than collecting evidence for the favourite. Minto's pyramid: the answer first, the support under it.

## Contents

- The ladder
- Competing stories
- Calibration words
- Grilling every step
- The pre-mortem before "shown"
- The shape of a report
- The rules of writing
- The check before sending

## The ladder

Every statement carries its level and never climbs a level without the test that earns it.

| Level | What it is | What earns it |
|---|---|---|
| Observation | A fact about the data, with its count | The script and its command written beside it |
| Pattern | Observations that repeat | The count by year and by market group, with the shuffled count beside |
| Hypothesis | A story that would explain the pattern | At least one other story that would explain it too, written down |
| Tested claim | A hypothesis that survived its test | The rule written before the run, the register, the baseline, whole days, the family test, the plateau |
| Verdict | What the bar says | The first failing line of the aim with its numbers, or every line passed |

"The sweep depth matters" is a hypothesis. "Sweeps deeper than half the range reversed 1 time in 11 on three weeks" is
an observation. "On the learning years, the rule holds every year at +0.2R against the baseline, 312 trades, shuffled
count 0.0R" is a tested claim. A report keeps them apart.

## Competing stories

Before a finding is written, list the stories that would also produce it:

- Chance, given the number of tries (the register, the shuffled count, the family test).
- A leak (`research-protocol.md`, section 4).
- A few days or one market carrying the total (the count without the best week and without the best market).
- A regime that spans the learning years and not the unseen ones (the count by year).
- The rule being a proxy for something simpler (time of day, the market's direction that day, the range before the
  window).

Then say which evidence tells the stories apart, and read it. A finding no evidence separates from chance is reported
as not shown, with its numbers.

## Calibration words

Use these, and only these, tied to the number:

- **shown**: the tested claim passed its test and the sealed year.
- **holds on the learning years**: passed every check but the sealed year.
- **leans**: above the baseline but inside its noise, or not in every year.
- **not shown**: the test failed, or could not be run. Say which.
- **unknown**: not tested. Never written as if it were "not shown".

Never "probably", "clearly", "strong" or "significant" without the number that would justify the word.

## Grilling every step

Before each step runs, answer in `rules.md`:

1. What exactly is counted, in one sentence a trader could check by hand on one day.
2. What result would make this step fail, in numbers.
3. What the result would look like if there were nothing there (the shuffled count).
4. What this step knows that the trader could not know at the moment.
5. What is the cheapest thing that would change the conclusion, and was it checked.

## The pre-mortem before "shown"

Before a result is called shown, write five lines: it is one year from now and this setup lost money. The most likely
reason is... For each reason, name the check in the study that would have caught it, or say that none would. A reason no
check catches goes into the idea's `report.md` under "Not proven", and becomes a question for the trader if only he can
answer it.

## The shape of a report

1. **The answer, in one or two sentences.** What changed for the trader, or that nothing did. No preamble.
2. **The numbers that carry it,** in one small table: the book's lines against the aim, before and after.
3. **Why,** in three to five bullets, one fact each, most important first.
4. **Mistakes,** with what they changed and what was done.
5. **What is still open,** and what runs next. Only the trader's own decisions are asked, and only if
   `trader-facts.md` does not answer them.

The final report of an idea (`docs/ideas/<idea>/report.md`) leads with the verdict and its numbers, then what was
shown, what holds on the learning years, what leans, what is not shown and what is unknown, each with its count, then the
mistakes, then "Not proven", then the open questions. It is written for a trader who did not watch the study and has to
decide from it.

## The rules of writing

- **One message, one point.** Group what belongs together. No section repeats another.
- **Plain words, short sentences.** Name the thing (the 4 hour close), not its code (H4), unless the code is shown
  beside the name once. No dash and no semicolon in text.
- **Numbers with their meaning.** "+0.1R a trade ahead of a random entry (between +0.04 and +0.17)" says more than a
  label. Say what a number means for passing accounts, and which side (scout or bodyguard) it comes from.
- **Say the size and the doubt** in the same sentence as the number: few trades, a near miss, years the book was chosen
  on.
- **Each group's last day:** every report names the last day its candles reach.
- **Tables for comparisons, bullets for reasons, prose for the story.** At most six columns in a table.
- **No internal process.** Script names, commit hashes and round numbers only as one line at the end for the record.
- **End on the next step,** never on an offer or a question the facts already answer. Never offer a forward test.

## The check before sending

- Can the trader act on the first two sentences alone?
- Is every number traceable to a written rule and a script?
- Is anything asked that `trader-facts.md` answers? Remove it.
- Would a professional reviewer find a sentence that claims more than its numbers? Fix it.
