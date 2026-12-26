# How we test a concept: think first, then chart

The trader, 24 December 2026 (219, 220): "you say choch down come next but i din't see you hit the play and see it get drawn", "what are you even
testing my bro?", "think deeply how to do tests and how to stress test them and edge cases".

What went wrong: 20 charts of structure were read standing still. That asks "can it read what already happened". Live asks something else: which
close makes the next break, and is it seen at that candle? Nothing was played. Nobody had written down which situations must be seen, so 20 charts
held one break on a candle still open, and nobody noticed. Charts were counted, situations were not.

## 1. Before the first chart: one page, or it does not start

`lab/train.py deal` refuses a concept without its page in `plans/<concept>.md`. Before a line of it is written, read the concept in
[his-tools.md](his-tools.md), his own definitions (225), and his words in the archive. The page answers, in this order:

1. **What does he need from this concept, live?** One sentence. A test that does not ask that is left out.
2. **What is the rule?** So plain that two people would give the same answer on the same chart.
3. **It failed in a month. Why?** At least five reasons, written as if it had happened. Each one becomes a test.
4. **Every situation**, as a list: the ones where it happens, and the look-alikes where it does not. Both sides, up and down.
5. **What is said before play, and what would prove it wrong?**
6. **Who judges?** Never the one who answered. The raw candles, by a second reading written apart.
7. **How can this test fool us?** What would still pass with the rule broken?
8. **What does he see on the chart?**

**From high to low, in every plan (his 236).** Which timeframe shows it, where it came first (one step down), which one holds more when they
disagree, and how often a low one grows into a high one. Counted, with a source, before the first chart.

## 2. The tests, each asks something the others cannot

| # | Test | It asks | Who |
|---|---|---|---|
| 1 | **Say it, then play it** | The level and the word are written first. Then candle by candle until Nexus draws it, or the level moves | Claude in Chrome, the script beside it, he watches |
| 2 | **The list of situations** | Is every line of the page seen, both sides, and the look-alikes refused? | Both. An open line is an open line, however many charts |
| 3 | **Made up charts** | The edge itself: one tick over, exactly on it, one tick under. The answer is known because we built the candles | Script |
| 4 | **The same chart, changed** | Upside down: every up becomes down. All prices times two: the same reading. More candles after it: nothing of before changes | Script |
| 5 | **Years, candle by candle** | What the script says at each close as live, against the same moment read with all the history. One difference stops the work | Script alone, no AI |
| 6 | **Sabotage** | The rule is broken on purpose, one way at a time. A test must notice each | Script |
| 7 | **The same question twice** | The same day in another disguise, later. Another answer is a guess, even when one was right | Claude |
| 8 | **The page** | Drawings, speed, narrow window, a day switched in the middle | Chrome |
| 9 | **Everything before** | All older concepts and his own trades again | Script |

Standing still charts stay as the warm up before test 1. They no longer decide.

## 3. What passes

The bar of his training stays (190): the last 20 new charts, 19 by eye, 19 by the script, no drawing fault. Now a chart is a **played** one. And:
every line of the list seen on both sides, tests 3 to 6 with no difference, test 7 with the same answer. Two scores, never one: **Claude** and
**the scripts alone**. Where the two differ, or the rule has no answer, that moment goes on the list "here somebody must decide". That list is
what the system with an AI is for. The system without one skips there.

## 4. Against forgetting

- Files hold it, not the talk. Before each round: read the concept's page, `mistakes.md` and the open lines. Nothing else.
- Say the rule from memory first, then open the page. A difference is written down before the round.
- The answer stands in a file before play. An answer that misses a part is sent back before anything is shown.
- After each round: tick the lines, write the mistake, write the next step. A new session goes on from there.
- Stop and think again, on paper, when: he does not understand what he sees, two mistakes of one kind, or a round teaches nothing new.

## 5. Played, for each concept to come

Never which way price will go. Always: if this closes there, Nexus shows that.

