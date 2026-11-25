# Cleanup

Every file, route, table and doc the funnel replaces or nothing uses, with the proof and one action: delete, merge or
keep. One commit each, named "remove: ...". The trader's data is never on this list.

| What | Proof | Action | Done |
|---|---|---|---|
| docs/simulator-plan.md | Replaced by PLAN.md. No code reads it: only comments name it (grep, 2026-11-25). Git keeps it | delete | yes, 2026-11-25 |
