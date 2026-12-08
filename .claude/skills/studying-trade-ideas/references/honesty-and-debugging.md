# Honesty, mistakes and debugging

The trader cannot watch the study. Everything he will know comes from what is written. So the study says what it did,
what went wrong, what it could not do and what it does not know, in the same place and with the same care as its
findings. Language models guess when a guess might score: this file is the harness against that.

## Contents

- Mistakes are written, not fixed quietly
- Limits are stated
- A surprise is a bug until proven otherwise
- The bugs to check before a number is believed
- Verification before trust
- What the study never does

## Mistakes are written, not fixed quietly

- `progress.md` has a section "Mistakes" with one line per mistake: the date, what was wrong, how it was found, what it
  changed in the results, and what was done. A mistake that changed a number already reported is reported again with
  the corrected number and the old one beside it.
- A number that cannot be reproduced from a written command is withdrawn, not defended.
- A result that rested on a leak is marked withdrawn in the register, with the leak named. It is never deleted.
- When the study drifted from the trader's words, the drift is named and the step is run again on the words. The old
  run stays in the register as a try.

## Limits are stated

Every document names what the study could not do: markets with short history, thin years, exchange silences, the size
of the hand sample, a check that was skipped and why. "Unknown" is a valid word and is used instead of a guess. A
question the data cannot answer goes to the trader as a question, not as an assumption dressed as a finding.

## A surprise is a bug until proven otherwise

A result much better than expected, a win rate over 90 percent, no losing year, a baseline that loses far more than a
coin flip should, a count that changed between two runs of the same command, a market with twice the events of its
neighbours, a day with every market at the same minute. Each of these is a bug until shown otherwise.

When one appears:

1. Stop producing numbers.
2. Run the `systematic-debugging` skill on it: the evidence first, one hypothesis at a time, the smallest test that
   separates them, no fix before the cause is known. After the second failed fix of the same problem there is no third
   guess, only going back to the evidence.
3. Check the usual doors: the leakage list of `research-protocol.md`, the clock, the sets, the data checks, the table
   below.
4. Write what was found in "Mistakes", even when the surprise turned out to be real.

## The bugs to check before a number is believed

| Bug | The check |
|---|---|
| An edit that did not apply, so a run read no data | every script prints how many trades it read, a zero stops it |
| A fact measured after the order | read the line that computes the fact, find its last candle |
| A position closed in the minute of the next fill | an exit time is the start of its minute: closed means before the fill |
| A stop on the wrong side of the entry | the entry price counts in the furthest price, a stop distance of 0 is skipped |
| An account cut at a period's end | play the account on the whole chain |
| A Monte Carlo interval that shrinks with more paths | an outer bootstrap of the data |
| A check that tests the wrong thing | a check compares only what differs between the cells (paired) |
| A set called fresh that was read for the same decision | each set is recorded with every decision it judged |
| A baseline favoured by a side chosen later | the baseline starts at the trade's own order minute |
| A limit filled after the trade played out | the order is cancelled at the target |
| A sell limit under the price, or a buy limit over it | it fills at once: a return to a level from above is a stop order |
| A stale process number after a restart | check the process is really the one before stopping it |
| An account rule inside the scout (one trade a day, the first fill per market and day) | the scout holds every detection, the account rule lives only in the bodyguard |
| Accounts played by the study's own player | the accounts come from `cockpit/server/trader_book.py` and match it trade for trade |
| A replay that takes a target on a touch | the replay plays the strict rules (through by one tick) and reproduces the stored results first |
| A level definition that is the study's guess | it finds most of the trader's own levels before any result is built on it |
| An account share read on one path decides between books | the gap between books with its interval from whole days resampled, by period, on the markets left out |
| The sealed year read again and again | it is read once, at the end. The ledger names every read of it |
| A run started while the lint check blocked the rule's commit | the commit and the run are two steps: the run starts only after `git log` shows the commit |
| A state read only from the days a record exists for | build the state from the candles for every day, and check its meaning on a few days by hand |
| A switch named like a shell variable the shell keeps (`GROUPS`, `PATH`, `HOME`, `PWD`, `RANDOM`) | name switches after the study, and print which markets the script read first |
| Limits in the bodyguard judged at their placing, with only the filled ones in the file | every placed limit is written with its outcome, and the bodyguard is played two ways written before: the slot held while the limit waits, and the trade entered at its fill |
| A player that drops a trade the market already filled, or re-picks its target at the fill | the target is fixed when the order is placed, a filled trade is always played |
| A number in the ledger with no script behind it | every number written down comes from a committed script and its report |

## Verification before trust

- A new script is run on one day the trader could check by hand, and the day's line is written in `rules.md`.
- A count is run twice from the written command before it is reported. A difference is a bug.
- The engine's reading at a moment is compared with the Cockpit's own chart on three events before the case files are
  trusted.
- A finding that rests on a field is checked by reading five events where the field is true and five where it is
  false, by hand.
- A fact is called known at a moment only after the line that computes it is read. A case file can mix what was known
  at the touch with what was measured after it. Check where the fact's last candle is before the fact is tested.
- Every claim about an outside source carries its link, and only what the source says. A source not read is not cited.

## What the study never does

- Never reports a number without its command, its tries and its shuffled count.
- Never changes a rule because of the result it produced, without a new dated section and a new try.
- Never reads the sealed year early, even to peek at a count.
- Never fills a missing value with a default to let a step pass.
- Never says a check was done that was not done. A skipped check is written as skipped.
