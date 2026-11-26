# The stop judge

A study never ends on its author's word. An agent that has run many rounds gets tired in a way it cannot see: it closes
rows with an argument where a run would answer, it reads a near miss as a no, and it writes "nothing is left". The stop
is earned in steps: a complete map, the work every study owes, then a judge whose job is to refuse. Until then,
"nothing holds yet" is a progress note, never a verdict.

## 1. The map is complete

- [ ] `map.md` lists every path the idea could take: the event on each timeframe and market group, the story (reversal,
      continuation, retracement), the path to the event, each concept in its role, pairs of facts walk forward, every
      entry the trader uses, every stop and target, one trade per event, every cell of `edge-search.md`.
- [ ] Every row is closed: tried with its numbers, or ruled out with a written reason (another row's result already
      answers it, or it cannot be built honestly).

## 2. What every study owes before it may ask to stop

Each on the final book, each with its own rule and report.

- [ ] **The losers' autopsy.** Every loser in its loss class (`teacher-trades-and-checklist.md`), and by how it moved:
      never in profit, in profit and gave it back (how far: 0.5R, 0.8R, 1R), stopped and then reached the target,
      gapped through the stop. Beside it the winners: how near the stop each came before it won. The shares say what
      kind of fix can help at all: a better entry, more room, another target, or none.
- [ ] **The construction, tried.** A small grid written before the run: other entries, other stops beyond other valid
      levels, other levels as targets. Stop or target only. Judged in every period, on the accounts from any start day
      and on the days to pass. A version that looks good is played again on the strict player before it is believed.
- [ ] **The speed of passing, by its levers.** An account passes faster with a higher win rate, more R a trade, or more
      trades. Name which lever each round pulled, and which no round has pulled yet.
- [ ] **The families together.** The trader trades every confirmed family on one account. Play the new book with every
      confirmed book as one list, in real order, through `trader_book.py`, beside the confirmed books without it. The
      new family joins only if the list passes more accounts, fails no more, and keeps the worst day inside the day
      stop. Say how much the families overlap (the days and markets where both trade, and which trade the account takes).
      Nothing of a confirmed family is changed to make room.
- [ ] **The aim table.** The final book against every line of the aim in `SKILL.md`: the accounts and their days to
      pass, against random entries, R a trade on unseen years with its day bootstrap bound, the family test, the win
      rate with its lower bound and its target, the trades against the universe, the forming time, the longest hold, the
      worst day, the markets left out, the sealed year. Each line says passes or fails. A failing line is an open row,
      not a footnote.
- [ ] **No row closed by argument.** A row may be closed without a run only when the run cannot be built honestly. "It
      would be one more choice" is a reason to run it with a check set, not to skip it.
- [ ] **The Backtest page shows the best reading** of the idea, under its name, marked "does not hold" when it does not.

## 3. The judge

A fresh agent, given the trader's words, the map, the ledger, the aim table and the scripts. Never the conclusion.

- Its task is written as a refusal: "Name the strongest reasons this study is not finished. For each, name the run that
  would answer it."
- It checks the signs of a tired author: a row closed without a run, a rule and its result in one commit, a verdict
  minutes after its rule, a near miss not followed up, a line of the aim that fails and is only mentioned, a path
  missing from the map.
- Every runnable row it names goes into the map and is run. The author does not overrule the judge. The author may only
  answer a row with a number.
- The study stops when a judge finds no runnable row. If a judge's rows were run, a new judge is asked again.

## 4. What the trader is told at the stop

The aim table first, with what fails. Then what the losers' autopsy says the book cannot fix. Then the decisions that
are his. Never "there is nothing more to try" without the judge's last report beside it. The verdict is written in the
idea's `report.md` (`conclusions-and-reports.md`).
