# The trader's ideas

One folder per idea, everything of it in one place. An idea is built only from concepts the trader confirmed
(`docs/concepts/`). No idea is open.

## How an idea is made

1. The trader tells the idea in one prompt, in his own words, in a session opened in the workspace.
2. The skill `studying-trade-ideas` (the workspace's `.agents/skills/`) gives it a real name, its window and its event, as
   `play-<window>-<event>`. A number never stands for an idea.
3. The idea is worked in its own git worktree beside the main folder (`<workspace>/play-<name>/`, its own branch), with
   its own server on its own port (`python cockpit/research/ideas/lib/idea_desk.py on|status|off <idea> <port>`, the
   first free port from 1112 up) and its own data. The trader's server on 1111 and its data are never touched.
4. The skill writes the idea's files from its templates (`assets/idea-files/`), counts every possible trade on the 73
   markets, reads what the market did, and gives the `/loop` line that runs the rounds.
5. The idea's book goes to the Backtest page in one import (`cockpit/research/ideas/lib/post_books.py`).
6. The idea comes into the main folder only when the trader confirms it. Its folder stays as its record when it ends.

## What an idea folder holds

`docs/ideas/<idea>/`:

| File | Holds |
|---|---|
| `prompt.md` | the trader's words, word for word, the status, the folder, branch and port |
| `rules.md` | the dated rules, the universe count with its command, every rule written before its run |
| `map.md` | every lever and category, open or closed, with the reason |
| `ledger.md` | one entry a round: the bet, what was done, measured and learned, the decision |
| `progress.md` | the aim table with the idea's numbers, the exact next step, what runs, what to do with each outcome |

The rounds and the report are added as the study goes. Its code is `cockpit/research/ideas/<idea>/`, its data
`%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`. The method, the bar and the honesty rules live in the skill.
