# The Simulator teaches how he finds his trades

Written 2026-11-22. The trader: "we are not supposed to teach what every tool is, that should be known from online great
resources and from professional traders, the simulator is supposed to be for teaching the system and me how we find the
trades using the tools and concepts that i talk about with claude".

This replaces the tool skills of docs/simulator-levels-proposal.md (a skill per tool, filled by marking it). What a fair
value gap or a liquidity sweep is, the system knows already. What it must learn is his way: which tools and concepts he
combines, in what order, in which context, to take a trade, and what makes him pass.

## The method, from research

- The Critical Decision Method (Klein, Calderwood and MacGregor, 1989): an expert's knowledge is drawn out of real
  decisions, one at a time, by asking about each: what he noticed first, what he expected to happen, what he was looking
  for, what would have made him do something else. Each position he takes on a day is one such decision, and Claude's
  talk asks these questions about it.
- Saturation (Glaser and Strauss, grounded theory; Guest, Bunce and Johnson, 2006): you have learned enough of a person's
  reasons when new cases stop bringing new ones. That is the gate of each level, measured, never a count of days.

## What is learned

- A trade: a position he placed on a day, with the drawings he made before it, the chart's facts at its moment (the tools
  the platform already reads: structure, breaks, the EMA channel, fair value gaps, liquidity, the session, the higher
  timeframes), and his reasons in his words from the talk.
- A reason: one thing he says made him take it or would make him pass ("the London low was swept", "the 15m gap held",
  "the 4H was down"). Claude reads his words into reasons, he confirms them. Reasons are his words, kept as he says them.
- A setup: a group of his trades that share their reasons, named by him, with its parts in his words: the context, where
  he looks, what makes him enter, where the stop goes, what draws the target, what makes him pass.

## The levels, each opened by evidence

| Level | He does | The system does | It ends when |
|---|---|---|---|
| 1. Your trades | Places the trades he would take on past days, and talks each one through | Asks about each decision (the questions above), reads his reasons | New trades stop bringing new reasons: saturation over his last trades |
| 2. Your setups | Names the groups, says each part in his words | Groups his trades by their reasons, never by its own idea | Every trade belongs to a setup he named, each part confirmed |
| 3. Finding them together | On a new day, says take or pass where the system points | Points where it thinks one of his setups is forming, before he acts | Its points match his takes and passes, by a lower bound that luck cannot reach |
| 4. Unseen days | The same on days neither has seen, some coming back unannounced | Finds his setups alone | His setups hold: the same decisions on days that come back, each setup's record in R |
| 5. The account | Plays his setups as the Kraken account | Plays them with him | The account passes, or he sees why it ended |

## Saturation, made exact

After each trade's talk, its reasons are compared with all the reasons before it. A trade is new when it brings a reason
not seen before. Level 1 ends when the last 8 trades in a row brought no new reason, with 15 trades at least (Guest et al
found most reasons came in the first 12 cases). Both numbers are settings, shown on the page as they move: "6 of your
last 8 trades brought nothing new".

## What the page shows

- The path: five levels, each a card, the one he is on with its own measure in words ("12 trades, 9 reasons, the last 5
  brought nothing new").
- A level's page: what this level is for in one line, how it fills in three short steps, and what it has learned so far:
  his reasons with how many trades each, then (level 2) his setups. Never a list of tools to fill.
- A day: the chart, his drawings, his positions, and the talk on each, where Claude asks its questions.

## What stays from before

The blind day, the replay, the drawings, the positions played by the strict player, the talks, the reviews (now a recap of
his reasons and setups), the gap-filling days (gaps become contexts his reasons have not met yet: a reason seen only in
London is not known for NY AM).
