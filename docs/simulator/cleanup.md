# Cleanup

Every file, route, table and doc the funnel replaces or nothing uses, with the proof and one action: delete, merge or
keep. One commit each, named "remove: ...". The trader's data is never on this list.

| What | Proof | Action | Done |
|---|---|---|---|
| docs/simulator-plan.md | Replaced by PLAN.md. No code reads it: only comments name it (grep, 2026-11-25). Git keeps it | delete | yes, 2026-11-25 |
| cockpit/tools/day-check.js | No code calls it. CLAUDE.md lists it among the stress tools, run by hand (sweep of 2026-11-25) | keep | |
| cockpit/tools/parity-stress.js | The same: a parity tool run by hand, listed in CLAUDE.md | keep | |
| cockpit/tools/position-play-stress.py | The same: the strict player's stress run, listed in CLAUDE.md | keep | |
| cockpit/tools/scout-stress.js | The same: the scout's stress run, named in docs | keep | |
| The random dealing of blind days (simulator_rounds deal) | His data of before was dealt this way, and the windows of an idea replace it only in Chapter 4 | keep until Chapter 4, then merge into the windows' serving | |

The sweep of 2026-11-25 read every file of cockpit/web, cockpit/server, cockpit/tools and cockpit/engine: each one is
named by other code except the four tools above. No route, page or table is unused today. Rows are added as each chapter
replaces something.
