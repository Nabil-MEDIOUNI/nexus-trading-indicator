# Ideas

Ideas bigger than the item in work, each in three lines: the idea, what it gives, what it costs. Never what to trade.

## A `where` value with two different sides, said in words
`say` writes a by-side `where` value with two different sides as "[object Object]" ("the 5m Asia [object Object] was
taken"), and a by-side field of a kept ref the same. Saying it ("the 5m Asia low on a buy and high on a sell was taken")
needs a sentence shape of its own and a test. Found 2026-11-25. The fresh review of the same day adds: a kept ref with two
different field sides reads "leg, its low on a buy and its high on a sell", where one field reads "the low of leg", and a
`than` with two sides is read as a ref ("the undefined undefined"), though the reader's header says it may be by side.

## The Archived fold keeps its place by keys
After an action on an archived simulation the list is drawn again with the Archived fold closed, so focus falls to the next
visible menu button, not the row's own. Keeping the fold open across the redraw, and a keyboard test of an archived row,
would close it. Escape on the row menu also reaches the page's other Escape handlers. Found by the review of 2026-11-25.

## The cold list of simulations, faster
The first list after a start reads every event of every simulation: one of 20,000 events takes 300 to 380 ms, near its
400 ms budget. A small summary a simulation (its counts and version, kept beside its events and rebuilt when the file
changes) would make the list read 50 short files. Measured 2026-11-25. Done 2026-11-25 as one file (DECISIONS.md).