| Concept | Said before play | Look-alikes |
|---|---|---|
| 3 Levels, sessions | Which level price meets next. What changes at the next day, 4H, week and session end | Touched to the tick, yesterday's session line, a week the clocks change |
| 4 Liquidity | The level. A wick past it and a close back: swept. A close past it that stays: a run | One tick past, a V with no level under it, equal highs nearly equal |
| 5 Zones | The edge. A wick into it: price is there. A close through the far edge: broken | A near touch, a pause with no force, a zone used up |
| 6 FVG | The third candle must leave the space open. The first wick back uses it up | A weak middle candle, a space too small, the third candle still open |
| 7 Fibonacci 0.5 | The leg and its half. A new extreme moves it | The wrong leg, an extreme on an open candle |
| 8 EMAs | Which close turns the state | A close between the two lines, a touch that turns nothing |
| 9 Volume | How much this candle needs to stand out | An open candle, a night hour, a silence of the exchange |
| 10 A and B | Both ways, where each is proven, where each is wrong | A wick through a zone, a zone too near, price between both |

## Where this comes from

- Test each side of an edge and the edge itself, and each change from one state to another: [ISTQB, the testers' syllabus](https://www.istqb.org/wp-content/uploads/2024/11/ISTQB_CTAL-TA_Syllabus_v3.1.2.pdf).
- Steps in random order with a check after every one: [Hypothesis](https://hypothesis.readthedocs.io/en/latest/stateful.html).
- Change the input in a known way when the right answer is hard to know: [Segura and others, 119 papers](https://eprints.whiterose.ac.uk/110335/1/segura16-tse.pdf).
- Live against hindsight. Its warning is our fault of today: signals that never came up were never verified: [Freqtrade](https://www.freqtrade.io/en/stable/lookahead-analysis/).
- A task two experts would judge alike, cases where it should and should not happen, consistency over repeated tries, and a test always passed teaches nothing new: [Anthropic on evals](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).
- An AI calls work finished too early and must test as a person would use it: [Anthropic on long work](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).
- The longer the talk, the worse the recall. Notes outside it: [Anthropic on context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).
- Think it failed, then say why: [Gary Klein's premortem](https://hbr.org/2007/09/performing-a-project-premortem) (its public summary only).

None of these is about charts. That they fit here is our judgement. The ISTQB, Hypothesis and Segura lines were read as search summaries, not in full.

## Before a concept is called passed (his words 226 and 227, 24 December 2026)

1. Count how often each thing the concept teaches HAPPENED live on the charts played, both ways. An answer that stays the same from stop to stop is no
   practice. Each main situation at least 10 times live, else more charts picked for it.
2. The critic, an agent of its own, gets the files and the raw record, never my conclusion. It names what was not tested. It has to agree.
3. Only then the alert to him.
4. The claims of [trust.md](trust.md) that belong to the concept hold (241): a score with what it proves, the situations until none new shows up, the failures read and counted.

## What a drawing fault is (26 December 2026, written before the twenty that begins at chart 100)

The critic's round 10: 64 of 100 charts showed a word with a fault, and each look found another kind. So the list stands here, and it is not changed inside a twenty.

**A fault, the twenty begins anew:**
- A word on a candle, or its white edge biting into one. A word on another word, or less than 2 pixels beside it.
- A name cut in half, at an edge or under the table. A break that lost its own word or colour.
- A word nearer to another's line than to its own, or more than 14 pixels from its own, with nothing pointing there. A swing's name counts too (chart 113), its own is the high or low of its candle.
- A pointer through another word. A word across a level's line, a session's line or a box's edge while a free place is near.
- The light on another thing than the words speak of. A name, a price or a line that is not Nexus's. A jump, a blank chart, a view that is not wide.

**Counted over 100 charts, but the twenty goes on:** a word in an EMA or on a swing line with no free place near, still easy to read.

**No fault:** the dashed line of the present price behind a name, pale volume bars behind a name, a thin pointer over the one candle at its own line, a word on the
other side of its own line and near it, a swing's name lifted over a neighbour's wick.

**After every mend of the drawings:** 100 charts nobody picked are counted before and after, every kind of word against every kind of line. One mend that heals one word and hurts another shows there. Before this list each fault was mended only for the word that showed it.
