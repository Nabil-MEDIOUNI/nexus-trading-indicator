# Fast, on a laptop that keeps working

Speed is part of the method. A round that waits an hour for a number it could have had in a minute costs the study a day,
and a run that fills the memory stops the trader's work. Nothing here drops a check: the same rules, the same strict
player, the same three periods. Only the order of the work and the use of the machine change.

## 1. The cheapest read that can answer the question

Before any run, name the level the round needs. Start at the lowest one that can decide it.

| Level | What it reads | What it may decide |
|---|---|---|
| The stored trades | Trades the strict player already played | A skip, a category left out, an account rule, a group to read |
| The kill read | The whole pipeline on the last period only | Stop a path. Never accept one |
| The full read | Every coin, every period | Accept a change to the book |

- A new event (a window, a level, a trigger) goes to the kill read first. Write the rule so that a failure in one period is
  enough to stop, then the kill read is exact: a path that fails its rule in the last period cannot pass it.
- A path that survives the kill read gets the full read. Only the full read moves the book.
- Never build new events to answer a question the stored trades can answer.

## 2. The pool: several coins side by side, under a memory floor

Long runs go through `cockpit/research/ideas/lib/pool.js`. A job is one process for one coin or one setup.

- A new job starts only while the free memory, less what the jobs just started will still take, stays above the floor.
  Never more than the maximum at once. With memory short the pool waits, it never pushes.
- Every job runs below normal priority, so the trader's own work stays quick.
- Measure before choosing the numbers: the free memory now, and the peak of one job on the longest period. The floor is
  what the trader's own programs need (6 GB unless measured otherwise), the job size is the measured peak.
- A step that writes one file for every coin writes a part for its coin, and the parts are joined in the coins' order, so
  the file is the one a single process would write.
- One pool at a time. Two pools are two budgets, and the floor no longer holds.

## 3. Profile before making anything faster

A slow step is measured, not guessed: `node --cpu-prof` on one coin over the longest period, then the functions by their
share of the time. The usual finds:

- A scan of the whole candle list for every event (`filter` or `find` over years of 1m candles). Give the code the days
  around the event, cut out by a binary search.
- The history opened and read again for every event. Read each timeframe once for the run and answer from memory
  (`cockpit/research/ideas/lib/state.js` does it for the chart state).
- The same thing built again by every step, or by every idea. Build it once, store it in the common data, read it.

## 4. Faster must be the same

A faster path is used only after it is shown to give the same files as the slow one: run both on the same coin and
period, into two folders, and compare every output byte for byte. Any difference is found and explained before the fast
path's numbers are read. Another idea's code is never edited to make it faster: wrap it, feed it less, or put a reader in
front of what it calls.

## 5. Waiting

- A long run is started detached with its log in a file and a watcher that reports when it ends. No agent is given the
  job of waiting on a run.
- While a run is going, do the rounds that need only stored trades, write the next rule, or build the next report.
- Say how long a run took, per step, in `progress.md`. The next session plans with measured times, not guesses.
