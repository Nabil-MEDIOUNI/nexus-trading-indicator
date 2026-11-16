# The trader's concepts

One file a concept, each learned from the trader's own reviewed trades and his words. This is where every trading method
he has in mind is written down before any code reads it. The skill `studying-trade-ideas` (the workspace's
`.agents/skills/`) fills it through `references/learning-from-reviews.md` and reads it before any idea.

## How a concept grows

1. The trader draws a trade on the Reviews page of the Cockpit (port 1111) and writes why he took it in the trade's
   conversation. His first message is the why.
2. Claude reads the trade, his words and the chart at the moment, and writes or updates the concepts it uses, with the
   trade as an example (`references/learning-from-reviews.md` in the skill).
3. Every rule of a concept is in his words first, then its exact chart reading, then the examples that hold it. A rule
   two of his trades disagree on is written as an open question for him, never guessed.
4. A concept is **confirmed** only when the trader says the written rules are his. Only a confirmed concept is coded,
   and only a coded concept that draws his examples exactly is backtested.

## The states

| State | Means |
|---|---|
| learning | rules written from his words and trades, open questions to him, nothing coded |
| confirmed | the trader said the written rules are his |
| coded | the code draws every example trade exactly, a test holds it |
| studied | measured on the 73 markets by the skill's protocol, the result written in the concept |

## The concepts

| Concept | File | State | Examples |
|---|---|---|---|
| The Fibonacci of a clean higher timeframe CHoCH | `fibonacci.md` | learning (the rule of the 1 is open) | 2 of the trader's drawings |
