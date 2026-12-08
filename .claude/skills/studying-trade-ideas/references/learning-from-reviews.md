# Learning the trader's concepts from his reviewed trades

The trader teaches his methods through his own trades: he draws a trade on the Cockpit's Reviews page and writes why he
took it. This file turns one review into knowledge in the project's concept library, `docs/concepts/` (its `README.md`
holds the states and the index). The two traps it exists to avoid are a rule invented from one example and a trade
tested that the trader never described (`research-traps.md`).

## Contents

- The four rules
- Reading one review
- Recording his confirmation
- The cases the steps do not settle
- A concept file
- From a confirmed concept to an idea

## The four rules

1. **His words first.** Every rule of a concept starts as his sentence, quoted. A reading of the chart is written beside
   it, never in its place.
2. **One example never makes a rule.** A rule is written from his words and held by his examples. When two examples
   disagree under every reading tried, it is an open question to him, written in the concept with both examples and the
   readings tried. Never pick one and code it.
3. **Nothing is coded before he confirms.** A concept goes learning, then confirmed (his word that the written rules are
   his), then coded (the code draws every example exactly, a test holds it), then studied (measured on the 73 markets by
   `research-protocol.md`).
4. **Ask in chart words, with the trade in front of him.** A question names the trade, the time, the price and what the
   two readings would draw, so he answers by looking.

## Reading one review

When the trader says he reviewed trades, or asks to read the Reviews page:

- [ ] **Fetch** every trade of his from `/api/lab/trades` on his Cockpit (port 1111): `source` "mine", not deleted, its
      name without "drawn by Claude" unless he corrected that one. Note for each: the coin, the timeframe, the side, the
      entry time and prices, its drawings (the fib, rectangles, lines, their points and prices), and its conversation
      (`dialog`: his first message is the why, every later message of his counts too).
- [ ] **Read the chart at the moment** on the Cockpit's replay chart (`ChartView.chart.load(coin, tf, {fresh: true,
      keepView: false, centre: true, until: T, replayAt: T})`, never the `?at=` link), top down and looking left: the
      weekly and daily story, the 4H and 1H, the timeframe of his drawings, the lower timeframe of the entry. Read every
      Nexus object the chart draws at that moment (`ChartView.chart.state`) with code, and look at the picture for the
      shape (`reading-events.md`).
- [ ] **Map his words to the chart:** each thing he names (a level, a sweep, a CHoCH, a gap, the fib's 0.5, a window) is
      found on the chart at its time and price, written as "his word: what the chart shows there".
- [ ] **Find the concepts it uses.** For each, open `docs/concepts/<concept>.md`, or create it from the skill's
      `assets/concept-file.md` and add its row to the index in `docs/concepts/README.md`. Add the trade as an example
      (its id, the time in Berlin, the prices, what it shows), add or sharpen rules from his words, and test each written
      rule against every example of the concept: does the chart reading of the rule draw his trade? Write the result in
      the rule's row.
- [ ] **Name the conflicts.** A rule his new trade breaks, or two examples no reading fits, become an open question
      with both trades named.
- [ ] **Compare with what Claude drew** when he corrected a trade Claude drew: what moved (the 1, the 0, the entry, the
      stop, the target), by how much, and why, from his words. The mistake is written in the concept as a lesson.
- [ ] **Report to him** in the chat: per trade, what was learned, which rules it holds or breaks, and the open
      questions, in chart words. Nothing else is done with the concept until he answers.

## Recording his confirmation

A concept is confirmed only by his explicit word that its written rules are his. When he gives it:

1. The concept file's state line changes to confirmed, with the date and his words quoted:
   `State: **confirmed** on <date>: "<his words>"`.
2. Each rule he confirmed gets the state "confirmed" in the rules table. A rule he did not confirm stays "written, to
   confirm" and the concept is confirmed without it, or not at all if he says so.
3. The concept's row in the index of `docs/concepts/README.md` gets the new state.

A later state (coded, studied) is recorded the same way: the state line with its date and what earned it (the test
that holds the examples, the study's folder), and the index row.

## The cases the steps do not settle

- **A trade with no words** (no message of his in the conversation): learn only what his drawing shows, mark every rule
  it adds "from his drawing, no words yet", and ask him for the why of that trade first.
- **A deleted trade** (`deletedAt` set): skip it. A deletion says nothing about the trade unless he says so. When
  Claude removes examples, it writes that in the concept that lost them.
- **A trade already learned:** each concept's examples table names the trade's id. Read it again only when its
  `updatedAt` is newer than the review that learned it (he changed the drawing, the position or the words), and say what
  changed.
- **The browser:** Playwright saves snapshots in the workspace's `.playwright-mcp/`. Delete that folder when the reading
  is done, never commit it, and save pictures only in the session's scratchpad.

## A concept file

The skill's `assets/concept-file.md`: the state, his words, the tool, the rules table (rule, chart reading, held by,
state), the examples table, the open questions, what is known from any study. One file a concept, small and current. A
study's record lives in its own folder (`docs/concepts/<concept>/`), never in the concept file.

## From a confirmed concept to an idea

A confirmed and coded concept is a tool the ideas use (`idea-intake.md`): the idea's checklist is written from the
concepts' rules, its teacher trades are the concepts' examples, and its numbers are read by the protocol.
