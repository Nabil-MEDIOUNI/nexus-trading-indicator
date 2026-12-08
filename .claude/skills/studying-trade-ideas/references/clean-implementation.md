# Clean implementation

The study leaves behind only what the next idea needs: the shared code, the idea's scripts in run order, the documents
and the register. Everything else is removed or moved. Most shared research code cannot be run again on the first try
(Trisovic et al. 2022): the cure is one written command per number and nothing that depends on the machine it ran on.

## Where things live

| What | Where |
|---|---|
| Shared code every idea uses | `cockpit/research/ideas/lib/` |
| The idea's own scripts | `cockpit/research/ideas/<idea>/`, one script per step, named for the step |
| The idea's data | `%LOCALAPPDATA%/nexus-trading-indicator/<idea>/`, through `cockpit/tools/data-home.js` |
| The idea's documents | `docs/ideas/<idea>/`: `prompt.md`, `rules.md`, `map.md`, `ledger.md`, `progress.md`, one `round-<n>.md` a round when a round needs more than its ledger entry, `report.md` at the end |
| Hand readings | `docs/ideas/<idea>/cases/<market>-<day>.md` |
| The trader's concepts | `docs/concepts/` |
| Scratch, probes, screenshots, one off checks | the session's scratchpad, never the repo |

## The tools a study builds once, in its folder

| Tool | What it does |
|---|---|
| The strict runner | every setup on the strict player, one row per trade with the alert, order, fill and exit |
| The scoreboard | win rate, trades a year, the accounts from any start day, the longest losing streak, the closes within 5 and 15 minutes, the trader's reviewed trades found |
| The fast racer | stops fill as `play_strict` does, over grids, every year a judge |
| The walk forward | skips and combinations chosen only on the years before each test year |
| The cards | a card per trade, the facts relative to the side, the losers sorted by loss class |
| The context reader | the facts before the trigger for every trade, read walk forward as skips, takes or pairs |
| The decider | one trade per event from several variants |

The fast racer is used only after it gives the strict player's results on the stored trades.

## The rules

- **One script per step, run from one written command.** The command is in `rules.md` beside the step. A script takes
  the set name and writes to the data home. No notebook, no script that only works after another was edited by hand.
- **Shared code moves to lib when a second idea needs it, not before.** It moves with a test, and the idea imports it.
- **What a step no longer needs is removed in that step's commit.** Git holds the history, the repo holds the present.
  Data that cannot be rebuilt is moved, not deleted. A dead end's result stays in the register as a line, its code does
  not stay in the repo.
- **No commented out code, no "old" folders, no v2 names.** A change is an edit with a dated line in `rules.md`.
- **Thresholds in one file with a fingerprint** in the idea's code folder: a script refuses to run when the thresholds
  file is not the one the rules fingerprinted.
- **Every output file names its inputs**: the set, the rules section date, the thresholds fingerprint, the git commit.
  A file without them is rebuilt.
- **Tests for what matters**: the event's example days, the cut test, the second reading, the player's parity. A fix
  comes with a test that fails without it.
- **Suites green before a commit**: unit, server, lint, and the browser files the step touched, one file at a time.
  Commit headers are 100 characters at most, the hooks always run, never push.
- **Long jobs detached**, split per market, their log in a file named in `progress.md`.
- **The trader's server on 1111 is never touched.** Probes run with `NEXUS_WARM=0` on a data copy and are stopped by
  their pid. No picture goes into the repo.
- **Plain words everywhere**: names say what happens (`eventsByDay`, not `processedData`), comments say why, no dash and
  no semicolon in text.

## When the idea ends

- `progress.md` says done, with the date.
- The idea's verdict lives in its own folder's `report.md` (`conclusions-and-reports.md`).
- The idea's folder holds only the scripts that produce the report's numbers, in run order, and the documents.
- A lesson that changes how every future idea is studied goes into this skill, stated as a rule with no history. The
  idea's own results stay in its folder.
- Probe servers stopped, data copies and screenshots out of the workspace, the handoff written.
