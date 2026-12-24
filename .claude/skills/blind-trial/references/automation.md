# How a script earns trust, and where the human stays

His word, 24 December 2026: "one line of code could change the whole story ... inspire from high standard resources about algorithms
and writing scripts that replace human discretion and backtesting and how high professionals do reach a system to trust through
automation and where do they jump in as humans that machines can't replace."

Read on that day, the first three in full text on this computer. The fourth is one reader's notes on a book, so second hand.

1. Arnott, Harvey and Markowitz, [A Backtesting Protocol in the Era of Machine Learning](https://people.duke.edu/~charvey/Research/Published_Papers/P138_A_backtesting_protocol.pdf) (2019)
2. Futures Industry Association, [Guide to the Development and Operation of Automated Trading Systems](https://www.fia.org/sites/default/files/2019-09/FIA-Guide-to-the-Development-and-Operation-of-Automated-Trading-Systems.pdf) (2015)
3. Dietvorst, Simmons and Massey, [Overcoming Algorithm Aversion](https://marketing.wharton.upenn.edu/wp-content/uploads/2020/07/Dietvorst-Overcoming-Algorithm-Aversion.pdf). People forecast test scores there, nobody traded
4. [Notes on Robert Carver's Systematic Trading, part four](https://overtone-aql.pages.dev/life/systematic-trading-practice-part4)

## What makes the code worth trusting

| What they ask | Here | State |
|---|---|---|
| The reason comes before the test (1) | The card says who is on the other side, before any count | Done |
| Every try is written down, the failed ones too (1) | `TRIED.md`, `features.md`, the bar frozen before the run | Done |
| A test repeated until it fits is no test any more. Only live trading is truly unseen (1) | Study, Check once, the blind year once. Then small and watched | Done, live not reached |
| Simple, and a person can say why it traded (1) | Each step of the script is one sentence under the candles (`script --show`) | Done on 24 December |
| Most ideas fail, and that is the work going well (1) | No idea has passed yet | True today |
| Whoever tests for you wants to please you. Check them (1) | A second reader, answer keys, a planted edge (`plant_count.py`) | Done |
| Each part tested alone, then together, then again after every change (2) | Unit, server and browser tests before each commit | Done |
| Tested on worse days than it will ever meet (2) | Made up markets, silences of the exchange, gaps | Done for the chart. Open for his way's script |
| Watched all the time while it trades, with a sign of life, and a stop button (2) | The desk's status, Live starts paused | Open: a rehearsal of the stop on a running system |

## Who does what

| | The machine | The trader |
|---|---|---|
| Before | Finds every trade of the setup, all the years | Picks the idea, the markets and the risk |
| At the entry | Level, stop, target, size, always the same way (4: people go wrong most in size and in the exit) | Looks for a fault, not for a feeling: news the script cannot read, candles missing, a drawing that is plainly wrong. Then takes or skips |
| In the trade | Holds to the stop or the target | Does nothing |
| After | Counts every trade, the skipped ones too | Reads the count of the skips once a month: did they help? |
| When it goes badly | Stops at the day's limit and the floor | Decides whether to pause. A losing stretch alone is no reason to change a rule (1). A bug is |
| A change | A new version, tested from the start | Asks for it, with a reason that can be counted |

- People use a script more, and do better with it, when they may correct it a little, even very little (3). So his yes and no at each trade stays.
- A human word that is not written down teaches nothing. Every skip gets its reason, and the platform says later how that trade went.
- What a machine does not see today: the news, a rumour, why a market is quiet. That is where he adds something. Nobody has measured
  yet whether he does, his own count will say it.
